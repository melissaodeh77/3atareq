import { expect, it } from "vitest";
import type { CustomerProfile } from "../src/features/customer/customer";
import {
  createCertificateRepository,
  reconcileCertificate,
} from "../src/features/certificates/certificate";
import { analyzePurchases } from "../src/features/purchases/behavior";
import { scenarioPurchases } from "../src/features/purchases/scenarios";

const now = "2026-12-10T12:00:00.000Z";
const profile: CustomerProfile = {
  kind: "profile",
  schemaVersion: 1,
  id: "demo-cert-tests",
  nickname: "Nour",
  completedAt: now,
  createdAt: now,
  updatedAt: now,
  preferencesUpdatedAt: now,
  entrySource: null,
  settings: {
    language: "en",
    recommendations: true,
    locationReminders: false,
    promotions: false,
  },
  declared: {
    favoriteDrink: null,
    cookieExperience: null,
    favoriteCookie: null,
  },
};
const rows = scenarioPurchases("threshold", profile.id, now);
const extra = rows[0] && { ...rows[0], purchaseId: "extra-receipt" };

it.each([0, 5, 10, 14, 15, 16, 17])(
  "uses one eligible visit per purchase at %i",
  (count) => {
    const input = [
      ...rows,
      ...(extra ? [extra, { ...extra, purchaseId: "another-receipt" }] : []),
    ].slice(0, count);
    const behavior = analyzePurchases(input, profile.id, now);
    const record = reconcileCertificate(profile, behavior, undefined, now);
    expect(behavior.count).toBe(count);
    expect(behavior.certificate.percentage).toBeLessThanOrEqual(100);
    expect(Boolean(record)).toBe(count >= 15);
    if (record) {
      expect(record.milestoneReachedAt).toBe(
        behavior.eligible[14]?.purchasedAt,
      );
      expect(record.eligiblePurchaseCountAtIssuance).toBe(count);
    }
  },
);

it("preserves issuance and presentation identity through revocation, restoration and refresh", () => {
  const data = new Map<string, string>();
  const storage = () => ({
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => {
      data.set(key, value);
    },
    removeItem: (key: string) => {
      data.delete(key);
    },
  });
  const repository = createCertificateRepository(storage);
  const all = analyzePurchases(rows, profile.id, now);
  const initial = repository.reconcile(profile, all, now);
  expect(initial?.status).toBe("issued");
  expect(repository.reconcile({ ...profile, nickname: "Lina" }, all, now)).toBe(
    initial,
  );
  expect(repository.present(profile.id, now)).toBe(true);
  expect(repository.present(profile.id, now)).toBe(false);
  const shortage = rows.map((row, index) =>
    index === 0 ? { ...row, status: "refunded" as const } : row,
  );
  const restored = createCertificateRepository(storage);
  expect(
    restored.reconcile(
      profile,
      analyzePurchases(shortage, profile.id, now),
      now,
    )?.status,
  ).toBe("revoked");
  expect(restored.reconcile(profile, all, now)).toMatchObject({
    certificateId: initial?.certificateId,
    customerDisplayNameSnapshot: "Nour",
    status: "issued",
    presentedAt: now,
  });
  expect(
    restored.reconcile(
      { ...profile, id: "demo-other-profile" },
      analyzePurchases(rows, "demo-other-profile", now),
      now,
    ),
  ).toBeUndefined();
  expect(restored.resetCustomer(profile.id)).toBe(true);
  expect(createCertificateRepository(storage).getSnapshot().value).toEqual({});
});

it("excludes cancelled, pending and duplicated records from eligibility", () => {
  const first = rows[0];
  const second = rows[1];
  if (!first || !second) throw new Error("Missing fixtures");
  const input = [
    ...rows.slice(2),
    first,
    first,
    { ...second, status: "cancelled" as const },
    {
      ...second,
      purchaseId: "pending-visit",
      verificationStatus: "pending" as const,
    },
  ];
  expect(analyzePurchases(input, profile.id, now).count).toBe(13);
  expect(
    reconcileCertificate(
      profile,
      analyzePurchases(input, profile.id, now),
      undefined,
      now,
    ),
  ).toBeUndefined();
});
