import { feedbackPolicy, ratingTone } from "../feedback/domain.js";
import { avoidanceUntil } from "../feedback/taste.js";
import type { FeedbackEvidence } from "../feedback/taste.js";
import type { CustomerProfile } from "../customer/customer.js";
import { daysBetween } from "../purchases/businessTime.js";
import { catalog } from "../purchases/catalog.js";
import type { Category } from "../purchases/catalog.js";
import type { PurchaseBehavior } from "../purchases/behavior.js";

export const day = 86_400_000;
export type Policy = {
  version: number;
  confidentDrinks: number;
  repeatCookies: number;
  exploreCookies: number;
  reactivationDays: number;
  validity: number;
  dismissalCooldown: number;
  equivalentInterval: number;
  attributionWindow: number;
  offerValidity: number;
  offerPercent: number;
  impressionMs: number;
  impressionRatio: number;
  feedback: { five: number; four: number; favorite: number; avoidance: number };
  pairings: Readonly<Record<string, readonly string[]>>;
};
export const policy: Policy = {
  version: 1,
  confidentDrinks: 3,
  repeatCookies: 2,
  exploreCookies: 2,
  reactivationDays: 14,
  validity: 7 * day,
  dismissalCooldown: 7 * day,
  equivalentInterval: day,
  attributionWindow: 7 * day,
  offerValidity: 7 * day,
  offerPercent: 15,
  impressionMs: 1000,
  impressionRatio: 0.5,
  feedback: {
    five: 25,
    four: 15,
    favorite: 20,
    avoidance: feedbackPolicy.avoidanceWindow,
  },
  pairings: {
    cappuccino: ["chocolate-chunk", "double-chocolate", "oat-cookie"],
    latte: ["oat-cookie", "chocolate-chunk", "double-chocolate"],
    americano: ["double-chocolate", "chocolate-chunk", "oat-cookie"],
    espresso: ["chocolate-chunk", "double-chocolate", "oat-cookie"],
    mocha: ["double-chocolate", "chocolate-chunk", "oat-cookie"],
    "iced-latte": ["chocolate-chunk", "oat-cookie", "double-chocolate"],
  },
};
export const types = [
  "cold-start-discovery",
  "first-recorded-cookie-trial",
  "first-to-repeat",
  "favorite-cookie-repeat",
  "new-cookie-discovery",
  "cookie-reactivation",
] as const;
export const segments = [
  "cold-start",
  "coffee-only",
  "first-cookie",
  "repeat-cookie",
  "explorer",
  "reactivation",
  "disabled",
] as const;
export const sources = [
  "declared",
  "observed",
  "limited-observed",
  "general",
] as const;
export const reasons = [
  "OBSERVED_FAVORITE_DRINK",
  "DECLARED_FAVORITE_DRINK",
  "INSUFFICIENT_BEHAVIORAL_EVIDENCE",
  "NO_RECORDED_COOKIE_PURCHASE",
  "FIRST_COOKIE_PURCHASE",
  "REPEATED_COOKIE_PURCHASE",
  "COOKIE_NOT_RECENTLY_PURCHASED",
  "COMPATIBLE_PRODUCT_PAIRING",
  "UNTRIED_IN_RECORDED_HISTORY",
  "DECLARED_COOKIE",
  "RECORDED_COOKIE",
  "POSITIVE_COOKIE_FEEDBACK",
  "NEGATIVE_COOKIE_FEEDBACK",
  "NEUTRAL_COOKIE_FEEDBACK",
  "EXPLICIT_FAVORITE_COOKIE",
  "HIGH_RATED_COOKIE",
  "LIMITED_FEEDBACK_EVIDENCE",
  "FEEDBACK_BASED_ALTERNATIVE",
] as const;
export type RecommendationType = (typeof types)[number];
export type Segment = (typeof segments)[number];
export type EvidenceSource = (typeof sources)[number];
export type Reason = (typeof reasons)[number];
export type Candidate = {
  type: RecommendationType;
  cookie: string;
  drink: string | null;
  source: EvidenceSource;
  priority: number;
  score: number;
  reasons: Reason[];
};
export type Recommendation = Candidate & {
  id: string;
  segment: Segment;
  version: number;
  generatedAt: string;
  expiresAt: string;
  supersededAt: string | null;
};
export const surfaces = ["engine", "home", "discovery", "details"] as const;
export type Surface = (typeof surfaces)[number];
export const eventTypes = [
  "generated",
  "impression",
  "clicked",
  "saved",
  "unsaved",
  "dismissed",
  "offer-viewed",
] as const;
export type EventType = (typeof eventTypes)[number];
export type RecEvent = {
  id: string;
  recommendationId: string;
  type: EventType;
  surface: Surface;
  at: string;
};
export type Offer = {
  id: string;
  recommendationId: string;
  cookie: string;
  drink: string;
  percent: number;
  issuedAt: string;
  expiresAt: string;
};
export type History = {
  recommendations: readonly Recommendation[];
  events: readonly RecEvent[];
  offer: Offer | null;
};
export const emptyHistory: History = {
  recommendations: [],
  events: [],
  offer: null,
};
export type AvailableProduct = {
  id: string;
  category: Category;
  active: boolean;
};

