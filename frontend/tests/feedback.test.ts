import { describe, expect, it } from "vitest";
import type { CustomerProfile } from "../src/features/customer/customer";
import { createCustomerRepository } from "../src/features/customer/customerRepository";
import { feedbackAnalytics } from "../src/features/feedback/analytics";
import {
  emptyFeedback,
  experiencesFrom,
  experienceStates,
  feedbackDay,
  feedbackPolicy,
  parseInput,
  selectPrompt,
} from "../src/features/feedback/domain";
import {
  createFeedbackRepository,
  feedbackStorageKey,
} from "../src/features/feedback/repository";
import { analyzeTaste } from "../src/features/feedback/taste";
import { analyzePurchases } from "../src/features/purchases/behavior";
import { buildPurchase } from "../src/features/purchases/purchase";
import type {
  Purchase,
  PurchaseInput,
} from "../src/features/purchases/purchase";
import { scenarioPurchases } from "../src/features/purchases/scenarios";
import {
  activeRecommendation,
  emptyHistory,
  offerStatus,
  rankRecommendations,
  reconcileRecommendations,
} from "../src/features/recommendations/engine";
import {
  attributePurchases,
  recordEvent,
} from "../src/features/recommendations/tracking";

const id = "demo-feedback-customer";
const foreign = "demo-feedback-foreign";
const now = "2026-12-08T12:00:00.000Z";
const at = (ms: number) => new Date(Date.parse(now) + ms).toISOString();
const chocolate = "chocolate-chunk";
const oat = "oat-cookie";
const double = "double-chocolate";
const rating = (value: number) => ({ rating: value, reasons: [], comment: "" });

function storage() {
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
}
function customerFixture() {
  const port = storage();
  const repository = createCustomerRepository(
    () => port,
    () => now,
    () => id,
  );
  const draft = repository.begin("en", null);
  for (const step of ["identity", "drink", "cookies", "preferences"] as const) {
    repository.saveDraft(
      step,
      {
        ...draft,
        declared: {
          favoriteDrink: "cappuccino",
          cookieExperience: "once",
          favoriteCookie: chocolate,
        },
        settings: { ...draft.settings, recommendations: true },
      },
      true,
    );
  }
  const profile = repository.complete();
  if (profile?.kind !== "profile") throw new Error("Missing fixture profile");
  return { repository, profile, port };
}
const profile = customerFixture().profile;
function purchase(
  purchaseId: string,
  products = [chocolate],
  ms = -2 * feedbackDay,
  owner = id,
  overrides: Partial<PurchaseInput> = {},
) {
  const value = buildPurchase(
    {
      branchId: "academy",
      discountMinorUnits: 0,
      status: "completed",
      verificationStatus: "verified",
      items: products.map((productId) => ({
        productId,
        quantity: productId === chocolate ? 3 : 1,
      })),
      purchasedAt: at(ms),
      ...overrides,
    },
    owner,
    purchaseId,
    at(ms),
  );
  if (!value) throw new Error("Invalid fixture purchase");
  return value;
}
function fixture(initial: Purchase[] = []) {
  let purchases = initial;
  let current: CustomerProfile | null = profile;
  let time = now;
  let count = 0;
  const port = storage();
  const scope = () => ({ profile: current, purchases });
  const restore = () =>
    createFeedbackRepository(
      scope,
      () => port,
      () => time,
      () => "feedback-fixture-" + ++count,
    );
  const repo = restore();
  return {
    repo,
    restore,
    port,
    scope,
    clock: (value: string) => {
      time = value;
    },
    owner: (value: CustomerProfile | null) => {
      current = value;
    },
    change(next: Purchase[]) {
      purchases = next;
      repo.reconcile(id, purchases);
    },
    write(
      purchaseId: string,
      productId: string,
      value: number,
      expectedId?: string,
    ) {
      return repo.write(id, purchaseId, productId, rating(value), expectedId);
    },
    taste() {
      return analyzeTaste(
        profile,
        analyzePurchases(purchases, id, time),
        repo.get(id),
        time,
      );
    },
  };
}

