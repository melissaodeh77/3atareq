import { createContext, useContext, useSyncExternalStore } from "react";
import { useLanguage } from "../../i18n/context";
import { customerCopy } from "./customerCopy";
import type { CustomerRepository } from "./customerRepository";

export const CustomerContext = createContext<CustomerRepository | null>(null);

export function useCustomer() {
  const repository = useContext(CustomerContext);
  if (!repository) throw new Error("CustomerProvider is required");
  const snapshot = useSyncExternalStore(
    repository.subscribe,
    repository.getSnapshot,
  );
  const { language } = useLanguage();
  return { repository, snapshot, copy: customerCopy[language] };
}
