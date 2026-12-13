import { describe, expect, it, vi } from "vitest";
import {
  analyzePurchases,
  journeyMilestones,
} from "../src/features/purchases/behavior";
import {
  businessDateTime,
  businessTimePeriod,
  daysBetween,
  fromBusinessDateTime,
} from "../src/features/purchases/businessTime";
import {
  buildPurchase,
  decodePurchase,
  isEligible,
} from "../src/features/purchases/purchase";
import type {
  Purchase,
  PurchaseInput,
} from "../src/features/purchases/purchase";
import {
  createPurchaseRepository,
  purchaseStorageKey,
} from "../src/features/purchases/purchaseRepository";
import {
  scenarioIds,
  scenarioPurchases,
} from "../src/features/purchases/scenarios";
import { createCustomerRepository } from "../src/features/customer/customerRepository";

const customer = "demo-nour-0001";
const another = "demo-moon-0002";
const now = "2026-12-08T18:00:00.000Z";
const base: PurchaseInput = {
  branchId: "academy",
  purchasedAt: "2026-12-07T10:00:00.000Z",
  status: "completed",
  verificationStatus: "verified",
  discountMinorUnits: 300,
  items: [
    { productId: "cappuccino", quantity: 2 },
    { productId: "chocolate-chunk", quantity: 3 },
  ],
};

function sample(
  id: string,
  patch: Partial<PurchaseInput> = {},
  scope = customer,
): Purchase {
  const row = buildPurchase({ ...base, ...patch }, scope, id, now);
  if (!row) throw new Error("Invalid fixture");
  return row;
}
function observe(records: readonly Purchase[]) {
  return analyzePurchases(records, customer, now);
}
function fixture() {
  const data = new Map<string, string>();
  const storage = {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: vi.fn((key: string, value: string) => {
      data.set(key, value);
    }),
    removeItem: vi.fn((key: string) => {
      data.delete(key);
    }),
  };
  const create = () =>
    createPurchaseRepository(
      () => storage,
      () => now,
    );
  return { storage, create, repository: create() };
}

describe("purchase validation and money", () => {
  it("computes integer line, subtotal, discount and final totals", () => {
    const purchase = sample("p-1");
    expect(
      purchase.items.map(({ lineTotalMinorUnits }) => lineTotalMinorUnits),
    ).toEqual([2400, 2100]);
    expect(purchase).toMatchObject({
      subtotalMinorUnits: 4500,
      discountMinorUnits: 300,
      totalMinorUnits: 4200,
      currency: "ILS",
      source: "demo-simulator",
    });
    expect(decodePurchase(purchase, now)).toEqual(purchase);
    expect(
      decodePurchase({ ...purchase, totalMinorUnits: 4100 }, now),
    ).toBeNull();
    expect(
      decodePurchase(
        {
          ...purchase,
          items: [{ ...purchase.items[0], lineTotalMinorUnits: 1 }],
        },
        now,
      ),
    ).toBeNull();
    expect(
      decodePurchase({ ...purchase, source: "future-pos-integration" }, now),
    ).toBeNull();
    expect(
      decodePurchase({ ...purchase, branchId: "missing" }, now),
    ).toBeNull();
    expect(
      decodePurchase({ ...purchase, customerId: "someone-else" }, now),
    ).toBeNull();
  });
  it.each([0, -1, 1.5, Number.NaN, Infinity, 1000])(
    "rejects invalid quantities %s",
    (quantity) => {
      expect(
        buildPurchase(
          { ...base, items: [{ productId: "latte", quantity }] },
          customer,
          "p-1",
          now,
        ),
      ).toBeNull();
    },
  );
  it("rejects invalid dates, future dates, unknown products, and excess discounts", () => {
    for (const purchasedAt of [
      "2026-12-30T00:00:00.000Z",
      "2026-02-30T08:00:00.000Z",
      "bad",
    ]) {
      expect(
        buildPurchase({ ...base, purchasedAt }, customer, "p-1", now),
      ).toBeNull();
    }
    expect(
      buildPurchase(
        { ...base, discountMinorUnits: 4501 },
        customer,
        "p-1",
        now,
      ),
    ).toBeNull();
    expect(
      buildPurchase(
        { ...base, items: [{ productId: "removed-cookie", quantity: 2 }] },
        customer,
        "p-1",
        now,
      ),
    ).toBeNull();
  });
  it("loads historical names and prices independently of live catalog", () => {
    const purchase = sample("historic");
    const items = purchase.items.map((item) => ({
      ...item,
      productId: `${item.productId}-retired`,
      productNameSnapshot: { ar: "وصفة قديمة", en: "Earlier recipe" },
    }));
    expect(decodePurchase({ ...purchase, items }, now)?.items).toEqual(items);
    expect(
      decodePurchase(
        {
          ...purchase,
          items: items.map((item) => ({ ...item, category: "invalid" })),
        },
        now,
      ),
    ).toBeNull();
    expect(
      decodePurchase(
        {
          ...purchase,
          items: items.map((item) => ({ ...item, itemId: "same" })),
        },
        now,
      ),
    ).toBeNull();
  });
});

