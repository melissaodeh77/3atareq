import {
  chronological,
  buildPurchase,
  decodePurchase,
  isCustomerId,
  isObject,
  isIdentifier,
  oneOf,
  purchaseStatuses,
  uniquePurchases,
  verificationStatuses,
} from "./purchase";
import type {
  Purchase,
  PurchaseInput,
  PurchaseStatus,
  StaffCatalog,
  TransitionReason,
  VerificationStatus,
} from "./purchase";

export const purchaseStorageKey = "atareeq.demo-purchases.v1";
type Store = Pick<Storage, "getItem" | "setItem" | "removeItem">;
type Snapshot = {
  records: readonly Purchase[];
  invalid: boolean;
  storage: "ready" | "unavailable" | "write-error";
};
type Result = "saved" | "session" | "invalid" | "duplicate" | "missing";
const schemaVersion = 1;

export function createPurchaseRepository(
  storage: () => Store = () => window.localStorage,
  now = () => new Date().toISOString(),
  createId = () =>
    `purchase-${globalThis.crypto?.randomUUID?.() ?? `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`}`,
) {
  let snapshot: Snapshot = { records: [], invalid: false, storage: "ready" };
  let durable: readonly Purchase[] = [];
  let unknownVersion = false;
  const listeners = new Set<() => void>();

  let lastRaw: string | null | undefined;
  function refresh() {
    let raw: string | null;
    try {
      raw = storage().getItem(purchaseStorageKey);
    } catch {
      if (snapshot.storage !== "unavailable")
        publish({ ...snapshot, storage: "unavailable" });
      return;
    }
    if (raw === lastRaw) return;
    lastRaw = raw;
    unknownVersion = false;
    durable = [];
    snapshot = { records: [], invalid: false, storage: "ready" };
    if (raw !== null) {
      try {
        const parsed: unknown = JSON.parse(raw);
        if (
          isObject(parsed) &&
          parsed.schemaVersion === schemaVersion &&
          Array.isArray(parsed.records)
        ) {
          const reference = now();
          durable = uniquePurchases(
            parsed.records.flatMap((value) => {
              const row = decodePurchase(value, reference);
              return row ? [row] : [];
            }),
          );
          snapshot = {
            ...snapshot,
            records: durable,
            invalid: durable.length !== parsed.records.length,
          };
        } else {
          unknownVersion =
            isObject(parsed) &&
            parsed.schemaVersion !== undefined &&
            parsed.schemaVersion !== schemaVersion;
          snapshot.invalid = true;
        }
      } catch {
        snapshot.invalid = true;
      }
    }

    listeners.forEach((listener) => listener());
  }
  refresh();

  function publish(next: Snapshot) {
    snapshot = next;
    listeners.forEach((listener) => listener());
  }

  function persist(records: readonly Purchase[]) {
    if (unknownVersion) return false;
    try {
      const raw = records.length
        ? JSON.stringify({ schemaVersion, records })
        : null;
      if (raw === null) storage().removeItem(purchaseStorageKey);
      else storage().setItem(purchaseStorageKey, raw);
      lastRaw = raw;
      durable = records;
      return true;
    } catch {
      return false;
    }
  }

  function commit(records: readonly Purchase[], strict = false): Result {
    const saved = persist(records);
    publish({
      records: !saved && strict ? snapshot.records : records,
      invalid: unknownVersion,
      storage: saved
        ? "ready"
        : snapshot.storage === "unavailable"
          ? "unavailable"
          : "write-error",
    });
    return saved ? "saved" : "session";
  }

  return {
    key: purchaseStorageKey,
    refresh,
    getSnapshot: () => snapshot,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    list(customerId: string) {
      return snapshot.records
        .filter((record) => record.customerId === customerId)
        .sort(chronological)
        .reverse();
    },
    get(customerId: string, purchaseId: string) {
      if (!isIdentifier(purchaseId)) return null;
      return (
        snapshot.records.find(
          (row) =>
            row.customerId === customerId && row.purchaseId === purchaseId,
        ) ?? null
      );
    },
    create(
      customerId: string,
      input: PurchaseInput,
      purchaseId = createId(),
    ): Result {
      refresh();
      const row = buildPurchase(input, customerId, purchaseId, now());
      if (!row) return "invalid";
      const records = [...snapshot.records, row];
      if (uniquePurchases(records).length !== records.length)
        return "duplicate";
      return commit(records);
    },
    staffPurchase(
      customerId: string,
      input: PurchaseInput,
      purchaseId: string,
      staff: StaffCatalog,
    ): Result {
      refresh();
      const at = now();
      const row = buildPurchase(
        {
          ...input,
          purchasedAt: at,
          status: "completed",
          verificationStatus: "verified",
        },
        customerId,
        purchaseId,
        at,
        staff,
      );
      if (!row) return "invalid";
      const records = [...snapshot.records, row];
      if (uniquePurchases(records).length !== records.length)
        return "duplicate";
      return commit(records, true);
    },
    transitionStaff(
      purchaseId: string,
      context: { staffId: string; branchId: string },
      status: "cancelled" | "refunded",
      reason: TransitionReason,
    ): Result {
      refresh();
      const row = snapshot.records.find(
        (record) =>
          record.purchaseId === purchaseId &&
          record.branchId === context.branchId &&
          record.source === "demo-staff",
      );
      if (!row || row.status !== "completed") return "missing";
      const at = now();
      if (at < row.updatedAt) return "invalid";
      const updated = decodePurchase(
        {
          ...row,
          status,
          updatedAt: at,
          transition: { staffId: context.staffId, at, reason },
        },
        at,
      );
      return updated
        ? commit(
            snapshot.records.map((record) =>
              record === row ? updated : record,
            ),
            true,
          )
        : "invalid";
    },
    replace(customerId: string, entries: readonly Purchase[]): Result {
      return this.replaceBatch(new Set([customerId]), entries, false);
    },
    replaceBatch(
      customerIds: ReadonlySet<string>,
      entries: readonly Purchase[],
      strict = true,
    ): Result {
      refresh();
      const reference = now();
      if ([...customerIds].some((id) => !isCustomerId(id))) return "invalid";
      const valid: Purchase[] = [];
      for (const entry of entries) {
        const decoded = decodePurchase(entry, reference);
        if (!decoded || !customerIds.has(decoded.customerId)) return "invalid";
        valid.push(decoded);
      }
      const records = snapshot.records
        .filter((row) => !customerIds.has(row.customerId))
        .concat(valid);
      if (uniquePurchases(records).length !== records.length)
        return "duplicate";
      return commit(records, strict);
    },
    update(
      customerId: string,
      purchaseId: string,
      status: PurchaseStatus,
      verificationStatus: VerificationStatus,
    ): Result {
      if (
        !oneOf(purchaseStatuses, status) ||
        !oneOf(verificationStatuses, verificationStatus)
      )
        return "invalid";
      refresh();
      const row = snapshot.records.find(
        (record) =>
          record.customerId === customerId && record.purchaseId === purchaseId,
      );
      if (!row) return "missing";
      const timestamp = now();
      const updatedAt = timestamp > row.updatedAt ? timestamp : row.updatedAt;
      return commit(
        snapshot.records.map((record) =>
          record === row
            ? { ...record, status, verificationStatus, updatedAt }
            : record,
        ),
      );
    },
    resetCustomer(customerId: string, finish: () => boolean = () => true) {
      refresh();
      const remaining = snapshot.records.filter(
        (row) => row.customerId !== customerId,
      );
      const before = durable;
      const savedRemaining = before.filter(
        (row) => row.customerId !== customerId,
      );
      const needsWrite = savedRemaining.length !== before.length;
      if (needsWrite && !persist(savedRemaining)) {
        publish({ ...snapshot, storage: "write-error" });
        return false;
      }
      if (!finish()) {
        if (needsWrite && !persist(before))
          publish({ ...snapshot, storage: "write-error" });
        return false;
      }
      publish({ ...snapshot, records: remaining });
      return true;
    },
  };
}

export type PurchaseRepository = ReturnType<typeof createPurchaseRepository>;
