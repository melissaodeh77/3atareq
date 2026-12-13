import { Schema, Types } from "mongoose";
import {
  categories,
  slugPattern,
  type Category,
} from "../catalog/catalog.models.js";

export const statuses = ["completed", "cancelled", "refunded"] as const;
export type PurchaseStatus = (typeof statuses)[number];
export const transitionReasons = [
  "customer-request",
  "cashier-error",
  "duplicate",
  "other",
] as const;
export const maxMoney = 999999999;
export const maxLines = 30;
export const maxQuantity = 999;
export type ReceiptItem = {
  productId: string;
  nameAr: string;
  nameEn: string;
  category: Category;
  quantity: number;
  unitPriceMinorUnits: number;
  lineTotalMinorUnits: number;
};

type Transition = {
  from: "completed";
  to: "cancelled" | "refunded";
  reason: (typeof transitionReasons)[number];
  note?: string;
  actorId: Types.ObjectId;
  requestId: string;
  at: Date;
};

export type Receipt = {
  _id: Types.ObjectId;
  reference: string;
  customerId: Types.ObjectId;
  branchId: string;
  branchNameAr: string;
  branchNameEn: string;
  staffId?: Types.ObjectId;
  tokenId?: Types.ObjectId;
  idempotencyKey?: string;
  fingerprint?: string;
  items: ReceiptItem[];
  subtotalMinorUnits: number;
  discountMinorUnits: number;
  totalMinorUnits: number;
  currency: "ILS";
  status: PurchaseStatus;
  verificationStatus: "verified" | "pending" | "rejected";
  source: "staff-recorded" | "synthetic";
  dataset?: string;
  transition?: Transition;
  purchasedAt: Date;
  createdAt: Date;
  updatedAt: Date;
};

const money = {
  type: Number,
  required: true,
  min: 0,
  max: maxMoney,
  validate: Number.isSafeInteger,
} as const;
const item = new Schema<ReceiptItem>(
  {
    productId: { type: String, required: true, match: slugPattern },
    nameAr: { type: String, required: true, maxlength: 90 },
    nameEn: { type: String, required: true, maxlength: 90 },
    category: { type: String, required: true, enum: categories },
    quantity: {
      type: Number,
      required: true,
      min: 1,
      max: maxQuantity,
      validate: Number.isSafeInteger,
    },
    unitPriceMinorUnits: money,
    lineTotalMinorUnits: money,
  },
  { _id: false, strict: "throw" },
);
const transition = new Schema<Transition>(
  {
    from: { type: String, enum: ["completed"], required: true },
    to: { type: String, enum: ["cancelled", "refunded"], required: true },
    reason: { type: String, enum: transitionReasons, required: true },
    note: { type: String, maxlength: 240 },
    actorId: { type: Schema.Types.ObjectId, required: true },
    requestId: { type: String, required: true, maxlength: 80 },
    at: { type: Date, required: true },
  },
  { _id: false, strict: "throw" },
);
const receipt = new Schema<Receipt>(
  {
    reference: {
      type: String,
      required: true,
      maxlength: 100,
      immutable: true,
    },
    customerId: {
      type: Schema.Types.ObjectId,
      required: true,
      immutable: true,
    },
    branchId: {
      type: String,
      required: true,
      match: slugPattern,
      immutable: true,
    },
    branchNameAr: {
      type: String,
      required: true,
      maxlength: 90,
      immutable: true,
    },
    branchNameEn: {
      type: String,
      required: true,
      maxlength: 90,
      immutable: true,
    },
    staffId: { type: Schema.Types.ObjectId, immutable: true },
    tokenId: { type: Schema.Types.ObjectId, immutable: true, select: false },
    idempotencyKey: {
      type: String,
      maxlength: 120,
      immutable: true,
      select: false,
    },
    fingerprint: {
      type: String,
      maxlength: 64,
      immutable: true,
      select: false,
    },
    items: {
      type: [item],
      required: true,
      immutable: true,
      validate: (rows: ReceiptItem[]) =>
        rows.length > 0 &&
        rows.length <= maxLines &&
        new Set(rows.map(({ productId }) => productId)).size === rows.length &&
        rows.every(
          (row) =>
            row.quantity * row.unitPriceMinorUnits === row.lineTotalMinorUnits,
        ),
    },
    subtotalMinorUnits: { ...money, immutable: true },
    discountMinorUnits: { ...money, immutable: true },
    totalMinorUnits: { ...money, immutable: true },
    currency: { type: String, enum: ["ILS"], default: "ILS" },
    status: { type: String, required: true, enum: statuses },
    verificationStatus: {
      type: String,
      required: true,
      enum: ["verified", "pending", "rejected"],
      immutable: true,
    },
    source: {
      type: String,
      required: true,
      enum: ["staff-recorded", "synthetic"],
      immutable: true,
    },
    dataset: { type: String, maxlength: 60, immutable: true },
    transition: { type: transition, default: undefined },
    purchasedAt: { type: Date, required: true, immutable: true },
  },
  { collection: "purchases", timestamps: true, strict: "throw" },
);
receipt.pre("validate", function () {
  const subtotal = this.items.reduce(
    (sum, row) => sum + row.lineTotalMinorUnits,
    0,
  );
  if (
    subtotal !== this.subtotalMinorUnits ||
    subtotal - this.discountMinorUnits !== this.totalMinorUnits
  )
    this.invalidate("totalMinorUnits", "Inconsistent receipt totals");
});
receipt.index({ reference: 1 }, { name: "purchase_ref", unique: true });
receipt.index(
  { tokenId: 1 },
  {
    name: "one_purchase_per_token",
    unique: true,
    partialFilterExpression: { tokenId: { $type: "objectId" } },
  },
);
receipt.index(
  { staffId: 1, idempotencyKey: 1 },
  {
    name: "purchase_idempotency",
    unique: true,
    partialFilterExpression: { idempotencyKey: { $type: "string" } },
  },
);
receipt.index(
  { customerId: 1, purchasedAt: -1, _id: -1 },
  { name: "purchase_customer_time" },
);
receipt.index(
  { branchId: 1, purchasedAt: -1, _id: -1 },
  { name: "purchase_branch_time" },
);
receipt.index({ purchasedAt: -1, _id: -1 }, { name: "purchase_time" });
receipt.index(
  { customerId: 1, status: 1, verificationStatus: 1, purchasedAt: 1, _id: 1 },
  { name: "purchase_customer_eligibility" },
);
receipt.index({ dataset: 1 }, { name: "purchase_dataset", sparse: true });

