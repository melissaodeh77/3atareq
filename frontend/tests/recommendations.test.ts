import { describe, expect, it } from "vitest";
import { createCustomerRepository } from "../src/features/customer/customerRepository";
import { analyzePurchases } from "../src/features/purchases/behavior";
import { catalog } from "../src/features/purchases/catalog";
import { buildPurchase } from "../src/features/purchases/purchase";
import type {
  Purchase,
  PurchaseInput,
} from "../src/features/purchases/purchase";
import { scenarioPurchases } from "../src/features/purchases/scenarios";
import type { Scenario } from "../src/features/purchases/scenarios";
import { recommendationMessage } from "../src/features/recommendations/copy";
import {
  activeRecommendation,
  day,
  emptyHistory,
  offerStatus,
  policy,
  rankRecommendations,
  reconcileRecommendations,
  saved,
} from "../src/features/recommendations/engine";
import {
  attributePurchases,
  metrics,
  recordEvent,
} from "../src/features/recommendations/tracking";
import {
  createRecommendationRepository,
  recommendationStorageKey,
} from "../src/features/recommendations/repository";

const now = "2026-12-08T12:00:00.000Z";
const at = (delta: number) => new Date(Date.parse(now) + delta).toISOString();
const customerId = "demo-recommend-test";
const foreignId = "demo-foreign-test";
const storage = () => {
  const data = new Map<string, string>();
  return {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => {
      data.set(key, value);
    },
    removeItem: (key: string) => {
      data.delete(key);
    },
  };
};
function profileFixture(id = customerId) {
  const repository = createCustomerRepository(
    storage,
    () => now,
    () => id,
  );
  const draft = repository.begin("en", null);
  for (const step of ["identity", "drink", "cookies", "preferences"] as const)
    repository.saveDraft(
      step,
      {
        ...draft,
        settings: { ...draft.settings, recommendations: true },
        declared: {
          ...draft.declared,
          favoriteDrink: "latte",
          cookieExperience: "once",
        },
      },
      true,
    );
  const result = repository.complete();
  if (result?.kind !== "profile")
    throw new Error("Fixture profile is incomplete");
  return result;
}
const profile = profileFixture();
const behaviorFor = (rows: readonly Purchase[] = [], timestamp = now) =>
  analyzePurchases(rows, customerId, timestamp);
const scenario = (kind: Scenario) => scenarioPurchases(kind, customerId, now);
function entry(
  id: string,
  delta: number,
  patches: Partial<PurchaseInput> = {},
  owner = customerId,
) {
  const purchasedAt = at(delta);
  const purchase = buildPurchase(
    {
      items: [
        { productId: "cappuccino", quantity: 1 },
        { productId: "chocolate-chunk", quantity: 3 },
      ],
      branchId: "academy",
      discountMinorUnits: 0,
      status: "completed",
      verificationStatus: "verified",
      purchasedAt,
      ...patches,
    },
    owner,
    id,
    purchasedAt,
  );
  if (!purchase) throw new Error("Invalid transaction fixture");
  return purchase;
}
function selected(rows: readonly Purchase[] = [], timestamp = now) {
  const history = reconcileRecommendations(
    profile,
    behaviorFor(rows, timestamp),
    emptyHistory,
    timestamp,
  );
  const rec = activeRecommendation(history, timestamp);
  if (!rec) throw new Error("Missing fixture recommendation");
  return { history, rec };
}

