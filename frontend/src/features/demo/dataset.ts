import { reconcileCertificate } from "../certificates/certificate";
import type { Certificate } from "../certificates/certificate";
import type { CustomerProfile } from "../customer/customer";
import { parseInput } from "../feedback/domain";
import type { FeedbackHistory } from "../feedback/domain";
import { analyzePurchases } from "../purchases/behavior";
import { businessZone } from "../purchases/businessTime";
import { buildPurchase, isTimestamp } from "../purchases/purchase";
import type { Purchase, PurchaseInput } from "../purchases/purchase";
import {
  activeRecommendation,
  day,
  emptyHistory,
  reconcileRecommendations,
} from "../recommendations/engine";
import type { History } from "../recommendations/engine";
import { recordEvent } from "../recommendations/tracking";

export const demoSizes = { small: 12, standard: 280, large: 480 };
export type DemoSize = keyof typeof demoSizes;
export const demoPersonaNames = [
  ["سارة الجديدة", "Sara the newcomer"],
  ["نور بتحب الكابتشينو", "Nour the cappuccino regular"],
  ["ليلى جرّبت الكوكيز", "Leila the cookie newcomer"],
  ["رامي جرّب طعم ثاني", "Rami the cookie explorer"],
  ["ميرا قربت للشهادة", "Mira near the milestone"],
  ["كريم وصل للمحطة", "Karim at the milestone"],
  ["هدى وشهادة موقوفة", "Huda with a paused certificate"],
] as const;
const branchIds = ["academy", "rafidia", "city-center"] as const;
const drinkIds = ["cappuccino", "latte", "americano", "espresso"] as const;
const cookieIds = [
  "chocolate-chunk",
  "double-chocolate",
  "oat-cookie",
] as const;
function at(reference: string, offset: number) {
  return new Date(Date.parse(reference) + offset).toISOString();
}

