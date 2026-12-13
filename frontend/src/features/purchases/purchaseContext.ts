import {
  createContext,
  useContext,
  useMemo,
  useSyncExternalStore,
} from "react";
import { useCustomer } from "../customer/customerContext";
import { analyzePurchases } from "./behavior";
import { chronological } from "./purchase";
import type { PurchaseRepository } from "./purchaseRepository";

export const PurchaseContext = createContext<PurchaseRepository | null>(null);
export function usePurchaseStore() {
  const repository = useContext(PurchaseContext);
  if (!repository) throw new Error("PurchaseProvider is required");
  const snapshot = useSyncExternalStore(
    repository.subscribe,
    repository.getSnapshot,
  );
  return { repository, snapshot };
}
export function usePurchases() {
  const { repository, snapshot } = usePurchaseStore();
  const { snapshot: customer } = useCustomer();
  const profile = customer.record?.kind === "profile" ? customer.record : null;
  const id = profile?.id ?? "";
  const records = useMemo(
    () =>
      snapshot.records
        .filter((record) => record.customerId === id)
        .sort(chronological)
        .reverse(),
    [id, snapshot.records],
  );
  const today = new Date().toISOString();
  const behavior = useMemo(
    () => analyzePurchases(records, id, today),
    [records, id, today],
  );
  return { repository, snapshot, profile, records, behavior };
}
