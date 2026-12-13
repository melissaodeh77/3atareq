import { useEffect, useState } from "react";
import type { PropsWithChildren } from "react";
import { observeStorage } from "../demo/store";
import { PurchaseContext } from "./purchaseContext";
import { createPurchaseRepository } from "./purchaseRepository";

export function PurchaseProvider({ children }: PropsWithChildren) {
  const [repository] = useState(createPurchaseRepository);
  useEffect(() => observeStorage(repository), [repository]);
  return (
    <PurchaseContext.Provider value={repository}>
      {children}
    </PurchaseContext.Provider>
  );
}
