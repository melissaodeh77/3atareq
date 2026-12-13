import type { CustomerProfile } from "../customer/customer";
import type { DemoStorage } from "../demo/store";
import { createDemoStore } from "../demo/store";
import {
  isCustomerId,
  isIdentifier,
  isObject,
  isTimestamp,
} from "../purchases/purchase";
import type { Purchase } from "../purchases/purchase";

export const tokenKey = "atareeq.purchase-tokens.v1";
export const tokenLifetime = 5 * 60_000;
export const qrPrefix = "atareeq:purchase:v1:";
export type Token = {
  tokenId: string;
  opaqueToken: string;
  fallbackCode: string;
  customerId: string;
  issuedAt: string;
  expiresAt: string;
  status: "active" | "revoked" | "consumed";
  consumedAt: string | null;
  associatedPurchaseId: string | null;
};

function decodeTokens(value: unknown): Token[] | null {
  if (!Array.isArray(value)) return null;
  const list: Token[] = [];
  for (const entry of value) {
    if (!isObject(entry)) return null;
    const {
      tokenId,
      opaqueToken,
      fallbackCode,
      customerId,
      issuedAt,
      expiresAt,
      status,
      consumedAt,
      associatedPurchaseId,
    } = entry;
    if (
      !isIdentifier(tokenId) ||
      typeof opaqueToken !== "string" ||
      !/^[a-f0-9]{32}$/.test(opaqueToken) ||
      typeof fallbackCode !== "string" ||
      !/^[A-F0-9]{10}$/.test(fallbackCode) ||
      !isCustomerId(customerId) ||
      !isTimestamp(issuedAt) ||
      !isTimestamp(expiresAt) ||
      Date.parse(expiresAt) - Date.parse(issuedAt) !== tokenLifetime ||
      list.some(
        (item) =>
          item.tokenId === tokenId ||
          item.opaqueToken === opaqueToken ||
          item.fallbackCode === fallbackCode,
      )
    )
      return null;
    if (status === "consumed") {
      if (
        !isTimestamp(consumedAt) ||
        consumedAt < issuedAt ||
        !isIdentifier(associatedPurchaseId)
      )
        return null;
    } else if (
      (status !== "active" && status !== "revoked") ||
      consumedAt !== null ||
      associatedPurchaseId !== null
    )
      return null;
    list.push({
      tokenId,
      opaqueToken,
      fallbackCode,
      customerId,
      issuedAt,
      expiresAt,
      status,
      consumedAt,
      associatedPurchaseId,
    });
  }
  return list;
}

function randomHex(bytes: number) {
  return [...globalThis.crypto.getRandomValues(new Uint8Array(bytes))]
    .map((value) => value.toString(16).padStart(2, "0"))
    .join("");
}

export function inspectToken(
  token: Token,
  purchases: readonly Purchase[],
  now: string,
) {
  if (
    token.status === "consumed" ||
    purchases.some(
      (purchase) =>
        purchase.source === "demo-staff" &&
        purchase.externalReference === token.tokenId,
    )
  )
    return "consumed";
  if (token.status === "revoked") return "revoked";
  if (token.issuedAt > now || token.expiresAt <= now) return "expired";
  return "active";
}
export type Resolution =
  | { status: "active"; token: Token; customer: CustomerProfile }
  | {
      status:
        | "format"
        | "unknown"
        | "expired"
        | "consumed"
        | "revoked"
        | "customer"
        | "unavailable";
    };

export function resolveToken(
  value: string,
  tokens: readonly Token[],
  customers: Readonly<Record<string, CustomerProfile>>,
  purchases: readonly Purchase[],
  now: string,
): Resolution {
  const code = value.trim();
  const payload = /^atareeq:purchase:v1:([a-f0-9]{32})$/.exec(code)?.[1];
  const fallback = /^[A-F0-9]{10}$/i.test(code) ? code.toUpperCase() : null;
  if (!payload && !fallback) return { status: "format" };
  const token = tokens.find(
    (row) => row.opaqueToken === payload || row.fallbackCode === fallback,
  );
  if (!token) return { status: "unknown" };
  const status = inspectToken(token, purchases, now);
  if (status !== "active") return { status };
  const customer = customers[token.customerId];
  return customer ? { status, token, customer } : { status: "customer" };
}

export function createTokenRepository(
  storage?: () => DemoStorage,
  entropy = randomHex,
) {
  const store = createDemoStore<Token[]>(tokenKey, [], decodeTokens, storage);
  return {
    ...store,
    issue(customerId: string, now: string) {
      store.refresh();
      if (!isCustomerId(customerId) || !isTimestamp(now)) return null;
      const values = store.getSnapshot().value;
      let token: Token;
      try {
        token = {
          tokenId: "qr-" + entropy(12),
          opaqueToken: entropy(16),
          fallbackCode: entropy(5).toUpperCase(),
          customerId,
          issuedAt: now,
          expiresAt: new Date(Date.parse(now) + tokenLifetime).toISOString(),
          status: "active",
          consumedAt: null,
          associatedPurchaseId: null,
        };
      } catch {
        return null;
      }
      const retained = values.filter(
        (row) => Date.parse(row.expiresAt) >= Date.parse(now) - 86_400_000,
      );
      const next: Token[] = [
        ...retained.map((row) =>
          row.customerId === customerId && row.status === "active"
            ? { ...row, status: "revoked" as const }
            : row,
        ),
        token,
      ];
      return decodeTokens(next) && store.change(next, true) === "saved"
        ? token
        : null;
    },
    consume(tokenId: string, receipt: Purchase) {
      store.refresh();
      const { value } = store.getSnapshot();
      if (
        receipt.source !== "demo-staff" ||
        receipt.externalReference !== tokenId
      )
        return;
      if (
        !value.some(
          (row) =>
            row.tokenId === tokenId &&
            row.customerId === receipt.customerId &&
            row.status === "active",
        )
      )
        return;
      store.change(
        value.map((row) =>
          row.tokenId === tokenId
            ? {
                ...row,
                status: "consumed",
                consumedAt: receipt.createdAt,
                associatedPurchaseId: receipt.purchaseId,
              }
            : row,
        ),
        true,
      );
    },
    resetCustomers(ids: ReadonlySet<string>, finish = () => true) {
      return store.reset(
        (value) =>
          value.some(({ customerId }) => ids.has(customerId))
            ? value.filter(({ customerId }) => !ids.has(customerId))
            : value,
        finish,
      );
    },
  };
}
export type TokenRepository = ReturnType<typeof createTokenRepository>;