export type PurchaseToken = {
  _id: Types.ObjectId;
  customerId: Types.ObjectId;
  digest: string;
  fallbackDigest: string;
  status: "issued" | "consumed" | "revoked";
  issuedAt: Date;
  expiresAt: Date;
  purgeAt: Date;
  purchaseId?: Types.ObjectId;
  consumedAt?: Date;
};
const token = new Schema<PurchaseToken>(
  {
    customerId: {
      type: Schema.Types.ObjectId,
      required: true,
      immutable: true,
    },
    digest: { type: String, required: true, select: false, immutable: true },
    fallbackDigest: {
      type: String,
      required: true,
      select: false,
      immutable: true,
    },
    status: {
      type: String,
      required: true,
      enum: ["issued", "consumed", "revoked"],
    },
    issuedAt: { type: Date, required: true, immutable: true },
    expiresAt: { type: Date, required: true, immutable: true },
    purgeAt: { type: Date, required: true, immutable: true },
    purchaseId: Schema.Types.ObjectId,
    consumedAt: Date,
  },
  { collection: "purchase_tokens", strict: "throw" },
);
token.index({ digest: 1 }, { unique: true, name: "purchase_token_digest" });
token.index(
  { fallbackDigest: 1 },
  { unique: true, name: "purchase_token_fallback" },
);
token.index(
  { customerId: 1, status: 1 },
  { name: "purchase_token_customer_status" },
);
token.index(
  { customerId: 1 },
  {
    unique: true,
    partialFilterExpression: { status: "issued" },
    name: "purchase_token_one_issued",
  },
);
token.index(
  { purgeAt: 1 },
  { expireAfterSeconds: 0, name: "purchase_token_cleanup" },
);

export const purchaseModels = [
  { name: "Purchase", schema: receipt },
  { name: "PurchaseToken", schema: token },
];

export function receiptResponse(row: Receipt, internal = false) {
  const changes = row.transition;
  return {
    id: String(row._id),
    reference: row.reference,
    branch: {
      id: row.branchId,
      name: { ar: row.branchNameAr, en: row.branchNameEn },
    },
    items: row.items.map(
      ({
        productId,
        nameAr,
        nameEn,
        category,
        quantity,
        unitPriceMinorUnits,
        lineTotalMinorUnits,
      }) => ({
        productId,
        name: { ar: nameAr, en: nameEn },
        category,
        quantity,
        unitPriceMinorUnits,
        lineTotalMinorUnits,
      }),
    ),
    subtotalMinorUnits: row.subtotalMinorUnits,
    discountMinorUnits: row.discountMinorUnits,
    totalMinorUnits: row.totalMinorUnits,
    currency: row.currency,
    source: row.source,
    status: row.status,
    verificationStatus: row.verificationStatus,
    purchasedAt: row.purchasedAt.toISOString(),
    ...(internal
      ? {
          customerId: String(row.customerId),
          staffId: row.staffId ? String(row.staffId) : null,
        }
      : {}),
    transition: changes
      ? {
          from: changes.from,
          to: changes.to,
          reason: changes.reason,
          at: changes.at.toISOString(),
          ...(internal
            ? {
                note: changes.note,
                actorId: String(changes.actorId),
                requestId: changes.requestId,
              }
            : {}),
        }
      : null,
  };
}

export const eligibleFilter = {
  status: "completed",
  verificationStatus: "verified",
} as const;
