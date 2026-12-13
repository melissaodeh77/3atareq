import { useEffect, useState } from "react";
import type { PropsWithChildren } from "react";
import { observeStorage } from "../demo/store";
import { useCustomer } from "../customer/customerContext";
import { usePurchaseStore } from "../purchases/purchaseContext";
import { FeedbackContext } from "./context";
import { createFeedbackRepository } from "./repository";

export function FeedbackProvider({ children }: PropsWithChildren) {
  const { repository: customers } = useCustomer();
  const { repository: purchases } = usePurchaseStore();
  const [repository] = useState(() =>
    createFeedbackRepository(() => {
      const { record } = customers.getSnapshot();
      return {
        profile: record?.kind === "profile" ? record : null,
        purchases: purchases.getSnapshot().records,
      };
    }),
  );
  useEffect(() => {
    function sync() {
      const { record } = customers.getSnapshot();
      const transactions = purchases.getSnapshot();
      if (
        record?.kind === "profile" &&
        transactions.storage === "ready" &&
        !transactions.invalid
      )
        repository.reconcile(record.id, transactions.records);
    }
    sync();
    const stopPurchases = purchases.subscribe(sync);
    const stopCustomers = customers.subscribe(sync);
    const stopStorage = observeStorage(repository);
    return () => {
      stopPurchases();
      stopCustomers();
      stopStorage();
    };
  }, [customers, purchases, repository]);
  return (
    <FeedbackContext.Provider value={repository}>
      {children}
    </FeedbackContext.Provider>
  );
}
