import type { PurchaseBehavior } from "../purchases/behavior.js";
import type { Purchase, PurchaseItem } from "../purchases/purchase.js";
import { isObject, oneOf } from "../purchases/purchase.js";

export const feedbackDay = 86_400_000;
export const feedbackPolicy = {
  promptDelay: 3_600_000,
  promptCooldown: feedbackDay,
  promptWindow: 7 * feedbackDay,
  commentLimit: 500,
  establishedRatings: 3,
  avoidanceWindow: 30 * feedbackDay,
  responseWindow: 7 * feedbackDay,
  repeatWindow: 30 * feedbackDay,
};
export const ratings = [1, 2, 3, 4, 5] as const;
export type Rating = (typeof ratings)[number];
export const reasonCodes = [
  "taste",
  "texture",
  "size",
  "sweetness",
  "coffee-pairing",
  "freshness",
  "other",
] as const;
export const sentiments = ["positive", "improvement"] as const;
export type FeedbackReason = {
  code: (typeof reasonCodes)[number];
  sentiment: (typeof sentiments)[number];
};
export type FeedbackInput = {
  rating: Rating;
  reasons: readonly FeedbackReason[];
  comment: string;
};
export type CookieFeedback = FeedbackInput & {
  schemaVersion: 1;
  feedbackId: string;
  customerId: string;
  purchaseId: string;
  productId: string;
  createdAt: string;
  updatedAt: string;
};
export type PromptState = {
  purchaseId: string;
  productId: string;
  action: "later" | "skipped" | "removed";
  at: string;
};
export type Experience = {
  purchase: Purchase;
  item: PurchaseItem;
  first: boolean;
};
export type FeedbackHistory = {
  feedback: readonly CookieFeedback[];
  prompts: readonly PromptState[];
};
export const emptyFeedback: FeedbackHistory = { feedback: [], prompts: [] };

export function parseInput(raw: unknown): FeedbackInput | null {
  if (!isObject(raw)) return null;
  const { rating, reasons, comment } = raw;
  if (
    !ratings.some((option) => option === rating) ||
    !Array.isArray(reasons) ||
    reasons.length > reasonCodes.length * sentiments.length ||
    typeof comment !== "string" ||
    comment.length > feedbackPolicy.commentLimit ||
    /\p{Cc}/u.test(comment.replace(/[\t\n\r]/g, ""))
  )
    return null;
  const normalized: FeedbackReason[] = [];
  const seen = new Set<string>();
  for (const reason of reasons) {
    if (
      !isObject(reason) ||
      !oneOf(reasonCodes, reason.code) ||
      !oneOf(sentiments, reason.sentiment)
    )
      return null;
    const key = reason.sentiment + "/" + reason.code;
    if (seen.has(key)) return null;
    seen.add(key);
    normalized.push({ code: reason.code, sentiment: reason.sentiment });
  }
  return {
    rating: rating as Rating,
    reasons: normalized,
    comment: comment.trim(),
  };
}

export function ratingTone(rating: Rating) {
  if (rating >= 4) return "positive";
  if (rating <= 2) return "negative";
  return "neutral";
}

export function experienceKey(purchaseId: string, productId: string) {
  return purchaseId + "/" + productId;
}

export function experiencesFrom(behavior: PurchaseBehavior) {
  return behavior.eligible.flatMap((purchase) => {
    const products = new Map<string, PurchaseItem>();
    for (const item of purchase.items) {
      if (item.category === "cookie" && !products.has(item.productId))
        products.set(item.productId, item);
    }
    return [...products.values()]
      .sort((a, b) => a.productId.localeCompare(b.productId, "en"))
      .map((item): Experience => ({
        purchase,
        item,
        first: purchase.purchaseId === behavior.firstCookiePurchase?.purchaseId,
      }));
  });
}

export function experienceKeyOf({ purchase, item }: Experience) {
  return experienceKey(purchase.purchaseId, item.productId);
}

export function reviewKey(
  review: Pick<CookieFeedback, "purchaseId" | "productId">,
) {
  return experienceKey(review.purchaseId, review.productId);
}

export function experienceStates(
  experiences: readonly Experience[],
  history: FeedbackHistory,
  customerId: string,
  now: string,
) {
  const byKey = new Map(experiences.map((row) => [experienceKeyOf(row), row]));
  const known = history.feedback.filter((row) => row.customerId === customerId);
  const valid = known.flatMap((review) => {
    const experience = byKey.get(reviewKey(review));
    return experience &&
      experience.purchase.customerId === customerId &&
      review.createdAt >= experience.purchase.purchasedAt &&
      review.updatedAt <= now
      ? [{ experience, review }]
      : [];
  });
  const validRows = new Set(valid.map(({ review }) => review));
  const rated = new Set(known.map(reviewKey));
  return {
    valid,
    invalidated: known.filter((row) => !validRows.has(row)),
    pending: experiences.filter(
      (row) =>
        row.purchase.customerId === customerId &&
        !rated.has(experienceKeyOf(row)),
    ),
  };
}
export type ValidFeedback = ReturnType<
  typeof experienceStates
>["valid"][number];

export function selectPrompt(
  pending: readonly Experience[],
  prompts: readonly PromptState[],
  now: string,
  config = feedbackPolicy,
) {
  const byKey = new Map(prompts.map((prompt) => [reviewKey(prompt), prompt]));
  const current = Date.parse(now);
  return (
    pending
      .filter((row) => {
        const age = current - Date.parse(row.purchase.purchasedAt);
        const prompt = byKey.get(experienceKeyOf(row));
        return (
          age >= config.promptDelay &&
          age < config.promptWindow &&
          (!prompt ||
            (prompt.action === "later" &&
              current - Date.parse(prompt.at) >= config.promptCooldown))
        );
      })
      .sort(
        (a, b) =>
          Number(b.first) - Number(a.first) ||
          b.purchase.purchasedAt.localeCompare(a.purchase.purchasedAt) ||
          experienceKeyOf(a).localeCompare(experienceKeyOf(b), "en"),
      )[0] ?? null
  );
}