export function available(
  id: string | null | undefined,
  category: Category,
  products: readonly AvailableProduct[] = catalog,
) {
  return Boolean(
    id &&
    products.some(
      (item) => item.id === id && item.category === category && item.active,
    ),
  );
}

export function segmentCustomer(
  profile: CustomerProfile,
  behavior: PurchaseBehavior,
  now: string,
  config = policy,
): Segment {
  if (!profile.settings.recommendations) return "disabled";
  if (
    behavior.lastCookieDate &&
    daysBetween(behavior.lastCookieDate, now) >= config.reactivationDays
  )
    return "reactivation";
  if (behavior.cookiePurchaseCount >= config.repeatCookies)
    return behavior.distinctCookies.length >= config.exploreCookies
      ? "explorer"
      : "repeat-cookie";
  if (behavior.cookiePurchaseCount > 0) return "first-cookie";
  if (behavior.drinkPurchaseCount >= config.confidentDrinks)
    return "coffee-only";
  return "cold-start";
}

export function resolveDrink(
  profile: CustomerProfile,
  behavior: PurchaseBehavior,
  products: readonly AvailableProduct[] = catalog,
  config = policy,
): { drink: string | null; source: EvidenceSource } {
  const observed = behavior.favoriteDrink?.item.productId ?? null;
  const declared = profile.declared.favoriteDrink;
  if (
    available(observed, "drink", products) &&
    behavior.drinkPurchaseCount >= config.confidentDrinks
  )
    return { drink: observed, source: "observed" };
  if (available(declared, "drink", products))
    return { drink: declared, source: "declared" };
  if (available(observed, "drink", products))
    return { drink: observed, source: "limited-observed" };
  return { drink: null, source: "general" };
}

export function equivalent(a: Candidate, b: Candidate) {
  return (
    a.type === b.type &&
    a.cookie === b.cookie &&
    a.drink === b.drink &&
    a.source === b.source
  );
}
export function saved(history: History, id: string) {
  return (
    history.events
      .filter(
        (event) =>
          event.recommendationId === id &&
          (event.type === "saved" || event.type === "unsaved"),
      )
      .at(-1)?.type === "saved"
  );
}
export function dismissed(history: History, id: string) {
  return history.events.find(
    (event) => event.recommendationId === id && event.type === "dismissed",
  )?.at;
}
export function isActionable(
  history: History,
  rec: Recommendation,
  behavior: PurchaseBehavior,
  now: string,
  products: readonly AvailableProduct[] = catalog,
  evidence?: FeedbackEvidence,
  config = policy,
) {
  return (
    !avoidanceUntil(
      evidence?.byCookie.get(rec.cookie)?.latest,
      now,
      config.feedback.avoidance,
    ) &&
    rec.generatedAt <= now &&
    rec.expiresAt > now &&
    !dismissed(history, rec.id) &&
    available(rec.cookie, "cookie", products) &&
    (!rec.drink || available(rec.drink, "drink", products)) &&
    !(
      rec.type === "first-recorded-cookie-trial" &&
      behavior.cookiePurchaseCount > 0
    )
  );
}
export function activeRecommendation(history: History, now: string) {
  return (
    history.recommendations
      .filter(
        (rec) =>
          !rec.supersededAt &&
          !dismissed(history, rec.id) &&
          rec.generatedAt <= now &&
          rec.expiresAt > now,
      )
      .at(-1) ?? null
  );
}
export function offerStatus(
  history: History,
  profile: CustomerProfile,
  behavior: PurchaseBehavior,
  now: string,
  products: readonly AvailableProduct[] = catalog,
) {
  const offer = history.offer;
  if (!offer) return "none";
  if (offer.expiresAt <= now) return "expired";
  const active = activeRecommendation(history, now);
  return profile.settings.recommendations &&
    !behavior.cookiePurchaseCount &&
    offer.recommendationId === active?.id &&
    available(offer.cookie, "cookie", products) &&
    available(offer.drink, "drink", products)
    ? "eligible"
    : "ineligible";
}

