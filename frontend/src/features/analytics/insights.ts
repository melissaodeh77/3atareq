import type { Dashboard } from "./selectors";

export function marketingInsights(data: Dashboard, minimum = 20) {
  const coffee = [...data.pairing.drinks]
    .filter((row) => row.transactions >= minimum)
    .sort(
      (a, b) =>
        b.transactions - b.attached - (a.transactions - a.attached) ||
        a.id.localeCompare(b.id, "en"),
    )[0];
  const attachment = data.coffee
    ? data.eligible.filter(
        (row) =>
          row.items.some(({ category }) => category === "drink") &&
          row.items.some(({ category }) => category === "cookie"),
      ).length / data.coffee
    : null;
  const branch = data.branches
    .filter(
      (row) =>
        row.drinks >= minimum &&
        attachment !== null &&
        row.attachment !== null &&
        row.attachment < attachment,
    )
    .sort(
      (a, b) =>
        (a.attachment ?? 0) - (b.attachment ?? 0) ||
        a.id.localeCompare(b.id, "en"),
    )[0];
  const retention = data.products.find(
    (row) =>
      row.category === "cookie" &&
      row.customers >= minimum &&
      (row.repeatRate ?? 1) < 0.3,
  );
  const satisfaction = data.feedback.products
    .flatMap((row) =>
      row.count >= minimum
        ? row.improvements.map((reason) => ({
            reason,
            product: row.productId,
            sample: row.count,
          }))
        : [],
    )
    .filter(({ reason }) => reason.count >= 5)
    .sort((a, b) => b.reason.count - a.reason.count)[0];
  const recommendation = data.recommendation.byType.find(
    (row) =>
      row.viewed >= minimum &&
      row.clickRate >= 0.15 &&
      row.conversionRate < 0.1,
  );
  return {
    coffee,
    branch,
    retention,
    satisfaction,
    recommendation,
    certificate: data.certificates.approaching,
  };
}
