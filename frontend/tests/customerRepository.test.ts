import { describe, expect, it, vi } from "vitest";
import {
  customerValues,
  onboardingSteps,
  parseNickname,
} from "../src/features/customer/customer";
import { analyzePurchases } from "../src/features/purchases/behavior";
import {
  createCustomerRepository,
  customerStorageKey,
} from "../src/features/customer/customerRepository";

const createdAt = "2026-12-08T12:00:00.000Z";
const updatedAt = "2026-12-09T12:00:00.000Z";
const customerId = "demo-sample-123";

function fixture() {
  const entries = new Map<string, string>();
  const storage = {
    getItem: (key: string) => entries.get(key) ?? null,
    setItem: vi.fn((key: string, value: string) => {
      entries.set(key, value);
    }),
    removeItem: vi.fn((key: string) => {
      entries.delete(key);
    }),
  };
  const now = vi.fn(() => createdAt);
  const id = vi.fn(() => customerId);
  const restore = () => createCustomerRepository(() => storage, now, id);
  return { storage, now, id, restore, repository: restore() };
}

type Repository = ReturnType<typeof createCustomerRepository>;

function reachCompletion(repository: Repository) {
  const initial = repository.begin("ar", "cup-qr");
  for (const step of onboardingSteps.slice(0, -1)) {
    expect(repository.saveDraft(step, initial, true)).toBe(true);
  }
  return initial;
}

