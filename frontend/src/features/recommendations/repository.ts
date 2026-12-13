import type { CustomerProfile } from "../customer/customer";
import type { PurchaseBehavior } from "../purchases/behavior";
import type { FeedbackEvidence } from "../feedback/taste";
import {
  isCustomerId,
  isIdentifier,
  isObject,
  isTimestamp,
  oneOf,
} from "../purchases/purchase";
import {
  emptyHistory,
  eventTypes,
  reasons,
  reconcileRecommendations,
  segments,
  sources,
  surfaces,
  types,
} from "./engine";
import type {
  AvailableProduct,
  Policy,
  EventType,
  History,
  Offer,
  RecEvent,
  Recommendation,
  Surface,
} from "./engine";
import { recordEvent } from "./tracking";

export const recommendationStorageKey = "atareeq.recommendations.v1";
type StoragePort = Pick<Storage, "getItem" | "setItem" | "removeItem">;
type Snapshot = {
  customers: Readonly<Record<string, History>>;
  invalid: boolean;
  storage: "ready" | "unavailable" | "write-error";
};

function integer(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0;
}
function trackingId(value: unknown): value is string {
  return typeof value === "string" && /^[a-z0-9][a-z0-9-]{0,159}$/.test(value);
}
function decodeRecommendation(value: unknown): Recommendation | null {
  if (!isObject(value)) return null;
  const {
    id,
    type,
    cookie,
    drink,
    source,
    priority,
    score,
    reasons: codes,
    segment,
    version,
    generatedAt,
    expiresAt,
    supersededAt,
  } = value;
  if (
    !trackingId(id) ||
    !oneOf(types, type) ||
    !isIdentifier(cookie) ||
    (drink !== null && !isIdentifier(drink)) ||
    !oneOf(sources, source) ||
    !integer(priority) ||
    !integer(score) ||
    !Array.isArray(codes) ||
    !codes.every((code) => oneOf(reasons, code)) ||
    !oneOf(segments, segment) ||
    segment === "disabled" ||
    !integer(version) ||
    !version ||
    !isTimestamp(generatedAt) ||
    !isTimestamp(expiresAt) ||
    generatedAt >= expiresAt ||
    (supersededAt !== null &&
      (!isTimestamp(supersededAt) ||
        supersededAt < generatedAt ||
        supersededAt >= expiresAt))
  )
    return null;
  return {
    id,
    type,
    cookie,
    drink,
    source,
    priority,
    score,
    reasons: codes,
    segment,
    version,
    generatedAt,
    expiresAt,
    supersededAt,
  };
}
function decodeEvent(
  value: unknown,
  rows: Map<string, Recommendation>,
): RecEvent | null {
  if (!isObject(value)) return null;
  const { id, recommendationId, type, surface, at } = value;
  const rec =
    typeof recommendationId === "string"
      ? rows.get(recommendationId)
      : undefined;
  if (
    !rec ||
    !trackingId(id) ||
    !oneOf(eventTypes, type) ||
    !oneOf(surfaces, surface) ||
    !isTimestamp(at) ||
    at < rec.generatedAt ||
    at >= rec.expiresAt ||
    (type === "generated") !== (surface === "engine") ||
    (type === "generated" && at !== rec.generatedAt)
  )
    return null;
  return { id, recommendationId: rec.id, type, surface, at };
}
function decodeOffer(
  value: unknown,
  rows: Map<string, Recommendation>,
): Offer | null {
  if (!isObject(value)) return null;
  const { id, recommendationId, cookie, drink, percent, issuedAt, expiresAt } =
    value;
  const rec =
    typeof recommendationId === "string"
      ? rows.get(recommendationId)
      : undefined;
  if (
    !rec ||
    rec.type !== "first-recorded-cookie-trial" ||
    !trackingId(id) ||
    !isIdentifier(cookie) ||
    cookie !== rec.cookie ||
    !isIdentifier(drink) ||
    drink !== rec.drink ||
    !integer(percent) ||
    !percent ||
    percent > 100 ||
    !isTimestamp(issuedAt) ||
    issuedAt !== rec.generatedAt ||
    !isTimestamp(expiresAt) ||
    expiresAt <= issuedAt
  )
    return null;
  return {
    id,
    recommendationId: rec.id,
    cookie,
    drink,
    percent,
    issuedAt,
    expiresAt,
  };
}
function decodeHistory(value: unknown): History | null {
  if (
    !isObject(value) ||
    !Array.isArray(value.recommendations) ||
    !Array.isArray(value.events)
  )
    return null;
  const byId = new Map<string, Recommendation>();
  for (const entry of value.recommendations) {
    const row = decodeRecommendation(entry);
    if (!row || byId.has(row.id)) return null;
    byId.set(row.id, row);
  }
  const events: RecEvent[] = [];
  const ids = new Set<string>();
  const dedup = new Set<string>();
  for (const entry of value.events) {
    const row = decodeEvent(entry, byId);
    if (!row || ids.has(row.id)) return null;
    const key = `${row.recommendationId}|${row.type}|${row.surface}`;
    if (row.type !== "saved" && row.type !== "unsaved" && dedup.has(key))
      return null;
    dedup.add(key);
    ids.add(row.id);
    events.push(row);
  }
  const offer = decodeOffer(value.offer, byId);
  if (value.offer !== null && !offer) return null;
  return { recommendations: [...byId.values()], events, offer };
}

