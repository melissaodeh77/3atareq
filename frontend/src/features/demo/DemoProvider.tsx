import { useEffect, useState } from "react";
import type { PropsWithChildren } from "react";
import { useCustomer } from "../customer/customerContext";
import { createCatalogRepository } from "./catalogRepository";
import { CatalogContext, DirectoryContext } from "./context";
import { createCustomerDirectory } from "./directory";
import { observeStorage } from "./store";

export function DemoProvider({ children }: PropsWithChildren) {
  const { repository: customers } = useCustomer();
  const [directory] = useState(createCustomerDirectory);
  const [catalog] = useState(createCatalogRepository);
  useEffect(() => {
    function reconcile() {
      const { record } = customers.getSnapshot();
      if (record?.kind === "profile") directory.upsert(record);
    }
    reconcile();
    const unsubscribe = customers.subscribe(reconcile);
    const directoryStorage = observeStorage(directory);
    const catalogStorage = observeStorage(catalog);
    return () => {
      unsubscribe();
      directoryStorage();
      catalogStorage();
    };
  }, [customers, directory, catalog]);
  return (
    <DirectoryContext.Provider value={directory}>
      <CatalogContext.Provider value={catalog}>
        {children}
      </CatalogContext.Provider>
    </DirectoryContext.Provider>
  );
}
