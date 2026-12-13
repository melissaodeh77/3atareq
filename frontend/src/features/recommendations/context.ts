import { useCatalog } from "../demo/context";
import { configuredPolicy } from "../demo/catalogRepository";
import { useFeedbackRepository } from "../feedback/context";
import { emptyFeedback } from "../feedback/domain";
import { analyzeTaste } from "../feedback/taste";
import {
  createContext,
  useContext,
  useEffect,
  useState,
  useSyncExternalStore,
} from "react";
import { useCustomer } from "../customer/customerContext";
import { analyzePurchases } from "../purchases/behavior";
import { usePurchaseStore } from "../purchases/purchaseContext";
import {
  activeRecommendation,
  emptyHistory,
  offerStatus,
  rankRecommendations,
  equivalent,
  isActionable,
} from "./engine";
import type { EventType, Surface } from "./engine";
import type { RecommendationRepository } from "./repository";

export const RecommendationContext =
  createContext<RecommendationRepository | null>(null);
export function useRecommendationRepository() {
  const repository = useContext(RecommendationContext);
  if (!repository) throw new Error("RecommendationProvider is required");
  return repository;
}
export function useRecommendations() {
  const repository = useRecommendationRepository();
  const stored = useSyncExternalStore(
    repository.subscribe,
    repository.getSnapshot,
  );
  const { repository: customers, snapshot } = useCustomer();
  const { repository: purchases, snapshot: purchaseSnapshot } =
    usePurchaseStore();
  const feedback = useFeedbackRepository();
  const { snapshot: commerce, repository: catalogRepository } = useCatalog();
  const { products, marketing } = commerce.value;
  const config = configuredPolicy(marketing);
  const feedbackSnapshot = useSyncExternalStore(
    feedback.subscribe,
    feedback.getSnapshot,
  );
  const profile = snapshot.record?.kind === "profile" ? snapshot.record : null;
  const id = profile?.id ?? "";
  const history = stored.customers[id] ?? emptyHistory;
  const now = new Date().toISOString();
  const [, refreshClock] = useState(0);
  const timestamps = [
    ...history.recommendations.map((item) => item.expiresAt),
    history.offer?.expiresAt,
  ];
  const nextExpiry = timestamps.reduce<number>(
    (next, value) =>
      value && value > now ? Math.min(next, Date.parse(value)) : next,
    Infinity,
  );
  useEffect(() => {
    function repaint() {
      refreshClock((tick) => tick + 1);
    }
    const timer = Number.isFinite(nextExpiry)
      ? window.setTimeout(
          repaint,
          Math.min(2_147_483_647, Math.max(1, nextExpiry - Date.now() + 1)),
        )
      : undefined;
    document.addEventListener("visibilitychange", repaint);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", repaint);
    };
  }, [nextExpiry]);
  const behavior = analyzePurchases(purchaseSnapshot.records, id, now);
  const taste = profile
    ? analyzeTaste(
        profile,
        behavior,
        feedbackSnapshot.customers[id] ?? emptyFeedback,
        now,
      )
    : null;
  const evidence = taste?.evidence;
  const current = activeRecommendation(history, now);
  const candidate = profile?.settings.recommendations
    ? rankRecommendations(
        profile,
        behavior,
        history,
        now,
        products,
        config,
        evidence,
      ).candidates[0]
    : null;
  const active =
    current &&
    candidate &&
    equivalent(current, candidate) &&
    isActionable(history, current, behavior, now, products, evidence, config)
      ? { ...current, reasons: candidate.reasons }
      : null;

  function track(
    recommendationId: string,
    type: Exclude<EventType, "generated">,
    surface: Exclude<Surface, "engine">,
  ) {
    const customer = customers.getSnapshot().record;
    if (
      customer?.kind !== "profile" ||
      customer.id !== id ||
      !customer.settings.recommendations
    )
      return;
    const at = new Date().toISOString();
    const behavior = analyzePurchases(purchases.getSnapshot().records, id, at);
    const evidence = analyzeTaste(
      customer,
      behavior,
      feedback.get(id),
      at,
    ).evidence;
    catalogRepository.refresh();
    const live = catalogRepository.getSnapshot().value;
    const config = configuredPolicy(live.marketing);
    repository.reconcile(
      customer,
      behavior,
      at,
      evidence,
      live.products,
      config,
    );
    repository.track(
      customer,
      behavior,
      recommendationId,
      type,
      surface,
      at,
      evidence,
      live.products,
      config,
    );
  }
  const offer =
    profile &&
    active &&
    offerStatus(history, profile, behavior, now, products) === "eligible"
      ? history.offer
      : null;
  return {
    repository,
    profile,
    stored,
    history,
    now,
    behavior,
    active,
    evidence,
    products,
    config,
    offer,
    track,
  };
}