export function generateDemoDataset(
  seed: number,
  reference: string,
  size: DemoSize,
) {
  if (
    !Number.isInteger(seed) ||
    seed < 1 ||
    seed > 999999 ||
    !isTimestamp(reference)
  )
    throw new Error("Invalid synthetic dataset options");
  let randomState = seed;
  function random(max: number) {
    randomState = (Math.imul(1664525, randomState) + 1013904223) >>> 0;
    return Math.floor((randomState / 2 ** 32) * max);
  }
  const profiles: CustomerProfile[] = [];
  const purchases: Purchase[] = [];
  const histories: Record<string, History> = {};
  const feedback: Record<string, FeedbackHistory> = {};
  const certificates: Record<string, Certificate> = {};
  for (let i = 0; i < demoSizes[size]; i++) {
    const customerId = `demo-synthetic-${seed}-${i}`;
    const character = String.fromCharCode(
      65 + Math.floor(i / 26),
      65 + (i % 26),
    );
    const createdAt = at(reference, -(i === 0 ? 1 : 90) * day);
    const customer: CustomerProfile = {
      kind: "profile",
      schemaVersion: 1,
      id: customerId,
      nickname: demoPersonaNames[i]?.[1] ?? "Demo guest " + character,
      createdAt,
      updatedAt: createdAt,
      completedAt: createdAt,
      preferencesUpdatedAt: createdAt,
      entrySource: null,
      declared: {
        favoriteDrink: drinkIds[i % drinkIds.length] ?? "cappuccino",
        cookieExperience: null,
        favoriteCookie: null,
      },
      settings: {
        language: "en",
        recommendations: i === 0 || i % 11 !== 9,
        locationReminders: false,
        promotions: false,
      },
    };
    if (i === 1) customer.declared.favoriteDrink = "cappuccino";
    profiles.push(customer);
    const limit =
      [0, 6, 5, 5, 14, 15, 15][i] ?? (i % 19 === 0 ? 16 : 5 + random(10));
    const age = i <= 6 ? 2 : 2 + random(74);
    const scope: Purchase[] = [];
    for (let j = 0; j < limit; j++) {
      const purchasedAt = at(
        reference,
        -(age + (limit - 1 - j) * 0.52) * day + (j % 3) * 3_600_000,
      );
      const drink =
        j < 5 || i === 1
          ? "cappuccino"
          : (drinkIds[random(drinkIds.length)] ?? "cappuccino");
      const items: PurchaseInput["items"][number][] = [
        { productId: drink, quantity: 1 + random(2) },
      ];
      if (
        i !== 1 &&
        j >= 4 &&
        (i <= 6
          ? j === 4 || i >= 4
          : i % 5 !== 0 && (j === 4 || (j + i) % 3 !== 0))
      ) {
        const cookie =
          j === 4
            ? "chocolate-chunk"
            : (cookieIds[random(cookieIds.length)] ?? "chocolate-chunk");
        items.push({ productId: cookie, quantity: 1 + random(3) });
        if (j > 4 && j % 5 === 0 && cookie !== "oat-cookie")
          items.push({ productId: "oat-cookie", quantity: 1 });
      }
      const status =
        i > 6 && j === limit - 1 && i % 17 === 0
          ? "refunded"
          : i > 6 && j === 2 && i % 13 === 0
            ? "cancelled"
            : "completed";
      const row = buildPurchase(
        {
          branchId:
            branchIds[i === 1 ? 0 : (i + j) % branchIds.length] ?? "academy",
          purchasedAt,
          items,
          discountMinorUnits: 0,
          status,
          verificationStatus:
            i > 6 && j === 0 && i % 7 === 0 ? "pending" : "verified",
        },
        customerId,
        `synthetic-${seed}-${i}-${j}`,
        purchasedAt,
      );
      if (!row) throw new Error("Invalid synthetic purchase");
      scope.push(row);
    }
    const initial = analyzePurchases(scope, customerId, reference);
    if (i === 6 && scope[0]) {
      scope[0] = { ...scope[0], status: "refunded", updatedAt: reference };
    }
    purchases.push(...scope);
    const observed = analyzePurchases(scope, customerId, reference);
    const sale = initial.firstCookiePurchase;
    let history = emptyHistory;
    if (sale && customer.settings.recommendations) {
      const issued = at(sale.purchasedAt, -3_600_000);
      const prior = analyzePurchases(scope, customerId, issued);
      history = reconcileRecommendations(customer, prior, history, issued);
      const idea = activeRecommendation(history, issued);
      if (idea && i % 5 !== 0) {
        history = recordEvent(
          customer,
          prior,
          history,
          idea.id,
          "impression",
          "home",
          at(issued, 60_000),
        );
        if (i % 3 !== 0)
          history = recordEvent(
            customer,
            prior,
            history,
            idea.id,
            "clicked",
            "home",
            at(issued, 120_000),
          );
      }
    }
    if (i % 23 === 15 && customer.settings.recommendations) {
      const then = at(reference, -8 * day);
      const prior = analyzePurchases(scope, customerId, then);
      history = reconcileRecommendations(customer, prior, history, then);
      const idea = activeRecommendation(history, then);
      if (idea)
        history = recordEvent(
          customer,
          prior,
          history,
          idea.id,
          "dismissed",
          "home",
          at(then, 1_000),
        );
    }
    history = reconcileRecommendations(customer, observed, history, reference);
    if (history.recommendations.length) histories[customerId] = history;
    if (sale && i % 4 !== 0) {
      const cookie = sale.items.find((item) => item.category === "cookie");
      const submitted = at(sale.purchasedAt, 7_200_000);
      const rating = i === 2 ? 5 : i === 3 ? 2 : 1 + random(5);
      const input = parseInput({
        rating,
        reasons: [
          {
            code: rating >= 4 ? "taste" : "texture",
            sentiment: rating >= 4 ? "positive" : "improvement",
          },
        ],
        comment: "",
      });
      if (cookie && input)
        feedback[customerId] = {
          prompts: [],
          feedback: [
            {
              ...input,
              schemaVersion: 1,
              feedbackId: `feedback-synthetic-${seed}-${i}`,
              customerId,
              purchaseId: sale.purchaseId,
              productId: cookie.productId,
              createdAt: submitted,
              updatedAt: submitted,
            },
          ],
        };
    }
    const achievedAt = initial.eligible[14]?.purchasedAt;
    const certificate = achievedAt
      ? reconcileCertificate(
          customer,
          analyzePurchases(initial.eligible, customerId, achievedAt),
          undefined,
          achievedAt,
        )
      : undefined;
    const current = reconcileCertificate(
      customer,
      observed,
      certificate,
      reference,
    );
    if (current) certificates[customerId] = current;
  }
  return {
    seed,
    size,
    reference,
    timezone: businessZone,
    profiles,
    purchases,
    histories,
    feedback,
    certificates,
  };
}