export function rankRecommendations(
  profile: CustomerProfile,
  behavior: PurchaseBehavior,
  history: History,
  now: string,
  products: readonly AvailableProduct[] = catalog,
  config = policy,
  evidence?: FeedbackEvidence,
) {
  const segment = segmentCustomer(profile, behavior, now, config);
  const candidates: Candidate[] = [];
  const rejected: {
    cookie: string;
    type?: RecommendationType;
    reason: string;
  }[] = [];
  if (segment === "disabled")
    return {
      segment,
      candidates,
      rejected: [{ cookie: "", reason: "PERSONALIZATION_DISABLED" }],
    };
  const { drink, source } = resolveDrink(profile, behavior, products, config);
  const pairing = drink ? (config.pairings[drink] ?? []) : [];
  const active = activeRecommendation(history, now);
  const validEvidence =
    evidence?.customerId === profile.id ? evidence : undefined;
  const cookieProducts = products.filter(
    ({ category }) => category === "cookie",
  );
  const avoided = new Set(
    cookieProducts
      .filter(
        ({ active, id }) =>
          active &&
          avoidanceUntil(
            validEvidence?.byCookie.get(id)?.latest,
            now,
            config.feedback.avoidance,
          ),
      )
      .map(({ id }) => id),
  );
  const currentTime = Date.parse(now);
  const rules: {
    type: RecommendationType;
    priority: number;
    reason: Reason;
  }[] = [];
  if (segment === "reactivation")
    rules.push({
      type: "cookie-reactivation",
      priority: 60,
      reason: "COOKIE_NOT_RECENTLY_PURCHASED",
    });
  if (segment === "coffee-only")
    rules.push({
      type: "first-recorded-cookie-trial",
      priority: 50,
      reason: "NO_RECORDED_COOKIE_PURCHASE",
    });
  if (
    segment === "first-cookie" ||
    (segment === "reactivation" && behavior.cookiePurchaseCount === 1)
  )
    rules.push({
      type: "first-to-repeat",
      priority: 40,
      reason: "FIRST_COOKIE_PURCHASE",
    });
  if (
    behavior.distinctCookies.length >= config.exploreCookies &&
    behavior.cookiePurchaseCount >= config.repeatCookies
  )
    rules.push({
      type: "new-cookie-discovery",
      priority: 30,
      reason: "UNTRIED_IN_RECORDED_HISTORY",
    });
  if (behavior.cookiePurchaseCount >= config.repeatCookies)
    rules.push({
      type: "favorite-cookie-repeat",
      priority: 20,
      reason: "REPEATED_COOKIE_PURCHASE",
    });
  if (
    behavior.cookiePurchaseCount > 0 &&
    !rules.some((rule) => rule.type === "new-cookie-discovery")
  )
    rules.push({
      type: "new-cookie-discovery",
      priority: 15,
      reason: "UNTRIED_IN_RECORDED_HISTORY",
    });
  if (segment === "cold-start")
    rules.push({
      type: "cold-start-discovery",
      priority: 10,
      reason: "INSUFFICIENT_BEHAVIORAL_EVIDENCE",
    });
  for (const product of cookieProducts) {
    if (!product.active) {
      rejected.push({ cookie: product.id, reason: "PRODUCT_UNAVAILABLE" });
      continue;
    }
    if (avoided.has(product.id)) {
      rejected.push({
        cookie: product.id,
        reason: "RECENT_NEGATIVE_FEEDBACK_AVOIDANCE",
      });
      continue;
    }
    const evidenceForCookie = validEvidence?.byCookie.get(product.id);
    const latest = evidenceForCookie?.latest;
    const tone = latest ? ratingTone(latest.rating) : null;
    const prior = history.recommendations.filter(
      (rec) => rec.cookie === product.id,
    );
    if (
      prior.some((rec) => {
        const at = dismissed(history, rec.id);
        return (
          at &&
          Date.parse(at) <= currentTime &&
          currentTime - Date.parse(at) < config.dismissalCooldown
        );
      })
    ) {
      rejected.push({ cookie: product.id, reason: "RECENTLY_DISMISSED" });
      continue;
    }
    const recorded = behavior.distinctCookies.includes(product.id);
    const declared = profile.declared.favoriteCookie === product.id;
    const favorite = behavior.favoriteCookie?.item.productId === product.id;
    const explicit =
      declared && profile.declared.favoriteCookieSelection !== undefined;
    for (const rule of rules) {
      if (
        (rule.type === "new-cookie-discovery" && recorded) ||
        ([
          "first-to-repeat",
          "favorite-cookie-repeat",
          "cookie-reactivation",
        ].includes(rule.type) &&
          !recorded)
      ) {
        rejected.push({
          cookie: product.id,
          type: rule.type,
          reason: "HISTORY_MISMATCH",
        });
        continue;
      }
      const pairIndex = pairing.indexOf(product.id);
      const reasons: Reason[] = [rule.reason];
      if (source === "observed") reasons.push("OBSERVED_FAVORITE_DRINK");
      if (source === "declared") reasons.push("DECLARED_FAVORITE_DRINK");
      if (source === "limited-observed")
        reasons.push("INSUFFICIENT_BEHAVIORAL_EVIDENCE");
      if (pairIndex >= 0) reasons.push("COMPATIBLE_PRODUCT_PAIRING");
      if (declared) reasons.push("DECLARED_COOKIE");
      if (recorded) reasons.push("RECORDED_COOKIE");
      if (explicit) reasons.push("EXPLICIT_FAVORITE_COOKIE");
      if (tone === "positive") reasons.push("POSITIVE_COOKIE_FEEDBACK");
      if (tone === "neutral") reasons.push("NEUTRAL_COOKIE_FEEDBACK");
      if (tone === "negative") reasons.push("NEGATIVE_COOKIE_FEEDBACK");
      if (validEvidence?.highest === product.id && tone === "positive")
        reasons.push("HIGH_RATED_COOKIE");
      if (
        evidenceForCookie &&
        evidenceForCookie.count < feedbackPolicy.establishedRatings
      )
        reasons.push("LIMITED_FEEDBACK_EVIDENCE");
      if (avoided.size) reasons.push("FEEDBACK_BASED_ALTERNATIVE");
      const score =
        (pairIndex < 0 ? 0 : (pairing.length - pairIndex) * 4) +
        (favorite ? 24 : 0) +
        (explicit ? config.feedback.favorite : declared ? 5 : 0) +
        (latest?.rating === 5
          ? config.feedback.five
          : latest?.rating === 4
            ? config.feedback.four
            : 0) +
        (!drink && product.id === "chocolate-chunk" ? 1 : 0);
      const candidate = {
        type: rule.type,
        priority: rule.priority,
        score,
        cookie: product.id,
        drink,
        source,
        reasons,
      };
      if (
        !(active && equivalent(active, candidate)) &&
        prior.some(
          (rec) =>
            equivalent(rec, candidate) &&
            rec.generatedAt <= now &&
            currentTime - Date.parse(rec.generatedAt) <
              config.equivalentInterval,
        )
      ) {
        rejected.push({
          cookie: product.id,
          type: rule.type,
          reason: "FREQUENCY_LIMIT",
        });
        continue;
      }
      candidates.push(candidate);
    }
  }
  candidates.sort(
    (a, b) =>
      b.priority - a.priority ||
      b.score - a.score ||
      a.cookie.localeCompare(b.cookie, "en") ||
      a.type.localeCompare(b.type, "en"),
  );
  if (avoided.size && !candidates.length)
    rejected.push({ cookie: "", reason: "NO_ELIGIBLE_COOKIE_ALTERNATIVE" });
  return { segment, candidates, rejected };
}

