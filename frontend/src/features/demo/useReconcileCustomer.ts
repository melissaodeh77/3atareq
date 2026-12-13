import { useCertificateStore } from "../certificates/context";
import { useFeedbackRepository } from "../feedback/context";
import { analyzeTaste } from "../feedback/taste";
import { analyzePurchases } from "../purchases/behavior";
import { usePurchaseStore } from "../purchases/purchaseContext";
import { useRecommendationRepository } from "../recommendations/context";
import { configuredPolicy } from "./catalogRepository";
import { useCatalog, useDirectory } from "./context";

export function useReconcileCustomer() {
  const { repository: directory } = useDirectory();
  const { repository: catalog } = useCatalog();
  const { repository: purchases } = usePurchaseStore();
  const { repository: certificates } = useCertificateStore();
  const feedback = useFeedbackRepository();
  const recommendations = useRecommendationRepository();
  return (id: string) => {
    directory.refresh();
    catalog.refresh();
    purchases.refresh();
    feedback.refresh();
    const profile = directory.get(id);
    if (!profile) return;
    const now = new Date().toISOString();
    const behavior = analyzePurchases(purchases.list(id), id, now);
    const commerce = catalog.getSnapshot().value;
    certificates.reconcile(profile, behavior, now);
    recommendations.reconcile(
      profile,
      behavior,
      now,
      analyzeTaste(profile, behavior, feedback.get(id), now).evidence,
      commerce.products,
      configuredPolicy(commerce.marketing),
    );
  };
}
