import {
  Body,
  Controller,
  Get,
  Injectable,
  Module,
  Patch,
} from "@nestjs/common";
import {
  InjectConnection,
  InjectModel,
  MongooseModule,
} from "@nestjs/mongoose";
import { ApiProperty, ApiPropertyOptional, ApiTags } from "@nestjs/swagger";
import { Type } from "class-transformer";
import {
  ArrayMaxSize,
  ArrayUnique,
  IsArray,
  IsInt,
  IsOptional,
  Matches,
  Max,
  Min,
  ValidateNested,
} from "class-validator";
import {
  Schema,
  type ClientSession,
  type Connection,
  type Model,
} from "mongoose";
import {
  day,
  policy,
  type Policy,
} from "@atareeq/shared-domain/recommendations/engine";
import {
  CurrentActor,
  RequestId,
  duplicate,
  fail,
  type Actor,
} from "../../common/http.js";
import { transaction } from "../../database/transaction.js";
import { AuditModule, AuditService } from "../audit/audit.module.js";
import { Authenticated, AuthModule } from "../auth/auth.module.js";
import { slugPattern } from "../catalog/catalog.models.js";
import { CatalogModule, CatalogService } from "../catalog/catalog.module.js";

type Pairing = { drink: string; cookies: string[] };
type Config = {
  version: number;
  current: boolean;
  confidentDrinks: number;
  reactivationDays: number;
  validityDays: number;
  dismissalDays: number;
  avoidanceDays: number;
  attributionDays: number;
  offerDays: number;
  offerPercent: number;
  fiveStarsWeight: number;
  fourStarsWeight: number;
  favoriteWeight: number;
  pairings: Pairing[];
};
const bounded = (min: number, max: number) => ({
  type: Number,
  required: true,
  min,
  max,
  validate: Number.isSafeInteger,
  immutable: true,
});
const pair = new Schema<Pairing>(
  {
    drink: { type: String, match: slugPattern, required: true },
    cookies: { type: [String], required: true },
  },
  { _id: false, strict: "throw" },
);
const schema = new Schema<Config>(
  {
    version: bounded(1, Number.MAX_SAFE_INTEGER),
    current: { type: Boolean, required: true },
    confidentDrinks: bounded(1, 20),
    reactivationDays: bounded(1, 90),
    validityDays: bounded(1, 30),
    dismissalDays: bounded(1, 60),
    avoidanceDays: bounded(1, 90),
    attributionDays: bounded(1, 30),
    offerDays: bounded(1, 30),
    offerPercent: bounded(0, 50),
    fiveStarsWeight: bounded(0, 100),
    fourStarsWeight: bounded(0, 100),
    favoriteWeight: bounded(0, 100),
    pairings: { type: [pair], required: true, immutable: true },
  },
  { collection: "marketing_configurations", timestamps: true, strict: "throw" },
);
schema.index(
  { version: 1 },
  { name: "marketing_config_version", unique: true },
);
schema.index(
  { current: 1 },
  {
    name: "one_current_marketing_config",
    unique: true,
    partialFilterExpression: { current: true },
  },
);
export const configurationModels = [{ name: "MarketingConfig", schema }];

