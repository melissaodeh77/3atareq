import { businessDate } from "../purchases/businessTime";
import { isIdentifier, oneOf, purchaseStatuses } from "../purchases/purchase";
import type { Purchase } from "../purchases/purchase";

export const periods = ["all", "today", "7", "30", "90", "custom"] as const;
export const millisecondsPerDay = 86_400_000;
export function isoDay(value: string | null) {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return "";
  const date = new Date(value + "T00:00:00.000Z");
  return Number.isFinite(date.getTime()) &&
    date.toISOString().slice(0, 10) === value
    ? value
    : "";
}
export function shiftDay(value: string, count: number) {
  return new Date(
    Date.parse(value + "T00:00:00.000Z") + count * millisecondsPerDay,
  )
    .toISOString()
    .slice(0, 10);
}
export function reportFilters(params: URLSearchParams, now: string) {
  const keys = Object.fromEntries(params);
  const period = oneOf(periods, keys.period) ? keys.period : "all";
  const today = businessDate(now);
  const from =
    period === "custom"
      ? isoDay(keys.from ?? null)
      : period === "all"
        ? ""
        : period === "today"
          ? today
          : shiftDay(today, 1 - Number(period));
  const through =
    period === "custom"
      ? isoDay(keys.through ?? null)
      : period === "all"
        ? ""
        : today;
  const invalid = Boolean(
    (from && through && from > through) ||
    (period === "custom" &&
      ((keys.from && !from) || (keys.through && !through))),
  );
  return {
    period,
    from,
    through,
    invalid,
    branch: isIdentifier(keys.branch) ? keys.branch : "",
    product: isIdentifier(keys.product) ? keys.product : "",
    status: oneOf(purchaseStatuses, keys.status) ? keys.status : "",
  };
}
export type ReportFilters = ReturnType<typeof reportFilters>;
export function matchesDate(timestamp: string, filters: ReportFilters) {
  if (filters.invalid) return false;
  if (!filters.from && !filters.through) return true;
  const date = businessDate(timestamp);
  return (
    (!filters.from || date >= filters.from) &&
    (!filters.through || date <= filters.through)
  );
}
export function matchesPurchase(row: Purchase, filters: ReportFilters) {
  return (
    matchesDate(row.purchasedAt, filters) &&
    (!filters.branch || row.branchId === filters.branch) &&
    (!filters.product ||
      row.items.some(({ productId }) => productId === filters.product)) &&
    (!filters.status || row.status === filters.status)
  );
}
export function previousPeriod(filters: ReportFilters): ReportFilters | null {
  if (filters.invalid || !filters.from || !filters.through) return null;
  const span =
    Math.round(
      (Date.parse(filters.through) - Date.parse(filters.from)) /
        millisecondsPerDay,
    ) + 1;
  return {
    ...filters,
    from: shiftDay(filters.from, -span),
    through: shiftDay(filters.from, -1),
  };
}