export function createRecommendationRepository(
  storage: () => StoragePort = () => window.localStorage,
  clock = () => new Date().toISOString(),
) {
  let snapshot: Snapshot = { customers: {}, invalid: false, storage: "ready" };
  let durable: Snapshot["customers"] = {};
  let unsupported = false;
  const listeners = new Set<() => void>();
  let lastRaw: string | null | undefined;
  function refresh() {
    let raw: string | null;
    try {
      raw = storage().getItem(recommendationStorageKey);
    } catch {
      if (snapshot.storage !== "unavailable")
        publish({ ...snapshot, storage: "unavailable" });
      return;
    }
    if (raw === lastRaw) return;
    lastRaw = raw;
    snapshot = { customers: {}, invalid: false, storage: "ready" };
    durable = {};
    unsupported = false;
    if (raw !== null) {
      try {
        const parsed: unknown = JSON.parse(raw);
        if (
          isObject(parsed) &&
          parsed.schemaVersion === 1 &&
          isObject(parsed.customers)
        ) {
          const customers: Record<string, History> = {};
          for (const [id, value] of Object.entries(parsed.customers)) {
            const history = isCustomerId(id) ? decodeHistory(value) : null;
            if (history) customers[id] = history;
            else snapshot.invalid = true;
          }
          durable = customers;
          snapshot.customers = customers;
        } else {
          unsupported =
            isObject(parsed) &&
            parsed.schemaVersion !== undefined &&
            parsed.schemaVersion !== 1;
          snapshot.invalid = true;
        }
      } catch {
        snapshot.invalid = true;
      }
    }
    listeners.forEach((listener) => listener());
  }
  refresh();
  function persist(customers: Snapshot["customers"]) {
    if (unsupported) return false;
    try {
      const raw = Object.keys(customers).length
        ? JSON.stringify({ schemaVersion: 1, customers })
        : null;
      if (raw === null) storage().removeItem(recommendationStorageKey);
      else storage().setItem(recommendationStorageKey, raw);
      lastRaw = raw;
      durable = customers;
      return true;
    } catch {
      return false;
    }
  }
  function publish(next: Snapshot) {
    snapshot = next;
    listeners.forEach((listener) => listener());
  }
  function get(customerId: string) {
    return isCustomerId(customerId)
      ? (snapshot.customers[customerId] ?? emptyHistory)
      : emptyHistory;
  }
  function save(customerId: string, next: History) {
    if (!isCustomerId(customerId) || get(customerId) === next) return;
    const customers = { ...snapshot.customers, [customerId]: next };
    const success = persist(customers);
    publish({
      customers,
      invalid: snapshot.invalid,
      storage: success
        ? "ready"
        : snapshot.storage === "unavailable"
          ? "unavailable"
          : "write-error",
    });
  }
  return {
    key: recommendationStorageKey,
    refresh,
    get,
    replaceCustomers(
      ids: ReadonlySet<string>,
      entries: Readonly<Record<string, History>>,
      finish: () => boolean = () => true,
    ) {
      refresh();
      const scoped: Record<string, History> = {};
      for (const [id, value] of Object.entries(entries)) {
        const row =
          isCustomerId(id) && ids.has(id) ? decodeHistory(value) : null;
        if (!row) return false;
        scoped[id] = row;
      }
      const before = durable;
      const withChanges = (records: typeof durable) => ({
        ...Object.fromEntries(
          Object.entries(records).filter(([id]) => !ids.has(id)),
        ),
        ...scoped,
      });
      if (!persist(withChanges(before))) return false;
      if (!finish()) {
        if (!persist(before)) publish({ ...snapshot, storage: "write-error" });
        return false;
      }
      publish({ ...snapshot, customers: withChanges(snapshot.customers) });
      return true;
    },
    getSnapshot: () => snapshot,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    reconcile(
      profile: CustomerProfile,
      behavior: PurchaseBehavior,
      now = clock(),
      evidence?: FeedbackEvidence,
      products?: readonly AvailableProduct[],
      config?: Policy,
    ) {
      refresh();
      save(
        profile.id,
        reconcileRecommendations(
          profile,
          behavior,
          get(profile.id),
          now,
          products,
          config,
          evidence,
        ),
      );
    },
    track(
      profile: CustomerProfile,
      behavior: PurchaseBehavior,
      id: string,
      type: Exclude<EventType, "generated">,
      surface: Exclude<Surface, "engine">,
      now = clock(),
      evidence?: FeedbackEvidence,
      products?: readonly AvailableProduct[],
      config?: Policy,
    ) {
      refresh();
      const history = get(profile.id);
      const next = recordEvent(
        profile,
        behavior,
        history,
        id,
        type,
        surface,
        now,
        evidence,
        products,
        config,
      );
      if (next === history) return;
      save(
        profile.id,
        type === "dismissed"
          ? reconcileRecommendations(
              profile,
              behavior,
              next,
              now,
              products,
              config,
              evidence,
            )
          : next,
      );
    },
    reset(customerId: string, finish: () => boolean = () => true) {
      refresh();
      if (!isCustomerId(customerId)) return false;
      const before = durable;
      const stored = { ...durable };
      const needsWrite = Object.hasOwn(stored, customerId);
      delete stored[customerId];
      if (needsWrite && !persist(stored)) {
        publish({ ...snapshot, storage: "write-error" });
        return false;
      }
      if (!finish()) {
        if (needsWrite && !persist(before))
          publish({ ...snapshot, storage: "write-error" });
        return false;
      }
      const customers = { ...snapshot.customers };
      delete customers[customerId];
      publish({ ...snapshot, customers });
      return true;
    },
  };
}
export type RecommendationRepository = ReturnType<
  typeof createRecommendationRepository
>;
