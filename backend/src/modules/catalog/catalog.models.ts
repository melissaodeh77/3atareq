import { Schema, Types } from "mongoose";

export const categories = ["drink", "cookie", "other"] as const;
export type Category = (typeof categories)[number];
export const slugPattern = /^[a-z][a-z0-9-]{1,79}$/;
export const maxUnitPrice = 1000000;

type Named = {
  _id: Types.ObjectId;
  slug: string;
  nameAr: string;
  nameEn: string;
  active: boolean;
  createdAt: Date;
  updatedAt: Date;
};

export type Product = Named & {
  category: Category;
  priceMinorUnits: number;
  currency: "ILS";
  designation: "illustrative" | "approved";
  imagePath: string | null;
};

export type Branch = Named & {
  coordinateStatus: "unverified" | "verified";
  coordinateSource: string | null;
  coordinates?: { latitude: number; longitude: number };
};

const fields = {
  slug: { type: String, required: true, match: slugPattern, immutable: true },
  nameAr: { type: String, trim: true, required: true, maxlength: 90 },
  nameEn: { type: String, trim: true, required: true, maxlength: 90 },
  active: { type: Boolean, required: true, default: true },
} as const;

const product = new Schema<Product>(
  {
    ...fields,
    category: {
      type: String,
      required: true,
      enum: categories,
      immutable: true,
    },
    priceMinorUnits: {
      type: Number,
      required: true,
      min: 1,
      max: maxUnitPrice,
      validate: Number.isSafeInteger,
    },
    currency: { type: String, enum: ["ILS"], default: "ILS" },
    designation: {
      type: String,
      enum: ["illustrative", "approved"],
      default: "illustrative",
    },
    imagePath: { type: String, maxlength: 180, default: null },
  },
  { collection: "products", timestamps: true, strict: "throw" },
);
product.index({ slug: 1 }, { unique: true, name: "product_slug" });
product.index(
  { active: 1, category: 1, slug: 1 },
  { name: "product_active_category" },
);

const coordinates = new Schema<NonNullable<Branch["coordinates"]>>(
  {
    latitude: { type: Number, min: -90, max: 90, required: true },
    longitude: { type: Number, min: -180, max: 180, required: true },
  },
  { _id: false, strict: "throw" },
);
const branch = new Schema<Branch>(
  {
    ...fields,
    coordinateStatus: {
      type: String,
      enum: ["unverified", "verified"],
      default: "unverified",
    },
    coordinateSource: { type: String, maxlength: 120, default: null },
    coordinates: { type: coordinates, default: undefined },
  },
  { collection: "branches", timestamps: true, strict: "throw" },
);
branch.index({ slug: 1 }, { unique: true, name: "branch_slug" });
branch.index({ active: 1, slug: 1 }, { name: "branch_active" });

export const catalogModels = [
  { name: "Product", schema: product },
  { name: "Branch", schema: branch },
];

export function productResponse(row: Product) {
  return {
    id: row.slug,
    name: { ar: row.nameAr, en: row.nameEn },
    category: row.category,
    priceMinorUnits: row.priceMinorUnits,
    currency: row.currency,
    active: row.active,
    designation: row.designation,
    imagePath: row.imagePath,
  };
}

export function branchResponse(row: Branch) {
  return {
    id: row.slug,
    name: { ar: row.nameAr, en: row.nameEn },
    active: row.active,
    coordinateStatus: row.coordinateStatus,
    coordinates:
      row.coordinateStatus === "verified" ? (row.coordinates ?? null) : null,
  };
}
