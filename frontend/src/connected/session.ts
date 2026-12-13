import { useSyncExternalStore } from "react";
import { QueryClient } from "@tanstack/react-query";
import {
  ApiFailure,
  backendApi,
  type ApiCredentials,
  type ApiSession,
  type ApiUser,
} from "../services/backendApi";

const api = backendApi();
export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: (attempt, error) =>
        attempt < 1 && error instanceof ApiFailure && error.status >= 500,
      staleTime: 5_000,
    },
  },
});
type Status = {
  user: ApiUser | null;
  state: "loading" | "ready" | "unavailable";
};
let status: Status = { user: null, state: "loading" };
let secret: ApiSession | null = null;
let generation = 0;
let refreshing: Promise<ApiSession | null> | undefined;
const listeners = new Set<() => void>();
const channel =
  typeof BroadcastChannel === "function"
    ? new BroadcastChannel("atareeq-session")
    : undefined;

function setSession(next: ApiSession | null, state: Status["state"] = "ready") {
  if (status.user?.id !== next?.user.id) {
    generation += 1;
    void queryClient.cancelQueries();
    queryClient.clear();
  }
  secret = next;
  status = { user: next?.user ?? null, state };
  for (const listener of listeners) listener();
}

async function serialize<T>(work: () => Promise<T>): Promise<T> {
  return navigator.locks
    ? navigator.locks.request("atareeq-refresh-cookie", work)
    : work();
}

function refresh(): Promise<ApiSession | null> {
  if (refreshing) return refreshing;
  const current = generation;
  const pending = serialize(async () => {
    if (current !== generation) return null;
    try {
      const next = await api.refresh();
      if (current !== generation) return null;
      setSession(next);
      return next;
    } catch (error) {
      if (current !== generation) return null;
      if (error instanceof ApiFailure && error.status === 401) {
        setSession(null);
        return null;
      }
      if (!secret) setSession(null, "unavailable");
      throw error;
    }
  }).finally(() => {
    refreshing = undefined;
  });
  refreshing = pending;
  return pending;
}

channel?.addEventListener("message", ({ data }) => {
  if (data !== "changed" && data !== "logout") return;
  generation += 1;
  setSession(null);
});

export function useSession() {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => status,
  );
}

export function restoreSession() {
  return refresh();
}

export function signIn(body: ApiCredentials, register: boolean) {
  return serialize(async () => {
    const next = await (register ? api.register(body) : api.login(body));
    generation += 1;
    setSession(next);
    channel?.postMessage("changed");
    return next.user;
  });
}

export function signOut() {
  return serialize(async () => {
    await api.logout();
    generation += 1;
    setSession(null);
    channel?.postMessage("logout");
  });
}

export async function request<T>(
  route: `/${string}`,
  options?: Omit<Parameters<typeof api.request>[1] & object, "accessToken">,
) {
  const active = secret;
  const current = generation;
  if (!active) throw new ApiFailure(401, "UNAUTHENTICATED", null);
  try {
    return await api.request<T>(route, {
      ...options,
      accessToken: active.accessToken,
    });
  } catch (error) {
    if (
      !(error instanceof ApiFailure) ||
      error.status !== 401 ||
      options?.signal?.aborted ||
      current !== generation
    )
      throw error;
    const next = secret !== active ? secret : await refresh();
    if (options?.signal?.aborted) throw options.signal.reason;
    if (!next || generation !== current || active.user.id !== next.user.id)
      throw error;
    return api.request<T>(route, { ...options, accessToken: next.accessToken });
  }
}
