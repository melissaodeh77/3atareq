import { analyzePurchases } from "../purchases/behavior";
import {
  isCustomerId,
  isIdentifier,
  isObject,
  isTimestamp,
  oneOf,
} from "../purchases/purchase";
import type { Purchase } from "../purchases/purchase";
import type { CustomerProfile } from "../customer/customer";
import {
  emptyFeedback,
  experiencesFrom,
  experienceStates,
  parseInput,
  reviewKey,
} from "./domain";
import type { CookieFeedback, FeedbackHistory, PromptState } from "./domain";

export const feedbackStorageKey = "atareeq.feedback-demo.v1";
type StoragePort = Pick<Storage, "getItem" | "setItem" | "removeItem">;
type Customers = Record<string, FeedbackHistory>;
type Snapshot = {
  customers: Customers;
  invalid: boolean;
  storage: "ready" | "unavailable" | "write-error";
};
type Scope = {
  profile: CustomerProfile | null;
  purchases: readonly Purchase[];
};
const promptActions = ["later", "skipped", "removed"] as const;

function decodeReview(
  value: unknown,
  customerId: string,
): CookieFeedback | null {
  if (!isObject(value)) return null;
  const {
    schemaVersion,
    feedbackId,
    purchaseId,
    productId,
    createdAt,
    updatedAt,
  } = value;
  const input = parseInput(value);
  if (
    schemaVersion !== 1 ||
    value.customerId !== customerId ||
    !isIdentifier(feedbackId) ||
    !isIdentifier(purchaseId) ||
    !isIdentifier(productId) ||
    !isTimestamp(createdAt) ||
    !isTimestamp(updatedAt) ||
    updatedAt < createdAt ||
    !input
  )
    return null;
  return {
    schemaVersion,
    feedbackId,
    customerId,
    purchaseId,
    productId,
    createdAt,
    updatedAt,
    ...input,
  };
}

function decodePrompt(value: unknown): PromptState | null {
  if (!isObject(value)) return null;
  const { purchaseId, productId, action, at } = value;
  return isIdentifier(purchaseId) &&
    isIdentifier(productId) &&
    oneOf(promptActions, action) &&
    isTimestamp(at)
    ? { purchaseId, productId, action, at }
    : null;
}

function decodeHistory(
  value: unknown,
  customerId: string,
): FeedbackHistory | null {
  if (
    !isObject(value) ||
    !Array.isArray(value.feedback) ||
    !Array.isArray(value.prompts)
  )
    return null;
  const feedback = new Map<string, CookieFeedback>();
  const ids = new Set<string>();
  for (const candidate of value.feedback) {
    const row = decodeReview(candidate, customerId);
    if (!row || feedback.has(reviewKey(row)) || ids.has(row.feedbackId))
      return null;
    feedback.set(reviewKey(row), row);
    ids.add(row.feedbackId);
  }
  const prompts = new Map<string, PromptState>();
  for (const candidate of value.prompts) {
    const row = decodePrompt(candidate);
    if (!row || prompts.has(reviewKey(row))) return null;
    prompts.set(reviewKey(row), row);
  }
  return { feedback: [...feedback.values()], prompts: [...prompts.values()] };
}