describe("deterministic recommendation policy", () => {
  it.each([
    ["new", "cold-start", "cold-start-discovery"],
    ["coffee", "coffee-only", "first-recorded-cookie-trial"],
    ["first-cookie", "first-cookie", "first-to-repeat"],
    ["multiple", "first-cookie", "first-to-repeat"],
    ["repeat", "explorer", "favorite-cookie-repeat"],
    ["mixed", "cold-start", "cold-start-discovery"],
  ] as const)("uses the %s purchase scenario", (kind, segment, type) => {
    const decision = rankRecommendations(
      profile,
      behaviorFor(scenario(kind)),
      emptyHistory,
      now,
    );
    expect(decision.segment).toBe(segment);
    expect(decision.candidates[0]?.type).toBe(type);
  });

  it("uses observed Cappuccino over declared Latte at three drink transactions and interpolates both locales", () => {
    const rows = scenario("coffee");
    expect(selected(rows.slice(0, 2)).rec).toMatchObject({
      drink: "latte",
      cookie: "oat-cookie",
      source: "declared",
    });
    const { rec } = selected(rows.slice(0, 3));
    expect(rec).toMatchObject({
      drink: "cappuccino",
      cookie: "chocolate-chunk",
      source: "observed",
    });
    expect(profile.declared.favoriteDrink).toBe("latte");
    expect(recommendationMessage(rec, "en")?.reason).toContain(
      "haven’t recorded",
    );
    expect(recommendationMessage(rec, "ar")?.pairing).toContain("كابتشينو");
    const missingDrink = {
      ...profile,
      declared: { ...profile.declared, favoriteDrink: null },
    };
    expect(
      rankRecommendations(
        missingDrink,
        behaviorFor(rows.slice(0, 1)),
        emptyHistory,
        now,
      ).candidates[0]?.source,
    ).toBe("limited-observed");
    expect(
      rankRecommendations(missingDrink, behaviorFor(), emptyHistory, now)
        .candidates[0]?.source,
    ).toBe("general");
  });

  it("reactivates at 14 business days and discovers an unrecorded cookie for an explorer", () => {
    const earlier = entry("earlier", -14 * day, {
      items: [{ productId: "oat-cookie", quantity: 2 }],
    });
    expect(
      rankRecommendations(profile, behaviorFor([earlier]), emptyHistory, now)
        .segment,
    ).toBe("reactivation");
    expect(
      rankRecommendations(
        profile,
        behaviorFor([earlier], at(-day)),
        emptyHistory,
        at(-day),
      ).segment,
    ).toBe("first-cookie");
    const rows = [
      entry("one", -2 * day),
      entry("two", -day, {
        items: [{ productId: "double-chocolate", quantity: 1 }],
      }),
    ];
    expect(selected(rows).rec).toMatchObject({
      type: "new-cookie-discovery",
      cookie: "oat-cookie",
    });
    expect(
      rankRecommendations(
        profile,
        behaviorFor([entry("one", -2 * day), entry("two", -day)]),
        emptyHistory,
        now,
      ).segment,
    ).toBe("repeat-cookie");
  });

  it("excludes unavailable products, applies pairing fallbacks, and remains deterministic", () => {
    const rows = scenario("coffee");
    const products = catalog.map((product) =>
      product.id === "chocolate-chunk"
        ? { ...product, active: false }
        : product,
    );
    const compare = (input = products) =>
      rankRecommendations(profile, behaviorFor(rows), emptyHistory, now, input);
    expect(compare().candidates[0]?.cookie).toBe("double-chocolate");
    expect(compare([...products].reverse())).toMatchObject({
      candidates: compare().candidates,
    });
    expect(
      compare(products.filter(({ category }) => category !== "cookie"))
        .candidates,
    ).toEqual([]);
    expect(
      compare(catalog.filter(({ id }) => id !== "cappuccino")).candidates[0]
        ?.drink,
    ).toBe("latte");
  });

  it("keeps identity across language, profile and refresh, expires precisely, and issues only one demo offer", () => {
    const rows = scenario("coffee");
    const { history, rec } = selected(rows);
    expect(history.offer?.percent).toBe(15);
    expect(offerStatus(history, profile, behaviorFor(rows), now)).toBe(
      "eligible",
    );
    const changed = {
      ...profile,
      nickname: "Nour",
      settings: { ...profile.settings, language: "ar" as const },
    };
    expect(
      reconcileRecommendations(changed, behaviorFor(rows), history, at(1)),
    ).toBe(history);
    expect(activeRecommendation(history, at(policy.validity - 1))?.id).toBe(
      rec.id,
    );
    expect(activeRecommendation(history, at(policy.validity))).toBeNull();
    const renewed = reconcileRecommendations(
      profile,
      behaviorFor(rows, at(policy.validity)),
      history,
      at(policy.validity),
    );
    expect(renewed.offer).toBe(history.offer);
    expect(
      offerStatus(renewed, profile, behaviorFor(rows), at(policy.validity)),
    ).toBe("expired");
    expect(
      offerStatus(
        history,
        profile,
        behaviorFor([...rows, entry("first", 1)], at(2)),
        at(2),
      ),
    ).toBe("ineligible");
  });

  it("honors dismissals and frequency limits at their exact boundaries and stops on opt-out", () => {
    const rows = scenario("coffee");
    const { rec, history } = selected(rows);
    const next = recordEvent(
      profile,
      behaviorFor(rows),
      history,
      rec.id,
      "dismissed",
      "home",
      at(1),
    );
    expect(
      rankRecommendations(
        profile,
        behaviorFor(rows),
        next,
        at(policy.dismissalCooldown),
      ).rejected,
    ).toContainEqual({ cookie: rec.cookie, reason: "RECENTLY_DISMISSED" });
    expect(
      rankRecommendations(
        profile,
        behaviorFor(rows),
        next,
        at(policy.dismissalCooldown + 1),
      ).candidates[0]?.cookie,
    ).toBe(rec.cookie);
    const disabled = {
      ...profile,
      settings: { ...profile.settings, recommendations: false },
    };
    const closed = reconcileRecommendations(
      disabled,
      behaviorFor(rows),
      history,
      at(1),
    );
    expect(activeRecommendation(closed, at(1))).toBeNull();
    expect(
      recordEvent(
        disabled,
        behaviorFor(rows),
        closed,
        rec.id,
        "clicked",
        "home",
        at(2),
      ),
    ).toBe(closed);
    expect(
      rankRecommendations(
        profile,
        behaviorFor(rows),
        closed,
        at(policy.equivalentInterval - 1),
      ).candidates[0]?.cookie,
    ).not.toBe(rec.cookie);
    expect(
      rankRecommendations(
        profile,
        behaviorFor(rows),
        closed,
        at(policy.equivalentInterval),
      ).candidates[0]?.cookie,
    ).toBe(rec.cookie);
  });
});

