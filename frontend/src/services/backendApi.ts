export type ApiUser = {
  id: string;
  email: string;
  role: "customer" | "staff" | "admin";
  emailVerified: boolean;
  status: "active" | "disabled";
};

export type ApiSession = {
  accessToken: string;
  tokenType: "Bearer";
  user: ApiUser;
};

export type ApiPage<T> = {
  items: T[];
  page: number;
  limit: number;
  hasMore: boolean;
};
export type ApiCredentials = { email: string; password: string };
export type PurchaseCode = {
  tokenId: string;
  qrPayload: string;
  fallbackCode: string;
  expiresAt: string;
};
export type PurchaseLineInput = {
  productId: string;
  quantity: number;
  expectedUnitPriceMinorUnits?: number;
};
export type ConfirmPurchase = {
  branchId: string;
  code: string;
  items: PurchaseLineInput[];
};
export type RecommendationInteraction = {
  key: string;
  type:
    | "impression"
    | "clicked"
    | "saved"
    | "unsaved"
    | "dismissed"
    | "offer-viewed";
  surface: "home" | "discovery" | "details";
  visibleMs?: number;
  visibleRatio?: number;
};

export class ApiFailure extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    readonly requestId: string | null,
  ) {
    super(code);
  }
}

export function backendApi(
  base = import.meta.env.VITE_API_BASE_URL ?? "/api/v1",
) {
  const url = new URL(base, globalThis.location?.origin);
  if (
    !["http:", "https:"].includes(url.protocol) ||
    url.username ||
    url.password ||
    url.search ||
    url.hash ||
    url.pathname.replace(/\/$/, "") !== "/api/v1"
  )
    throw new Error("Invalid backend API base URL.");
  const prefix = url.href.replace(/\/$/, "");

  async function request<T>(
    route: `/${string}`,
    options: {
      method?: "GET" | "POST" | "PATCH" | "DELETE";
      accessToken?: string;
      body?: unknown;
      idempotencyKey?: string;
      signal?: AbortSignal;
      responseType?: "text";
    } = {},
  ): Promise<T> {
    if (route.startsWith("//") || /\\/.test(route))
      throw new Error("Invalid API route.");
    const headers = new Headers({
      Accept: options.responseType === "text" ? "text/csv" : "application/json",
    });
    if (options.accessToken)
      headers.set("Authorization", "Bearer " + options.accessToken);
    if (options.body !== undefined)
      headers.set("Content-Type", "application/json");
    if (options.idempotencyKey)
      headers.set("Idempotency-Key", options.idempotencyKey);
    const response = await fetch(prefix + route, {
      method: options.method ?? "GET",
      credentials: "include",
      headers,
      redirect: "error",
      cache: "no-store",
      signal: options.signal,
      ...(options.body === undefined
        ? {}
        : { body: JSON.stringify(options.body) }),
    }).catch((error: unknown) => {
      if (options.signal?.aborted) throw error;
      throw new ApiFailure(0, "CONNECTION_FAILED", null);
    });
    if (response.status === 204) return undefined as T;
    if (response.ok && options.responseType === "text")
      return (await response.text()) as T;
    const payload: unknown = await response.json().catch(() => null);
    if (!response.ok) {
      const code =
        typeof payload === "object" &&
        payload &&
        "code" in payload &&
        typeof payload.code === "string"
          ? payload.code
          : "REQUEST_FAILED";
      throw new ApiFailure(
        response.status,
        code,
        response.headers.get("x-request-id"),
      );
    }
    if (payload === null) throw new ApiFailure(0, "INVALID_RESPONSE", null);
    return payload as T;
  }

  return {
    request,
    login: (body: ApiCredentials) =>
      request<ApiSession>("/auth/login", { method: "POST", body }),
    register: (body: ApiCredentials & { nickname?: string }) =>
      request<ApiSession>("/auth/register", { method: "POST", body }),
    refresh: () => request<ApiSession>("/auth/refresh", { method: "POST" }),
    logout: () => request<void>("/auth/logout", { method: "POST" }),
    issuePurchaseCode: (accessToken: string) =>
      request<PurchaseCode>("/customers/me/purchase-tokens", {
        method: "POST",
        accessToken,
      }),
  };
}
