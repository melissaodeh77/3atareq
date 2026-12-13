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
import { emptyFeedback, selectPrompt } from "./domain";
import type { FeedbackRepository } from "./repository";
import { analyzeTaste } from "./taste";

export const FeedbackContext = createContext<FeedbackRepository | null>(null);

export function useFeedbackRepository() {
  const repository = useContext(FeedbackContext);
  if (!repository) throw new Error("FeedbackProvider is required");
  return repository;
}

export function useFeedback() {
  const repository = useFeedbackRepository();
  const snapshot = useSyncExternalStore(
    repository.subscribe,
    repository.getSnapshot,
  );
  const { snapshot: customer } = useCustomer();
  const { snapshot: purchases } = usePurchaseStore();
  const [, repaint] = useState(0);
  useEffect(() => {
    const refresh = () => repaint((tick) => tick + 1);
    const timer = window.setInterval(refresh, 15000);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, []);
  const now = new Date().toISOString();
  const profile = customer.record?.kind === "profile" ? customer.record : null;
  const history = profile
    ? (snapshot.customers[profile.id] ?? emptyFeedback)
    : emptyFeedback;
  const taste = profile
    ? analyzeTaste(
        profile,
        analyzePurchases(purchases.records, profile.id, now),
        history,
        now,
      )
    : null;
  const prompt = taste
    ? selectPrompt(taste.pending, history.prompts, now)
    : null;
  return { repository, snapshot, profile, history, taste, prompt, now };
}
