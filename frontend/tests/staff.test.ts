import { expect, it } from "vitest";
import type { CustomerProfile } from "../src/features/customer/customer";
import { createCustomerDirectory } from "../src/features/demo/directory";
import { createCatalogRepository } from "../src/features/demo/catalogRepository";
import { createPurchaseRepository } from "../src/features/purchases/purchaseRepository";
import { createCertificateRepository } from "../src/features/certificates/certificate";
import { createStaffSession } from "../src/features/staff/session";
import {
  createTokenRepository,
  qrPrefix,
  resolveToken,
} from "../src/features/staff/tokens";
import { confirmStaffPurchase } from "../src/features/staff/verifyPurchase";

const now = "2026-12-10T12:00:00.000Z";
const profile: CustomerProfile = {
  kind: "profile",
  schemaVersion: 1,
  id: "demo-test-customer",
  nickname: "Nour",
  completedAt: now,
  createdAt: now,
  updatedAt: now,
  preferencesUpdatedAt: now,
  entrySource: null,
  declared: {
    favoriteDrink: null,
    cookieExperience: null,
    favoriteCookie: null,
  },
  settings: {
    language: "en",
    recommendations: true,
    locationReminders: false,
    promotions: false,
  },
};

function fixture(blockPurchaseWrites = false) {
  localStorage.clear();
  sessionStorage.clear();
  let next = 0;
  const tokens = createTokenRepository(
    () => localStorage,
    (length) => (++next).toString(16).padStart(length * 2, "0"),
  );
  const directory = createCustomerDirectory();
  directory.upsert(profile);
  const catalog = createCatalogRepository();
  const purchaseStorage = {
    getItem: (key: string) => localStorage.getItem(key),
    setItem: (key: string, value: string) => {
      if (blockPurchaseWrites) throw new Error("quota");
      localStorage.setItem(key, value);
    },
    removeItem: (key: string) => localStorage.removeItem(key),
  };
  const purchases = createPurchaseRepository(
    () => purchaseStorage,
    () => now,
  );
  const certificates = createCertificateRepository();
  const staff = createStaffSession();
  staff.start({ staffId: "cashier-a", branchId: "academy", startedAt: now });
  const token = tokens.issue(profile.id, now);
  if (!token) throw new Error("Token not generated");
  staff.select(token.fallbackCode);
  return { tokens, directory, catalog, purchases, certificates, staff, token };
}

it("recognizes only a scoped demo QR or fallback and enforces expiry and replacement", () => {
  const f = fixture();
  const resolve = (
    code: string,
    at = now,
    customers = f.directory.getSnapshot().value,
  ) =>
    resolveToken(
      code,
      f.tokens.getSnapshot().value,
      customers,
      f.purchases.getSnapshot().records,
      at,
    ).status;
  expect(resolve(qrPrefix + f.token.opaqueToken)).toBe("active");
  expect(resolve(f.token.fallbackCode.toLowerCase())).toBe("active");
  expect(resolve("https://example.test/welcome?source=cup-qr")).toBe("format");
  expect(resolve("9999999999")).toBe("unknown");
  expect(resolve(f.token.fallbackCode, "2026-12-10T12:05:00.000Z")).toBe(
    "expired",
  );
  expect(resolve(f.token.fallbackCode, now, {})).toBe("customer");
  f.tokens.issue(profile.id, now);
  expect(resolve(f.token.fallbackCode)).toBe("revoked");
});

it("validates receipt, preserves price snapshots, rejects replay and records refund audit", async () => {
  const f = fixture();
  const input = {
    items: [
      { productId: "cappuccino", quantity: 2 },
      { productId: "oat-cookie", quantity: 1 },
    ],
    discountMinorUnits: 100,
  };
  expect(
    (
      await confirmStaffPurchase(
        f,
        { ...input, items: [{ productId: "cappuccino", quantity: 0 }] },
        () => now,
      )
    ).status,
  ).toBe("invalid");
  const result = await confirmStaffPurchase(f, input, () => now);
  expect(result.status).toBe("recorded");
  if (result.status !== "recorded") throw new Error("Expected recorded sale");
  expect(result.purchase).toMatchObject({
    customerId: profile.id,
    branchId: "academy",
    source: "demo-staff",
    staffId: "cashier-a",
    subtotalMinorUnits: 3100,
    totalMinorUnits: 3000,
    externalReference: f.token.tokenId,
  });
  f.staff.select(f.token.fallbackCode);
  expect((await confirmStaffPurchase(f, input, () => now)).status).toBe(
    "consumed",
  );
  expect(f.purchases.list(profile.id)).toHaveLength(1);
  expect(
    f.purchases.transitionStaff(
      result.purchase.purchaseId,
      { staffId: "cashier-b", branchId: "rafidia" },
      "refunded",
      "customer-request",
    ),
  ).toBe("missing");
  expect(
    f.purchases.transitionStaff(
      result.purchase.purchaseId,
      { staffId: "cashier-b", branchId: "academy" },
      "refunded",
      "customer-request",
    ),
  ).toBe("saved");
  expect(f.purchases.get(profile.id, result.purchase.purchaseId)).toMatchObject(
    {
      status: "refunded",
      transition: { staffId: "cashier-b", reason: "customer-request", at: now },
    },
  );
  expect((await confirmStaffPurchase(f, input, () => now)).status).toBe(
    "consumed",
  );
});

it("keeps tokens usable after failed purchase persistence and excludes inactive products", async () => {
  const f = fixture(true);
  const oat = f.catalog
    .getSnapshot()
    .value.products.find(({ id }) => id === "oat-cookie");
  if (!oat) throw new Error("Missing cookie");
  f.catalog.saveProduct({ ...oat, active: false }, oat.id);
  expect(
    (
      await confirmStaffPurchase(
        f,
        { items: [{ productId: oat.id, quantity: 1 }], discountMinorUnits: 0 },
        () => now,
      )
    ).status,
  ).toBe("invalid");
  expect(
    (
      await confirmStaffPurchase(
        f,
        {
          items: [{ productId: "cappuccino", quantity: 1 }],
          discountMinorUnits: 0,
        },
        () => now,
      )
    ).status,
  ).toBe("unavailable");
  expect(f.purchases.list(profile.id)).toEqual([]);
  expect(
    resolveToken(
      f.token.fallbackCode,
      f.tokens.getSnapshot().value,
      f.directory.getSnapshot().value,
      [],
      now,
    ).status,
  ).toBe("active");
});
