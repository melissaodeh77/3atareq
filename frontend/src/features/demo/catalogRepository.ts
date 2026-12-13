import { branches, catalog, categories } from "../purchases/catalog";
import type { LocalName, Product } from "../purchases/catalog";
import { isIdentifier, isObject, oneOf } from "../purchases/purchase";
import { createDemoStore } from "./store";
import { policy } from "../recommendations/engine";
import type { Policy } from "../recommendations/engine";

export type DemoBranch = {
  id: string;
  name: LocalName;
  active: boolean;
  coordinates: "unverified";
};
export type Marketing = {
  revision: number;
  confidentDrinks: number;
  reactivationDays: number;
  validityDays: number;
  dismissalDays: number;
  avoidanceDays: number;
  offerEnabled: boolean;
  offerPercent: number;
  offerDays: number;
  pairings: Readonly<Record<string, readonly string[]>>;
};
export const defaultMarketing: Marketing = {
  revision: 1,
  confidentDrinks: policy.confidentDrinks,
  reactivationDays: policy.reactivationDays,
  validityDays: policy.validity / 86_400_000,
  dismissalDays: policy.dismissalCooldown / 86_400_000,
  avoidanceDays: policy.feedback.avoidance / 86_400_000,
  offerEnabled: true,
  offerPercent: policy.offerPercent,
  offerDays: policy.offerValidity / 86_400_000,
  pairings: policy.pairings,
};
export const demoCatalogKey = "atareeq.commerce-demo.v1";
export const demoImages = catalog.flatMap(({ image }) =>
  image ? [image] : [],
);
export const defaultBranches: readonly DemoBranch[] = Object.entries(
  branches,
).map(([id, row]) => ({ id, ...row, coordinates: "unverified" }));
type Commerce = {
  products: readonly Product[];
  branches: readonly DemoBranch[];
  marketing: Marketing;
};
const defaults: Commerce = {
  products: catalog,
  branches: defaultBranches,
  marketing: defaultMarketing,
};

function numberWithin(
  value: unknown,
  min: number,
  max: number,
): value is number {
  return (
    typeof value === "number" &&
    Number.isSafeInteger(value) &&
    value >= min &&
    value <= max
  );
}
function displayName(value: unknown): value is LocalName {
  return (
    isObject(value) &&
    [value.ar, value.en].every(
      (text) =>
        typeof text === "string" &&
        text === text.trim() &&
        text.length > 0 &&
        text.length <= 90,
    )
  );
}
function decodeProduct(value: unknown): Product | null {
  if (!isObject(value)) return null;
  const { id, name, category, price, active, image } = value;
  if (
    !isIdentifier(id) ||
    !displayName(name) ||
    !oneOf(categories, category) ||
    !numberWithin(price, 1, 1_000_000) ||
    typeof active !== "boolean" ||
    (image !== undefined &&
      (typeof image !== "string" || !demoImages.includes(image)))
  )
    return null;
  const historic = catalog.find((row) => row.id === id);
  if (historic && historic.category !== category) return null;
  return { id, name, category, price, active, ...(image && { image }) };
}
function decodeBranch(value: unknown): DemoBranch | null {
  if (!isObject(value)) return null;
  const { id, name, active, coordinates } = value;
  return isIdentifier(id) &&
    displayName(name) &&
    typeof active === "boolean" &&
    coordinates === "unverified"
    ? { id, name, active, coordinates }
    : null;
}
export function decodeMarketing(value: unknown): Marketing | null {
  if (!isObject(value)) return null;
  const {
    revision,
    confidentDrinks,
    reactivationDays,
    validityDays,
    dismissalDays,
    avoidanceDays,
    offerEnabled,
    offerPercent,
    offerDays,
    pairings,
  } = value;
  if (
    !numberWithin(revision, 1, 1_000_000) ||
    !numberWithin(confidentDrinks, 1, 25) ||
    !numberWithin(reactivationDays, 1, 120) ||
    !numberWithin(validityDays, 1, 30) ||
    !numberWithin(dismissalDays, 1, 90) ||
    !numberWithin(avoidanceDays, 1, 120) ||
    typeof offerEnabled !== "boolean" ||
    !numberWithin(offerPercent, 1, 50) ||
    !numberWithin(offerDays, 1, 30) ||
    !isObject(pairings)
  )
    return null;
  const validated: Record<string, string[]> = {};
  for (const [drink, cookies] of Object.entries(pairings)) {
    if (
      !isIdentifier(drink) ||
      !Array.isArray(cookies) ||
      cookies.length > 20 ||
      !cookies.every(isIdentifier) ||
      new Set(cookies).size !== cookies.length
    )
      return null;
    validated[drink] = cookies;
  }
  return {
    revision,
    confidentDrinks,
    reactivationDays,
    validityDays,
    dismissalDays,
    avoidanceDays,
    offerEnabled,
    offerPercent,
    offerDays,
    pairings: validated,
  };
}
function decodeCommerce(value: unknown): Commerce | null {
  if (
    !isObject(value) ||
    !Array.isArray(value.products) ||
    !Array.isArray(value.branches)
  )
    return null;
  const products = value.products.map(decodeProduct);
  const locations = value.branches.map(decodeBranch);
  const marketing = decodeMarketing(value.marketing);
  if (
    !marketing ||
    !products.every((item) => item !== null) ||
    !locations.every((item) => item !== null) ||
    new Set(products.map(({ id }) => id)).size !== products.length ||
    new Set(locations.map(({ id }) => id)).size !== locations.length
  )
    return null;
  return { products, branches: locations, marketing };
}

