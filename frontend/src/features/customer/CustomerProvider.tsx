import { useEffect, useState } from "react";
import type { PropsWithChildren } from "react";
import { useLanguage } from "../../i18n/context";
import { observeStorage } from "../demo/store";
import { CustomerContext } from "./customerContext";
import { createCustomerRepository } from "./customerRepository";

export function CustomerProvider({ children }: PropsWithChildren) {
  const [repository] = useState(createCustomerRepository);
  const { language } = useLanguage();
  useEffect(() => observeStorage(repository), [repository]);

  useEffect(() => {
    repository.syncLanguage(language);
  }, [repository, language]);

  return (
    <CustomerContext.Provider value={repository}>
      {children}
    </CustomerContext.Provider>
  );
}
