import type { Dashboard } from "./selectors";

export function safeCsv(
  rows: readonly (readonly (string | number | null)[])[],
) {
  const escape = (input: string | number | null) => {
    const text = String(input ?? "");
    const safe =
      typeof input === "string" && /^(?:\s*[=+\-@]|[\t\r\n])/.test(text)
        ? "'" + text
        : text;
    return '"' + safe.replaceAll('"', '""') + '"';
  };
  return (
    "\ufeff" +
    rows.map((row) => row.map(escape).join(",")).join("\r\n") +
    "\r\n"
  );
}

export const reportKinds = [
  "summary",
  "customers",
  "purchases",
  "products",
  "branches",
  "funnel",
  "recommendations",
  "feedback",
  "notifications",
  "certificates",
] as const;
export type ReportKind = (typeof reportKinds)[number];

export function reportValues(data: Dashboard, kind: ReportKind) {
  switch (kind) {
    case "customers":
      return [
        ["Registered profiles", data.registered],
        ["Active in period", data.active],
        ["Repeat active customer rate", data.repeatCustomerRate],
        ["Personalization opt-in", data.optIn],
        ...data.segments.map(({ key, count }) => [key, count]),
      ];
    case "purchases":
      return [
        ["All selected transactions", data.filtered.length],
        ["Eligible transactions", data.eligible.length],
        ["Recorded value (ILS minor units)", data.value],
        ["Drink transactions", data.coffee],
        ["Cookie transactions", data.cookies],
      ];
    case "products":
      return data.products.map(
        ({
          id,
          quantity,
          customers,
          transactions,
          repeatRate,
          ratings,
          recordedValue,
        }) => [
          id,
          quantity,
          customers,
          transactions,
          repeatRate,
          ratings,
          recordedValue,
        ],
      );
    case "branches":
      return data.branches.map(
        ({ id, count, customers, attachment, ratings, recordedValue }) => [
          id,
          count,
          customers,
          attachment,
          ratings,
          recordedValue,
        ],
      );
    case "funnel":
      return data.funnel.map(({ count, rate, drop }, index) => [
        "Stage " + (index + 1),
        count,
        rate,
        drop,
      ]);
    case "recommendations":
      return [
        ["Viewed instances", data.recommendation.viewed],
        ["Clicked instances", data.recommendation.clicked],
        ["Attributions", data.recommendation.attributed],
        ["CTR", data.recommendation.clickRate],
        ["Conversion rate", data.recommendation.conversionRate],
        ["Click-through", data.recommendation.clickThrough],
        ["View-through", data.recommendation.viewThrough],
      ];
    case "feedback":
      return [
        ["Valid feedback", data.feedback.count],
        ["Mean rating", data.feedback.average],
        ["Response rate", data.feedback.response.rate],
        ["Mature opportunities", data.feedback.response.opportunities],
        ["First-cookie response rate", data.feedback.firstResponse.rate],
        ["Positive rate", data.feedback.positiveRate],
        ["Negative rate", data.feedback.negativeRate],
      ];
    case "notifications":
      return [["Availability", "Phase 6 notification records unavailable"]];
    case "certificates":
      return [
        ["Current certificates", data.certificates.issued],
        ["Historical issues", data.certificates.historical],
        ["Revoked", data.certificates.revoked],
        ["Approaching threshold", data.certificates.approaching],
        ...data.certificates.milestones.map(({ count, customers }) => [
          count + " eligible visits",
          customers,
        ]),
      ];
    case "summary":
      return [
        ["Registered profiles", data.registered],
        ["Active profiles", data.active],
        ["Eligible transactions", data.eligible.length],
        ["Recorded value (ILS minor units)", data.value],
        ["Cookie trial rate", data.trialRate],
        ["Cookie repeat rate", data.repeatRate],
        ["Recommendation conversion rate", data.recommendation.conversionRate],
        ["Average cookie rating", data.feedback.average],
        ["Current certificates", data.certificates.issued],
      ];
  }
}

export function reportColumns(kind: ReportKind): readonly string[] {
  if (kind === "products")
    return [
      "Product",
      "Units",
      "Customers",
      "Transactions",
      "Repeat rate",
      "Rating samples",
      "Recorded line value (minor units)",
    ];
  if (kind === "branches")
    return [
      "Branch",
      "Transactions",
      "Customers",
      "Attachment rate",
      "Rating samples",
      "Recorded value (minor units)",
    ];
  if (kind === "funnel")
    return ["Stage", "Customers", "Stage rate", "Drop-off"];
  return ["Metric", "Value"];
}
