import {
  createContext,
  useContext,
  useEffect,
  useState,
  useSyncExternalStore,
} from "react";
import type { TokenRepository } from "./tokens";
import type { StaffSessionStore } from "./session";

export const TokenContext = createContext<TokenRepository | null>(null);
export const StaffSessionContext = createContext<StaffSessionStore | null>(
  null,
);

export function useTokens() {
  const repository = useContext(TokenContext);
  if (!repository) throw new Error("StaffProvider is required");
  return {
    repository,
    snapshot: useSyncExternalStore(
      repository.subscribe,
      repository.getSnapshot,
    ),
  };
}

export function useStaffSession() {
  const repository = useContext(StaffSessionContext);
  if (!repository) throw new Error("StaffProvider is required");
  return {
    repository,
    snapshot: useSyncExternalStore(
      repository.subscribe,
      repository.getSnapshot,
    ),
  };
}

export function useVerificationClock() {
  const [, refresh] = useState(0);
  useEffect(() => {
    const timer = window.setInterval(() => refresh((tick) => tick + 1), 1000);
    return () => window.clearInterval(timer);
  }, []);
  return new Date().toISOString();
}