describe("feedback identity, eligibility and timing", () => {
  it.each([1, 2, 3, 4, 5])(
    "accepts integer rating %s with empty reasons and comment",
    (value) => {
      expect(parseInput(rating(value))).toEqual(rating(value));
    },
  );
  it.each([0, 6, 2.5, "5", null, NaN, Infinity])(
    "rejects unsupported rating %s",
    (value) => {
      expect(parseInput({ ...rating(5), rating: value })).toBeNull();
    },
  );
  it("preserves mixed reasons and plain text, rejects malformed and oversized input", () => {
    const input = {
      ...rating(2),
      reasons: [
        { code: "taste", sentiment: "positive" },
        { code: "taste", sentiment: "improvement" },
      ],
      comment: "  <strong>personal opinion</strong>  ",
    };
    expect(parseInput(input)).toEqual({
      ...input,
      comment: input.comment.trim(),
    });
    for (const reason of [
      null,
      { code: "unknown", sentiment: "positive" },
      { code: "taste", sentiment: "negative" },
    ]) {
      expect(parseInput({ ...input, reasons: [reason] })).toBeNull();
    }
    expect(
      parseInput({ ...input, reasons: [input.reasons[0], input.reasons[0]] }),
    ).toBeNull();
    expect(
      parseInput({
        ...input,
        comment: "a".repeat(feedbackPolicy.commentLimit),
      }),
    ).not.toBeNull();
    expect(
      parseInput({
        ...input,
        comment: "a".repeat(feedbackPolicy.commentLimit + 1),
      }),
    ).toBeNull();
    expect(parseInput({ ...input, comment: { html: "a" } })).toBeNull();
  });
  it("uses one historical cookie experience per purchase-product, scoped to eligible purchases", () => {
    const base = purchase("historical");
    const historical = {
      ...base,
      items: base.items.map((item) => ({ ...item, productId: "old-cookie" })),
    };
    const rows = [
      purchase("multiple", [chocolate, oat]),
      historical,
      purchase("drink", ["latte"]),
      purchase("foreign", [chocolate], -feedbackDay, foreign),
      purchase("pending", [chocolate], -feedbackDay, id, {
        verificationStatus: "pending",
      }),
      purchase("rejected", [chocolate], -feedbackDay, id, {
        verificationStatus: "rejected",
      }),
      purchase("cancelled", [chocolate], -feedbackDay, id, {
        status: "cancelled",
      }),
      purchase("refund", [chocolate], -feedbackDay, id, { status: "refunded" }),
      { ...purchase("invalid"), totalMinorUnits: 9 },
    ];
    const f = fixture(rows);
    expect(f.taste().pending.map(({ item }) => item.productId)).toEqual([
      "old-cookie",
      chocolate,
      oat,
    ]);
    expect(f.write("multiple", double, 5)).toBe("invalid");
    expect(f.write("foreign", chocolate, 5)).toBe("invalid");
    expect(f.write("historical", "old-cookie", 5)).toBe("saved");
    f.owner(null);
    expect(f.write("multiple", oat, 5)).toBe("invalid");
  });
  it("delays prompts, prioritizes an unrated first experience, then recent stable ties", () => {
    const first = purchase(
      "first",
      [chocolate, oat],
      -feedbackPolicy.promptDelay + 1,
    );
    const recent = purchase(
      "recent",
      [double],
      -feedbackPolicy.promptDelay + 20,
    );
    const f = fixture([first, recent]);
    expect(selectPrompt(f.taste().pending, [], now)).toBeNull();
    f.clock(at(20));
    const pending = f.taste().pending;
    expect(selectPrompt(pending, [], at(20))?.item.productId).toBe(chocolate);
    expect(f.repo.prompt(id, "first", chocolate, "later")).toBe("saved");
    expect(
      selectPrompt(pending, f.restore().get(id).prompts, at(20))?.item
        .productId,
    ).toBe(oat);
    f.repo.prompt(id, "first", oat, "skipped");
    expect(
      selectPrompt(pending, f.repo.get(id).prompts, at(20))?.item.productId,
    ).toBe(double);
    expect(
      selectPrompt(pending, f.repo.get(id).prompts, at(20 + feedbackDay))?.item
        .productId,
    ).toBe(chocolate);
    expect(
      selectPrompt(pending, f.repo.get(id).prompts, at(7 * feedbackDay)),
    ).toBeNull();
    expect(f.write("first", oat, 4)).toBe("saved");
  });
  it("keeps identity through editing, rejects duplicate creation, and suppresses reminders on removal", () => {
    const f = fixture([purchase("first")]);
    expect(f.write("first", chocolate, 2)).toBe("saved");
    expect(f.write("first", chocolate, 2)).toBe("duplicate");
    const original = f.repo.get(id).feedback[0];
    f.clock(at(1));
    expect(f.write("first", chocolate, 5, original?.feedbackId)).toBe("saved");
    expect(f.restore().get(id).feedback).toEqual([
      { ...original, rating: 5, updatedAt: at(1) },
    ]);
    expect(f.taste().ratingSummary).toMatchObject({
      count: 1,
      positive: 1,
      negative: 0,
      average: 5,
    });
    expect(f.repo.remove(id, original?.feedbackId ?? "")).toBe("saved");
    expect(f.taste().pending).toHaveLength(1);
    expect(f.repo.get(id).prompts[0]?.action).toBe("removed");
    expect(
      selectPrompt(f.taste().pending, f.repo.get(id).prompts, at(1)),
    ).toBeNull();
  });
  it("does not attach prior feedback to a regenerated copy of the same scenario", () => {
    const original = scenarioPurchases("first-cookie", id, now);
    const f = fixture(original);
    const sale = original.at(-1);
    if (!sale) throw new Error("Missing scenario purchase");
    expect(f.write(sale.purchaseId, chocolate, 5)).toBe("saved");
    f.change(scenarioPurchases("first-cookie", id, at(1)));
    expect(f.repo.get(id)).toEqual(emptyFeedback);
    expect(f.taste().pending).toHaveLength(1);
  });
  it("restores eligible feedback after status recovery and removes orphans on replacement", () => {
    const row = purchase("first");
    const f = fixture([row]);
    f.write("first", chocolate, 5);
    f.change([{ ...row, status: "refunded" }]);
    expect(f.taste().ratingSummary.count).toBe(0);
    expect(f.taste().invalidated).toHaveLength(1);
    expect(
      feedbackAnalytics(f.scope().purchases, { [id]: f.repo.get(id) }, now)
        .count,
    ).toBe(0);
    f.change([row]);
    expect(f.taste().valid).toHaveLength(1);
    f.change([purchase("replacement")]);
    expect(f.repo.get(id)).toEqual(emptyFeedback);
  });
  it("handles malformed, duplicate and unsupported storage and preserves session state", () => {
    const f = fixture([purchase("first")]);
    f.port.setItem(feedbackStorageKey, "{");
    expect(f.restore().getSnapshot().invalid).toBe(true);
    f.port.setItem(feedbackStorageKey, '{"schemaVersion":2,"customers":{}}');
    const unsupported = f.restore();
    expect(unsupported.write(id, "first", chocolate, rating(5))).toBe(
      "session",
    );
    expect(f.port.getItem(feedbackStorageKey)).toContain('"schemaVersion":2');
    const unavailable = createFeedbackRepository(
      f.scope,
      () => {
        throw new Error("Unavailable");
      },
      () => now,
      () => "feedback-session-only",
    );
    expect(unavailable.write(id, "first", chocolate, rating(5))).toBe(
      "session",
    );
    expect(unavailable.get(id).feedback).toHaveLength(1);
    expect(unavailable.getSnapshot().storage).toBe("unavailable");
    const review = unavailable.get(id).feedback[0];
    f.port.setItem(
      feedbackStorageKey,
      JSON.stringify({
        schemaVersion: 1,
        customers: { [id]: { feedback: [review, review], prompts: [] } },
      }),
    );
    expect(f.restore().getSnapshot().invalid).toBe(true);
    expect(f.restore().get(id)).toEqual(emptyFeedback);
  });
  it("scopes feedback, prompts and reset and rolls storage back when another component fails", () => {
    const f = fixture([
      purchase("first"),
      purchase("foreign", [oat], -feedbackDay, foreign),
    ]);
    f.write("first", chocolate, 4);
    f.owner({ ...profile, id: foreign });
    expect(f.repo.write(foreign, "foreign", oat, rating(5))).toBe("saved");
    expect(
      f.repo.remove(id, f.repo.get(id).feedback[0]?.feedbackId ?? ""),
    ).toBe("invalid");
    expect(f.repo.reset(id, () => false)).toBe(false);
    expect(f.restore().get(id).feedback).toHaveLength(1);
    expect(f.repo.reset(id)).toBe(true);
    expect(f.restore().get(id)).toEqual(emptyFeedback);
    expect(f.restore().get(foreign).feedback).toHaveLength(1);
  });
});

