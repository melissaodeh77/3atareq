import { ApiProperty } from "@nestjs/swagger";
import {
  reasons,
  segments,
  sources,
  types,
} from "@atareeq/shared-domain/recommendations/engine";
import { publicEvents, publicSurfaces } from "./engagement.dto.js";

export class CertificateDto {
  @ApiProperty() certificateId!: string;
  @ApiProperty() customerId!: string;
  @ApiProperty({ enum: ["journey"] }) certificateType!: "journey";
  @ApiProperty({ enum: [15] }) milestoneThreshold!: 15;
  @ApiProperty({ minimum: 15 }) eligiblePurchaseCountAtIssuance!: number;
  @ApiProperty({ format: "date-time" }) milestoneReachedAt!: string;
  @ApiProperty({ format: "date-time" }) issuedAt!: string;
  @ApiProperty({ format: "date-time" }) createdAt!: string;
  @ApiProperty({ format: "date-time" }) updatedAt!: string;
  @ApiProperty({ type: String, nullable: true }) customerDisplayNameSnapshot!:
    string | null;
  @ApiProperty({ enum: [1] }) certificateTemplateVersion!: 1;
  @ApiProperty({ enum: ["issued", "revoked"] }) status!: "issued" | "revoked";
  @ApiProperty({ type: String, format: "date-time", nullable: true })
  revokedAt!: string | null;
  @ApiProperty({ type: String, enum: ["eligibility-lost"], nullable: true })
  revocationReason!: string | null;
  @ApiProperty({ type: String, format: "date-time", nullable: true })
  presentedAt!: string | null;
}
export class CertificateProgressDto {
  @ApiProperty() count!: number;
  @ApiProperty({ enum: [15] }) target!: 15;
  @ApiProperty() value!: number;
  @ApiProperty() remaining!: number;
  @ApiProperty() achieved!: boolean;
  @ApiProperty() percentage!: number;
}
export class RecommendationDto {
  @ApiProperty() id!: string;
  @ApiProperty({ enum: types }) type!: string;
  @ApiProperty() cookie!: string;
  @ApiProperty({ type: String, nullable: true }) drink!: string | null;
  @ApiProperty({ enum: sources }) source!: string;
  @ApiProperty({ enum: segments }) segment!: string;
  @ApiProperty({ enum: reasons, isArray: true }) reasons!: string[];
  @ApiProperty() priority!: number;
  @ApiProperty() score!: number;
  @ApiProperty() version!: number;
  @ApiProperty({ format: "date-time" }) generatedAt!: string;
  @ApiProperty({ format: "date-time" }) expiresAt!: string;
  @ApiProperty({ type: String, format: "date-time", nullable: true })
  supersededAt!: string | null;
}
export class RecommendationsDto {
  @ApiProperty({ type: RecommendationDto, nullable: true })
  active!: RecommendationDto | null;
  @ApiProperty({ type: [RecommendationDto] }) saved!: RecommendationDto[];
  @ApiProperty({ enum: segments }) segment!: string;
  @ApiProperty({ type: String, nullable: true }) reason!: string | null;
}
class RecordedEventDto {
  @ApiProperty() id!: string;
  @ApiProperty() recommendationId!: string;
  @ApiProperty({ enum: publicEvents }) type!: string;
  @ApiProperty({ enum: publicSurfaces }) surface!: string;
  @ApiProperty({ format: "date-time" }) at!: string;
}
export class EventResultDto {
  @ApiProperty() accepted!: boolean;
  @ApiProperty() replayed!: boolean;
  @ApiProperty({ type: RecordedEventDto, nullable: true })
  event!: RecordedEventDto | null;
}