export function configuredPolicy(settings: Marketing): Policy {
  const day = 86_400_000;
  return {
    ...policy,
    confidentDrinks: settings.confidentDrinks,
    reactivationDays: settings.reactivationDays,
    validity: settings.validityDays * day,
    dismissalCooldown: settings.dismissalDays * day,
    feedback: { ...policy.feedback, avoidance: settings.avoidanceDays * day },
    pairings: settings.pairings,
    offerValidity: settings.offerDays * day,
    offerPercent: settings.offerEnabled ? settings.offerPercent : 0,
  };
}

export function createCatalogRepository() {
  const store = createDemoStore(demoCatalogKey, defaults, decodeCommerce);
  return {
    ...store,
    saveProduct(input: unknown, editingId?: string) {
      store.refresh();
      const value = store.getSnapshot().value;
      const row = decodeProduct(input);
      if (
        !row ||
        value.products.some(({ id }) => id === row.id) !== Boolean(editingId) ||
        (editingId &&
          (editingId !== row.id ||
            value.products.find(({ id }) => id === editingId)?.category !==
              row.category))
      )
        return "invalid";
      const products = editingId
        ? value.products.map((item) => (item.id === row.id ? row : item))
        : [...value.products, row];
      return store.change({ ...value, products });
    },
    saveBranch(input: unknown, editingId?: string) {
      store.refresh();
      const value = store.getSnapshot().value;
      const row = decodeBranch(input);
      if (
        !row ||
        value.branches.some(({ id }) => id === row.id) !== Boolean(editingId) ||
        (editingId && editingId !== row.id)
      )
        return "invalid";
      const locations = editingId
        ? value.branches.map((item) => (item.id === row.id ? row : item))
        : [...value.branches, row];
      return store.change({ ...value, branches: locations });
    },
    saveMarketing(input: unknown) {
      store.refresh();
      const value = store.getSnapshot().value;
      const row = decodeMarketing(input);
      if (
        !row ||
        row.revision !== value.marketing.revision ||
        Object.entries(row.pairings).some(
          ([drink, cookies]) =>
            !value.products.some(
              ({ id, category }) => id === drink && category === "drink",
            ) ||
            cookies.some(
              (cookie) =>
                !value.products.some(
                  ({ id, category }) => id === cookie && category === "cookie",
                ),
            ),
        )
      )
        return "invalid";
      return store.change({
        ...value,
        marketing: { ...row, revision: row.revision + 1 },
      });
    },
  };
}
export type CatalogRepository = ReturnType<typeof createCatalogRepository>;
