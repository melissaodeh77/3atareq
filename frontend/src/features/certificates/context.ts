import { createContext, useContext, useSyncExternalStore } from "react";
import { useCustomer } from "../customer/customerContext";
import type { CertificateRepository } from "./certificate";

export const CertificateContext = createContext<CertificateRepository | null>(
  null,
);

export function useCertificateStore() {
  const repository = useContext(CertificateContext);
  if (!repository) throw new Error("CertificateProvider is required");
  return {
    repository,
    snapshot: useSyncExternalStore(
      repository.subscribe,
      repository.getSnapshot,
    ),
  };
}

export function useCurrentCertificate() {
  const { snapshot: customer } = useCustomer();
  const store = useCertificateStore();
  const profile = customer.record?.kind === "profile" ? customer.record : null;
  return {
    ...store,
    record: profile ? store.snapshot.value[profile.id] : undefined,
  };
}
