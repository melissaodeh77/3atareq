import { expect, it } from "vitest";
import type { CustomerProfile } from "../src/features/customer/customer";
import { reportFilters, matchesDate } from "../src/features/analytics/filters";
import { selectDashboard } from "../src/features/analytics/selectors";
import { marketingInsights } from "../src/features/analytics/insights";
import { safeCsv } from "../src/features/analytics/reports";
import { generateDemoDataset } from "../src/features/demo/dataset";
import {
  createCatalogRepository,
  defaultMarketing,
  configuredPolicy,
} from "../src/features/demo/catalogRepository";
import { analyzePurchases } from "../src/features/purchases/behavior";
import { buildPurchase } from "../src/features/purchases/purchase";
import {
  activeRecommendation,
  day,
  emptyHistory,
  reconcileRecommendations,
} from "../src/features/recommendations/engine";
import { recordEvent } from "../src/features/recommendations/tracking";

const now = "2026-12-10T12:00:00.000Z";
const at = (days: number) =>
  new Date(Date.parse(now) + day * days).toISOString();
function customer(id: string): CustomerProfile {
  return {
    id,
    kind: "profile",
    schemaVersion: 1,
    nickname: null,
    entrySource: null,
    createdAt: at(-30),
    completedAt: at(-30),
    updatedAt: at(-30),
    preferencesUpdatedAt: at(-30),
    settings: {
      recommendations: true,
      language: "en",
      locationReminders: false,
      promotions: false,
    },
    declared: {
      favoriteDrink: "cappuccino",
      cookieExperience: null,
      favoriteCookie: null,
    },
  };
}
const a = customer("demo-first-customer");
const b = customer("demo-second-customer");
const c = customer("demo-unrelated-customer");
function purchase(
  profile: CustomerProfile,
  id: string,
  offset: number,
  items: string[],
  branch = "academy",
) {
  const purchasedAt = at(offset);
  const row = buildPurchase(
    {
      branchId: branch,
      purchasedAt,
      items: items.map((productId) => ({
        productId,
        quantity: productId === "chocolate-chunk" ? 3 : 1,
      })),
      discountMinorUnits: 0,
      status: "completed",
      verificationStatus: "verified",
    },
    profile.id,
    id,
    purchasedAt,
  );
  if (!row) throw new Error("Invalid analytics fixture");
  return row;
}
const prior = [
  purchase(a, "coffee-1", -26, ["cappuccino"]),
  purchase(a, "coffee-2", -25, ["cappuccino"]),
  purchase(a, "coffee-3", -24, ["cappuccino"]),
];
const sale = purchase(a, "first-cookie", -20, [
  "cappuccino",
  "chocolate-chunk",
]);
const repeat = purchase(
  a,
  "repeat-cookie",
  -8,
  ["cappuccino", "chocolate-chunk"],
  "city-center",
);

function fixture(clickBeforeImpression = false) {
  const behavior = analyzePurchases(prior, a.id, at(-21));
  let history = reconcileRecommendations(a, behavior, emptyHistory, at(-21));
  const rec = activeRecommendation(history, at(-21));
  if (!rec) throw new Error("No trial recommendation");
  history = recordEvent(
    a,
    behavior,
    history,
    rec.id,
    "impression",
    "home",
    at(-20.8),
  );
  history = recordEvent(
    a,
    behavior,
    history,
    rec.id,
    "clicked",
    "home",
    at(clickBeforeImpression ? -20.9 : -20.7),
  );
  return {
    profiles: [a, b, c],
    purchases: [
      ...prior,
      sale,
      repeat,
      purchase(b, "another-coffee", -13, ["latte"]),
    ],
    histories: { [a.id]: history },
    certificates: {},
    feedback: {
      [a.id]: {
        prompts: [],
        feedback: [
          {
            schemaVersion: 1 as const,
            feedbackId: "rating-first",
            customerId: a.id,
            purchaseId: sale.purchaseId,
            productId: "chocolate-chunk",
            rating: 5 as const,
            comment: "",
            reasons: [],
            createdAt: at(-19),
            updatedAt: at(-19),
          },
        ],
      },
    },
  };
}
const dashboard = (query = "", input = fixture()) =>
  selectDashboard(input, reportFilters(new URLSearchParams(query), now), now);

it("uses consistent customer cohorts, quantity, pairing and recommendation denominators", () => {
  const result = dashboard();
  expect(result).toMatchObject({
    registered: 3,
    active: 2,
    firstCookies: 1,
    trialRate: 0.5,
    repeatRate: 1,
  });
  expect(result.eligible).toHaveLength(6);
  expect(result.funnel.map(({ count }) => count)).toEqual([2, 1, 1, 1, 1, 1]);
  expect(result.recommendation).toMatchObject({
    viewed: 1,
    clicked: 1,
    clickRate: 1,
    conversionRate: 1,
    clickConversionRate: 1,
    attributed: 1,
    firstCookie: 1,
    fullPairing: 1,
  });
  expect(result.feedback).toMatchObject({
    count: 1,
    average: 5,
    response: { count: 1, opportunities: 2, rate: 0.5 },
    firstResponse: { count: 1, opportunities: 1 },
  });
  expect(result.pairing.combos).toContainEqual({
    drink: "cappuccino",
    cookie: "chocolate-chunk",
    count: 2,
    customers: 1,
  });
  expect(
    result.products.find(({ id }) => id === "chocolate-chunk"),
  ).toMatchObject({
    quantity: 6,
    transactions: 2,
    customers: 1,
    repeatRate: 1,
    ratings: 1,
  });
  expect(marketingInsights(result).coffee).toBeUndefined();
});