export function createFeedbackRepository(
  scope: () => Scope,
  storage: () => StoragePort = () => window.localStorage,
  clock = () => new Date().toISOString(),
  makeId = () =>
    "feedback-" +
    (globalThis.crypto?.randomUUID?.() ??
      Date.now().toString(36) + "-" + Math.random().toString(36).slice(2)),
) {
  let snapshot: Snapshot = { customers: {}, invalid: false, storage: "ready" };
  let durable: Customers = {};
  let unsupported = false;
  const listeners = new Set<() => void>();
  let lastRaw: string | null | undefined;
  function refresh() {
    let raw: string | null;
    try {
      raw = storage().getItem(feedbackStorageKey);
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
          for (const [id, value] of Object.entries(parsed.customers)) {
            const history = isCustomerId(id) ? decodeHistory(value, id) : null;
            if (history) snapshot.customers[id] = history;
            else snapshot.invalid = true;
          }
          durable = snapshot.customers;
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
  function publish(next: Snapshot) {
    snapshot = next;
    listeners.forEach((listener) => listener());
  }
  refresh();
  function persist(customers: Customers) {
    if (unsupported) return false;
    try {
      const raw = Object.keys(customers).length
        ? JSON.stringify({ schemaVersion: 1, customers })
        : null;
      if (raw === null) storage().removeItem(feedbackStorageKey);
      else storage().setItem(feedbackStorageKey, raw);
      lastRaw = raw;
      durable = customers;
      return true;
    } catch {
      return false;
    }
  }
  function get(customerId: string) {
    return isCustomerId(customerId)
      ? (snapshot.customers[customerId] ?? emptyFeedback)
      : emptyFeedback;
  }
  function save(customerId: string, history: FeedbackHistory) {
    const customers = { ...snapshot.customers, [customerId]: history };
    const saved = persist(customers);
    publish({
      ...snapshot,
      customers,
      storage: saved
        ? "ready"
        : snapshot.storage === "unavailable"
          ? "unavailable"
          : "write-error",
    });
    return saved ? ("saved" as const) : ("session" as const);
  }
  function readScope(customerId: string, now: string) {
    refresh();
    const current = scope();
    if (!isCustomerId(customerId) || current.profile?.id !== customerId)
      return null;
    const history = get(customerId);
    const opportunities = experiencesFrom(
      analyzePurchases(current.purchases, customerId, now),
    );
    return {
      history,
      opportunities,
      ...experienceStates(opportunities, history, customerId, now),
    };
  }

  return {
    key: feedbackStorageKey,
    refresh,
    get,
    replaceCustomers(
      ids: ReadonlySet<string>,
      entries: Readonly<Record<string, FeedbackHistory>>,
      finish: () => boolean = () => true,
    ) {
      refresh();
      const scoped: Record<string, FeedbackHistory> = {};
      for (const [id, value] of Object.entries(entries)) {
        const row =
          isCustomerId(id) && ids.has(id) ? decodeHistory(value, id) : null;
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
    write(
      customerId: string,
      purchaseId: string,
      productId: string,
      raw: unknown,
      expectedId?: string,
    ) {
      const at = clock();
      const current = readScope(customerId, at);
      const input = parseInput(raw);
      if (!current || !input) return "invalid";
      const existing = current.history.feedback.find(
        (row) => row.purchaseId === purchaseId && row.productId === productId,
      );
      if (expectedId === undefined && existing) return "duplicate";
      if (
        expectedId !== undefined &&
        (!existing || existing.feedbackId !== expectedId)
      )
        return "invalid";
      if (
        !current.opportunities.some(
          ({ purchase, item }) =>
            purchase.purchaseId === purchaseId && item.productId === productId,
        ) ||
        (existing && !current.valid.some(({ review }) => review === existing))
      )
        return "invalid";
      const feedbackId = existing?.feedbackId ?? makeId();
      if (
        !isIdentifier(feedbackId) ||
        (!existing &&
          current.history.feedback.some((row) => row.feedbackId === feedbackId))
      )
        return "invalid";
      const row: CookieFeedback = {
        schemaVersion: 1,
        feedbackId,
        customerId,
        purchaseId,
        productId,
        createdAt: existing?.createdAt ?? at,
        updatedAt: at,
        ...input,
      };
      return save(customerId, {
        ...current.history,
        feedback: existing
          ? current.history.feedback.map((value) =>
              value === existing ? row : value,
            )
          : [...current.history.feedback, row],
      });
    },
    remove(customerId: string, feedbackId: string) {
      refresh();
      if (scope().profile?.id !== customerId) return "invalid";
      const history = get(customerId);
      const row = history.feedback.find(
        (candidate) => candidate.feedbackId === feedbackId,
      );
      if (!row) return "invalid";
      return save(customerId, {
        feedback: history.feedback.filter((candidate) => candidate !== row),
        prompts: [
          ...history.prompts.filter(
            (prompt) => reviewKey(prompt) !== reviewKey(row),
          ),
          {
            purchaseId: row.purchaseId,
            productId: row.productId,
            action: "removed",
            at: clock(),
          },
        ],
      });
    },
    prompt(
      customerId: string,
      purchaseId: string,
      productId: string,
      action: "later" | "skipped",
    ) {
      const at = clock();
      const current = readScope(customerId, at);
      if (
        !current?.pending.some(
          ({ purchase, item }) =>
            purchase.purchaseId === purchaseId && item.productId === productId,
        )
      )
        return "invalid";
      const row = { purchaseId, productId, action, at };
      const existing = current.history.prompts.find(
        (prompt) => reviewKey(prompt) === reviewKey(row),
      );
      if (existing && existing.action !== "later") return "invalid";
      return save(customerId, {
        ...current.history,
        prompts: [
          ...current.history.prompts.filter((prompt) => prompt !== existing),
          row,
        ],
      });
    },
    reconcile(customerId: string, purchases: readonly Purchase[]) {
      refresh();
      const history = get(customerId);
      const owned = new Map(
        purchases
          .filter((row) => row.customerId === customerId)
          .map((row) => [row.purchaseId, row]),
      );
      function exists(row: Pick<CookieFeedback, "purchaseId" | "productId">) {
        return owned
          .get(row.purchaseId)
          ?.items.some(
            (item) =>
              item.category === "cookie" && item.productId === row.productId,
          );
      }
      const feedback = history.feedback.filter(exists);
      const prompts = history.prompts.filter(exists);
      if (
        feedback.length !== history.feedback.length ||
        prompts.length !== history.prompts.length
      )
        save(customerId, { feedback, prompts });
    },
    reset(customerId: string, finish: () => boolean = () => true) {
      refresh();
      if (!isCustomerId(customerId)) return false;
      const before = durable;
      const stored = { ...before };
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
export type FeedbackRepository = ReturnType<typeof createFeedbackRepository>;
