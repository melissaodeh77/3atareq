import {
  Body,
  Controller,
  Get,
  Injectable,
  Module,
  Param,
  Patch,
  Post,
  Query,
} from "@nestjs/common";
import { InjectConnection, InjectModel } from "@nestjs/mongoose";
import {
  ApiProperty,
  ApiPropertyOptional,
  ApiTags,
  PartialType,
  PickType,
} from "@nestjs/swagger";
import {
  ArrayMaxSize,
  ArrayMinSize,
  ArrayUnique,
  IsArray,
  IsBoolean,
  IsEmail,
  IsIn,
  IsOptional,
  IsString,
  Length,
  Matches,
  MaxLength,
} from "class-validator";
import type { Connection, Model } from "mongoose";
import {
  CurrentActor,
  RequestId,
  duplicate,
  fail,
  objectId,
  PageQuery,
  pageResult,
  pagination,
  type Actor,
} from "../../common/http.js";
import { AuditModule, AuditService } from "../audit/audit.module.js";
import { Authenticated, AuthModule } from "../auth/auth.module.js";
import type { Profile, RefreshSession, User } from "../auth/auth.models.js";
import {
  hashPassword,
  normalizeEmail,
  userResponse,
} from "../auth/auth.service.js";
import { CatalogModule, CatalogService } from "../catalog/catalog.module.js";
import { branchResponse, slugPattern } from "../catalog/catalog.models.js";

class ProfilePatch {
  @ApiPropertyOptional({ maxLength: 32, nullable: true })
  @IsOptional()
  @IsString()
  @MaxLength(32)
  @Matches(/^[^\p{Cc}\u202a-\u202e\u2066-\u2069]*$/u)
  nickname?: string | null;
  @ApiPropertyOptional({ enum: ["ar", "en"] })
  @IsOptional()
  @IsIn(["ar", "en"])
  language?: Profile["language"];
}
class PreferencesPatch {
  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @IsString()
  @Matches(slugPattern)
  favoriteDrink?: string | null;
  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @IsString()
  @Matches(slugPattern)
  favoriteCookie?: string | null;
  @ApiPropertyOptional({
    enum: ["regularly", "sometimes", "once", "never", "unsure"],
    nullable: true,
  })
  @IsOptional()
  @IsIn(["regularly", "sometimes", "once", "never", "unsure"])
  cookieExperience?: string | null;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() recommendations?: boolean;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() promotions?: boolean;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() locationReminders?: boolean;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() locationEnabled?: boolean;
}
class FavoriteCookiePatch extends PickType(PreferencesPatch, [
  "favoriteCookie",
] as const) {}
class OnboardingPatch extends PreferencesPatch {
  @ApiPropertyOptional({ enum: ["cup-qr"], nullable: true })
  @IsOptional()
  @IsIn(["cup-qr"])
  entrySource?: Profile["entrySource"];
}

export function profileResponse(row: Profile) {
  return {
    id: String(row._id),
    nickname: row.nickname,
    completedAt: row.completedAt?.toISOString() ?? null,
    declared: {
      favoriteDrink: row.favoriteDrink,
      favoriteCookie: row.favoriteCookie,
      favoriteCookieSource: row.favoriteSource,
      cookieExperience: row.cookieExperience,
    },
    preferences: {
      language: row.language,
      recommendations: row.recommendations,
      promotions: row.promotions,
      locationReminders: row.locationReminders,
      locationEnabled: row.locationEnabled ?? false,
    },
    entrySource: row.entrySource,
    preferencesUpdatedAt: row.preferencesUpdatedAt.toISOString(),
  };
}

class StaffDto {
  @ApiProperty({ example: "cashier@example.test" })
  @IsEmail()
  @MaxLength(254)
  email!: string;
  @ApiProperty({ format: "password", minLength: 12 })
  @IsString()
  @Length(12, 128)
  password!: string;
  @ApiProperty() @IsString() @Length(1, 80) displayName!: string;
  @ApiProperty({ type: [String], example: ["academy"] })
  @IsArray()
  @ArrayUnique()
  @ArrayMinSize(1)
  @ArrayMaxSize(30)
  @Matches(slugPattern, { each: true })
  branches!: string[];
  @ApiPropertyOptional() @IsOptional() @IsBoolean() canAdjust?: boolean;
}
class EditStaffDto extends PartialType(
  PickType(StaffDto, ["displayName", "branches", "canAdjust"] as const),
) {
  @ApiPropertyOptional({ enum: ["active", "disabled"] })
  @IsOptional()
  @IsIn(["active", "disabled"])
  status?: User["status"];
}

function staffResponse(row: User) {
  return {
    ...userResponse(row),
    displayName: row.staff?.displayName ?? "",
    branchIds: row.staff?.branches ?? [],
    canAdjust: row.staff?.canAdjust ?? false,
  };
}

