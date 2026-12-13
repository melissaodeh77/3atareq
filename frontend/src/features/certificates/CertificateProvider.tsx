import { useEffect, useState } from "react";
import type { PropsWithChildren } from "react";
import { useCustomer } from "../customer/customerContext";
import { observeStorage } from "../demo/store";
import { analyzePurchases } from "../purchases/behavior";
import { usePurchaseStore } from "../purchases/purchaseContext";
import { createCertificateRepository } from "./certificate";
import { CertificateContext } from "./context";

export function CertificateProvider({ children }: PropsWithChildren) {
  const { repository: customers } = useCustomer();
  const { repository: purchases } = usePurchaseStore();
  const [repository] = useState(createCertificateRepository);
  useEffect(() => {
    function reconcile() {
      const { record } = customers.getSnapshot();
      if (record?.kind !== "profile") return;
      const snapshot = purchases.getSnapshot();
      if (snapshot.invalid || snapshot.storage === "unavailable") return;
      const now = new Date().toISOString();
      repository.reconcile(
        record,
        analyzePurchases(snapshot.records, record.id, now),
        now,
      );
    }
    reconcile();
    const stopCustomers = customers.subscribe(reconcile);
    const stopPurchases = purchases.subscribe(reconcile);
    const stopStorage = observeStorage(repository);
    return () => {
      stopCustomers();
      stopPurchases();
      stopStorage();
    };
  }, [customers, purchases, repository]);
  return (
    <CertificateContext.Provider value={repository}>
      {children}
    </CertificateContext.Provider>
  );
}
