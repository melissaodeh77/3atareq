import { Schema, type Types } from "mongoose";
import type { Certificate } from "@atareeq/shared-domain/certificates/rules";
import {
  ratings,
  reasonCodes,
  sentiments,
  type CookieFeedback,
  type PromptState,
} from "@atareeq/shared-domain/feedback/domain";
import {
  eventTypes,
  reasons,
  segments,
  sources,
  surfaces,
  types,
  type Offer,
  type RecEvent,
  type Recommendation,
} from "@atareeq/shared-domain/recommendations/engine";

type StoredTimes<T, K extends keyof T> = Omit<T, K> & Record<K, Date>;
type Owned = { customerId: Types.ObjectId };

export type StoredRecommendation = Owned &
  Omit<
    StoredTimes<Recommendation, "generatedAt" | "expiresAt">,
    "supersededAt"
  > & {
    _id: Types.ObjectId;
    supersededAt: Date | null;
    primary: boolean;
    attributionWindow: number;
    evidence: {
      eligibleReceipts: number;
      drinkReceipts: number;
      cookieReceipts: number;
      validRatings: number;
    };
  };
const evidence = new Schema<StoredRecommendation["evidence"]>(
  {
    eligibleReceipts: { type: Number, required: true, min: 0 },
    drinkReceipts: { type: Number, required: true, min: 0 },
    cookieReceipts: { type: Number, required: true, min: 0 },
    validRatings: { type: Number, required: true, min: 0 },
  },
  { _id: false, strict: "throw" },
);

const owner = {
  type: Schema.Types.ObjectId,
  required: true,
  immutable: true,
} as const;
const name = {
  type: String,
  maxlength: 140,
  required: true,
  immutable: true,
} as const;
const time = { type: Date, required: true, immutable: true } as const;
const recommendationSchema = new Schema<StoredRecommendation>(
  {
    customerId: owner,
    id: name,
    type: { type: String, required: true, enum: types },
    cookie: name,
    drink: { type: String, maxlength: 80, default: null },
    source: { type: String, required: true, enum: sources },
    priority: { type: Number, required: true },
    score: { type: Number, required: true },
    reasons: { type: [String], enum: reasons, required: true },
    segment: { type: String, enum: segments, required: true },
    version: { type: Number, required: true, min: 1, immutable: true },
    generatedAt: time,
    expiresAt: time,
    supersededAt: { type: Date, default: null },
    primary: { type: Boolean, required: true },
    attributionWindow: {
      type: Number,
      required: true,
      min: 1,
      immutable: true,
    },
    evidence: { type: evidence, required: true, immutable: true },
  },
  { collection: "recommendations", timestamps: true, strict: "throw" },
);
recommendationSchema.index(
  { id: 1 },
  { name: "recommendation_public", unique: true },
);
recommendationSchema.index(
  { customerId: 1, generatedAt: 1 },
  { name: "recommendation_customer_time" },
);
recommendationSchema.index(
  { customerId: 1 },
  {
    name: "one_primary_recommendation",
    unique: true,
    partialFilterExpression: { primary: true },
  },
);

export type StoredEvent = Owned & StoredTimes<RecEvent, "at"> & { key: string };
const eventSchema = new Schema<StoredEvent>(
  {
    customerId: owner,
    id: name,
    recommendationId: name,
    type: { type: String, enum: eventTypes, required: true, immutable: true },
    surface: { type: String, enum: surfaces, required: true, immutable: true },
    key: name,
    at: time,
  },
  { collection: "recommendation_events", strict: "throw" },
);
eventSchema.index(
  { customerId: 1, key: 1 },
  { unique: true, name: "event_request_key" },
);
eventSchema.index({ id: 1 }, { unique: true, name: "event_public" });
eventSchema.index({ customerId: 1, at: 1 }, { name: "event_customer_time" });
eventSchema.index(
  { recommendationId: 1, at: 1 },
  { name: "event_recommendation_time" },
);

export type StoredOffer = Owned &
  StoredTimes<Offer, "issuedAt" | "expiresAt"> & {
    campaign: "first-cookie-demo";
    version: number;
  };
const offerSchema = new Schema<StoredOffer>(
  {
    customerId: owner,
    id: name,
    recommendationId: name,
    cookie: name,
    drink: name,
    percent: { type: Number, required: true, min: 1, max: 50, immutable: true },
    campaign: {
      type: String,
      required: true,
      enum: ["first-cookie-demo"],
      immutable: true,
    },
    version: { type: Number, required: true, min: 1, immutable: true },
    issuedAt: time,
    expiresAt: time,
  },
  { collection: "offers", strict: "throw" },
);
offerSchema.index(
  { customerId: 1, campaign: 1 },
  { unique: true, name: "offer_per_campaign" },
);
offerSchema.index({ id: 1 }, { name: "offer_public", unique: true });