@Injectable()
class PeopleService {
  constructor(
    @InjectModel("Profile") private readonly profiles: Model<Profile>,
    @InjectModel("User") private readonly users: Model<User>,
    @InjectModel("RefreshSession")
    private readonly sessions: Model<RefreshSession>,
    @InjectConnection() private readonly connection: Connection,
    private readonly catalog: CatalogService,
    private readonly audit: AuditService,
  ) {}

  async profile(actor: Actor) {
    const row = await this.profiles.findOne({ userId: actor.id }).lean();
    return row
      ? profileResponse(row)
      : fail(404, "PROFILE_NOT_FOUND", "Profile not found");
  }

  async profilePatch(actor: Actor, input: ProfilePatch) {
    const changes: Partial<Profile> = {};
    if (input.nickname !== undefined)
      changes.nickname = input.nickname?.trim() || null;
    if (input.language) changes.language = input.language;
    const row = await this.profiles
      .findOneAndUpdate(
        { userId: actor.id },
        { $set: changes, $inc: { revision: 1 } },
        { runValidators: true, returnDocument: "after" },
      )
      .lean();
    return row
      ? profileResponse(row)
      : fail(404, "PROFILE_NOT_FOUND", "Profile not found");
  }

  async preferences(actor: Actor, input: OnboardingPatch, onboarding = false) {
    return this.connection.transaction(async (session) => {
      const row = await this.profiles
        .findOne({ userId: actor.id })
        .session(session);
      if (!row) return fail(404, "PROFILE_NOT_FOUND", "Profile not found");
      for (const key of ["favoriteDrink", "favoriteCookie"] as const) {
        const slug = input[key];
        if (slug === undefined) continue;
        if (
          slug &&
          !(key === "favoriteDrink" && ["other", "unsure"].includes(slug))
        ) {
          const product = await this.catalog.activeProduct(slug, session);
          if (
            product?.category !== (key === "favoriteDrink" ? "drink" : "cookie")
          )
            return fail(
              400,
              "PREFERENCE_PRODUCT",
              "Choose an active product in the required category",
            );
        }
        row[key] = slug;
        if (key === "favoriteCookie")
          row.favoriteSource = slug
            ? onboarding
              ? "onboarding"
              : "explicit"
            : null;
      }
      for (const key of [
        "recommendations",
        "promotions",
        "locationReminders",
        "locationEnabled",
      ] as const) {
        if (typeof input[key] === "boolean") row[key] = input[key];
      }
      if (input.cookieExperience !== undefined)
        row.cookieExperience = input.cookieExperience;
      if (onboarding && !row.completedAt) {
        row.completedAt = new Date();
        row.entrySource = input.entrySource ?? null;
      }
      row.preferencesUpdatedAt = new Date();
      row.revision++;
      await row.save({ session });
      return profileResponse(row);
    });
  }

  async staff(actor: Actor) {
    const row = await this.users
      .findOne({ _id: actor.id, role: "staff", status: "active" })
      .lean();
    return row
      ? staffResponse(row)
      : fail(404, "STAFF_NOT_FOUND", "Staff account not found");
  }

  async staffBranches(actor: Actor) {
    return (await this.catalog.activeBranches(actor.branches)).map(
      branchResponse,
    );
  }

  async staffList(query: PageQuery) {
    const { skip, limit } = pagination(query);
    const rows = await this.users
      .find({ role: "staff" })
      .sort({ _id: query.order === "asc" ? 1 : -1 })
      .skip(skip)
      .limit(limit + 1)
      .lean();
    return pageResult(rows.map(staffResponse), query);
  }

  async addStaff(body: StaffDto, actor: Actor, requestId: string) {
    const passwordHash = await hashPassword(body.password);
    try {
      return await this.connection.transaction(async (session) => {
        if (
          (await this.catalog.activeBranches(body.branches, session)).length !==
          body.branches.length
        )
          return fail(
            400,
            "STAFF_BRANCHES_INVALID",
            "Each assignment must be an active branch",
          );
        const row = new this.users({
          role: "staff",
          email: normalizeEmail(body.email),
          passwordHash,
          staff: {
            displayName: body.displayName.trim(),
            branches: body.branches,
            canAdjust: body.canAdjust ?? false,
          },
        });
        await row.save({ session });
        await this.audit.record(
          actor,
          requestId,
          "staff.created",
          "user",
          String(row._id),
          session,
        );
        return staffResponse(row);
      });
    } catch (error) {
      if (duplicate(error))
        return fail(409, "ACCOUNT_EXISTS", "The account already exists");
      throw error;
    }
  }