describe("taste, ranking and local satisfaction", () => {
  it("separates observed, highest-rated, and explicitly selected cookies with sample strengths", () => {
    const rows = [
      purchase("a"),
      purchase("b"),
      purchase("c"),
      purchase("d", [double]),
      purchase("e", [oat]),
    ];
    const f = fixture(rows);
    for (const [key, value] of [
      ["a", 5],
      ["b", 3],
      ["c", 4],
    ] as const)
      f.write(key, chocolate, value);
    f.write("d", double, 5);
    const customer = customerFixture();
    expect(customer.repository.selectFavorite(id, oat)).toBe(true);
    customer.repository.syncLanguage("ar");
    const selected = customer.repository.getSnapshot().record;
    if (selected?.kind !== "profile")
      throw new Error("Missing selected favorite");
    const taste = analyzeTaste(
      selected,
      analyzePurchases(rows, id, now),
      f.repo.get(id),
      now,
    );
    expect(taste.mostPurchased?.productId).toBe(chocolate);
    expect(taste.highest?.id).toBe(double);
    expect(taste.explicitFavorite).toBe(oat);
    expect(taste.ratedProducts).toBe(2);
    expect(taste.products.find(({ id }) => id === chocolate)).toMatchObject({
      evidence: "established",
      ratings: { count: 3, average: 4 },
    });
    expect(taste.products.find(({ id }) => id === double)?.evidence).toBe(
      "emerging",
    );
    expect(taste.products.find(({ id }) => id === oat)?.evidence).toBe("none");
    const review = f.repo
      .get(id)
      .feedback.find(({ purchaseId }) => purchaseId === "b");
    f.write("b", chocolate, 5, review?.feedbackId);
    expect(
      f.taste().products.find(({ id }) => id === chocolate)?.ratings.average,
    ).toBeCloseTo(4.67, 2);
  });
  it("breaks equal averages by sample count, then recent feedback and stable product ID", () => {
    const f = fixture([
      purchase("one", [chocolate, double, oat]),
      purchase("two", [double]),
    ]);
    for (const cookie of [chocolate, double, oat]) f.write("one", cookie, 5);
    expect(f.taste().highest?.id).toBe(chocolate);
    f.clock(at(1));
    const oatReview = f.repo
      .get(id)
      .feedback.find(({ productId }) => productId === oat);
    f.write("one", oat, 5, oatReview?.feedbackId);
    expect(f.taste().highest?.id).toBe(oat);
    f.write("two", double, 5);
    expect(f.taste().highest?.id).toBe(double);
  });
  it("ranks positive feedback and keeps the tracking identity for live explanation changes", () => {
    const rows = [purchase("first", [chocolate, double])];
    const f = fixture(rows);
    const behavior = analyzePurchases(rows, id, now);
    const initial = reconcileRecommendations(
      profile,
      behavior,
      emptyHistory,
      now,
    );
    const active = activeRecommendation(initial, now);
    f.write("first", chocolate, 5);
    const evidence = f.taste().evidence;
    const ranked = rankRecommendations(
      profile,
      behavior,
      initial,
      now,
      undefined,
      undefined,
      evidence,
    );
    expect(ranked.candidates[0]?.reasons).toContain("POSITIVE_COOKIE_FEEDBACK");
    expect(
      reconcileRecommendations(
        profile,
        behavior,
        initial,
        now,
        undefined,
        undefined,
        evidence,
      ),
    ).toBe(initial);
    expect(activeRecommendation(initial, now)?.id).toBe(active?.id);
    expect(initial.recommendations[0]?.reasons).not.toContain(
      "POSITIVE_COOKIE_FEEDBACK",
    );
    expect(
      rankRecommendations(
        {
          ...profile,
          settings: { ...profile.settings, recommendations: false },
        },
        behavior,
        initial,
        now,
        undefined,
        undefined,
        evidence,
      ).candidates,
    ).toEqual([]);
    expect(
      rankRecommendations(
        profile,
        behavior,
        initial,
        now,
        undefined,
        undefined,
        { ...evidence, customerId: foreign },
      ).candidates[0]?.reasons,
    ).not.toContain("POSITIVE_COOKIE_FEEDBACK");
  });
  it("supersedes disliked recommendations, honors conflict, handles all excluded and expires avoidance", () => {
    const rows = [purchase("first", [chocolate, double, oat])];
    const f = fixture(rows);
    const favorite = {
      ...profile,
      declared: {
        ...profile.declared,
        favoriteCookieSelection: {
          source: "cookie-experience-selection" as const,
          at: now,
        },
      },
    };
    const behavior = analyzePurchases(rows, id, now);
    const initial = reconcileRecommendations(
      favorite,
      behavior,
      emptyHistory,
      now,
    );
    f.write("first", chocolate, 2);
    f.write("first", double, 3);
    const evidence = f.taste().evidence;
    const next = reconcileRecommendations(
      favorite,
      behavior,
      initial,
      now,
      undefined,
      undefined,
      evidence,
    );
    const active = activeRecommendation(next, now);
    expect(active?.cookie).toBe(double);
    expect(active?.reasons).toContain("NEUTRAL_COOKIE_FEEDBACK");
    expect(active?.reasons).toContain("FEEDBACK_BASED_ALTERNATIVE");
    expect(next.recommendations[0]?.supersededAt).toBe(now);
    f.write("first", oat, 1);
    const record = f.repo
      .get(id)
      .feedback.find(({ productId }) => productId === double);
    f.write("first", double, 2, record?.feedbackId);
    const excluded = rankRecommendations(
      favorite,
      behavior,
      next,
      now,
      undefined,
      undefined,
      f.taste().evidence,
    );
    expect(excluded.candidates).toEqual([]);
    expect(
      excluded.rejected.filter(
        ({ reason }) => reason === "RECENT_NEGATIVE_FEEDBACK_AVOIDANCE",
      ),
    ).toHaveLength(3);
    expect(excluded.rejected.at(-1)?.reason).toBe(
      "NO_ELIGIBLE_COOKIE_ALTERNATIVE",
    );
    const later = at(30 * feedbackDay);
    expect(
      rankRecommendations(
        favorite,
        behavior,
        next,
        later,
        undefined,
        undefined,
        f.taste().evidence,
      ).candidates[0]?.cookie,
    ).toBe(chocolate);
  });
  it("preserves the first offer and existing purchase attribution after a rating", () => {
    const coffees = scenarioPurchases("coffee", id, now);
    const behavior = analyzePurchases(coffees, id, now);
    let history = reconcileRecommendations(
      profile,
      behavior,
      emptyHistory,
      now,
    );
    const active = activeRecommendation(history, now);
    expect(offerStatus(history, profile, behavior, now)).toBe("eligible");
    if (!active) throw new Error("Missing first-cookie offer");
    history = recordEvent(
      profile,
      behavior,
      history,
      active.id,
      "clicked",
      "details",
      now,
    );
    const sale = purchase("sale", [chocolate, "cappuccino"], 1000);
    const rows = [...coffees, sale];
    const nextBehavior = analyzePurchases(rows, id, at(2000));
    const before = attributePurchases(id, nextBehavior, history);
    expect(before).toHaveLength(1);
    const f = fixture(rows);
    f.clock(at(2000));
    f.write("sale", chocolate, 2);
    const nextHistory = reconcileRecommendations(
      profile,
      nextBehavior,
      history,
      at(2000),
      undefined,
      undefined,
      f.taste().evidence,
    );
    expect(attributePurchases(id, nextBehavior, nextHistory)).toEqual(before);
    expect(nextBehavior.certificate.count).toBe(11);
  });
  it("uses mature purchase-product response cohorts, branch metrics, and edited observations", () => {
    const original = purchase("original", [chocolate, oat], -8 * feedbackDay);
    const late = purchase("late", [double], -8 * feedbackDay + 1);
    const f = fixture([original, late]);
    f.clock(at(-7 * feedbackDay));
    f.write("original", chocolate, 5);
    f.clock(now);
    f.write("late", double, 1);
    const recent = purchase("recent", [oat], -feedbackDay);
    f.change([original, late, recent]);
    const histories = { [id]: f.repo.get(id) };
    const metrics = feedbackAnalytics([original, late, recent], histories, now);
    expect(metrics.response).toEqual({
      count: 1,
      opportunities: 3,
      rate: 1 / 3,
    });
    expect(metrics.firstResponse).toEqual({
      count: 1,
      opportunities: 2,
      rate: 0.5,
    });
    expect(metrics.distribution).toEqual({ 1: 1, 2: 0, 3: 0, 4: 0, 5: 1 });
    expect(metrics.branches[0]).toMatchObject({
      branchId: "academy",
      average: 3,
      positiveRate: 0.5,
      count: 2,
    });
    expect(feedbackAnalytics([], {}, now).response.rate).toBeNull();
    const repeat = purchase("repeat", [chocolate], 2 * feedbackDay);
    f.change([original, late, recent, repeat]);
    const later = at(40 * feedbackDay);
    expect(
      feedbackAnalytics(f.scope().purchases, histories, later).repeat,
    ).toContainEqual({
      productId: chocolate,
      tone: "positive",
      repeated: true,
      elapsedMs: 9 * feedbackDay,
    });
    f.clock(at(3 * feedbackDay));
    const firstReview = f.repo
      .get(id)
      .feedback.find(({ purchaseId }) => purchaseId === "original");
    f.write("original", chocolate, 2, firstReview?.feedbackId);
    expect(
      feedbackAnalytics(f.scope().purchases, { [id]: f.repo.get(id) }, later)
        .repeat,
    ).toContainEqual({
      productId: chocolate,
      tone: "negative",
      repeated: false,
      elapsedMs: null,
    });
    const eligible = experiencesFrom(
      analyzePurchases(f.scope().purchases, id, later),
    );
    expect(
      experienceStates(eligible, f.repo.get(id), foreign, later).valid,
    ).toEqual([]);
  });
});
