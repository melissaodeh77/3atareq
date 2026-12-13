import type { BranchId } from "./catalog";
import { buildPurchase } from "./purchase";
import type { Purchase, PurchaseInput } from "./purchase";

export const scenarioIds = [
  "new",
  "coffee",
  "first-cookie",
  "repeat",
  "threshold",
  "mixed",
  "multiple",
] as const;
export type Scenario = (typeof scenarioIds)[number];

export function scenarioPurchases(
  scenario: Scenario,
  customerId: string,
  reference: string,
): Purchase[] {
  const examples: PurchaseInput[] = [];
  const base = Date.parse(reference);
  const branchIds: BranchId[] = ["academy", "rafidia", "city-center"];
  function add(
    products: readonly [string, number][],
    status: PurchaseInput["status"] = "completed",
    verificationStatus: PurchaseInput["verificationStatus"] = "verified",
  ) {
    const date = new Date(
      base - 10 * 86400000 + examples.length * 43200000,
    ).toISOString();
    examples.push({
      branchId: branchIds[examples.length % 3] ?? "academy",
      purchasedAt: date,
      items: products.map(([productId, quantity]) => ({ productId, quantity })),
      status,
      verificationStatus,
      discountMinorUnits: 0,
    });
  }
  if (scenario === "coffee" || scenario === "first-cookie") {
    for (let index = 0; index < 10; index += 1)
      add([[index < 8 ? "cappuccino" : "latte", 1]]);
    if (scenario === "first-cookie")
      add([
        ["cappuccino", 1],
        ["chocolate-chunk", 1],
      ]);
  }
  if (scenario === "repeat") {
    add([["espresso", 1]]);
    add([
      ["cappuccino", 2],
      ["chocolate-chunk", 2],
    ]);
    add([
      ["chocolate-chunk", 1],
      ["oat-cookie", 1],
    ]);
    add([
      ["latte", 1],
      ["double-chocolate", 1],
    ]);
  }
  if (scenario === "threshold") {
    for (let index = 0; index < 15; index += 1)
      add(
        index % 3 === 0
          ? [
              ["latte", 1],
              ["chocolate-chunk", 1],
            ]
          : [["cappuccino", 1]],
      );
  }
  if (scenario === "mixed") {
    add([["cappuccino", 1]]);
    add([["latte", 2]], "completed", "pending");
    add([["mocha", 1]], "cancelled");
    add([["chocolate-chunk", 3]], "refunded");
    add([["double-chocolate", 2]], "completed", "rejected");
  }
  if (scenario === "multiple")
    add([
      ["cappuccino", 2],
      ["espresso", 1],
      ["chocolate-chunk", 3],
      ["double-chocolate", 2],
    ]);

  const batch = Date.parse(reference).toString(36).slice(-8);
  return examples.map((input, index) => {
    const row = buildPurchase(
      input,
      customerId,
      `s${scenarioIds.indexOf(scenario)}-${customerId.slice(5)}-${index + 1}-${batch}`,
      reference,
    );
    if (!row) throw new Error("Invalid demo scenario");
    return row;
  });
}