describe("tracking and attribution", () => {
  it("deduplicates each surface, saves and unsaves independently, and excludes expired interactions", () => {
    const { history, rec } = selected();
    const behavior = behaviorFor();
    let next = recordEvent(
      profile,
      behavior,
      history,
      rec.id,
      "impression",
      "home",
      at(1000),
    );
    expect(
      recordEvent(
        profile,
        behavior,
        next,
        rec.id,
        "impression",
        "home",
        at(2000),
      ),
    ).toBe(next);
    next = recordEvent(
      profile,
      behavior,
      next,
      rec.id,
      "impression",
      "details",
      at(2500),
    );
    next = recordEvent(
      profile,
      behavior,
      next,
      rec.id,
      "clicked",
      "home",
      at(3000),
    );
    expect(
      recordEvent(profile, behavior, next, rec.id, "clicked", "home", at(3001)),
    ).toBe(next);
    next = recordEvent(
      profile,
      behavior,
      next,
      rec.id,
      "saved",
      "details",
      at(3200),
    );
    expect(saved(next, rec.id)).toBe(true);
    next = recordEvent(
      profile,
      behavior,
      next,
      rec.id,
      "unsaved",
      "details",
      at(3300),
    );
    expect(saved(next, rec.id)).toBe(false);
    expect(
      recordEvent(
        profile,
        behavior,
        next,
        rec.id,
        "clicked",
        "details",
        rec.expiresAt,
      ),
    ).toBe(next);
    expect(metrics(next, [])).toMatchObject({
      generated: 1,
      viewed: 1,
      impressions: 2,
      clicked: 1,
      clicks: 1,
      clickRate: 1,
      conversionRate: 0,
    });
  });

  it("uses click over impression, one attribution per transaction, 7-day boundary, and true purchase chronology", () => {
    const rows = scenario("coffee");
    const { history, rec } = selected(rows);
    let next = recordEvent(
      profile,
      behaviorFor(rows),
      history,
      rec.id,
      "clicked",
      "home",
      at(2000),
    );
    next = recordEvent(
      profile,
      behaviorFor(rows),
      next,
      rec.id,
      "impression",
      "details",
      at(3000),
    );
    const before = entry("before", -1);
    const pairing = entry("match", 4000);
    const cookieOnly = entry("cookieonly", 5000, {
      items: [{ productId: "chocolate-chunk", quantity: 2 }],
    });
    const edge = entry("edge", policy.attributionWindow + 2000);
    const after = entry("after", policy.attributionWindow + 3001);
    const foreign = entry("foreign", 4250, {}, foreignId);
    const pending = entry("pending", 4500, { verificationStatus: "pending" });
    const data = [pairing, cookieOnly, edge, after, pending, foreign];
    const results = attributePurchases(
      customerId,
      behaviorFor([...rows, ...data], at(policy.attributionWindow + 4000)),
      next,
    );
    expect(
      results.map((row) => [
        row.purchaseId,
        row.kind,
        row.fullPairing,
        row.firstCookie,
        row.offerMatch,
      ]),
    ).toEqual([
      ["match", "click-through", true, true, true],
      ["cookieonly", "click-through", false, false, false],
      ["edge", "click-through", true, false, false],
    ]);
    expect(
      attributePurchases(
        customerId,
        behaviorFor([...rows, before, pairing], at(5000)),
        next,
      ),
    ).toMatchObject([
      { purchaseId: "match", firstCookie: false, offerMatch: false },
    ]);
    expect(
      attributePurchases(
        customerId,
        behaviorFor([...rows, { ...pairing, status: "refunded" }], at(5000)),
        next,
      ),
    ).toEqual([]);
    expect(metrics(next, results)).toMatchObject({
      attributed: 3,
      firstCookie: 1,
      repeatCookie: 2,
      conversionRate: 1,
      clickConversionRate: 1,
    });
    expect(metrics(emptyHistory, [])).toMatchObject({
      clickRate: 0,
      conversionRate: 0,
      clickConversionRate: 0,
    });
  });
});

