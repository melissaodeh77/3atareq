import { branches, catalog, categories, isBranch } from "./catalog.js";
import type { BranchId, Category, LocalName, Product } from "./catalog.js";

export const purchaseStatuses = ["completed", "cancelled", "refunded"] as const;
export const verificationStatuses = [
  "pending",
  "verified",
  "rejected",
] as const;
export type PurchaseStatus = (typeof purchaseStatuses)[number];
export type VerificationStatus = (typeof verificationStatuses)[number];
export type PurchaseSource =
  | "demo-simulator"
  | "demo-staff"
  | "future-staff-portal"
  | "future-pos-integration";
export const transitionReasons = [
  "incorrect-items",
  "customer-request",
  "duplicate-entry",
  "other",
] as const;
export type TransitionReason = (typeof transitionReasons)[number];
export type StatusTransition = {
  staffId: string;
  at: string;
  reason: TransitionReason;
};
export type PurchaseItem = {
  itemId: string;
  productId: string;
  productNameSnapshot: LocalName;
  category: Category;
  quantity: number;
  unitPriceMinorUnits: number;
  lineTotalMinorUnits: number;
};
export type Purchase = {
  purchaseId: string;
  customerId: string;
  branchId: BranchId;
  purchasedAt: string;
  currency: "ILS";
  items: readonly PurchaseItem[];
  subtotalMinorUnits: number;
  discountMinorUnits: number;
  totalMinorUnits: number;
  status: PurchaseStatus;
  verificationStatus: VerificationStatus;
  source: Extract<PurchaseSource, "demo-simulator" | "demo-staff">;
  branchNameSnapshot?: LocalName;
  staffId?: string;
  transition?: StatusTransition;
  externalReference: string | null;
  createdAt: string;
  updatedAt: string;
};
export type PurchaseInput = {
  branchId: BranchId;
  purchasedAt: string;
  items: readonly { productId: string; quantity: number }[];
  discountMinorUnits: number;
  status: PurchaseStatus;
  verificationStatus: VerificationStatus;
  externalReference?: string;
};
export const maxQuantity = 999;
export const maxLines = 30;
export const maxMoney = 999_999_999;

