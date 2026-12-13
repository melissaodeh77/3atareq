type Language = "ar" | "en";
import {
  catalogDrinks,
  favoriteCookieIds,
  profileCookies,
} from "../purchases/catalog.js";

export const schemaVersion = 1;
export const onboardingSteps = [
  "identity",
  "drink",
  "cookies",
  "preferences",
  "complete",
] as const;
export const drinkIds = [...catalogDrinks, "other", "unsure"] as const;
export const cookieIds = profileCookies;
export const cookieExperiences = [
  "never",
  "once",
  "sometimes",
  "regularly",
  "unsure",
] as const;
export type DrinkId = (typeof drinkIds)[number];
export type CookieId = (typeof favoriteCookieIds)[number];
export type CookieExperience = (typeof cookieExperiences)[number];
export type OnboardingStep = (typeof onboardingSteps)[number];
export type EntrySource = "cup-qr" | null;

export type DeclaredPreferences = {
  favoriteDrink: DrinkId | null;
  cookieExperience: CookieExperience | null;
  favoriteCookie: CookieId | null;
  favoriteCookieSelection?: {
    source: "cookie-experience-selection" | "profile-selection";
    at: string;
  };
};

export type CustomerSettings = {
  language: Language;
  recommendations: boolean;
  locationReminders: boolean;
  promotions: boolean;
};

export type CustomerValues = {
  nickname: string | null;
  declared: DeclaredPreferences;
  settings: CustomerSettings;
};

type DemoIdentity = {
  schemaVersion: typeof schemaVersion;
  id: string;
  createdAt: string;
  updatedAt: string;
  preferencesUpdatedAt: string;
  entrySource: EntrySource;
} & CustomerValues;

export type OnboardingDraft = DemoIdentity & {
  kind: "draft";
  reached: OnboardingStep;
};
export type CustomerProfile = DemoIdentity & {
  kind: "profile";
  completedAt: string;
};
export type DemoRecord = OnboardingDraft | CustomerProfile;

export const nicknameLimit = 32;

export function parseNickname(value: string): string | null | undefined {
  const nickname = value.trim().normalize("NFC");
  if (!nickname) return null;
  if (
    nickname.length > nicknameLimit ||
    !/^\p{L}[\p{L}\p{M} '\u2019-]*$/u.test(nickname)
  )
    return undefined;
  return nickname;
}

export function hasCookieExperience(value: CookieExperience | null) {
  return value === "once" || value === "sometimes" || value === "regularly";
}

export function isChoice<T extends string>(
  choices: readonly T[],
  value: unknown,
): value is T {
  return (
    typeof value === "string" && choices.some((choice) => choice === value)
  );
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isNullableChoice<T extends string>(
  choices: readonly T[],
  value: unknown,
): value is T | null {
  return value === null || isChoice(choices, value);
}

function isDate(value: unknown): value is string {
  return (
    typeof value === "string" &&
    /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(value) &&
    Number.isFinite(Date.parse(value)) &&
    new Date(value).toISOString() === value
  );
}

export function validateValues(value: unknown): value is CustomerValues {
  if (!isObject(value)) return false;
  const { nickname, declared, settings } = value;
  return (
    (nickname === null ||
      (typeof nickname === "string" && parseNickname(nickname) === nickname)) &&
    isObject(declared) &&
    isNullableChoice(drinkIds, declared.favoriteDrink) &&
    isNullableChoice(cookieExperiences, declared.cookieExperience) &&
    isNullableChoice(favoriteCookieIds, declared.favoriteCookie) &&
    (declared.favoriteCookieSelection === undefined
      ? declared.favoriteCookie === null ||
        hasCookieExperience(declared.cookieExperience)
      : declared.favoriteCookie !== null &&
        isObject(declared.favoriteCookieSelection) &&
        isChoice(
          ["cookie-experience-selection", "profile-selection"],
          declared.favoriteCookieSelection.source,
        ) &&
        isDate(declared.favoriteCookieSelection.at)) &&
    isObject(settings) &&
    isChoice(["ar", "en"], settings.language) &&
    typeof settings.recommendations === "boolean" &&
    typeof settings.locationReminders === "boolean" &&
    typeof settings.promotions === "boolean"
  );
}

export function customerValues(values: CustomerValues): CustomerValues {
  const { nickname, declared, settings } = values;
  return {
    nickname,
    declared: {
      favoriteDrink: declared.favoriteDrink,
      cookieExperience: declared.cookieExperience,
      favoriteCookie: declared.favoriteCookie,
      ...(declared.favoriteCookieSelection && {
        favoriteCookieSelection: { ...declared.favoriteCookieSelection },
      }),
    },
    settings: {
      language: settings.language,
      recommendations: settings.recommendations,
      locationReminders: settings.locationReminders,
      promotions: settings.promotions,
    },
  };
}

export function decodeRecord(value: unknown): DemoRecord | null {
  if (!isObject(value)) return null;
  const {
    schemaVersion: version,
    id,
    createdAt,
    updatedAt,
    preferencesUpdatedAt,
    entrySource,
    kind,
    reached,
    completedAt,
  } = value;
  if (
    version !== schemaVersion ||
    typeof id !== "string" ||
    !/^demo-[a-z0-9-]{8,80}$/.test(id) ||
    !isDate(createdAt) ||
    !isDate(updatedAt) ||
    !isDate(preferencesUpdatedAt) ||
    preferencesUpdatedAt < createdAt ||
    updatedAt < preferencesUpdatedAt ||
    (entrySource !== null && entrySource !== "cup-qr") ||
    !validateValues(value)
  )
    return null;
  const identity: DemoIdentity = {
    schemaVersion,
    id,
    createdAt,
    updatedAt,
    preferencesUpdatedAt,
    entrySource,
    ...customerValues(value),
  };
  const selection = identity.declared.favoriteCookieSelection;
  if (
    selection &&
    (kind !== "profile" || selection.at < createdAt || selection.at > updatedAt)
  )
    return null;
  if (kind === "draft" && isChoice(onboardingSteps, reached))
    return { ...identity, kind, reached };
  if (
    kind === "profile" &&
    isDate(completedAt) &&
    completedAt >= createdAt &&
    completedAt <= updatedAt
  )
    return { ...identity, kind, completedAt };
  return null;
}
