import type { CustomerProfile } from "../customer/customer.js";
import { journeyTarget, type PurchaseBehavior } from "../purchases/behavior.js";

export type Certificate = {
  certificateId: string;
  customerId: string;
  certificateType: "journey";
  milestoneThreshold: typeof journeyTarget;
  eligiblePurchaseCountAtIssuance: number;
  milestoneReachedAt: string;
  issuedAt: string;
  customerDisplayNameSnapshot: string | null;
  certificateTemplateVersion: 1;
  createdAt: string;
  updatedAt: string;
  status: "issued" | "revoked";
  revokedAt: string | null;
  revocationReason: "eligibility-lost" | null;
  presentedAt: string | null;
};

export function reference(id: string) {
  return "journey-15-" + id.slice(5);
}

export function reconcileCertificate(
  profile: CustomerProfile,
  behavior: PurchaseBehavior,
  existing: Certificate | undefined,
  now: string,
): Certificate | undefined {
  const reached = behavior.eligible[journeyTarget - 1];
  if (!reached) {
    if (!existing || existing.status === "revoked") return existing;
    return {
      ...existing,
      status: "revoked",
      revokedAt: now,
      revocationReason: "eligibility-lost",
      updatedAt: now,
    };
  }
  if (existing) {
    if (
      existing.status === "issued" &&
      existing.milestoneReachedAt === reached.purchasedAt
    )
      return existing;
    return {
      ...existing,
      milestoneReachedAt: reached.purchasedAt,
      status: "issued",
      revokedAt: null,
      revocationReason: null,
      updatedAt: now,
    };
  }
  return {
    certificateId: reference(profile.id),
    customerId: profile.id,
    certificateType: "journey",
    milestoneThreshold: journeyTarget,
    eligiblePurchaseCountAtIssuance: behavior.count,
    milestoneReachedAt: reached.purchasedAt,
    issuedAt: now,
    createdAt: now,
    updatedAt: now,
    customerDisplayNameSnapshot: profile.nickname,
    certificateTemplateVersion: 1,
    status: "issued",
    revokedAt: null,
    revocationReason: null,
    presentedAt: null,
  };
}
