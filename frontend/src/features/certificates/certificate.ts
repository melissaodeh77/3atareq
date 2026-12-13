import type { CustomerProfile } from "../customer/customer";
import { parseNickname } from "../customer/customer";
import { journeyTarget } from "../purchases/behavior";
import type { PurchaseBehavior } from "../purchases/behavior";
import {
  reconcileCertificate,
  reference,
  type Certificate,
} from "../../../../packages/shared-domain/src/certificates/rules";
import { isCustomerId, isObject, isTimestamp } from "../purchases/purchase";
import { createDemoStore } from "../demo/store";
import type { DemoStorage } from "../demo/store";

export const certificateStorageKey = "atareeq.certificates-demo.v1";
export { reconcileCertificate };
export type { Certificate };

function decodeCertificate(value: unknown, id: string): Certificate | null {
  if (!isObject(value) || !isCustomerId(id)) return null;
  const {
    certificateId,
    customerId,
    milestoneThreshold,
    eligiblePurchaseCountAtIssuance,
    milestoneReachedAt,
    issuedAt,
    createdAt,
    updatedAt,
    customerDisplayNameSnapshot,
    status,
    revokedAt,
    revocationReason,
    presentedAt,
  } = value;
  if (
    certificateId !== reference(id) ||
    customerId !== id ||
    value.certificateType !== "journey" ||
    milestoneThreshold !== journeyTarget ||
    value.certificateTemplateVersion !== 1 ||
    typeof eligiblePurchaseCountAtIssuance !== "number" ||
    !Number.isSafeInteger(eligiblePurchaseCountAtIssuance) ||
    eligiblePurchaseCountAtIssuance < journeyTarget ||
    !isTimestamp(milestoneReachedAt) ||
    !isTimestamp(issuedAt) ||
    createdAt !== issuedAt ||
    !isTimestamp(updatedAt) ||
    updatedAt < issuedAt ||
    milestoneReachedAt > updatedAt ||
    (customerDisplayNameSnapshot !== null &&
      (typeof customerDisplayNameSnapshot !== "string" ||
        parseNickname(customerDisplayNameSnapshot) !==
          customerDisplayNameSnapshot)) ||
    (presentedAt !== null &&
      (!isTimestamp(presentedAt) ||
        presentedAt < issuedAt ||
        presentedAt > updatedAt))
  )
    return null;
  if (status === "revoked") {
    if (
      !isTimestamp(revokedAt) ||
      revokedAt < issuedAt ||
      revokedAt > updatedAt ||
      revocationReason !== "eligibility-lost"
    )
      return null;
  } else if (
    status !== "issued" ||
    revokedAt !== null ||
    revocationReason !== null
  )
    return null;
  return {
    certificateId,
    customerId,
    certificateType: "journey",
    milestoneThreshold,
    eligiblePurchaseCountAtIssuance,
    milestoneReachedAt,
    issuedAt,
    createdAt,
    updatedAt,
    customerDisplayNameSnapshot,
    certificateTemplateVersion: 1,
    status,
    revokedAt,
    revocationReason,
    presentedAt,
  };
}

function decodeCertificates(value: unknown) {
  if (!isObject(value)) return null;
  const records: Record<string, Certificate> = {};
  for (const [id, row] of Object.entries(value)) {
    const certificate = decodeCertificate(row, id);
    if (!certificate) return null;
    records[id] = certificate;
  }
  return records;
}

export function createCertificateRepository(storage?: () => DemoStorage) {
  const store = createDemoStore<Record<string, Certificate>>(
    certificateStorageKey,
    {},
    decodeCertificates,
    storage,
  );
  return {
    ...store,
    reconcile(
      profile: CustomerProfile,
      behavior: PurchaseBehavior,
      now: string,
    ) {
      store.refresh();
      const { value } = store.getSnapshot();
      const existing = value[profile.id];
      const record = reconcileCertificate(profile, behavior, existing, now);
      if (record && record !== existing)
        store.change({ ...value, [profile.id]: record });
      return record;
    },
    present(customerId: string, now: string) {
      store.refresh();
      const { value } = store.getSnapshot();
      const record = value[customerId];
      if (record?.status !== "issued" || record.presentedAt) return false;
      const at = now >= record.updatedAt ? now : record.updatedAt;
      store.change({
        ...value,
        [customerId]: { ...record, presentedAt: at, updatedAt: at },
      });
      return true;
    },
    replaceCustomers(
      ids: ReadonlySet<string>,
      records: Readonly<Record<string, Certificate>>,
      finish = () => true,
    ) {
      if (
        !decodeCertificates(records) ||
        Object.keys(records).some((id) => !ids.has(id))
      )
        return false;
      store.refresh();
      return store.reset(
        (value) => ({
          ...Object.fromEntries(
            Object.entries(value).filter(([id]) => !ids.has(id)),
          ),
          ...records,
        }),
        finish,
      );
    },
    resetCustomer(customerId: string, finish: () => boolean = () => true) {
      store.refresh();
      return store.reset((values) => {
        if (!Object.hasOwn(values, customerId)) return values;
        const next = { ...values };
        delete next[customerId];
        return next;
      }, finish);
    },
  };
}
export type CertificateRepository = ReturnType<
  typeof createCertificateRepository
>;

export function certificateMetrics(rows: readonly Certificate[]) {
  return {
    historical: rows.length,
    issued: rows.filter(({ status }) => status === "issued").length,
    revoked: rows.filter(({ status }) => status === "revoked").length,
  };
}