  async editStaff(
    id: string,
    body: EditStaffDto,
    actor: Actor,
    requestId: string,
  ) {
    return this.connection.transaction(async (session) => {
      const row = await this.users
        .findOne({ _id: objectId(id), role: "staff" })
        .session(session);
      if (!row?.staff)
        return fail(404, "STAFF_NOT_FOUND", "Staff account not found");
      const staff = row.staff;
      if (body.branches) {
        if (
          (await this.catalog.activeBranches(body.branches, session)).length !==
          body.branches.length
        )
          return fail(
            400,
            "STAFF_BRANCHES_INVALID",
            "Each assignment must be an active branch",
          );
        staff.branches = body.branches;
      }
      if (body.displayName !== undefined)
        staff.displayName = body.displayName.trim();
      if (typeof body.canAdjust === "boolean") staff.canAdjust = body.canAdjust;
      if (body.status) row.status = body.status;
      await row.save({ session });
      if (row.status === "disabled")
        await this.sessions.updateMany(
          { userId: row._id, revokedAt: null },
          { $set: { revokedAt: new Date() } },
          { session },
        );
      await this.audit.record(
        actor,
        requestId,
        "staff.updated",
        "user",
        String(row._id),
        session,
        (body.branches
          ? "branches assigned: " + body.branches.length + ". "
          : "") +
          "status: " +
          row.status,
      );
      return staffResponse(row);
    });
  }

  async customers(query: PageQuery) {
    const { skip, limit } = pagination(query);
    const rows = await this.profiles
      .find()
      .sort({ _id: query.order === "asc" ? 1 : -1 })
      .skip(skip)
      .limit(limit + 1)
      .lean();
    return pageResult(
      rows.map(({ _id, nickname, completedAt }) => ({
        id: String(_id),
        nickname,
        completedAt: completedAt?.toISOString() ?? null,
      })),
      query,
    );
  }

  async disableCustomer(id: string, actor: Actor, requestId: string) {
    return this.connection.transaction(async (session) => {
      const profile = await this.profiles
        .findById(objectId(id))
        .session(session)
        .lean();
      if (!profile) return fail(404, "PROFILE_NOT_FOUND", "Profile not found");
      const user = await this.users
        .findOneAndUpdate(
          { _id: profile.userId, role: "customer" },
          { $set: { status: "disabled" } },
          { session, returnDocument: "after" },
        )
        .lean();
      if (!user) return fail(404, "PROFILE_NOT_FOUND", "Profile not found");
      await this.sessions.updateMany(
        { userId: user._id, revokedAt: null },
        { $set: { revokedAt: new Date() } },
        { session },
      );
      await this.audit.record(
        actor,
        requestId,
        "customer.disabled",
        "customer",
        id,
        session,
      );
      return { id, status: "disabled" };
    });
  }
}

@ApiTags("Customer profile")
@Authenticated("customer")
@Controller("customers/me")
class CustomersController {
  constructor(private readonly people: PeopleService) {}
  @Get() get(@CurrentActor() actor: Actor) {
    return this.people.profile(actor);
  }
  @Patch() patch(@CurrentActor() actor: Actor, @Body() body: ProfilePatch) {
    return this.people.profilePatch(actor, body);
  }
  @Patch("onboarding") onboarding(
    @CurrentActor() actor: Actor,
    @Body() body: OnboardingPatch,
  ) {
    return this.people.preferences(actor, body, true);
  }
  @Patch("preferences") preferences(
    @CurrentActor() actor: Actor,
    @Body() body: PreferencesPatch,
  ) {
    return this.people.preferences(actor, body);
  }
  @Patch("preferences/favorite-cookie") favorite(
    @CurrentActor() actor: Actor,
    @Body() body: FavoriteCookiePatch,
  ) {
    if (body.favoriteCookie === undefined)
      return fail(
        400,
        "FAVORITE_COOKIE_REQUIRED",
        "Set a cookie identifier or null",
      );
    return this.people.preferences(actor, body);
  }
}

@ApiTags("Staff account")
@Authenticated("staff")
@Controller("staff/me")
class StaffController {
  constructor(private readonly people: PeopleService) {}
  @Get() me(@CurrentActor() actor: Actor) {
    return this.people.staff(actor);
  }
  @Get("branches") branches(@CurrentActor() actor: Actor) {
    return this.people.staffBranches(actor);
  }
}

@ApiTags("Admin accounts")
@Authenticated("admin")
@Controller("admin")
class AdminPeopleController {
  constructor(private readonly people: PeopleService) {}
  @Get("staff") list(@Query() query: PageQuery) {
    return this.people.staffList(query);
  }
  @Post("staff") add(
    @Body() body: StaffDto,
    @CurrentActor() actor: Actor,
    @RequestId() id: string,
  ) {
    return this.people.addStaff(body, actor, id);
  }
  @Patch("staff/:id") edit(
    @Param("id") staffId: string,
    @Body() body: EditStaffDto,
    @CurrentActor() actor: Actor,
    @RequestId() id: string,
  ) {
    return this.people.editStaff(staffId, body, actor, id);
  }
  @Get("customers") customers(@Query() query: PageQuery) {
    return this.people.customers(query);
  }
  @Post("customers/:id/disable")
  disable(
    @Param("id") customerId: string,
    @CurrentActor() actor: Actor,
    @RequestId() id: string,
  ) {
    return this.people.disableCustomer(customerId, actor, id);
  }
}

@Module({
  imports: [AuthModule, CatalogModule, AuditModule],
  providers: [PeopleService],
  controllers: [CustomersController, StaffController, AdminPeopleController],
})
export class PeopleModule {}
