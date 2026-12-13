import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { categories, type Category } from "../catalog/catalog.models.js";
import {
  statuses,
  transitionReasons,
  type PurchaseStatus,
} from "./purchase.models.js";

export class LocalizedNameDto {
  @ApiProperty() ar!: string;
  @ApiProperty() en!: string;
}
class ReceiptBranchDto {
  @ApiProperty() id!: string;
  @ApiProperty({ type: LocalizedNameDto }) name!: LocalizedNameDto;
}
class ReceiptItemDto {
  @ApiProperty() productId!: string;
  @ApiProperty({ type: LocalizedNameDto }) name!: LocalizedNameDto;
  @ApiProperty({ enum: categories }) category!: Category;
  @ApiProperty({ minimum: 1 }) quantity!: number;
  @ApiProperty() unitPriceMinorUnits!: number;
  @ApiProperty() lineTotalMinorUnits!: number;
}
class ReceiptTransitionDto {
  @ApiProperty({ enum: ["completed"] }) from!: "completed";
  @ApiProperty({ enum: ["cancelled", "refunded"] }) to!:
    "cancelled" | "refunded";
  @ApiProperty({ enum: transitionReasons }) reason!: string;
  @ApiProperty({ format: "date-time" }) at!: string;
  @ApiPropertyOptional() note?: string;
  @ApiPropertyOptional() actorId?: string;
  @ApiPropertyOptional() requestId?: string;
}
export class ReceiptDto {
  @ApiProperty() id!: string;
  @ApiProperty() reference!: string;
  @ApiProperty({ type: ReceiptBranchDto }) branch!: ReceiptBranchDto;
  @ApiProperty({ type: [ReceiptItemDto] }) items!: ReceiptItemDto[];
  @ApiProperty() subtotalMinorUnits!: number;
  @ApiProperty() discountMinorUnits!: number;
  @ApiProperty() totalMinorUnits!: number;
  @ApiProperty({ enum: ["ILS"] }) currency!: "ILS";
  @ApiProperty({ enum: ["staff-recorded", "synthetic"] }) source!:
    "staff-recorded" | "synthetic";
  @ApiProperty({ enum: statuses }) status!: PurchaseStatus;
  @ApiProperty({ enum: ["verified", "pending", "rejected"] })
  verificationStatus!: string;
  @ApiProperty({ format: "date-time" }) purchasedAt!: string;
  @ApiProperty({ type: ReceiptTransitionDto, nullable: true })
  transition!: ReceiptTransitionDto | null;
  @ApiPropertyOptional() customerId?: string;
  @ApiPropertyOptional({ type: String, nullable: true }) staffId?:
    string | null;
}
export class ReceiptPageDto {
  @ApiProperty({ type: [ReceiptDto] }) items!: ReceiptDto[];
  @ApiProperty() page!: number;
  @ApiProperty() limit!: number;
  @ApiProperty() hasMore!: boolean;
}
export class TokenResolvedDto {
  @ApiProperty({ type: String, nullable: true }) nickname!: string | null;
  @ApiProperty({ format: "date-time" }) expiresAt!: string;
}
