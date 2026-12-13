import { analyzePurchases } from "../purchases/behavior";
import type { Purchase } from "../purchases/purchase";
import {
  experienceKeyOf,
  experiencesFrom,
  experienceStates,
  feedbackPolicy,
  ratingTone,
  reviewKey,
} from "./domain";
import type { Experience, FeedbackHistory, ValidFeedback } from "./domain";
import { feedbackOrder, ratingSummary } from "./taste";

function fraction(numerator: number, denominator: number) {
  return denominator ? numerator / denominator : null;
}

function satisfaction(valid: readonly ValidFeedback[]) {
  const summary = ratingSummary(valid);
  return {
    ...summary,
    positiveRate: fraction(summary.positive, summary.count),
    neutralRate: fraction(summary.neutral, summary.count),
    negativeRate: fraction(summary.negative, summary.count),
    uniqueCustomers: new Set(valid.map(({ review }) => review.customerId)).size,
    improvements: summary.reasons.filter(
      ({ sentiment }) => sentiment === "improvement",
    ),
  };
}

function response(
  experiences: readonly Experience[],
  valid: readonly ValidFeedback[],
  now: string,
  windowMs: number,
) {
  const mature = experiences.filter(
    ({ purchase }) =>
      Date.parse(purchase.purchasedAt) + windowMs <= Date.parse(now),
  );
  const submitted = new Map(
    valid.map(({ review }) => [
      review.customerId + "/" + reviewKey(review),
      review.createdAt,
    ]),
  );
  const count = mature.filter((row) => {
    const at = submitted.get(
      row.purchase.customerId + "/" + experienceKeyOf(row),
    );
    return (
      at && Date.parse(at) <= Date.parse(row.purchase.purchasedAt) + windowMs
    );
  }).length;
  return {
    count,
    opportunities: mature.length,
    rate: fraction(count, mature.length),
  };
}

export function feedbackAnalytics(
  purchases: readonly Purchase[],
  histories: Readonly<Record<string, FeedbackHistory>>,
  now: string,
  config = feedbackPolicy,
  includes: (purchase: Purchase) => boolean = () => true,
) {
  const lifetime: Experience[] = [];
  const records = new Map<string, Purchase[]>();
  const valid: ValidFeedback[] = [];
  for (const row of purchases) {
    const bucket = records.get(row.customerId);
    if (bucket) bucket.push(row);
    else records.set(row.customerId, [row]);
  }
  for (const [id, entries] of records) {
    const rows = experiencesFrom(analyzePurchases(entries, id, now));
    lifetime.push(...rows);
    const history = histories[id];
    if (history)
      valid.push(
        ...experienceStates(rows, history, id, now).valid.filter(
          ({ experience }) => includes(experience.purchase),
        ),
      );
  }
  const experiences = lifetime.filter(({ purchase }) => includes(purchase));
  const cohorts = new Map<string, ValidFeedback>();
  for (const row of [...valid].sort(feedbackOrder)) {
    const key = row.review.customerId + "/" + row.review.productId;
    if (!cohorts.has(key)) cohorts.set(key, row);
  }
  const repeat = [...cohorts.values()].flatMap(({ review }) => {
    const start = Date.parse(review.updatedAt);
    if (start + config.repeatWindow > Date.parse(now)) return [];
    const subsequent = lifetime
      .filter(
        ({ purchase, item }) =>
          purchase.customerId === review.customerId &&
          item.productId === review.productId &&
          purchase.purchaseId !== review.purchaseId &&
          Date.parse(purchase.purchasedAt) > start &&
          Date.parse(purchase.purchasedAt) <= start + config.repeatWindow,
      )
      .sort((a, b) =>
        a.purchase.purchasedAt.localeCompare(b.purchase.purchasedAt),
      )[0];
    return [
      {
        productId: review.productId,
        tone: ratingTone(review.rating),
        repeated: Boolean(subsequent),
        elapsedMs: subsequent
          ? Date.parse(subsequent.purchase.purchasedAt) - start
          : null,
      },
    ];
  });
  return {
    localDemo: true,
    ...satisfaction(valid),
    response: response(experiences, valid, now, config.responseWindow),
    firstResponse: response(
      experiences.filter((row) => row.first),
      valid,
      now,
      config.responseWindow,
    ),
    products: [...new Set(experiences.map(({ item }) => item.productId))]
      .sort()
      .map((productId) => ({
        productId,
        ...satisfaction(
          valid.filter(({ review }) => review.productId === productId),
        ),
        response: response(
          experiences.filter(({ item }) => item.productId === productId),
          valid.filter(({ review }) => review.productId === productId),
          now,
          config.responseWindow,
        ),
      })),
    branches: [...new Set(experiences.map(({ purchase }) => purchase.branchId))]
      .sort()
      .map((branchId) => ({
        branchId,
        ...satisfaction(
          valid.filter(
            ({ experience }) => experience.purchase.branchId === branchId,
          ),
        ),
      })),
    repeat,
  };
}