export type Attribution = Owned & {
  purchaseId: Types.ObjectId;
  recommendationId: string;
  eventId: string;
  kind: "click-through" | "view-through";
  fullPairing: boolean;
  firstCookie: boolean;
  repeatCookie: boolean;
  offerMatch: boolean;
};
const attributionSchema = new Schema<Attribution>(
  {
    customerId: owner,
    purchaseId: owner,
    recommendationId: { type: String, required: true, maxlength: 140 },
    eventId: { type: String, required: true, maxlength: 140 },
    kind: {
      type: String,
      enum: ["click-through", "view-through"],
      required: true,
    },
    fullPairing: { type: Boolean, required: true },
    firstCookie: { type: Boolean, required: true },
    repeatCookie: { type: Boolean, required: true },
    offerMatch: { type: Boolean, required: true },
  },
  { collection: "purchase_attributions", timestamps: true, strict: "throw" },
);
attributionSchema.index(
  { purchaseId: 1 },
  { unique: true, name: "one_attribution_per_purchase" },
);
attributionSchema.index({ customerId: 1 }, { name: "attribution_customer" });

export type StoredFeedback = Owned &
  Omit<
    CookieFeedback,
    | "feedbackId"
    | "schemaVersion"
    | "customerId"
    | "purchaseId"
    | "createdAt"
    | "updatedAt"
  > & {
    _id: Types.ObjectId;
    purchaseId: Types.ObjectId;
    createdAt: Date;
    updatedAt: Date;
  };
const feedbackReasonSchema = new Schema<StoredFeedback["reasons"][number]>(
  {
    code: { type: String, enum: reasonCodes, required: true },
    sentiment: { type: String, enum: sentiments, required: true },
  },
  { _id: false, strict: "throw" },
);
const feedbackSchema = new Schema<StoredFeedback>(
  {
    customerId: owner,
    purchaseId: owner,
    productId: name,
    rating: { type: Number, enum: ratings, required: true },
    reasons: {
      type: [feedbackReasonSchema],
      required: true,
      validate: (value: StoredFeedback["reasons"]) =>
        value.length <= 14 &&
        new Set(value.map(({ sentiment, code }) => sentiment + code)).size ===
          value.length,
    },
    comment: { type: String, maxlength: 500, default: "" },
  },
  { collection: "feedback", timestamps: true, strict: "throw" },
);
feedbackSchema.index(
  { customerId: 1, purchaseId: 1, productId: 1 },
  { name: "feedback_once_per_cookie", unique: true },
);
feedbackSchema.index(
  { customerId: 1, updatedAt: -1 },
  { name: "feedback_customer_time" },
);

export type StoredPrompt = Owned &
  Omit<PromptState, "purchaseId" | "at"> & {
    purchaseId: Types.ObjectId;
    at: Date;
  };
const promptSchema = new Schema<StoredPrompt>(
  {
    customerId: owner,
    purchaseId: owner,
    productId: name,
    action: {
      type: String,
      enum: ["later", "skipped", "removed"],
      required: true,
    },
    at: { type: Date, required: true },
  },
  { collection: "feedback_prompt_states", strict: "throw" },
);
promptSchema.index(
  { customerId: 1, purchaseId: 1, productId: 1 },
  { unique: true, name: "feedback_prompt_experience" },
);

export type StoredCertificate = Owned &
  Omit<
    Certificate,
    | "customerId"
    | "milestoneReachedAt"
    | "issuedAt"
    | "createdAt"
    | "updatedAt"
    | "revokedAt"
    | "presentedAt"
  > & {
    milestoneReachedAt: Date;
    issuedAt: Date;
    createdAt: Date;
    updatedAt: Date;
    revokedAt: Date | null;
    presentedAt: Date | null;
  };
const certificateSchema = new Schema<StoredCertificate>(
  {
    certificateId: name,
    customerId: owner,
    certificateType: {
      type: String,
      enum: ["journey"],
      required: true,
      immutable: true,
    },
    milestoneThreshold: {
      type: Number,
      enum: [15],
      required: true,
      immutable: true,
    },
    eligiblePurchaseCountAtIssuance: {
      type: Number,
      min: 15,
      required: true,
      immutable: true,
    },
    milestoneReachedAt: { type: Date, required: true },
    issuedAt: time,
    customerDisplayNameSnapshot: {
      type: String,
      maxlength: 32,
      default: null,
      immutable: true,
    },
    certificateTemplateVersion: {
      type: Number,
      enum: [1],
      required: true,
      immutable: true,
    },
    status: { type: String, enum: ["issued", "revoked"], required: true },
    revokedAt: { type: Date, default: null },
    revocationReason: {
      type: String,
      enum: ["eligibility-lost", null],
      default: null,
    },
    presentedAt: { type: Date, default: null },
  },
  { collection: "certificates", timestamps: true, strict: "throw" },
);
certificateSchema.index(
  { certificateId: 1 },
  { unique: true, name: "certificate_public" },
);
certificateSchema.index(
  { customerId: 1, certificateType: 1, milestoneThreshold: 1 },
  { unique: true, name: "certificate_once_per_milestone" },
);
certificateSchema.index(
  { status: 1, issuedAt: -1 },
  { name: "certificate_status_issued" },
);

export const engagementModels = [
  { name: "Recommendation", schema: recommendationSchema },
  { name: "RecommendationEvent", schema: eventSchema },
  { name: "Offer", schema: offerSchema },
  { name: "Attribution", schema: attributionSchema },
  { name: "Feedback", schema: feedbackSchema },
  { name: "Prompt", schema: promptSchema },
  { name: "Certificate", schema: certificateSchema },
];
