import type { CustomerProfile } from "../customer/customer.js";
import type { PurchaseBehavior } from "../purchases/behavior.js";
import {
  experiencesFrom,
  experienceStates,
  feedbackPolicy,
  ratingTone,
} from "./domain.js";
import type {
  Experience,
  FeedbackHistory,
  FeedbackReason,
  Rating,
  ValidFeedback,
} from "./domain.js";

export function feedbackOrder(a: ValidFeedback, b: ValidFeedback) {
  return (
    b.review.updatedAt.localeCompare(a.review.updatedAt) ||
    b.review.createdAt.localeCompare(a.review.createdAt) ||
    a.review.feedbackId.localeCompare(b.review.feedbackId, "en")
  );
}

export function reasonCounts(feedback: readonly ValidFeedback[]) {
  const counts = new Map<string, FeedbackReason & { count: number }>();
  for (const { review } of feedback) {
    for (const reason of review.reasons) {
      const key = reason.sentiment + "/" + reason.code;
      counts.set(key, { ...reason, count: (counts.get(key)?.count ?? 0) + 1 });
    }
  }
  return [...counts.values()].sort(
    (a, b) =>
      b.count - a.count ||
      a.code.localeCompare(b.code, "en") ||
      a.sentiment.localeCompare(b.sentiment, "en"),
  );
}

export function ratingSummary(feedback: readonly ValidFeedback[]) {
  const distribution: Record<Rating, number> = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
  let sum = 0;
  for (const {
    review: { rating },
  } of feedback) {
    distribution[rating] += 1;
    sum += rating;
  }
  return {
    average: feedback.length ? sum / feedback.length : null,
    count: feedback.length,
    distribution,
    positive: distribution[4] + distribution[5],
    neutral: distribution[3],
    negative: distribution[1] + distribution[2],
    reasons: reasonCounts(feedback),
  };
}

export type FeedbackEvidence = {
  customerId: string;
  byCookie: ReadonlyMap<
    string,
    { latest: ValidFeedback["review"]; count: number }
  >;
  highest: string | null;
};

export function avoidanceUntil(
  latest: { rating: Rating; updatedAt: string } | undefined,
  now: string,
  avoidanceWindow = feedbackPolicy.avoidanceWindow,
) {
  if (
    !latest ||
    ratingTone(latest.rating) !== "negative" ||
    latest.updatedAt > now
  )
    return null;
  const end = Date.parse(latest.updatedAt) + avoidanceWindow;
  return Date.parse(now) < end ? new Date(end).toISOString() : null;
}

export function analyzeTaste(
  profile: CustomerProfile,
  behavior: PurchaseBehavior,
  history: FeedbackHistory,
  now: string,
) {
  const experiences = experiencesFrom(behavior);
  const states = experienceStates(experiences, history, profile.id, now);
  const feedback = [...states.valid].sort(feedbackOrder);
  const rows = new Map<string, [Experience, ...Experience[]]>();
  const reviews = new Map<string, ValidFeedback[]>();
  for (const experience of experiences) {
    const id = experience.item.productId;
    const bucket = rows.get(id);
    if (bucket) bucket.push(experience);
    else rows.set(id, [experience]);
  }
  for (const row of feedback) {
    const bucket = reviews.get(row.review.productId) ?? [];
    bucket.push(row);
    reviews.set(row.review.productId, bucket);
  }
  const products = [...rows].map(([id, entries]) => {
    const valid = reviews.get(id) ?? [];
    const ratings = ratingSummary(valid);
    const latest = valid[0]?.review ?? null;
    const first = entries[0];
    const last = entries.at(-1) ?? first;
    const evidence: "established" | "developing" | "emerging" | "none" =
      ratings.count >= feedbackPolicy.establishedRatings
        ? "established"
        : ratings.count === 2
          ? "developing"
          : ratings.count === 1
            ? "emerging"
            : "none";
    return {
      id,
      item: last.item,
      first,
      last,
      purchases: entries.length,
      ratings,
      latest,
      evidence,
      avoidedUntil: avoidanceUntil(latest ?? undefined, now),
    };
  });
  const highest =
    products
      .filter((row) => row.latest)
      .sort(
        (a, b) =>
          (b.ratings.average ?? 0) - (a.ratings.average ?? 0) ||
          b.ratings.count - a.ratings.count ||
          (b.latest?.updatedAt ?? "").localeCompare(
            a.latest?.updatedAt ?? "",
          ) ||
          a.id.localeCompare(b.id, "en"),
      )[0] ?? null;
  const byCookie = new Map<
    string,
    { latest: ValidFeedback["review"]; count: number }
  >();
  for (const row of products) {
    if (row.latest)
      byCookie.set(row.id, { latest: row.latest, count: row.ratings.count });
  }
  const evidence: FeedbackEvidence = {
    customerId: profile.id,
    byCookie,
    highest: highest?.id ?? null,
  };
  return {
    ...states,
    valid: feedback,
    products,
    highest,
    experiences,
    evidence,
    cookiePurchaseCount: behavior.cookiePurchaseCount,
    mostPurchased: behavior.favoriteCookie?.item ?? null,
    explicitFavorite: profile.declared.favoriteCookie,
    favoriteSelection: profile.declared.favoriteCookieSelection,
    ratingSummary: ratingSummary(feedback),
    ratedProducts: byCookie.size,
  };
}