export function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
export function oneOf<T extends string>(
  items: readonly T[],
  value: unknown,
): value is T {
  return typeof value === "string" && items.some((item) => item === value);
}
export function isIdentifier(value: unknown): value is string {
  return typeof value === "string" && /^[a-z0-9][a-z0-9-]{0,95}$/.test(value);
}
export function isCustomerId(value: unknown): value is string {
  return typeof value === "string" && /^demo-[a-z0-9-]{8,80}$/.test(value);
}
export function isTimestamp(value: unknown): value is string {
  return (
    typeof value === "string" &&
    /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(value) &&
    Number.isFinite(Date.parse(value)) &&
    new Date(value).toISOString() === value
  );
}
function money(value: unknown): value is number {
  return (
    typeof value === "number" &&
    Number.isSafeInteger(value) &&
    value >= 0 &&
    value <= maxMoney
  );
}
function quantity(value: unknown): value is number {
  return (
    typeof value === "number" &&
    Number.isSafeInteger(value) &&
    value > 0 &&
    value <= maxQuantity
  );
}
function name(value: unknown): value is string {
  return (
    typeof value === "string" &&
    value.trim() === value &&
    value.length > 0 &&
    value.length <= 120
  );
}
function decodeName(value: unknown): LocalName | undefined {
  if (!isObject(value) || !name(value.ar) || !name(value.en)) return undefined;
  return { ar: value.ar, en: value.en };
}
function decodeTransition(value: unknown): StatusTransition | undefined {
  if (
    !isObject(value) ||
    !isIdentifier(value.staffId) ||
    !isTimestamp(value.at) ||
    !oneOf(transitionReasons, value.reason)
  )
    return undefined;
  return { staffId: value.staffId, at: value.at, reason: value.reason };
}
export type StaffCatalog = {
  staffId: string;
  products: readonly Product[];
  branch: { id: string; name: LocalName; active: boolean };
};
function decodeItem(value: unknown): PurchaseItem | null {
  if (!isObject(value)) return null;
  const {
    itemId,
    productId,
    productNameSnapshot,
    category,
    quantity: amount,
    unitPriceMinorUnits,
    lineTotalMinorUnits,
  } = value;
  const product = catalog.find((item) => item.id === productId);
  if (
    !isIdentifier(itemId) ||
    !isIdentifier(productId) ||
    !isObject(productNameSnapshot) ||
    !name(productNameSnapshot.ar) ||
    !name(productNameSnapshot.en) ||
    !oneOf(categories, category) ||
    (product && product.category !== category) ||
    !quantity(amount) ||
    !money(unitPriceMinorUnits) ||
    !money(lineTotalMinorUnits) ||
    unitPriceMinorUnits * amount !== lineTotalMinorUnits
  )
    return null;
  return {
    itemId,
    productId,
    productNameSnapshot: {
      ar: productNameSnapshot.ar,
      en: productNameSnapshot.en,
    },
    category,
    quantity: amount,
    unitPriceMinorUnits,
    lineTotalMinorUnits,
  };
}
export function decodePurchase(value: unknown, now: string): Purchase | null {
  if (!isObject(value)) return null;
  const {
    purchaseId,
    customerId,
    branchId,
    purchasedAt,
    currency,
    items,
    subtotalMinorUnits,
    discountMinorUnits,
    totalMinorUnits,
    status,
    verificationStatus,
    source,
    externalReference,
    createdAt,
    updatedAt,
    staffId,
  } = value;
  const branchNameSnapshot = decodeName(value.branchNameSnapshot);
  const transition = decodeTransition(value.transition);
  if (
    !isIdentifier(purchaseId) ||
    !isCustomerId(customerId) ||
    !isIdentifier(branchId) ||
    (!isBranch(branchId) && (source !== "demo-staff" || !branchNameSnapshot)) ||
    !isTimestamp(purchasedAt) ||
    !isTimestamp(createdAt) ||
    !isTimestamp(updatedAt) ||
    purchasedAt > createdAt ||
    createdAt > updatedAt ||
    purchasedAt > now ||
    currency !== "ILS" ||
    !Array.isArray(items) ||
    items.length === 0 ||
    items.length > maxLines ||
    !money(subtotalMinorUnits) ||
    !money(discountMinorUnits) ||
    !money(totalMinorUnits) ||
    discountMinorUnits > subtotalMinorUnits ||
    subtotalMinorUnits - discountMinorUnits !== totalMinorUnits ||
    !oneOf(purchaseStatuses, status) ||
    !oneOf(verificationStatuses, verificationStatus) ||
    (source !== "demo-simulator" && source !== "demo-staff") ||
    (source === "demo-staff" &&
      (!isIdentifier(staffId) ||
        !branchNameSnapshot ||
        !isIdentifier(externalReference))) ||
    (value.transition !== undefined &&
      (!transition ||
        transition.at > updatedAt ||
        transition.at < createdAt)) ||
    (externalReference !== null && !isIdentifier(externalReference))
  )
    return null;

  const decoded: PurchaseItem[] = [];
  const seen = new Set<string>();
  let subtotal = 0;
  for (const raw of items) {
    const item = decodeItem(raw);
    if (!item || seen.has(item.itemId)) return null;
    seen.add(item.itemId);
    decoded.push(item);
    subtotal += item.lineTotalMinorUnits;
  }
  if (subtotal !== subtotalMinorUnits) return null;
  return {
    purchaseId,
    customerId,
    branchId,
    purchasedAt,
    currency,
    items: decoded,
    subtotalMinorUnits,
    discountMinorUnits,
    totalMinorUnits,
    status,
    verificationStatus,
    source,
    ...(branchNameSnapshot && { branchNameSnapshot }),
    ...(source === "demo-staff" && isIdentifier(staffId) && { staffId }),
    ...(transition && { transition }),
    externalReference,
    createdAt,
    updatedAt,
  };
}
export function buildPurchase(
  input: PurchaseInput,
  customerId: string,
  purchaseId: string,
  now: string,
  staff?: StaffCatalog,
): Purchase | null {
  const activeBranch = staff
    ? staff.branch.id === input.branchId && staff.branch.active
    : isBranch(input.branchId) && branches[input.branchId].active;
  if (!activeBranch || input.items.length > maxLines) return null;
  const items: PurchaseItem[] = [];
  for (const [index, row] of input.items.entries()) {
    const product = (staff?.products ?? catalog).find(
      ({ id, active }) => id === row.productId && active,
    );
    if (!product || !quantity(row.quantity)) return null;
    items.push({
      itemId: `item-${index + 1}`,
      productId: product.id,
      productNameSnapshot: product.name,
      category: product.category,
      quantity: row.quantity,
      unitPriceMinorUnits: product.price,
      lineTotalMinorUnits: product.price * row.quantity,
    });
  }
  const subtotalMinorUnits = items.reduce(
    (total, item) => total + item.lineTotalMinorUnits,
    0,
  );
  return decodePurchase(
    {
      purchaseId,
      customerId,
      branchId: input.branchId,
      purchasedAt: input.purchasedAt,
      currency: "ILS",
      items,
      subtotalMinorUnits,
      discountMinorUnits: input.discountMinorUnits,
      totalMinorUnits: subtotalMinorUnits - input.discountMinorUnits,
      status: input.status,
      verificationStatus: input.verificationStatus,
      source: staff ? "demo-staff" : "demo-simulator",
      ...(staff && {
        staffId: staff.staffId,
        branchNameSnapshot: staff.branch.name,
      }),
      externalReference: input.externalReference ?? null,
      createdAt: now,
      updatedAt: now,
    },
    now,
  );
}

export function uniquePurchases(values: readonly Purchase[]) {
  const ids = new Map<string, number>();
  const references = new Map<string, number>();
  for (const row of values) {
    ids.set(row.purchaseId, (ids.get(row.purchaseId) ?? 0) + 1);
    if (row.externalReference)
      references.set(
        row.externalReference,
        (references.get(row.externalReference) ?? 0) + 1,
      );
  }
  return values.filter(
    (row) =>
      ids.get(row.purchaseId) === 1 &&
      (!row.externalReference || references.get(row.externalReference) === 1),
  );
}
export function isEligible(purchase: Purchase) {
  return (
    purchase.status === "completed" &&
    purchase.verificationStatus === "verified"
  );
}
export function chronological(a: Purchase, b: Purchase) {
  return (
    a.purchasedAt.localeCompare(b.purchasedAt) ||
    a.purchaseId.localeCompare(b.purchaseId, "en")
  );
}
