import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { Type } from "class-transformer";
import {
  ArrayMaxSize,
  ArrayMinSize,
  ArrayUnique,
  IsArray,
  IsISO8601,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Length,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from "class-validator";
import { PageQuery } from "../../common/http.js";
import { slugPattern } from "../catalog/catalog.models.js";
import {
  maxLines,
  maxQuantity,
  statuses,
  transitionReasons,
  type PurchaseStatus,
} from "./purchase.models.js";

export class PurchaseQuery extends PageQuery {
  @ApiPropertyOptional() @IsOptional() @Matches(slugPattern) branchId?: string;
  @ApiPropertyOptional() @IsOptional() @Matches(slugPattern) productId?: string;
  @ApiPropertyOptional({ enum: statuses })
  @IsOptional()
  @IsIn(statuses)
  status?: PurchaseStatus;
  @ApiPropertyOptional({ format: "date-time" })
  @IsOptional()
  @IsISO8601({ strict: true, strictSeparator: true })
  @Matches(/T.*(?:Z|[+-]\d\d:\d\d)$/)
  from?: string;
  @ApiPropertyOptional({ format: "date-time" })
  @IsOptional()
  @IsISO8601({ strict: true, strictSeparator: true })
  @Matches(/T.*(?:Z|[+-]\d\d:\d\d)$/)
  through?: string;
}

export class ResolveDto {
  @ApiProperty({ example: "academy" })
  @IsString()
  @Matches(slugPattern)
  branchId!: string;
  @ApiProperty({
    description: "Issued opaque QR payload or manual fallback code",
  })
  @IsString()
  @Length(10, 80)
  code!: string;
}

class LineDto {
  @ApiProperty({ example: "cappuccino" })
  @IsString()
  @Matches(slugPattern)
  productId!: string;
  @ApiProperty({ minimum: 1, maximum: maxQuantity })
  @IsInt()
  @Min(1)
  @Max(maxQuantity)
  quantity!: number;

  @ApiPropertyOptional({
    description: "Unit price displayed during staff review",
  })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(999999999)
  expectedUnitPriceMinorUnits?: number;
}

export class ConfirmDto extends ResolveDto {
  @ApiProperty({ type: [LineDto], maxItems: maxLines })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(maxLines)
  @ArrayUnique((line: LineDto | null) => line?.productId)
  @ValidateNested({ each: true })
  @Type(() => LineDto)
  items!: LineDto[];
}

export class TransitionDto {
  @ApiProperty({ enum: transitionReasons })
  @IsIn(transitionReasons)
  reason!: (typeof transitionReasons)[number];
  @ApiPropertyOptional({ maxLength: 240 })
  @IsOptional()
  @IsString()
  @MaxLength(240)
  @Matches(/^[^\p{Cc}\u202a-\u202e\u2066-\u2069]*$/u)
  note?: string;
}

export class PurchaseTokenDto {
  @ApiProperty() tokenId!: string;
  @ApiProperty() qrPayload!: string;
  @ApiProperty() fallbackCode!: string;
  @ApiProperty({ format: "date-time" }) expiresAt!: string;
}
