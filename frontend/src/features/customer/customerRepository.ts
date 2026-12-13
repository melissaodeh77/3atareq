import type { Language } from "../../i18n/dictionaries";
import {
  customerValues,
  decodeRecord,
  onboardingSteps,
  schemaVersion,
  validateValues,
} from "./customer";
import type {
  CookieId,
  CustomerProfile,
  CustomerValues,
  DemoRecord,
  EntrySource,
  OnboardingDraft,
  OnboardingStep,
} from "./customer";

export const customerStorageKey = "atareeq.customer-demo.v1";
type StorageStatus = "ready" | "unavailable" | "write-error";
type CustomerSnapshot = {
  record: DemoRecord | null;
  invalid: boolean;
  storage: StorageStatus;
};
type DemoStorage = Pick<Storage, "getItem" | "setItem" | "removeItem">;

export function createCustomerRepository(
  storage: () => DemoStorage = () => window.localStorage,
  now = () => new Date().toISOString(),
  createId = () =>
    `demo-${globalThis.crypto?.randomUUID?.() ?? `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`}`,
) {
  const listeners = new Set<() => void>();
  let snapshot: CustomerSnapshot = {
    record: null,
    invalid: false,
    storage: "ready",
  };
  let knownStoredData = false;
  let lastRaw: string | null | undefined;

  function refresh() {
    let raw: string | null;
    try {
      raw = storage().getItem(customerStorageKey);
    } catch {
      if (snapshot.storage !== "unavailable")
        publish({ ...snapshot, storage: "unavailable" });
      return;
    }
    if (raw === lastRaw) return;
    lastRaw = raw;
    knownStoredData = raw !== null;
    let record: DemoRecord | null = null;
    if (raw !== null) {
      try {
        record = decodeRecord(JSON.parse(raw));
      } catch {
        /* Malformed data is handled like an unsupported record. */
      }
    }
    publish({ record, invalid: raw !== null && !record, storage: "ready" });
  }
  refresh();

  function publish(next: CustomerSnapshot) {
    snapshot = next;
    listeners.forEach((listener) => listener());
  }

  function write(record: DemoRecord) {
    try {
      const raw = JSON.stringify(record);
      storage().setItem(customerStorageKey, raw);
      lastRaw = raw;
      knownStoredData = true;
      publish({ record, invalid: false, storage: "ready" });
    } catch {
      publish({
        record,
        invalid: false,
        storage:
          snapshot.storage === "unavailable" ? "unavailable" : "write-error",
      });
    }
    return record;
  }

  function changes(record: DemoRecord, values: CustomerValues) {
    const next = customerValues(values);
    const timestamp = now();
    const updatedAt =
      timestamp > record.updatedAt ? timestamp : record.updatedAt;
    const preferencesChanged =
      JSON.stringify(next.declared) !== JSON.stringify(record.declared) ||
      JSON.stringify(next.settings) !== JSON.stringify(record.settings);
    return {
      ...next,
      updatedAt,
      preferencesUpdatedAt: preferencesChanged
        ? updatedAt
        : record.preferencesUpdatedAt,
    };
  }

  return {
    key: customerStorageKey,
    refresh,
    activate(profile: CustomerProfile) {
      const current = decodeRecord(profile);
      if (current?.kind !== "profile") return false;
      write(current);
      return true;
    },
    selectFavorite(customerId: string, favoriteCookie: CookieId | null) {
      const profile = snapshot.record;
      if (profile?.kind !== "profile" || profile.id !== customerId)
        return false;
      if (
        profile.declared.favoriteCookie === favoriteCookie &&
        profile.declared.favoriteCookieSelection
      )
        return true;
      const declared: CustomerValues["declared"] = {
        favoriteDrink: profile.declared.favoriteDrink,
        cookieExperience: profile.declared.cookieExperience,
        favoriteCookie,
        ...(favoriteCookie !== null && {
          favoriteCookieSelection: {
            source: "cookie-experience-selection",
            at: now(),
          },
        }),
      };
      const values = { ...profile, declared };
      if (!validateValues(values)) return false;
      write({ ...profile, ...changes(profile, values) });
      return true;
    },
    getSnapshot: () => snapshot,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    begin(language: Language, entrySource: EntrySource) {
      if (snapshot.record) return snapshot.record;
      const createdAt = now();
      const draft: OnboardingDraft = {
        schemaVersion,
        id: createId(),
        kind: "draft",
        reached: "identity",
        createdAt,
        updatedAt: createdAt,
        preferencesUpdatedAt: createdAt,
        entrySource,
        nickname: null,
        declared: {
          favoriteDrink: null,
          cookieExperience: null,
          favoriteCookie: null,
        },
        settings: {
          language,
          recommendations: false,
          locationReminders: false,
          promotions: false,
        },
      };
      return write(draft);
    },
    saveDraft(step: OnboardingStep, values: CustomerValues, advance = false) {
      const draft = snapshot.record;
      const stepIndex = onboardingSteps.indexOf(step);
      if (
        draft?.kind !== "draft" ||
        stepIndex < 0 ||
        stepIndex > onboardingSteps.indexOf(draft.reached) ||
        !validateValues(values) ||
        values.declared.favoriteCookieSelection !== undefined
      )
        return false;
      const next = onboardingSteps[stepIndex + 1];
      const reached =
        advance && step === draft.reached && next ? next : draft.reached;
      write({ ...draft, ...changes(draft, values), reached });
      return true;
    },
    complete() {
      const draft = snapshot.record;
      if (draft?.kind === "profile") return draft;
      if (draft?.kind !== "draft" || draft.reached !== "complete") return null;
      const { id, createdAt, entrySource } = draft;
      const values = changes(draft, draft);
      return write({
        id,
        createdAt,
        entrySource,
        schemaVersion,
        ...values,
        kind: "profile",
        completedAt: values.updatedAt,
      });
    },
    update(values: CustomerValues) {
      const profile = snapshot.record;
      if (profile?.kind !== "profile" || !validateValues(values)) return false;
      const next =
        values.declared.favoriteCookie &&
        values.declared.favoriteCookie !== profile.declared.favoriteCookie
          ? {
              ...values,
              declared: {
                ...values.declared,
                favoriteCookieSelection: {
                  source: "profile-selection" as const,
                  at: now(),
                },
              },
            }
          : values;
      write({ ...profile, ...changes(profile, next) });
      return true;
    },
    syncLanguage(language: Language) {
      const record = snapshot.record;
      if (!record || record.settings.language === language) return;
      write({
        ...record,
        ...changes(record, {
          ...record,
          settings: { ...record.settings, language },
        }),
      });
    },
    reset(expectedId?: string) {
      refresh();
      if (expectedId && snapshot.record?.id !== expectedId) return false;
      let status: StorageStatus = "ready";
      try {
        storage().removeItem(customerStorageKey);
        knownStoredData = false;
        lastRaw = null;
      } catch {
        if (knownStoredData) {
          publish({ ...snapshot, storage: "write-error" });
          return false;
        }
        status = "unavailable";
      }
      publish({ record: null, invalid: false, storage: status });
      return true;
    },
  };
}

export type CustomerRepository = ReturnType<typeof createCustomerRepository>;
