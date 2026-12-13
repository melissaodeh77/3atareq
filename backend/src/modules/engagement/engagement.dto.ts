import {
  ApiProperty,
  ApiPropertyOptional,
  OmitType,
  PartialType,
} from "@nestjs/swagger";
import { Type } from "class-transformer";
import {
  ArrayMaxSize,
  IsArray,
  IsIn,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from "class-validator";
import {
  ratings,
  reasonCodes,
  sentiments,
  type FeedbackInput,
} from "@atareeq/shared-domain/feedback/domain";
import type {
  EventType,
  Surface,
} from "@atareeq/shared-domain/recommendations/engine";
import { slugPattern } from "../catalog/catalog.models.js";

export const publicEvents = [
  "impression",
  "clicked",
  "saved",
  "unsaved",
  "dismissed",
  "offer-viewed",
] as const;
export const publicSurfaces = ["home", "discovery", "details"] as const;

export class EventDto {
  @ApiProperty({ enum: publicEvents }) @IsIn(publicEvents) type!: Exclude<
    EventType,
    "generated"
  >;
  @ApiProperty({ enum: publicSurfaces })
  @IsIn(publicSurfaces)
  surface!: Exclude<Surface, "engine">;
  @ApiProperty({ description: "Stable client request key for one interaction" })
  @Matches(/^[a-zA-Z0-9_-]{12,100}$/)
  key!: string;
  @ApiPropertyOptional({
    description: "Client-observed visible time for impressions",
  })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(60000)
  visibleMs?: number;
  @ApiPropertyOptional({
    description: "Client-observed visible proportion for impressions",
  })
  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(1)
  visibleRatio?: number;
}

class ReasonDto {
  @ApiProperty({ enum: reasonCodes })
  @IsIn(reasonCodes)
  code!: FeedbackInput["reasons"][number]["code"];
  @ApiProperty({ enum: sentiments })
  @IsIn(sentiments)
  sentiment!: FeedbackInput["reasons"][number]["sentiment"];
}
export class FeedbackDto {
  @ApiProperty() @Matches(/^[a-f0-9]{24}$/i) purchaseId!: string;
  @ApiProperty() @Matches(slugPattern) productId!: string;
  @ApiProperty({ enum: ratings })
  @IsInt()
  @IsIn(ratings)
  rating!: FeedbackInput["rating"];
  @ApiPropertyOptional({ type: [ReasonDto], maxItems: 14 })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(14)
  @ValidateNested({ each: true })
  @Type(() => ReasonDto)
  reasons?: ReasonDto[];
  @ApiPropertyOptional({ maxLength: 500 })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  comment?: string;
}
export class FeedbackPatch extends PartialType(
  OmitType(FeedbackDto, ["purchaseId", "productId"] as const),
) {}
export class PromptDto {
  @ApiProperty() @Matches(/^[a-f0-9]{24}$/i) purchaseId!: string;
  @ApiProperty() @Matches(slugPattern) productId!: string;
  @ApiProperty({ enum: ["later", "skipped"] })
  @IsIn(["later", "skipped"])
  action!: "later" | "skipped";
}