it("applies lifetime first purchase, branch and date scope without counting ineligible purchases", () => {
  const filtered = dashboard(
    "branch=city-center&product=chocolate-chunk&period=custom&from=2026-11-30&through=2026-12-04",
  );
  expect(filtered.active).toBe(1);
  expect(filtered.eligible).toHaveLength(1);
  expect(filtered.firstCookies).toBe(0);
  expect(filtered.feedback.count).toBe(0);
  expect(filtered.feedback.firstResponse.opportunities).toBe(0);
  expect(
    filtered.products.find(({ id }) => id === "chocolate-chunk")?.repeatRate,
  ).toBe(0);
  expect(dashboard("status=refunded").eligible).toHaveLength(0);
  const omitted = fixture();
  omitted.purchases = omitted.purchases.map((row) =>
    row.purchaseId === sale.purchaseId ? { ...row, status: "refunded" } : row,
  );
  expect(dashboard("", omitted).recommendation.attributed).toBe(0);
  expect(dashboard("", omitted).feedback.count).toBe(0);
  expect(dashboard("", omitted).firstCookies).toBe(1);
  expect(
    dashboard("period=custom&from=2026-12-11&through=2026-12-10").eligible,
  ).toHaveLength(0);
});

it("keeps click-after-impression ordering and uses Hebron reporting dates", () => {
  expect(dashboard("", fixture(true)).funnel.map(({ count }) => count)).toEqual(
    [2, 1, 1, 0, 0, 0],
  );
  expect(dashboard("", fixture(true)).recommendation.attributed).toBe(1);
  const filters = reportFilters(
    new URLSearchParams("period=today"),
    "2026-12-10T22:30:00.000Z",
  );
  expect(filters.from).toBe("2026-12-11");
  expect(matchesDate("2026-12-10T21:00:00.000Z", filters)).toBe(false);
  expect(matchesDate("2026-12-10T22:05:00.000Z", filters)).toBe(true);
  const previous = dashboard(
    "period=custom&from=2026-12-01&through=2026-12-06",
  );
  expect(previous.comparison).toEqual({ count: 1, value: 1300 });
  expect(
    dashboard("", {
      profiles: [],
      purchases: [],
      feedback: {},
      histories: {},
      certificates: {},
    }).trialRate,
  ).toBeNull();
});

it("protects spreadsheet exports, including Arabic and quote characters", () => {
  const csv = safeCsv([
    ["عَ الطريق", "=1+1", "  +SUM(1)", "@name", 'a,"b"', -2, null],
  ]);
  expect(csv).toBe(
    '\ufeff"عَ الطريق","\'=1+1","\'  +SUM(1)","\'@name","a,""b""","-2",""\r\n',
  );
});

it("generates reproducible linked multi-customer datasets with believable pending and revoked examples", () => {
  const data = generateDemoDataset(23, now, "standard");
  expect(generateDemoDataset(23, now, "standard")).toEqual(data);
  expect(data.profiles).toHaveLength(280);
  expect(data.purchases.length).toBeGreaterThan(2000);
  expect(data.purchases.length).toBeLessThan(4001);
  expect(data.purchases.some(({ status }) => status === "refunded")).toBe(true);
  const view = selectDashboard(
    data,
    reportFilters(new URLSearchParams(), now),
    now,
  );
  expect(view.active).toBeGreaterThan(250);
  expect(view.certificates.revoked).toBeGreaterThan(0);
  expect(view.certificates.issued).toBeGreaterThan(0);
  expect(view.funnel[4]?.count).toBeGreaterThan(0);
  expect(view.feedback.count).toBeGreaterThan(40);
  expect(view.recommendation.attributed).toBeGreaterThan(0);
});

it("validates catalog edits and versioned marketing without rewriting offer snapshots", () => {
  localStorage.clear();
  const repo = createCatalogRepository();
  expect(repo.saveMarketing({ ...defaultMarketing, confidentDrinks: 0 })).toBe(
    "invalid",
  );
  expect(
    repo.saveMarketing({
      ...defaultMarketing,
      offerEnabled: false,
      offerPercent: 25,
    }),
  ).toBe("saved");
  expect(repo.getSnapshot().value.marketing.revision).toBe(2);
  const coffee = analyzePurchases(prior, a.id, at(-21));
  const old = reconcileRecommendations(a, coffee, emptyHistory, at(-21));
  const config = configuredPolicy(repo.getSnapshot().value.marketing);
  expect(old.offer?.percent).toBe(15);
  expect(
    reconcileRecommendations(
      a,
      coffee,
      emptyHistory,
      at(-21),
      undefined,
      config,
    ).offer,
  ).toBeNull();
  expect(
    reconcileRecommendations(a, coffee, old, at(-21), undefined, config).offer,
  ).toEqual(old.offer);
  expect(
    repo.saveBranch({
      id: "demo-west",
      name: { en: "West", ar: "الغرب" },
      coordinates: "unverified",
      active: true,
    }),
  ).toBe("saved");
  expect(
    repo.saveBranch({
      id: "demo-west",
      name: { en: "West", ar: "الغرب" },
      coordinates: "unverified",
      active: true,
    }),
  ).toBe("invalid");
});