class PairingInput {
  @ApiProperty() @Matches(slugPattern) drink!: string;
  @ApiProperty({ type: [String] })
  @IsArray()
  @ArrayUnique()
  @ArrayMaxSize(20)
  @Matches(slugPattern, { each: true })
  cookies!: string[];
}
class ConfigurationPatch {
  @ApiProperty() @IsInt() @Min(1) expectedVersion!: number;
  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(20)
  confidentDrinks?: number;
  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(90)
  reactivationDays?: number;
  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(30)
  validityDays?: number;
  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(60)
  dismissalDays?: number;
  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(90)
  avoidanceDays?: number;
  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(30)
  attributionDays?: number;
  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(30)
  offerDays?: number;
  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(50)
  offerPercent?: number;
  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(100)
  fiveStarsWeight?: number;
  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(100)
  fourStarsWeight?: number;
  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(100)
  favoriteWeight?: number;
  @ApiPropertyOptional({ type: [PairingInput] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(80)
  @ArrayUnique((row: PairingInput | null) => row?.drink)
  @ValidateNested({ each: true })
  @Type(() => PairingInput)
  pairings?: PairingInput[];
}

const defaults: Config = {
  version: policy.version,
  current: true,
  confidentDrinks: policy.confidentDrinks,
  reactivationDays: policy.reactivationDays,
  validityDays: policy.validity / day,
  dismissalDays: policy.dismissalCooldown / day,
  avoidanceDays: policy.feedback.avoidance / day,
  attributionDays: policy.attributionWindow / day,
  offerDays: policy.offerValidity / day,
  offerPercent: policy.offerPercent,
  fiveStarsWeight: policy.feedback.five,
  fourStarsWeight: policy.feedback.four,
  favoriteWeight: policy.feedback.favorite,
  pairings: Object.entries(policy.pairings).map(([drink, cookies]) => ({
    drink,
    cookies: [...cookies],
  })),
};

function dto(row: Config) {
  return {
    version: row.version,
    confidentDrinks: row.confidentDrinks,
    reactivationDays: row.reactivationDays,
    validityDays: row.validityDays,
    dismissalDays: row.dismissalDays,
    avoidanceDays: row.avoidanceDays,
    attributionDays: row.attributionDays,
    offerDays: row.offerDays,
    offerPercent: row.offerPercent,
    fiveStarsWeight: row.fiveStarsWeight,
    fourStarsWeight: row.fourStarsWeight,
    favoriteWeight: row.favoriteWeight,
    pairings: row.pairings.map(({ drink, cookies }) => ({
      drink,
      cookies: [...cookies],
    })),
  };
}

@Injectable()
export class ConfigurationService {
  constructor(
    @InjectModel("MarketingConfig")
    private readonly configurations: Model<Config>,
    @InjectConnection() private readonly connection: Connection,
    private readonly catalog: CatalogService,
    private readonly audit: AuditService,
  ) {}
  async current(session?: ClientSession) {
    return dto(
      (await this.configurations
        .findOne({ current: true })
        .session(session ?? null)
        .lean()) ?? defaults,
    );
  }
  async policy(session: ClientSession): Promise<Policy> {
    const row = await this.current(session);
    return {
      ...policy,
      version: row.version,
      confidentDrinks: row.confidentDrinks,
      reactivationDays: row.reactivationDays,
      validity: row.validityDays * day,
      dismissalCooldown: row.dismissalDays * day,
      attributionWindow: row.attributionDays * day,
      offerValidity: row.offerDays * day,
      offerPercent: row.offerPercent,
      feedback: {
        five: row.fiveStarsWeight,
        four: row.fourStarsWeight,
        favorite: row.favoriteWeight,
        avoidance: row.avoidanceDays * day,
      },
      pairings: Object.fromEntries(
        row.pairings.map(({ drink, cookies }) => [drink, cookies]),
      ),
    };
  }
  async update(body: ConfigurationPatch, actor: Actor, requestId: string) {
    try {
      return await transaction(this.connection, async (session) => {
        const { expectedVersion, pairings, ...changes } = body;
        const previous = await this.current(session);
        if (previous.version !== expectedVersion)
          return fail(
            409,
            "POLICY_VERSION_CONFLICT",
            "Read the current policy before editing",
          );
        if (pairings) {
          const active = new Map(
            (await this.catalog.activeRecommendationProducts(session)).map(
              (row) => [row.slug, row.category],
            ),
          );
          if (
            pairings.some(
              (row) =>
                active.get(row.drink) !== "drink" ||
                row.cookies.some((slug) => active.get(slug) !== "cookie"),
            )
          )
            return fail(
              400,
              "POLICY_PAIRINGS_INVALID",
              "Pairings require active drink and cookie products",
            );
        }
        await this.configurations.updateOne(
          { current: true },
          { $set: { current: false } },
          { session },
        );
        const row = new this.configurations({
          ...previous,
          ...Object.fromEntries(
            Object.entries(changes).filter(([, v]) => v != null),
          ),
          pairings: pairings ?? previous.pairings,
          version: previous.version + 1,
          current: true,
        });
        await row.save({ session });
        await this.audit.record(
          actor,
          requestId,
          "configuration.updated",
          "marketing-configuration",
          String(row.version),
          session,
        );
        return dto(row);
      });
    } catch (error) {
      if (duplicate(error))
        return fail(
          409,
          "POLICY_VERSION_CONFLICT",
          "Read the current policy before editing",
        );
      throw error;
    }
  }
}

@ApiTags("Admin marketing configuration")
@Authenticated("admin")
@Controller("admin/marketing-configuration")
class ConfigurationController {
  constructor(private readonly configuration: ConfigurationService) {}
  @Get() current() {
    return this.configuration.current();
  }
  @Patch() update(
    @Body() body: ConfigurationPatch,
    @CurrentActor() actor: Actor,
    @RequestId() id: string,
  ) {
    return this.configuration.update(body, actor, id);
  }
}

@Module({
  imports: [
    AuthModule,
    AuditModule,
    CatalogModule,
    MongooseModule.forFeature(configurationModels),
  ],
  controllers: [ConfigurationController],
  providers: [ConfigurationService],
  exports: [ConfigurationService],
})
export class ConfigurationModule {}
