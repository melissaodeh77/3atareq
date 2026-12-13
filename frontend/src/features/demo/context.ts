import { createContext, useContext, useSyncExternalStore } from "react";
import type { CatalogRepository } from "./catalogRepository";
import type { CustomerDirectory } from "./directory";

export const DirectoryContext = createContext<CustomerDirectory | null>(null);
export const CatalogContext = createContext<CatalogRepository | null>(null);

export function useDirectory() {
  const repository = useContext(DirectoryContext);
  if (!repository) throw new Error("DemoProvider is required");
  return {
    repository,
    snapshot: useSyncExternalStore(
      repository.subscribe,
      repository.getSnapshot,
    ),
  };
}

export function useCatalog() {
  const repository = useContext(CatalogContext);
  if (!repository) throw new Error("DemoProvider is required");
  return {
    repository,
    snapshot: useSyncExternalStore(
      repository.subscribe,
      repository.getSnapshot,
    ),
  };
}
