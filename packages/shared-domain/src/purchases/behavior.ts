import { businessTimePeriod, daysBetween } from "./businessTime.js";
import {
  chronological,
  decodePurchase,
  isEligible,
  uniquePurchases,
} from "./purchase.js";
import type { Purchase, PurchaseItem } from "./purchase.js";

export const journeyTarget = 15;
const drinkEvidence = 3;
const checkpoints = [5, 10, journeyTarget] as const;

type Tally = { count: number; recent: string };
type ProductTally = Tally & { item: PurchaseItem };
type Milestone = {
  key:
    | "started"
    | "firstPurchase"
    | "firstDrinkPurchase"
    | "drinkPattern"
    | "firstCookie"
    | "firstCookieWithDrink"
    | "repeatCookie"
    | "checkpoint5"
    | "checkpoint10"
    | "checkpoint15";
  date: string | null;
};
function increment<T extends string>(tally: Map<T, Tally>, key: T, at: string) {
  tally.set(key, { count: (tally.get(key)?.count ?? 0) + 1, recent: at });
}
function top<T extends string, Entry extends Tally>(tally: Map<T, Entry>) {
  return [...tally].sort(
    ([idA, a], [idB, b]) =>
      b.count - a.count ||
      b.recent.localeCompare(a.recent) ||
      idA.localeCompare(idB, "en"),
  )[0];
}
function recordProducts(
  tally: Map<string, ProductTally>,
  items: readonly PurchaseItem[],
  at: string,
) {
  for (const item of items) {
    tally.set(item.productId, {
      item,
      count: (tally.get(item.productId)?.count ?? 0) + item.quantity,
      recent: at,
    });
  }
}
function hasCategory(
  purchase: Purchase | null,
  category: PurchaseItem["category"],
) {
  return purchase?.items.some((item) => item.category === category) ?? false;
}

export function analyzePurchases(
  records: readonly Purchase[],
  customerId: string,
  now: string,
) {
  const eligible = uniquePurchases(
    records.flatMap((row) => {
      const valid = decodePurchase(row, now);
      return valid ? [valid] : [];
    }),
  )
    .filter((row) => row.customerId === customerId && isEligible(row))
    .sort(chronological);

  const drinkTally = new Map<string, ProductTally>();
  const cookieTally = new Map<string, ProductTally>();
  const branchTally = new Map<Purchase["branchId"], Tally>();
  const periodTally = new Map<ReturnType<typeof businessTimePeriod>, Tally>();
  const cookieTransactions = new Map<string, Tally>();
  const drinkPurchases: Purchase[] = [];
  const cookiePurchases: Purchase[] = [];
  let productQuantity = 0;
  let drinkQuantity = 0;
  let cookieQuantity = 0;
  let spendingMinorUnits = 0;

  for (const purchase of eligible) {
    const { items, purchasedAt, branchId, totalMinorUnits } = purchase;
    const drinks = items.filter(({ category }) => category === "drink");
    const cookies = items.filter(({ category }) => category === "cookie");
    increment(branchTally, branchId, purchasedAt);
    increment(periodTally, businessTimePeriod(purchasedAt), purchasedAt);
    spendingMinorUnits += totalMinorUnits;
    productQuantity += items.reduce((sum, item) => sum + item.quantity, 0);
    drinkQuantity += drinks.reduce((sum, item) => sum + item.quantity, 0);
    cookieQuantity += cookies.reduce((sum, item) => sum + item.quantity, 0);

    if (drinks.length) {
      drinkPurchases.push(purchase);
      recordProducts(drinkTally, drinks, purchasedAt);
    }
    if (cookies.length) {
      cookiePurchases.push(purchase);
      recordProducts(cookieTally, cookies, purchasedAt);
      for (const productId of new Set(cookies.map((item) => item.productId)))
        increment(cookieTransactions, productId, purchasedAt);
    }
  }

  const firstPurchase = eligible[0] ?? null;
  const latestPurchase = eligible.at(-1) ?? null;
  const firstCookiePurchase = cookiePurchases[0] ?? null;
  const count = eligible.length;
  const favoriteDrink = top(drinkTally)?.[1] ?? null;
  return {
    eligible,
    count,
    productQuantity,
    drinkQuantity,
    drinkPurchaseCount: drinkPurchases.length,
    cookieQuantity,
    cookiePurchaseCount: cookiePurchases.length,
    spendingMinorUnits,
    averageMinorUnits: count ? Math.round(spendingMinorUnits / count) : null,
    firstPurchase,
    latestPurchase,
    firstPurchaseDate: firstPurchase?.purchasedAt ?? null,
    lastPurchaseDate: latestPurchase?.purchasedAt ?? null,
    daysSinceLastPurchase: latestPurchase
      ? daysBetween(latestPurchase.purchasedAt, now)
      : null,
    favoriteDrink,
    favoriteCookie: top(cookieTally)?.[1] ?? null,
    drinkPreferenceEmerging: drinkPurchases.length < drinkEvidence,
    drinkPatternAt: drinkPurchases[drinkEvidence - 1]?.purchasedAt ?? null,
    favoriteBranch: top(branchTally)?.[0] ?? null,
    commonTimePeriod: top(periodTally)?.[0] ?? null,
    firstCookiePurchase,
    firstCookieProducts: [
      ...new Set(
        firstCookiePurchase?.items
          .filter((item) => item.category === "cookie")
          .map((item) => item.productId),
      ),
    ].sort(),
    lastCookieDate: cookiePurchases.at(-1)?.purchasedAt ?? null,
    distinctCookies: [...cookieTally.keys()].sort(),
    distinctDrinks: [...drinkTally.keys()].sort(),
    repeatedCookie: cookiePurchases.length >= 2,
    repeatCookieAt: cookiePurchases[1]?.purchasedAt ?? null,
    repeatByCookie: [...cookieTransactions]
      .sort(([a], [b]) => a.localeCompare(b, "en"))
      .map(([productId, { count }]) => ({
        productId,
        purchases: count,
        repeated: count >= 2,
      })),
    certificate: {
      count,
      target: journeyTarget,
      value: Math.min(count, journeyTarget),
      remaining: Math.max(0, journeyTarget - count),
      achieved: count >= journeyTarget,
      percentage: Math.min(100, (count / journeyTarget) * 100),
    },
  };
}
export type PurchaseBehavior = ReturnType<typeof analyzePurchases>;

export function journeyMilestones(
  behavior: PurchaseBehavior,
  completedAt: string,
) {
  const milestones: Milestone[] = [
    { key: "started", date: completedAt },
    {
      key: hasCategory(behavior.firstPurchase, "drink")
        ? "firstDrinkPurchase"
        : "firstPurchase",
      date: behavior.firstPurchaseDate,
    },
    { key: "drinkPattern", date: behavior.drinkPatternAt },
    {
      key: hasCategory(behavior.firstCookiePurchase, "drink")
        ? "firstCookieWithDrink"
        : "firstCookie",
      date: behavior.firstCookiePurchase?.purchasedAt ?? null,
    },
    { key: "repeatCookie", date: behavior.repeatCookieAt },
    ...checkpoints.map((target): Milestone => ({
      key: `checkpoint${target}`,
      date: behavior.eligible[target - 1]?.purchasedAt ?? null,
    })),
  ];
  return milestones
    .filter(({ date }) => date !== null)
    .sort((a, b) => (a.date ?? "").localeCompare(b.date ?? ""))
    .concat(milestones.filter(({ date }) => date === null));
}
