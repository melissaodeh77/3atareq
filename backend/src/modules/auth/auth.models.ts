import { Schema, Types } from "mongoose";
import { roles, type Role } from "../../common/http.js";

export type User = {
  _id: Types.ObjectId;
  email: string;
  passwordHash: string;
  role: Role;
  status: "active" | "disabled";
  emailVerifiedAt: Date | null;
  lastLoginAt: Date | null;
  staff?: { displayName: string; branches: string[]; canAdjust: boolean };
  createdAt: Date;
  updatedAt: Date;
};
const staff = new Schema<NonNullable<User["staff"]>>(
  {
    displayName: { type: String, required: true, maxlength: 80 },
    branches: { type: [String], required: true },
    canAdjust: { type: Boolean, required: true, default: false },
  },
  { _id: false, strict: "throw" },
);
export const userSchema = new Schema<User>(
  {
    email: {
      type: String,
      required: true,
      trim: true,
      lowercase: true,
      maxlength: 254,
    },
    passwordHash: { type: String, required: true, select: false },
    role: { type: String, required: true, enum: roles, immutable: true },
    status: { type: String, enum: ["active", "disabled"], default: "active" },
    emailVerifiedAt: { type: Date, default: null },
    lastLoginAt: { type: Date, default: null },
    staff: { type: staff, default: undefined },
  },
  { collection: "users", timestamps: true, strict: "throw" },
);
userSchema.index({ email: 1 }, { unique: true, name: "user_email" });
userSchema.index({ role: 1, status: 1, _id: 1 }, { name: "user_role_status" });

export type Profile = {
  _id: Types.ObjectId;
  userId: Types.ObjectId;
  nickname: string | null;
  favoriteDrink: string | null;
  favoriteCookie: string | null;
  favoriteSource: "onboarding" | "explicit" | null;
  cookieExperience: string | null;
  language: "ar" | "en";
  recommendations: boolean;
  promotions: boolean;
  locationReminders: boolean;
  locationEnabled?: boolean;
  entrySource: "cup-qr" | null;
  completedAt: Date | null;
  preferencesUpdatedAt: Date;
  revision: number;
  createdAt: Date;
  updatedAt: Date;
};
export const profileSchema = new Schema<Profile>(
  {
    userId: { type: Schema.Types.ObjectId, required: true, immutable: true },
    nickname: { type: String, maxlength: 32, default: null },
    favoriteDrink: { type: String, default: null, maxlength: 80 },
    favoriteCookie: { type: String, default: null, maxlength: 80 },
    favoriteSource: {
      type: String,
      enum: ["onboarding", "explicit", null],
      default: null,
    },
    cookieExperience: { type: String, default: null, maxlength: 32 },
    language: { type: String, enum: ["ar", "en"], default: "ar" },
    recommendations: { type: Boolean, default: false },
    promotions: { type: Boolean, default: false },
    locationReminders: { type: Boolean, default: false },
    locationEnabled: { type: Boolean, default: false },
    entrySource: { type: String, enum: ["cup-qr", null], default: null },
    completedAt: { type: Date, default: null },
    preferencesUpdatedAt: { type: Date, required: true, default: Date.now },
    revision: { type: Number, required: true, default: 0 },
  },
  { collection: "customer_profiles", timestamps: true, strict: "throw" },
);
profileSchema.index({ userId: 1 }, { unique: true, name: "profile_user" });

export type RefreshSession = {
  _id: Types.ObjectId;
  userId: Types.ObjectId;
  family: string;
  digest: string;
  expiresAt: Date;
  purgeAt: Date;
  rotatedAt: Date | null;
  revokedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
};
export const refreshSchema = new Schema<RefreshSession>(
  {
    userId: { type: Schema.Types.ObjectId, required: true, immutable: true },
    family: { type: String, required: true, immutable: true },
    digest: { type: String, required: true, immutable: true, select: false },
    expiresAt: { type: Date, required: true, immutable: true },
    purgeAt: { type: Date, required: true, immutable: true },
    rotatedAt: { type: Date, default: null },
    revokedAt: { type: Date, default: null },
  },
  { collection: "refresh_sessions", timestamps: true, strict: "throw" },
);
refreshSchema.index({ digest: 1 }, { unique: true, name: "refresh_digest" });
refreshSchema.index(
  { family: 1, revokedAt: 1, rotatedAt: 1 },
  {
    unique: true,
    name: "refresh_one_current",
    partialFilterExpression: { revokedAt: null, rotatedAt: null },
  },
);
refreshSchema.index({ userId: 1, revokedAt: 1 }, { name: "refresh_user" });
refreshSchema.index(
  { purgeAt: 1 },
  { expireAfterSeconds: 0, name: "refresh_cleanup" },
);

export const authModels = [
  { name: "User", schema: userSchema },
  { name: "Profile", schema: profileSchema },
  { name: "RefreshSession", schema: refreshSchema },
];