function after(timestamp: string, duration: number) {
  return new Date(Date.parse(timestamp) + duration).toISOString();
}

export function reconcileRecommendations(
  profile: CustomerProfile,
  behavior: PurchaseBehavior,
  history: History,
  now: string,
  products: readonly AvailableProduct[] = catalog,
  config = policy,
  evidence?: FeedbackEvidence,
): History {
  if (!profile.settings.recommendations) {
    const current = activeRecommendation(history, now);
    return current
      ? {
          ...history,
          recommendations: history.recommendations.map((rec) =>
            rec === current ? { ...rec, supersededAt: now } : rec,
          ),
        }
      : history;
  }
  const decision = rankRecommendations(
    profile,
    behavior,
    history,
    now,
    products,
    config,
    evidence,
  );
  const candidate = decision.candidates[0];
  const current = activeRecommendation(history, now);
  if (
    current &&
    candidate &&
    equivalent(current, candidate) &&
    current.version === config.version
  )
    return history;
  if (!candidate && !current) return history;
  const recommendations = history.recommendations.map((row) =>
    row === current ? { ...row, supersededAt: now } : row,
  );
  if (!candidate) return { ...history, recommendations };
  const id = `r-${profile.id.slice(5)}-${Date.parse(now).toString(36)}-${history.recommendations.length + 1}`;
  const rec: Recommendation = {
    ...candidate,
    id,
    segment: decision.segment,
    version: config.version,
    generatedAt: now,
    expiresAt: after(now, config.validity),
    supersededAt: null,
  };
  const offer =
    history.offer ??
    (config.offerPercent > 0 &&
    candidate.type === "first-recorded-cookie-trial" &&
    candidate.drink &&
    candidate.reasons.includes("COMPATIBLE_PRODUCT_PAIRING")
      ? {
          id: `o-${id}`,
          recommendationId: id,
          cookie: candidate.cookie,
          drink: candidate.drink,
          percent: config.offerPercent,
          issuedAt: now,
          expiresAt: after(now, config.offerValidity),
        }
      : null);
  return {
    recommendations: [...recommendations, rec],
    events: [
      ...history.events,
      {
        id: `${id}-generated`,
        recommendationId: id,
        type: "generated",
        surface: "engine",
        at: now,
      },
    ],
    offer,
  };
}
