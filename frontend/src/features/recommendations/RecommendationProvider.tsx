import { observeStorage } from "../demo/store";
import { useCatalog } from "../demo/context";
import { configuredPolicy } from "../demo/catalogRepository";
import { useFeedbackRepository } from "../feedback/context";
import { analyzeTaste } from "../feedback/taste";
import { useEffect, useState } from "react";
import type { PropsWithChildren } from "react";
import { useCustomer } from "../customer/customerContext";
import { analyzePurchases } from "../purchases/behavior";
import { usePurchaseStore } from "../purchases/purchaseContext";
import { RecommendationContext } from "./context";
import { createRecommendationRepository } from "./repository";

export function RecommendationProvider({ children }: PropsWithChildren) {
  const [repository] = useState(createRecommendationRepository);
  const { repository: customers } = useCustomer();
  const { repository: purchases } = usePurchaseStore();
  const feedback = useFeedbackRepository();
  const { repository: catalog } = useCatalog();
  useEffect(() => {
    function sync() {
      const profile = customers.getSnapshot().record;
      if (profile?.kind !== "profile") return;
      if (
        !profile.settings.recommendations &&
        !repository.get(profile.id).recommendations.length
      )
        return;
      const now = new Date().toISOString();
      const behavior = analyzePurchases(
        purchases.getSnapshot().records,
        profile.id,
        now,
      );
      const commerce = catalog.getSnapshot().value;
      repository.reconcile(
        profile,
        behavior,
        now,
        analyzeTaste(profile, behavior, feedback.get(profile.id), now).evidence,
        commerce.products,
        configuredPolicy(commerce.marketing),
      );
    }
    sync();
    const unsubscribeCustomer = customers.subscribe(sync);
    const unsubscribePurchases = purchases.subscribe(sync);
    const unsubscribeFeedback = feedback.subscribe(sync);
    const unsubscribeCatalog = catalog.subscribe(sync);
    const unsubscribeStorage = observeStorage(repository);
    const timer = window.setInterval(sync, 15000);
    document.addEventListener("visibilitychange", sync);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", sync);
      unsubscribeCustomer();
      unsubscribePurchases();
      unsubscribeFeedback();
      unsubscribeCatalog();
      unsubscribeStorage();
    };
  }, [customers, purchases, repository, feedback, catalog]);
  return (
    <RecommendationContext.Provider value={repository}>
      {children}
    </RecommendationContext.Provider>
  );
}