describe("local demo repository", () => {
  it("starts one versioned draft and restores declarations, progress, source, and identifier", () => {
    const { repository, restore, id } = fixture();
    const draft = repository.begin("ar", "cup-qr");
    expect(draft).toMatchObject({
      id: customerId,
      schemaVersion: 1,
      kind: "draft",
      reached: "identity",
      entrySource: "cup-qr",
      settings: {
        language: "ar",
        recommendations: false,
        promotions: false,
        locationReminders: false,
      },
    });
    expect(repository.begin("en", null)).toBe(draft);
    expect(id).toHaveBeenCalledTimes(1);
    expect(
      repository.saveDraft("identity", { ...draft, nickname: "Moon" }, true),
    ).toBe(true);
    const resumed = restore();
    expect(resumed.getSnapshot().record).toMatchObject({
      id: customerId,
      nickname: "Moon",
      reached: "drink",
      entrySource: "cup-qr",
    });
    expect(resumed.complete()).toBeNull();
  });

  it("prevents advancing unvisited steps and validates preferences and nicknames", () => {
    const { repository } = fixture();
    const draft = repository.begin("ar", null);
    expect(repository.saveDraft("drink", draft, true)).toBe(false);
    expect(
      repository.saveDraft(
        "identity",
        { ...draft, nickname: "mail@example.com" },
        true,
      ),
    ).toBe(false);
    expect(
      repository.saveDraft("identity", {
        ...draft,
        declared: { ...draft.declared, favoriteDrink: "invented" },
      } as unknown as typeof draft),
    ).toBe(false);
    expect(
      repository.saveDraft("identity", {
        ...draft,
        declared: { ...draft.declared, favoriteCookie: "double-chocolate" },
      }),
    ).toBe(false);
    expect(parseNickname("  قمر  ")).toBe("قمر");
    expect(parseNickname("0591234567")).toBeUndefined();
    expect(parseNickname("   ")).toBeNull();
    expect(repository.getSnapshot().record).toBe(draft);
  });

  it("completes with skipped options exactly once and keeps verified purchases unavailable", () => {
    const { repository, restore, storage } = fixture();
    reachCompletion(repository);
    const profile = repository.complete();
    expect(profile).toMatchObject({
      id: customerId,
      kind: "profile",
      createdAt,
      completedAt: createdAt,
      nickname: null,
      declared: {
        favoriteDrink: null,
        cookieExperience: null,
        favoriteCookie: null,
      },
    });
    expect(profile).not.toHaveProperty("reached");
    expect(profile).not.toHaveProperty("observedBehavior");
    const writes = storage.setItem.mock.calls.length;
    expect(repository.complete()).toBe(profile);
    expect(storage.setItem).toHaveBeenCalledTimes(writes);
    expect(restore().getSnapshot().record).toEqual(profile);
    expect(analyzePurchases([], customerId, createdAt)).toMatchObject({
      count: 0,
      favoriteDrink: null,
      firstCookiePurchase: null,
    });
  });

  it("updates declared data and language while preserving identity and completion dates", () => {
    const { repository, now, restore } = fixture();
    reachCompletion(repository);
    const profile = repository.complete();
    if (!profile) throw new Error("Expected a completed profile");
    now.mockReturnValue(updatedAt);
    expect(
      repository.update({
        ...customerValues(profile),
        nickname: "Moon",
        declared: {
          favoriteDrink: "espresso",
          cookieExperience: "once",
          favoriteCookie: "double-chocolate",
        },
        settings: { ...profile.settings, recommendations: true },
      }),
    ).toBe(true);
    repository.syncLanguage("en");
    const record = restore().getSnapshot().record;
    expect(record).toMatchObject({
      id: customerId,
      createdAt,
      completedAt: createdAt,
      updatedAt,
      preferencesUpdatedAt: updatedAt,
      nickname: "Moon",
      declared: {
        favoriteDrink: "espresso",
        cookieExperience: "once",
        favoriteCookie: "double-chocolate",
      },
      settings: {
        language: "en",
        recommendations: true,
        locationReminders: false,
        promotions: false,
      },
    });
    expect(record).not.toHaveProperty("verifiedPurchases");
  });

  it.each([
    "{",
    "null",
    "{}",
    '{"schemaVersion":9}',
    '{"schemaVersion":1,"kind":"profile"}',
  ])("recovers from invalid stored data %s", (raw) => {
    const { storage, restore } = fixture();
    storage.setItem(customerStorageKey, raw);
    const repository = restore();
    expect(repository.getSnapshot()).toEqual({
      record: null,
      invalid: true,
      storage: "ready",
    });
    expect(repository.complete()).toBeNull();
    repository.begin("en", null);
    expect(restore().getSnapshot().invalid).toBe(false);
  });

  it("rejects an otherwise valid record with unsupported schema or invalid declarations", () => {
    const { repository, storage, restore } = fixture();
    const draft = repository.begin("en", null);
    for (const data of [
      { ...draft, schemaVersion: 2 },
      {
        ...draft,
        declared: { ...draft.declared, favoriteDrink: "latte-spelled-wrong" },
      },
      { ...draft, settings: { ...draft.settings, promotions: "yes" } },
      { ...draft, entrySource: "verified" },
      { ...draft, reached: "past-completion" },
    ]) {
      storage.setItem(customerStorageKey, JSON.stringify(data));
      expect(restore().getSnapshot()).toMatchObject({
        record: null,
        invalid: true,
      });
    }
  });

  it("supports an in-memory session when storage is unavailable", () => {
    const repository = createCustomerRepository(
      () => {
        throw new Error("Blocked");
      },
      () => createdAt,
      () => customerId,
    );
    expect(repository.getSnapshot().storage).toBe("unavailable");
    reachCompletion(repository);
    expect(repository.complete()?.id).toBe(customerId);
    expect(repository.getSnapshot().storage).toBe("unavailable");
    expect(repository.reset()).toBe(true);
    expect(repository.getSnapshot()).toEqual({
      record: null,
      invalid: false,
      storage: "unavailable",
    });
  });

  it("reports write and remove errors without pretending the durable record was updated or erased", () => {
    const { storage, repository, restore } = fixture();
    const draft = repository.begin("ar", null);
    storage.setItem.mockImplementationOnce(() => {
      throw new Error("Quota");
    });
    expect(
      repository.saveDraft("identity", { ...draft, nickname: "Moon" }),
    ).toBe(true);
    expect(repository.getSnapshot()).toMatchObject({
      storage: "write-error",
      record: { nickname: "Moon" },
    });
    expect(restore().getSnapshot().record?.nickname).toBeNull();
    storage.removeItem.mockImplementationOnce(() => {
      throw new Error("Blocked");
    });
    expect(repository.reset()).toBe(false);
    expect(repository.getSnapshot().record?.id).toBe(customerId);
    expect(restore().getSnapshot().record?.id).toBe(customerId);
  });

  it.each(["draft", "profile"])("resets only the demo key for a %s", (kind) => {
    const { repository, storage, restore } = fixture();
    reachCompletion(repository);
    if (kind === "profile") repository.complete();
    storage.setItem("atareeq.language", "en");
    storage.setItem("other-app", "keep");
    expect(repository.reset()).toBe(true);
    expect(restore().getSnapshot().record).toBeNull();
    expect(storage.removeItem).toHaveBeenCalledExactlyOnceWith(
      customerStorageKey,
    );
    expect(storage.getItem("atareeq.language")).toBe("en");
    expect(storage.getItem("other-app")).toBe("keep");
  });
});