describe("business time and behavior", () => {
  it("analyzes business hours and dates with winter and summer offsets", () => {
    expect(businessDateTime("2026-01-10T22:10:00.000Z")).toBe(
      "2026-01-11T00:10",
    );
    expect(businessDateTime("2026-07-10T21:10:00.000Z")).toBe(
      "2026-07-11T00:10",
    );
    expect(fromBusinessDateTime("2026-07-11T00:10")).toBe(
      "2026-07-10T21:10:00.000Z",
    );
    expect(fromBusinessDateTime("2026-02-30T00:10")).toBeNull();
    expect(
      daysBetween("2026-07-10T20:55:00.000Z", "2026-07-10T21:05:00.000Z"),
    ).toBe(1);
    expect(
      ["02:59", "03:00", "10:00", "15:00", "19:00"].map((time) =>
        businessTimePeriod(`2026-12-07T${time}:00.000Z`),
      ),
    ).toEqual(["night", "morning", "afternoon", "evening", "night"]);
  });
  it("counts transactions once and distinguishes cookie quantities, types, and repeats", () => {
    const first = sample("first", { purchasedAt: "2026-12-01T21:00:00.000Z" });
    const second = sample("second", {
      purchasedAt: "2026-12-02T15:00:00.000Z",
      discountMinorUnits: 0,
      items: [
        { productId: "double-chocolate", quantity: 1 },
        { productId: "double-chocolate", quantity: 2 },
        { productId: "chocolate-chunk", quantity: 1 },
      ],
    });
    expect(observe([first])).toMatchObject({
      count: 1,
      cookiePurchaseCount: 1,
      cookieQuantity: 3,
      repeatedCookie: false,
    });
    expect(observe([second, first])).toMatchObject({
      count: 2,
      productQuantity: 9,
      drinkQuantity: 2,
      cookieQuantity: 7,
      cookiePurchaseCount: 2,
      spendingMinorUnits: 7300,
      averageMinorUnits: 3650,
      firstPurchase: first,
      latestPurchase: second,
      firstCookiePurchase: first,
      firstCookieProducts: ["chocolate-chunk"],
      lastCookieDate: second.purchasedAt,
      daysSinceLastPurchase: 6,
      favoriteDrink: { item: { productId: "cappuccino" }, count: 2 },
      favoriteCookie: { item: { productId: "chocolate-chunk" }, count: 4 },
      favoriteBranch: "academy",
      commonTimePeriod: "evening",
      distinctDrinks: ["cappuccino"],
      distinctCookies: ["chocolate-chunk", "double-chocolate"],
      repeatedCookie: true,
      repeatByCookie: [
        { productId: "chocolate-chunk", purchases: 2, repeated: true },
        { productId: "double-chocolate", purchases: 1, repeated: false },
      ],
    });
    expect(observe([second]).firstCookieProducts).toEqual([
      "chocolate-chunk",
      "double-chocolate",
    ]);
  });
  it("resolves ties by recency then product/branch ID, independently of declarations", () => {
    const late = sample("late", {
      branchId: "rafidia",
      items: [
        { productId: "mocha", quantity: 1 },
        { productId: "latte", quantity: 1 },
      ],
    });
    const early = sample("early", {
      branchId: "academy",
      purchasedAt: "2026-12-06T10:00:00.000Z",
      items: [{ productId: "americano", quantity: 1 }],
    });
    expect(observe([late, early])).toMatchObject({
      favoriteDrink: { item: { productId: "latte" } },
      favoriteBranch: "rafidia",
      drinkPreferenceEmerging: true,
    });
    expect(
      observe([late, { ...early, purchasedAt: late.purchasedAt }]),
    ).toMatchObject({
      favoriteDrink: { item: { productId: "americano" } },
      favoriteBranch: "academy",
    });
  });
  it("excludes other customers, cancelled, refunded, pending, rejected, malformed and duplicate records", () => {
    const [complete, ...ineligible] = scenarioPurchases("mixed", customer, now);
    if (!complete) throw new Error("Missing fixture");
    expect(ineligible.every((record) => !isEligible(record))).toBe(true);
    const row = sample("other", {}, another);
    expect(observe([complete, ...ineligible, row]).count).toBe(1);
    expect(
      observe([
        complete,
        complete,
        ...ineligible,
        row,
        { ...sample("malformed"), totalMinorUnits: -1 },
      ]),
    ).toMatchObject({
      count: 0,
      favoriteDrink: null,
      favoriteCookie: null,
      favoriteBranch: null,
      firstPurchase: null,
      latestPurchase: null,
      daysSinceLastPurchase: null,
    });
  });
  it.each([0, 1, 5, 10, 14, 15, 18])(
    "calculates progress with %s eligible purchases",
    (count) => {
      const rows = Array.from({ length: count }, (_, i) =>
        sample(`purchase-${i}`),
      );
      const behavior = observe(rows);
      expect(behavior.certificate).toMatchObject({
        count,
        target: 15,
        value: Math.min(count, 15),
        percentage: Math.min(100, (count / 15) * 100),
        remaining: Math.max(0, 15 - count),
        achieved: count >= 15,
      });
      const milestones = journeyMilestones(
        behavior,
        "2026-12-01T08:00:00.000Z",
      );
      expect(
        milestones.find((marker) => marker.key === "checkpoint15")?.date,
      ).toBe(count >= 15 ? base.purchasedAt : null);
      expect(
        milestones.find((marker) => marker.key === "drinkPattern")?.date,
      ).toBe(count >= 3 ? base.purchasedAt : null);
    },
  );
  it("generates all scenarios deterministically with customer-specific IDs", () => {
    scenarioIds.forEach((scenario) =>
      expect(scenarioPurchases(scenario, customer, now)).toEqual(
        scenarioPurchases(scenario, customer, now),
      ),
    );
    expect(
      scenarioIds.map(
        (scenario) => observe(scenarioPurchases(scenario, customer, now)).count,
      ),
    ).toEqual([0, 10, 11, 4, 15, 1, 1]);
    expect(observe(scenarioPurchases("coffee", customer, now))).toMatchObject({
      cookiePurchaseCount: 0,
      favoriteDrink: { count: 8 },
    });
    expect(observe(scenarioPurchases("multiple", customer, now))).toMatchObject(
      { count: 1, productQuantity: 8, repeatedCookie: false },
    );
  });
});