it("chooses one primary attribution when multiple pairings match the same purchase", () => {
  const rows = scenario("coffee");
  const behavior = behaviorFor(rows);
  const { rec, history } = selected(rows);
  let state = recordEvent(
    profile,
    behavior,
    history,
    rec.id,
    "clicked",
    "home",
    at(1000),
  );
  const second = { ...rec, id: "r-second", generatedAt: at(2000) };
  state = {
    ...state,
    recommendations: [{ ...rec, supersededAt: at(2000) }, second],
  };
  state = recordEvent(
    profile,
    behavior,
    state,
    second.id,
    "impression",
    "details",
    at(3000),
  );
  const checked = behaviorFor([...rows, entry("pair", 5000)], at(6000));
  expect(attributePurchases(customerId, checked, state)).toMatchObject([
    { recommendationId: rec.id, kind: "click-through", offerMatch: false },
  ]);
  state = recordEvent(
    profile,
    behavior,
    state,
    second.id,
    "clicked",
    "discovery",
    at(4000),
  );
  expect(attributePurchases(customerId, checked, state)).toMatchObject([
    { recommendationId: second.id, kind: "click-through", offerMatch: false },
  ]);
});

describe("local recommendation storage", () => {
  it("restores saved state, campaign and events, reconciles purchases, and isolates profile reset", () => {
    const port = storage();
    const create = () =>
      createRecommendationRepository(
        () => port,
        () => now,
      );
    const repo = create();
    const rows = scenario("coffee");
    const behavior = behaviorFor(rows);
    const another = profileFixture(foreignId);
    repo.reconcile(profile, behavior);
    repo.reconcile(another, behaviorFor());
    const rec = repo.get(profile.id).recommendations[0];
    if (!rec) throw new Error("Missing fixture");
    expect(repo.get(another.id).recommendations[0]?.id).not.toBe(rec.id);
    repo.track(profile, behavior, rec.id, "saved", "details", at(1));
    repo.track(profile, behavior, rec.id, "clicked", "home", at(2));
    repo.reconcile(profile, behavior, at(3));
    const restored = create();
    expect(restored.get(profile.id)).toEqual(repo.get(profile.id));
    expect(saved(restored.get(profile.id), rec.id)).toBe(true);
    const after = behaviorFor([...rows, entry("match", 5000)], at(6000));
    restored.reconcile(profile, after, at(6000));
    expect(activeRecommendation(restored.get(profile.id), at(6000))?.type).toBe(
      "first-to-repeat",
    );
    expect(
      attributePurchases(profile.id, after, create().get(profile.id)),
    ).toHaveLength(1);
    expect(
      attributePurchases(profile.id, behavior, create().get(profile.id)),
    ).toHaveLength(0);
    expect(restored.reset(profile.id, () => false)).toBe(false);
    expect(create().get(profile.id).offer).not.toBeNull();
    expect(restored.reset(profile.id)).toBe(true);
    expect(create().get(profile.id)).toEqual(emptyHistory);
    expect(create().get(another.id).recommendations).toHaveLength(1);
  });

  it("reports malformed/unsupported storage and supports session-only fallback", () => {
    const port = storage();
    port.setItem(recommendationStorageKey, "{");
    expect(
      createRecommendationRepository(() => port).getSnapshot().invalid,
    ).toBe(true);
    port.setItem(recommendationStorageKey, '{"schemaVersion":92}');
    const repo = createRecommendationRepository(
      () => port,
      () => now,
    );
    repo.reconcile(profile, behaviorFor());
    expect(repo.getSnapshot()).toMatchObject({
      invalid: true,
      storage: "write-error",
    });
    expect(port.getItem(recommendationStorageKey)).toBe('{"schemaVersion":92}');
    const fallback = createRecommendationRepository(
      () => {
        throw new Error("storage blocked");
      },
      () => now,
    );
    fallback.reconcile(profile, behaviorFor());
    expect(fallback.getSnapshot().storage).toBe("unavailable");
    expect(fallback.get(profile.id).recommendations).toHaveLength(1);
  });
});
