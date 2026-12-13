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
import {
  InjectConnection,
  InjectModel,
  MongooseModule,
} from "@nestjs/mongoose";
import {
  ApiProperty,
  ApiPropertyOptional,
  ApiTags,
  OmitType,
  PartialType,
} from "@nestjs/swagger";
import { Type } from "class-transformer";
import { catalog as sharedCatalog } from "@atareeq/shared-domain/purchases/catalog";
import {
  IsBoolean,
  IsIn,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  Length,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from "class-validator";
import type { Connection, Model, ClientSession, QueryFilter } from "mongoose";
import {
  CurrentActor,
  RequestId,
  duplicate,
  fail,
  pageResult,
  PageQuery,
  pagination,
  type Actor,
} from "../../common/http.js";
import { AuditModule, AuditService } from "../audit/audit.module.js";
import { Authenticated, AuthModule } from "../auth/auth.module.js";
import {
  branchResponse,
  catalogModels,
  categories,
  maxUnitPrice,
  productResponse,
  slugPattern,
  type Branch,
  type Product,
} from "./catalog.models.js";

const labelText = /^[^\p{Cc}\u202a-\u202e\u2066-\u2069]*$/u;
class BaseCatalogDto {
  @ApiProperty({ example: "academy" })
  @IsString()
  @Matches(slugPattern)
  slug!: string;
  @ApiProperty({ maxLength: 90 })
  @IsString()
  @Length(1, 90)
  @Matches(labelText)
  nameAr!: string;
  @ApiProperty({ maxLength: 90 })
  @IsString()
  @Length(1, 90)
  @Matches(labelText)
  nameEn!: string;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() active?: boolean;
}

class ProductDto extends BaseCatalogDto {
  @ApiProperty({ enum: categories })
  @IsIn(categories)
  category!: Product["category"];
  @ApiProperty({ maximum: maxUnitPrice, example: 1200 })
  @IsInt()
  @Min(1)
  @Max(maxUnitPrice)
  priceMinorUnits!: number;
  @ApiPropertyOptional({ enum: ["illustrative", "approved"] })
  @IsOptional()
  @IsIn(["illustrative", "approved"])
  designation?: Product["designation"];
  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @IsString()
  @MaxLength(180)
  @Matches(/^\/images\/[a-z0-9/_-]+\.[a-z0-9]+$/i)
  imagePath?: string | null;
}
class ProductPatch extends PartialType(
  OmitType(ProductDto, ["slug", "category"] as const),
) {}
class StatusDto {
  @ApiProperty() @IsBoolean() active!: boolean;
}
class CoordinatesDto {
  @ApiProperty() @IsNumber() @Min(-90) @Max(90) latitude!: number;
  @ApiProperty() @IsNumber() @Min(-180) @Max(180) longitude!: number;
}
class BranchDto extends BaseCatalogDto {
  @ApiPropertyOptional({ type: CoordinatesDto })
  @IsOptional()
  @ValidateNested()
  @Type(() => CoordinatesDto)
  coordinates?: CoordinatesDto;
  @ApiPropertyOptional({ enum: ["unverified", "verified"] })
  @IsOptional()
  @IsIn(["unverified", "verified"])
  coordinateStatus?: Branch["coordinateStatus"];
  @ApiPropertyOptional({ maxLength: 120 })
  @IsOptional()
  @IsString()
  @Length(1, 120)
  @Matches(labelText)
  coordinateSource?: string;
}
class BranchPatch extends PartialType(OmitType(BranchDto, ["slug"] as const)) {}

class ProductQuery extends PageQuery {
  @ApiPropertyOptional({ enum: categories })
  @IsOptional()
  @IsIn(categories)
  category?: Product["category"];
}

function catalogSlug(value: string) {
  if (!slugPattern.test(value))
    return fail(400, "INVALID_SLUG", "Invalid catalog identifier");
  return value;
}

@Injectable()
export class CatalogService {
  constructor(
    @InjectModel("Product") private readonly products: Model<Product>,
    @InjectModel("Branch") private readonly branches: Model<Branch>,
    @InjectConnection() private readonly connection: Connection,
    private readonly audit: AuditService,
  ) {}

  async productList(query: ProductQuery, admin = false) {
    const filter: QueryFilter<Product> = {};
    if (!admin) filter.active = true;
    if (query.category) filter.category = query.category;
    const { skip, limit } = pagination(query);
    const rows = await this.products
      .find(filter)
      .sort({ slug: query.order === "asc" ? 1 : -1 })
      .skip(skip)
      .limit(limit + 1)
      .lean();
    return pageResult(rows.map(productResponse), query);
  }

  async branchList(query: PageQuery, admin = false) {
    const { skip, limit } = pagination(query);
    const rows = await this.branches
      .find(admin ? {} : { active: true })
      .sort({ slug: query.order === "asc" ? 1 : -1 })
      .skip(skip)
      .limit(limit + 1)
      .lean();
    return pageResult(rows.map(branchResponse), query);
  }

  async activeProduct(slug: string, session?: ClientSession) {
    return this.products
      .findOne({ slug: catalogSlug(slug), active: true })
      .session(session ?? null)
      .lean();
  }

  async activeBranch(slug: string, session?: ClientSession) {
    return this.branches
      .findOne({ slug: catalogSlug(slug), active: true })
      .session(session ?? null)
      .lean();
  }

  async purchaseProducts(slugs: string[], session: ClientSession) {
    return this.products
      .find({ slug: { $in: slugs }, active: true })
      .session(session)
      .lean();
  }

  async activeBranches(slugs: string[], session?: ClientSession) {
    return this.branches
      .find({ slug: { $in: slugs }, active: true })
      .session(session ?? null)
      .lean();
  }

  async activeRecommendationProducts(session: ClientSession) {
    return this.products.find({ active: true }).session(session).lean();
  }

  async addProduct(input: ProductDto, actor: Actor, requestId: string) {
    const known = sharedCatalog.find((product) => product.id === input.slug);
    if (known && known.category !== input.category) {
      return fail(
        400,
        "PRODUCT_CATEGORY_RESERVED",
        "This product identifier has a fixed category",
      );
    }
    try {
      return await this.connection.transaction(async (session) => {
        const row = new this.products(input);
        await row.save({ session });
        await this.audit.record(
          actor,
          requestId,
          "product.created",
          "product",
          row.slug,
          session,
        );
        return productResponse(row);
      });
    } catch (error) {
      if (duplicate(error))
        return fail(409, "PRODUCT_EXISTS", "Product identifier already exists");
      throw error;
    }
  }

  async updateProduct(
    slug: string,
    input: ProductPatch,
    actor: Actor,
    requestId: string,
  ) {
    return this.connection.transaction(async (session) => {
      const row = await this.products
        .findOne({ slug: catalogSlug(slug) })
        .session(session);
      if (!row) return fail(404, "PRODUCT_NOT_FOUND", "Product not found");
      const previousPrice = row.priceMinorUnits;
      row.set(
        Object.fromEntries(
          Object.entries(input).filter(([, value]) => value !== undefined),
        ),
      );
      await row.save({ session });
      await this.audit.record(
        actor,
        requestId,
        "product.updated",
        "product",
        row.slug,
        session,
        previousPrice !== row.priceMinorUnits
          ? "price " + previousPrice + " -> " + row.priceMinorUnits
          : undefined,
      );
      return productResponse(row);
    });
  }

  private verifyCoordinateEvidence(row: Branch) {
    if (
      row.coordinateStatus === "verified" &&
      (!row.coordinates || !row.coordinateSource)
    )
      return fail(
        400,
        "COORDINATE_EVIDENCE_REQUIRED",
        "Verified coordinates require a source",
      );
  }

  async addBranch(input: BranchDto, actor: Actor, requestId: string) {
    try {
      return await this.connection.transaction(async (session) => {
        const row = new this.branches(input);
        this.verifyCoordinateEvidence(row);
        await row.save({ session });
        await this.audit.record(
          actor,
          requestId,
          "branch.created",
          "branch",
          row.slug,
          session,
        );
        return branchResponse(row);
      });
    } catch (error) {
      if (duplicate(error))
        return fail(409, "BRANCH_EXISTS", "Branch identifier already exists");
      throw error;
    }
  }

  async updateBranch(
    slug: string,
    input: BranchPatch,
    actor: Actor,
    requestId: string,
  ) {
    return this.connection.transaction(async (session) => {
      const row = await this.branches
        .findOne({ slug: catalogSlug(slug) })
        .session(session);
      if (!row) return fail(404, "BRANCH_NOT_FOUND", "Branch not found");
      row.set(
        Object.fromEntries(
          Object.entries(input).filter(([, value]) => value !== undefined),
        ),
      );
      this.verifyCoordinateEvidence(row);
      await row.save({ session });
      await this.audit.record(
        actor,
        requestId,
        "branch.updated",
        "branch",
        row.slug,
        session,
      );
      return branchResponse(row);
    });
  }
}

@ApiTags("Catalog")
@Controller()
class CatalogController {
  constructor(private readonly catalog: CatalogService) {}
  @Get("products")
  products(@Query() query: ProductQuery) {
    return this.catalog.productList(query);
  }
  @Get("products/:id")
  async product(@Param("id") id: string) {
    const row = await this.catalog.activeProduct(id);
    return row
      ? productResponse(row)
      : fail(404, "PRODUCT_NOT_FOUND", "Product not found");
  }
  @Get("branches")
  branches(@Query() query: PageQuery) {
    return this.catalog.branchList(query);
  }
  @Get("branches/:id")
  async branch(@Param("id") id: string) {
    const row = await this.catalog.activeBranch(id);
    return row
      ? branchResponse(row)
      : fail(404, "BRANCH_NOT_FOUND", "Branch not found");
  }
}

@ApiTags("Admin catalog")
@Authenticated("admin")
@Controller("admin")
class AdminCatalogController {
  constructor(private readonly catalog: CatalogService) {}
  @Get("products")
  products(@Query() query: ProductQuery) {
    return this.catalog.productList(query, true);
  }
  @Post("products")
  addProduct(
    @Body() body: ProductDto,
    @CurrentActor() actor: Actor,
    @RequestId() requestId: string,
  ) {
    return this.catalog.addProduct(body, actor, requestId);
  }
  @Patch("products/:id")
  editProduct(
    @Param("id") id: string,
    @Body() body: ProductPatch,
    @CurrentActor() actor: Actor,
    @RequestId() requestId: string,
  ) {
    return this.catalog.updateProduct(id, body, actor, requestId);
  }
  @Patch("products/:id/status")
  setProductStatus(
    @Param("id") id: string,
    @Body() body: StatusDto,
    @CurrentActor() actor: Actor,
    @RequestId() requestId: string,
  ) {
    return this.catalog.updateProduct(id, body, actor, requestId);
  }
  @Get("branches")
  branches(@Query() query: PageQuery) {
    return this.catalog.branchList(query, true);
  }
  @Post("branches")
  addBranch(
    @Body() body: BranchDto,
    @CurrentActor() actor: Actor,
    @RequestId() requestId: string,
  ) {
    return this.catalog.addBranch(body, actor, requestId);
  }
  @Patch("branches/:id")
  editBranch(
    @Param("id") id: string,
    @Body() body: BranchPatch,
    @CurrentActor() actor: Actor,
    @RequestId() requestId: string,
  ) {
    return this.catalog.updateBranch(id, body, actor, requestId);
  }
}

@Module({
  imports: [MongooseModule.forFeature(catalogModels), AuthModule, AuditModule],
  providers: [CatalogService],
  controllers: [CatalogController, AdminCatalogController],
  exports: [CatalogService],
})
export class CatalogModule {}
