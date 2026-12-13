import type { CertificateRepository } from "../certificates/certificate";
import type { CatalogRepository } from "../demo/catalogRepository";
import type { CustomerDirectory } from "../demo/directory";
import { analyzePurchases } from "../purchases/behavior";
import { buildPurchase } from "../purchases/purchase";
import type { Purchase, PurchaseInput } from "../purchases/purchase";
import type { PurchaseRepository } from "../purchases/purchaseRepository";
import type { StaffSessionStore } from "./session";
import { staffActors } from "./session";
import { resolveToken } from "./tokens";
import type { TokenRepository } from "./tokens";

type RecordDependencies = {
  staff: StaffSessionStore;
  tokens: TokenRepository;
  directory: CustomerDirectory;
  catalog: CatalogRepository;
  purchases: PurchaseRepository;
  certificates: CertificateRepository;
};
export type SaleInput = Pick<PurchaseInput, "items" | "discountMinorUnits">;

export function confirmStaffPurchase(
  deps: RecordDependencies,
  input: SaleInput,
  clock = () => new Date().toISOString(),
  reviewed?: Purchase,
) {
  function perform() {
    deps.purchases.refresh();
    deps.catalog.refresh();
    deps.directory.refresh();
    deps.tokens.refresh();
    const { session, code } = deps.staff.getSnapshot().value;
    const { products, branches } = deps.catalog.getSnapshot().value;
    const branch = branches.find(
      (row) => row.id === session?.branchId && row.active,
    );
    if (
      !session ||
      !branch ||
      !staffActors.some((actor) => actor.id === session.staffId)
    )
      return { status: "session" as const };
    const resolved = resolveToken(
      code,
      deps.tokens.getSnapshot().value,
      deps.directory.getSnapshot().value,
      deps.purchases.getSnapshot().records,
      clock(),
    );
    if (resolved.status !== "active") return { status: resolved.status };
    const { customer, token } = resolved;
    const orderId = "purchase-" + token.tokenId;
    const at = clock();
    const purchaseInput: PurchaseInput = {
      ...input,
      branchId: branch.id,
      purchasedAt: at,
      status: "completed",
      verificationStatus: "verified",
      externalReference: token.tokenId,
    };
    const staffCatalog = { staffId: session.staffId, branch, products };
    const updatedQuote = buildPurchase(
      purchaseInput,
      customer.id,
      orderId,
      at,
      staffCatalog,
    );
    if (
      !updatedQuote ||
      (reviewed &&
        (reviewed.purchaseId !== orderId ||
          reviewed.branchId !== branch.id ||
          reviewed.staffId !== session.staffId ||
          reviewed.totalMinorUnits !== updatedQuote.totalMinorUnits ||
          JSON.stringify(reviewed.items) !==
            JSON.stringify(updatedQuote.items)))
    )
      return { status: "invalid" as const };
    const result = deps.purchases.staffPurchase(
      customer.id,
      purchaseInput,
      orderId,
      staffCatalog,
    );
    if (result !== "saved")
      return {
        status: result === "session" ? ("unavailable" as const) : result,
      };
    const purchase = deps.purchases.get(customer.id, orderId);
    if (!purchase) return { status: "unavailable" as const };
    deps.tokens.consume(token.tokenId, purchase);
    deps.staff.select("");
    const now = clock();
    deps.certificates.reconcile(
      customer,
      analyzePurchases(deps.purchases.getSnapshot().records, customer.id, now),
      now,
    );
    return { status: "recorded" as const, purchase };
  }
  return typeof navigator !== "undefined" && navigator.locks
    ? navigator.locks.request("atareeq.staff-purchase", perform)
    : Promise.resolve(perform());
}
