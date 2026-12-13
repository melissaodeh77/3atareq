import type { PurchaseBehavior } from "../purchases/behavior.js";
import type { CustomerProfile } from "../customer/customer.js";
import type { FeedbackEvidence } from "../feedback/taste.js";
import {
  dismissed,
  isActionable,
  offerStatus,
  policy,
  saved,
} from "./engine.js";
import type {
  AvailableProduct,
  EventType,
  History,
  RecEvent,
  Surface,
} from "./engine.js";

export function recordEvent(
  profile: CustomerProfile,
  behavior: PurchaseBehavior,
  history: History,
  recommendationId: string,
  type: Exclude<EventType, "generated">,
  surface: Exclude<Surface, "engine">,
  now: string,
  evidence?: FeedbackEvidence,
  products?: readonly AvailableProduct[],
  config = policy,
): History {
  if (!profile.settings.recommendations) return history;
  const rec = history.recommendations.find(
    (item) => item.id === recommendationId,
  );
  if (
    !rec ||
    !isActionable(
      history,
      rec,
      behavior,
      now,
      products,
      evidence?.customerId === profile.id ? evidence : undefined,
      config,
    ) ||
    (rec.supersededAt && !saved(history, rec.id))
  )
    return history;
  if (
    type === "offer-viewed" &&
    (history.offer?.recommendationId !== rec.id ||
      offerStatus(history, profile, behavior, now, products) !== "eligible")
  )
    return history;
  if (type === "saved" && saved(history, rec.id)) return history;
  if (type === "unsaved" && !saved(history, rec.id)) return history;
  if (
    type !== "saved" &&
    type !== "unsaved" &&
    history.events.some(
      (event) =>
        event.recommendationId === rec.id &&
        event.type === type &&
        event.surface === surface,
    )
  )
    return history;
  const event = {
    id: `${rec.id}-e${history.events.length + 1}`,
    recommendationId,
    type,
    surface,
    at: now,
  };
  return { ...history, events: [...history.events, event] };
}

export function attributePurchases(
  customerId: string,
  behavior: PurchaseBehavior,
  history: History,
  config = policy,
  attributionWindowFor: (
    rec: History["recommendations"][number],
  ) => number = () => config.attributionWindow,
) {
  const touches = new Map<string, RecEvent[]>();
  for (const event of history.events) {
    if (event.type !== "clicked" && event.type !== "impression") continue;
    const existing = touches.get(event.recommendationId);
    if (existing) existing.push(event);
    else touches.set(event.recommendationId, [event]);
  }
  return behavior.eligible.flatMap((purchase) => {
    if (purchase.customerId !== customerId) return [];
    const matches = history.recommendations
      .flatMap((rec) => {
        const cookie = purchase.items.some(
          (item) => item.category === "cookie" && item.productId === rec.cookie,
        );
        const removed = dismissed(history, rec.id);
        if (!cookie || (removed && removed <= purchase.purchasedAt)) return [];
        const touch = (touches.get(rec.id) ?? [])
          .filter(
            (event) =>
              event.at >= rec.generatedAt &&
              event.at < rec.expiresAt &&
              event.at < purchase.purchasedAt &&
              Date.parse(purchase.purchasedAt) - Date.parse(event.at) <=
                attributionWindowFor(rec),
          )
          .sort(compareTouch)[0];
        return touch ? [{ rec, touch }] : [];
      })
      .sort(
        (a, b) =>
          compareTouch(a.touch, b.touch) ||
          a.rec.id.localeCompare(b.rec.id, "en"),
      );
    const winner = matches[0];
    if (!winner) return [];
    const { rec, touch } = winner;
    const pairing = Boolean(
      rec.drink &&
      purchase.items.some(
        (item) => item.category === "drink" && item.productId === rec.drink,
      ),
    );
    const first =
      behavior.firstCookiePurchase?.purchaseId === purchase.purchaseId;
    const offer = history.offer;
    return [
      {
        purchaseId: purchase.purchaseId,
        customerId,
        recommendationId: rec.id,
        eventId: touch.id,
        kind:
          touch.type === "clicked"
            ? ("click-through" as const)
            : ("view-through" as const),
        fullPairing: pairing,
        firstCookie: first,
        offerMatch: Boolean(
          first &&
          pairing &&
          (!rec.supersededAt || purchase.purchasedAt <= rec.supersededAt) &&
          offer?.recommendationId === rec.id &&
          offer.issuedAt <= purchase.purchasedAt &&
          offer.expiresAt > purchase.purchasedAt,
        ),
      },
    ];
  });
}
type Attribution = ReturnType<typeof attributePurchases>[number];
function compareTouch(a: RecEvent, b: RecEvent) {
  return (
    Number(b.type === "clicked") - Number(a.type === "clicked") ||
    b.at.localeCompare(a.at)
  );
}
export function metrics(
  history: History,
  attributions: readonly Attribution[],
) {
  const impressions = history.events.filter(
    ({ type }) => type === "impression",
  );
  const clicks = history.events.filter(({ type }) => type === "clicked");
  const viewed = new Set(
    impressions.map(({ recommendationId }) => recommendationId),
  );
  const clicked = new Set(
    clicks.map(({ recommendationId }) => recommendationId),
  );
  const conversions = new Set(
    attributions.map(({ recommendationId }) => recommendationId),
  );
  const clickConversions = new Set(
    attributions
      .filter(({ kind }) => kind === "click-through")
      .map(({ recommendationId }) => recommendationId),
  );
  const share = (base: Set<string>, outcomes: Set<string>) =>
    base.size
      ? [...base].filter((id) => outcomes.has(id)).length / base.size
      : 0;
  return {
    generated: history.recommendations.length,
    viewed: viewed.size,
    impressions: impressions.length,
    clicked: clicked.size,
    clicks: clicks.length,
    saved: history.recommendations.filter(({ id }) => saved(history, id))
      .length,
    dismissed: history.recommendations.filter(({ id }) =>
      dismissed(history, id),
    ).length,
    attributed: attributions.length,
    firstCookie: attributions.filter((row) => row.firstCookie).length,
    repeatCookie: attributions.filter((row) => !row.firstCookie).length,
    fullPairing: attributions.filter((row) => row.fullPairing).length,
    offerMatches: attributions.filter((row) => row.offerMatch).length,
    clickRate: share(viewed, clicked),
    conversionRate: share(viewed, conversions),
    clickConversionRate: share(clicked, clickConversions),
  };
}