describe("demo purchase repository", () => {
  it("notifies readers, restores stored records and scopes details, updates, and duplicates", () => {
    const { repository, create } = fixture();
    const notify = vi.fn();
    const unsubscribe = repository.subscribe(notify);
    expect(
      repository.create(
        customer,
        { ...base, externalReference: "external-1" },
        "ref-1",
      ),
    ).toBe("saved");
    expect(repository.create(customer, base, "ref-1")).toBe("duplicate");
    expect(
      repository.create(
        another,
        { ...base, externalReference: "external-1" },
        "ref-2",
      ),
    ).toBe("duplicate");
    expect(repository.create(another, base, "ref-2")).toBe("saved");
    expect(notify).toHaveBeenCalledTimes(2);
    unsubscribe();
    const restored = create();
    expect(restored.get(another, "ref-1")).toBeNull();
    expect(restored.list(customer)).toHaveLength(1);
    expect(restored.get(customer, "ref-1")?.totalMinorUnits).toBe(4200);
    expect(restored.update(another, "ref-1", "cancelled", "verified")).toBe(
      "missing",
    );
    expect(restored.update(customer, "ref-1", "refunded", "verified")).toBe(
      "saved",
    );
    expect(observe(restored.list(customer)).count).toBe(0);
    expect(create().get(customer, "ref-1")?.status).toBe("refunded");
  });
  it("recovers malformed rows, quarantines duplicates and preserves unsupported schema on write", () => {
    const { storage, create } = fixture();
    storage.setItem(purchaseStorageKey, "{");
    expect(create().getSnapshot()).toMatchObject({
      records: [],
      invalid: true,
    });
    const duplicate = sample("duplicate");
    storage.setItem(
      purchaseStorageKey,
      JSON.stringify({
        schemaVersion: 1,
        records: [sample("valid"), duplicate, duplicate, { value: false }],
      }),
    );
    expect(
      create()
        .list(customer)
        .map((row) => row.purchaseId),
    ).toEqual(["valid"]);
    storage.setItem(purchaseStorageKey, '{"schemaVersion":99,"records":[]}');
    const repository = create();
    expect(repository.create(customer, base, "new")).toBe("session");
    expect(storage.getItem(purchaseStorageKey)).toBe(
      '{"schemaVersion":99,"records":[]}',
    );
  });
  it("reports session-only data if local storage throws", () => {
    const repository = createPurchaseRepository(
      () => {
        throw new Error("Blocked");
      },
      () => now,
    );
    expect(repository.create(customer, base, "try-1")).toBe("session");
    expect(repository.getSnapshot().storage).toBe("unavailable");
    expect(repository.list(customer)).toHaveLength(1);
    expect(repository.resetCustomer(customer)).toBe(true);
    expect(repository.list(customer)).toHaveLength(0);
  });
  it("keeps purchases across profile edits and clears only that profile on reset", () => {
    const { storage, create, repository } = fixture();
    const profiles = createCustomerRepository(
      () => storage,
      () => now,
      () => customer,
    );
    const draft = profiles.begin("en", null);
    for (const step of ["identity", "drink", "cookies", "preferences"] as const)
      profiles.saveDraft(step, draft, true);
    const profile = profiles.complete();
    if (!profile) throw new Error("Missing profile");
    repository.create(customer, base, "own");
    repository.create(another, base, "other");
    profiles.update({
      ...profile,
      declared: { ...profile.declared, favoriteDrink: "latte" },
    });
    expect(observe(create().list(customer)).favoriteDrink?.item.productId).toBe(
      "cappuccino",
    );
    expect(profiles.getSnapshot().record?.declared.favoriteDrink).toBe("latte");
    expect(repository.resetCustomer(customer, () => false)).toBe(false);
    expect(create().list(customer)).toHaveLength(1);
    expect(repository.resetCustomer(customer, profiles.reset)).toBe(true);
    expect(profiles.getSnapshot().record).toBeNull();
    expect(create().list(customer)).toEqual([]);
    expect(create().list(another)).toHaveLength(1);
  });
});
