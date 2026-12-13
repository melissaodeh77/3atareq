import { readdir, readFile } from "node:fs/promises";
import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import type { Page, TestInfo } from "@playwright/test";
import {
  createCustomerRepository,
  customerStorageKey,
} from "../../src/features/customer/customerRepository";
import { feedbackStorageKey } from "../../src/features/feedback/repository";
import type { FeedbackHistory } from "../../src/features/feedback/domain";
import { businessDateTime } from "../../src/features/purchases/businessTime";
import { buildPurchase } from "../../src/features/purchases/purchase";
import type { Purchase } from "../../src/features/purchases/purchase";
import { purchaseStorageKey } from "../../src/features/purchases/purchaseRepository";
import { scenarioPurchases } from "../../src/features/purchases/scenarios";
import { recommendationStorageKey } from "../../src/features/recommendations/repository";
import type { History } from "../../src/features/recommendations/engine";
import { simulatorOrigin } from "./preview";

const now = "2026-12-08T12:00:00.000Z";
const customer = "demo-feedback-browser";
const foreign = "demo-feedback-other";
const cookie = "chocolate-chunk";
const oat = "oat-cookie";
const double = "double-chocolate";
const widths = [320, 375, 390, 430, 768, 1024, 1440, 1920];
const clock = (minutes: number) => new Date(Date.parse(now) + minutes * 60000);
const route = (purchase: string, product = cookie) =>
  "/app/purchases/" + purchase + "/feedback/" + product;
test.use({ actionTimeout: 12000 });

function transaction(purchaseId: string, ids: string[], ageMinutes: number) {
  const purchasedAt = clock(-ageMinutes).toISOString();
  const purchase = buildPurchase(
    {
      branchId: "academy",
      status: "completed",
      verificationStatus: "verified",
      discountMinorUnits: 0,
      purchasedAt,
      items: ids.map((productId) => ({
        productId,
        quantity: productId === cookie ? 3 : 1,
      })),
    },
    customer,
    purchaseId,
    purchasedAt,
  );
  if (!purchase) throw new Error("Invalid test purchase");
  return purchase;
}

async function seed(
  page: Page,
  language: "ar" | "en",
  records: readonly Purchase[],
) {
  const port = { getItem: () => null, setItem: () => {}, removeItem: () => {} };
  const repo = createCustomerRepository(
    () => port,
    () => now,
    () => customer,
  );
  const draft = repo.begin(language, null);
  for (const step of ["identity", "drink", "cookies", "preferences"] as const) {
    repo.saveDraft(
      step,
      {
        ...draft,
        declared: { ...draft.declared, favoriteDrink: "cappuccino" },
        settings: { ...draft.settings, recommendations: true },
      },
      true,
    );
  }
  await page.clock.setFixedTime(new Date(now));
  await page.addInitScript(
    ({ profile, keys, records, foreign, language }) => {
      if (sessionStorage.getItem("phase5-seeded")) return;
      localStorage.setItem(keys.customer, JSON.stringify(profile));
      localStorage.setItem(
        keys.purchase,
        JSON.stringify({ schemaVersion: 1, records }),
      );
      localStorage.setItem(
        keys.feedback,
        JSON.stringify({
          schemaVersion: 1,
          customers: {
            [foreign]: {
              feedback: [],
              prompts: [
                {
                  purchaseId: "foreign-purchase",
                  productId: "oat-cookie",
                  at: "2026-12-08T12:00:00.000Z",
                  action: "skipped",
                },
              ],
            },
          },
        }),
      );
      localStorage.setItem("atareeq.language", language);
      sessionStorage.setItem("phase5-seeded", "1");
    },
    {
      profile: repo.complete(),
      keys: {
        customer: customerStorageKey,
        purchase: purchaseStorageKey,
        feedback: feedbackStorageKey,
      },
      records,
      foreign,
      language,
    },
  );
}

async function read(page: Page) {
  return page.evaluate(
    ({ keys, customer, foreign }) => {
      const readKey = (key: string) =>
        JSON.parse(localStorage.getItem(key) ?? "{}");
      const customers = readKey(keys.feedback).customers;
      return {
        feedback: customers?.[customer] as FeedbackHistory | undefined,
        foreign: customers?.[foreign] as FeedbackHistory | undefined,
        recommendation: readKey(keys.recommendation).customers?.[customer] as
          History | undefined,
        purchases: (readKey(keys.purchase).records ?? []) as Purchase[],
      };
    },
    {
      keys: {
        purchase: purchaseStorageKey,
        feedback: feedbackStorageKey,
        recommendation: recommendationStorageKey,
      },
      customer,
      foreign,
    },
  );
}

async function capture(
  page: Page,
  info: TestInfo,
  name: string,
  audit = false,
) {
  await page.evaluate(() => document.fonts.ready);
  const viewport = page.viewportSize();
  if (audit && info.project.name === "chromium-desktop") {
    for (const width of widths) {
      await page.setViewportSize({ width, height: 930 });
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth),
        name + " at " + width,
      ).toBeLessThanOrEqual(width);
    }
    if (viewport) await page.setViewportSize(viewport);
    const results = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"])
      .analyze();
    expect(results.violations, name).toEqual([]);
  }
  const suffix =
    info.project.name === "chromium-desktop" ? "desktop" : "mobile";
  await page.screenshot({
    path: info.outputPath("evidence", name + "-" + suffix + ".png"),
    fullPage: true,
    animations: "disabled",
    scale: "css",
  });
}

test("coffee recommendation through positive feedback preserves attribution and visits", async ({
  page,
}, info) => {
  test.setTimeout(145000);
  await seed(page, "en", scenarioPurchases("coffee", customer, now));
  await page.goto(simulatorOrigin + "/app/cookies");
  await expect(
    page.getByText("Your recorded cookie story is just getting started."),
  ).toBeVisible();
  await capture(page, info, "cookie-experience-empty-en", true);

  await page.goto(simulatorOrigin + "/app");
  const card = page.locator(".recommendation-card");
  await expect(
    card.getByText("Cappuccino + Chocolate chunk", { exact: true }),
  ).toBeVisible();
  await card.getByRole("link", { name: "Pairing details" }).click();
  await expect(
    page.getByRole("heading", { name: "Pairing details", exact: true }),
  ).toBeVisible();
  const offer = (await read(page)).recommendation?.offer;
  expect(offer).toMatchObject({ percent: 15, cookie });

  await page.clock.setFixedTime(clock(2));
  await page.goto(simulatorOrigin + "/dev/purchase-simulator");
  await page.getByRole("button", { name: "Add product" }).click();
  await page.getByRole("spinbutton", { name: "Quantity 2" }).fill("3");
  await page
    .getByLabel("Purchase time in Asia/Hebron")
    .fill(businessDateTime(clock(2).toISOString()));
  await page.getByRole("button", { name: "Create demo purchase" }).click();
  await expect(page.getByText("Demo purchase data saved.")).toBeVisible();
  const sale = (await read(page)).purchases.find(({ items }) =>
    items.some(({ productId }) => productId === cookie),
  );
  if (!sale) throw new Error("Missing simulated purchase");
  await page.goto(simulatorOrigin + "/app");
  const progress = page.getByRole("progressbar", { name: "Verified visits" });
  await expect(progress).toHaveAttribute("value", "11");
  await expect(
    page.getByRole("button", { name: "Remind me later" }),
  ).toHaveCount(0);
  const repeatId = (await read(page)).recommendation?.recommendations.at(
    -1,
  )?.id;

  await page.goto(simulatorOrigin + "/dev/recommendation-inspector");
  const attribution = page
    .getByRole("heading", { name: "Purchase attribution", exact: true })
    .locator("..")
    .locator("pre");
  await expect(attribution).toContainText('"kind": "click-through"');
  const before = JSON.parse((await attribution.textContent()) ?? "[]");
  expect(before).toHaveLength(1);

  await page.goto(simulatorOrigin + "/app/purchases/" + sale.purchaseId);
  await page.getByRole("link", { name: "Rate your experience" }).click();
  await expect(
    page.getByText("Your first recorded cookie experience"),
  ).toBeVisible();
  await expect(page.getByRole("radio", { checked: true })).toHaveCount(0);
  await capture(page, info, "feedback-form-en", true);
  await page.getByRole("button", { name: "Save feedback" }).click();
  await expect(page.getByRole("alert")).toHaveText(
    "Choose a rating from 1 to 5.",
  );
  const first = page.getByRole("radio", { name: /^1 out of 5/ });
  await expect(first).toBeFocused();
  await first.press("ArrowRight");
  await expect(page.getByRole("radio", { name: /^2 out of 5/ })).toBeChecked();
  await page.getByRole("radio", { name: /^5 out of 5/ }).check();
  await page
    .getByRole("group", { name: /What did you like/ })
    .getByRole("checkbox", { name: "Taste", exact: true })
    .check();
  await page
    .getByRole("group", { name: /What could we improve/ })
    .getByRole("checkbox", { name: "Texture" })
    .check();
  await page
    .getByLabel(/Anything else/)
    .fill("  I liked it with my coffee. <b>Plain text</b>  ");
  await capture(page, info, "positive-mixed-feedback-en");
  await page.getByRole("button", { name: "Save feedback" }).click();
  const complete = page.getByRole("heading", {
    name: "We’re glad it was to your taste!",
  });
  await expect(complete).toBeFocused();
  await capture(page, info, "feedback-complete-en", true);

  await page.getByRole("link", { name: "Your cookie experiences" }).click();
  await expect(page.getByText("5 / 5 · 1 rating")).toBeVisible();
  await expect(
    page.getByText("I liked it with my coffee. <b>Plain text</b>"),
  ).toBeVisible();
  const original = (await read(page)).feedback?.feedback[0];
  expect(original).toMatchObject({
    rating: 5,
    reasons: [
      { code: "taste", sentiment: "positive" },
      { code: "texture", sentiment: "improvement" },
    ],
  });
  await page.reload();
  expect((await read(page)).feedback?.feedback).toEqual([original]);
  await page
    .getByRole("combobox", { name: "Your selected favorite", exact: true })
    .selectOption(cookie);
  await page.getByRole("button", { name: "Save favorite" }).click();
  await expect(
    page.getByRole("status").filter({ hasText: "Favorite updated." }),
  ).toBeVisible();
  await capture(page, info, "favorite-cookie-selection-en", true);
  await page.goto(simulatorOrigin + "/app/journey");
  await expect(
    page.getByText("You shared your first cookie rating."),
  ).toBeVisible();
  await expect(page.getByText("You picked a favorite cookie.")).toBeVisible();
  await page.goto(simulatorOrigin + "/app");
  await expect(
    card.getByRole("heading", { name: "A cookie you enjoyed." }),
  ).toBeVisible();
  await expect(progress).toHaveAttribute("value", "11");
  expect((await read(page)).recommendation?.recommendations.at(-1)?.id).toBe(
    repeatId,
  );
  expect((await read(page)).purchases).toHaveLength(11);
  await capture(page, info, "feedback-aware-recommendation-en");
  await page.goto(simulatorOrigin + "/dev/recommendation-inspector");
  await expect(attribution).toContainText('"kind": "click-through"');
  expect(JSON.parse((await attribution.textContent()) ?? "[]")).toEqual(before);
});

test("low rating switches the pairing, refund invalidates, and opt-out and reset stay scoped", async ({
  page,
}, info) => {
  test.setTimeout(145000);
  const sale = transaction("cookie-purchase", [cookie], 120);
  await seed(page, "en", [sale]);
  await page.goto(simulatorOrigin + "/app");
  const card = page.locator(".recommendation-card");
  await expect(
    card.getByText("Cappuccino + Chocolate chunk", { exact: true }),
  ).toBeVisible();
  const original = (await read(page)).recommendation?.recommendations.at(-1);
  const progress = page.getByRole("progressbar", { name: "Verified visits" });
  await expect(progress).toHaveAttribute("value", "1");
  await page.getByRole("link", { name: "Rate your experience" }).click();
  await page.getByRole("radio", { name: /^2 out of 5/ }).check();
  await page
    .getByRole("group", { name: /What could we improve/ })
    .getByRole("checkbox", { name: "Sweetness" })
    .check();
  await capture(page, info, "negative-feedback-en");
  await page.getByRole("button", { name: "Save feedback" }).click();
  await expect(page.getByText("Thanks for being honest.")).toBeVisible();
  await page.getByRole("link", { name: "Back to home" }).click();
  await expect(
    card.getByRole("heading", { name: "Something a little different." }),
  ).toBeVisible();
  await expect(
    card.getByText("Cappuccino + Double chocolate", { exact: true }),
  ).toBeVisible();
  await expect(progress).toHaveAttribute("value", "1");
  const changed = await read(page);
  expect(
    changed.recommendation?.recommendations.find(
      ({ id }) => id === original?.id,
    )?.supersededAt,
  ).toBe(now);
  expect(changed.feedback?.feedback).toHaveLength(1);
  expect(changed.feedback?.feedback[0]).toMatchObject({
    rating: 2,
    comment: "",
  });
  expect(changed.purchases).toEqual([sale]);
  await capture(page, info, "negative-feedback-alternative-en", true);

  await page.goto(simulatorOrigin + "/app/purchases/" + sale.purchaseId);
  await page.getByRole("link", { name: "Edit feedback" }).click();
  await expect(page.getByRole("radio", { name: /^2 out of 5/ })).toBeChecked();
  await capture(page, info, "feedback-edit-en");
  await page.clock.setFixedTime(clock(1));
  await page.getByRole("radio", { name: /^5 out of 5/ }).check();
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(
    page.getByText("We’re glad it was to your taste!"),
  ).toBeVisible();
  expect((await read(page)).feedback?.feedback).toEqual([
    {
      ...changed.feedback?.feedback[0],
      rating: 5,
      updatedAt: clock(1).toISOString(),
    },
  ]);

  await page.goto(simulatorOrigin + "/dev/purchase-simulator");
  await page.getByLabel("Transaction status").last().selectOption("refunded");
  await page.goto(simulatorOrigin + "/app/purchases/" + sale.purchaseId);
  await expect(
    page.getByText(/This purchase is currently ineligible/),
  ).toBeVisible();
  await expect(page.getByRole("link", { name: "Edit feedback" })).toHaveCount(
    0,
  );
  await capture(page, info, "refunded-feedback-state-en", true);
  await page.goto(simulatorOrigin + "/dev/feedback-inspector");
  await expect(
    page.getByText("0 eligible · 0 pending · 0 valid · 1 invalidated"),
  ).toBeVisible();
  await page
    .getByLabel("Preview clock (Hebron)")
    .fill(businessDateTime(clock(60).toISOString()));
  await expect(page.getByText("Prominent prompt: none")).toBeVisible();
  await capture(page, info, "feedback-inspector-en", true);

  await page.goto(simulatorOrigin + "/app/account");
  await page
    .getByRole("checkbox", { name: "Suggestions for my tastes" })
    .uncheck();
  await page.getByRole("button", { name: "Save changes" }).click();
  await page.goto(simulatorOrigin + "/app/recommendations");
  await expect(
    page.getByText("Personalized pairings are turned off."),
  ).toBeVisible();
  const events = (await read(page)).recommendation?.events;
  await capture(page, info, "personalization-disabled-en");
  await page.goto(simulatorOrigin + "/app/cookies");
  await expect(
    page.getByText(/This purchase is currently ineligible/),
  ).toBeVisible();
  expect((await read(page)).recommendation?.events).toEqual(events);

  await page.goto(simulatorOrigin + "/dev/purchase-simulator");
  await page
    .getByRole("combobox", { name: "Preset scenarios" })
    .selectOption("multiple");
  await page.getByRole("button", { name: "Load scenario" }).click();
  await page.getByRole("button", { name: "Confirm replacement" }).click();
  await expect
    .poll(async () => (await read(page)).feedback?.feedback.length)
    .toBe(0);
  await page.goto(simulatorOrigin + "/app/cookies");
  await page
    .locator(".feedback-pending")
    .getByRole("link", { name: "Rate your experience" })
    .first()
    .click();
  await page.getByRole("radio", { name: /^3 out of 5/ }).check();
  await page.getByRole("button", { name: "Save feedback" }).click();
  await expect(page.getByText("Your opinion matters to us.")).toBeVisible();
  expect((await read(page)).recommendation?.events).toEqual(events);
  await page.getByRole("link", { name: "Your cookie experiences" }).click();
  await page
    .getByRole("combobox", { name: "Your selected favorite" })
    .selectOption(cookie);
  await page.getByRole("button", { name: "Save favorite" }).click();
  expect((await read(page)).feedback?.feedback).toHaveLength(1);
  await page.goto(simulatorOrigin + "/app/account");
  await page.getByRole("button", { name: "Reset demo" }).click();
  await page.getByRole("button", { name: "Yes, reset demo" }).click();
  await expect(page).toHaveURL(/\/onboarding$/);
  const reset = await read(page);
  expect(reset.feedback).toBeUndefined();
  expect(reset.recommendation).toBeUndefined();
  expect(reset.purchases).toEqual([]);
  expect(reset.foreign?.prompts[0]?.action).toBe("skipped");
});

test("Arabic reminders, manual access, removal and all products excluded", async ({
  page,
}, info) => {
  test.setTimeout(145000);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await seed(page, "ar", [
    transaction("first-cookie", [cookie], 59),
    transaction("next-cookies", [oat, double], 30),
  ]);
  await page.goto("/app");
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
  await expect(page.getByRole("button", { name: "ذكّرني لاحقًا" })).toHaveCount(
    0,
  );
  await page.clock.setFixedTime(clock(1));
  await page.reload();
  await expect(page.getByText("أول تجربة كوكيز مسجّلة إلك")).toBeVisible();
  await capture(page, info, "feedback-prompt-ar", true);
  await page.getByRole("button", { name: "ذكّرني لاحقًا" }).click();
  await expect(page.getByRole("button", { name: "ذكّرني لاحقًا" })).toHaveCount(
    0,
  );
  await page.clock.setFixedTime(clock(1441));
  await page.reload();
  const prompt = page.locator(".feedback-home-prompt");
  await expect(prompt.getByText("أول تجربة كوكيز مسجّلة إلك")).toBeVisible();
  await prompt.getByRole("button", { name: "تخطّى التذكير" }).click();
  await expect(prompt.getByText("أول تجربة كوكيز مسجّلة إلك")).toHaveCount(0);
  expect((await read(page)).feedback?.prompts).toContainEqual({
    purchaseId: "first-cookie",
    productId: cookie,
    at: clock(1441).toISOString(),
    action: "skipped",
  });
  await page.goto("/app/cookies");
  const pending = page
    .locator(".feedback-pending")
    .getByRole("link", { name: "قيّم تجربتك" });
  await expect(pending).toHaveCount(3);
  await capture(page, info, "cookie-experience-ar", true);
  await page.goto(route("first-cookie"));
  await expect(page.getByText("أول تجربة كوكيز مسجّلة إلك")).toBeVisible();
  await expect(page.getByRole("radio", { checked: true })).toHaveCount(0);
  await capture(page, info, "first-cookie-feedback-ar", true);
  await page.getByRole("radio", { name: /كانت ممتازة/ }).check();
  await capture(page, info, "positive-feedback-ar");
  await page.getByRole("radio", { name: /ما كانت على ذوقي/ }).check();
  expect(
    await page
      .locator(".feedback-star")
      .first()
      .evaluate((element) =>
        Number.parseFloat(getComputedStyle(element).transitionDuration),
      ),
  ).toBeLessThan(0.001);
  await capture(page, info, "negative-feedback-ar");
  await page.getByRole("button", { name: "احفظ التقييم" }).click();
  await expect(page.getByText("شكرًا على صراحتك.")).toBeVisible();
  await capture(page, info, "feedback-complete-ar", true);

  for (const product of [oat, double]) {
    await page.goto(route("next-cookies", product));
    await page.getByRole("radio", { name: /مش كتير عجبتني/ }).check();
    await page.getByRole("button", { name: "احفظ التقييم" }).click();
    await expect(page.getByText("شكرًا على صراحتك.")).toBeVisible();
  }
  await page.goto("/app/recommendations");
  await expect(page.getByText("حالياً ما في تركيبة متاحة.")).toBeVisible();
  await page.goto("/app/cookies");
  await expect(page.locator(".feedback-entry")).toHaveCount(3);
  await page.getByRole("button", { name: "Switch to English" }).click();
  await expect(page.locator("html")).toHaveAttribute("dir", "ltr");
  await expect(page.getByText("Your cookie story.")).toBeVisible();
  await capture(page, info, "cookie-experience-en", true);
  await page.goto("/app/purchases/first-cookie");
  await page.getByRole("button", { name: "Remove feedback" }).click();
  const dialog = page.getByRole("dialog", { name: "Remove this feedback?" });
  await expect(dialog).toBeVisible();
  await capture(page, info, "feedback-removal-en", true);
  await dialog.getByRole("button", { name: "Remove feedback" }).click();
  await expect(
    page.getByRole("link", { name: "Rate your experience" }),
  ).toBeVisible();
  const after = await read(page);
  expect(after.feedback?.feedback).toHaveLength(2);
  expect(after.feedback?.prompts).toContainEqual({
    purchaseId: "first-cookie",
    productId: cookie,
    at: clock(1441).toISOString(),
    action: "removed",
  });
  await page.goto("/app");
  await expect(page.locator(".feedback-home-prompt")).toHaveCount(0);
});

test("production assets and routes exclude the feedback inspector and clock controls", async ({
  page,
}) => {
  await page.goto("/dev/feedback-inspector");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    "هالمشوار أخد لفة.",
  );
  const directory = new URL("../../dist-demo/assets/", import.meta.url);
  const files = (await readdir(directory)).filter((name) =>
    name.endsWith(".js"),
  );
  expect(files.some((name) => /Inspector|PurchaseSimulator/.test(name))).toBe(
    false,
  );
  const chunks = await Promise.all(
    files.map((name) => readFile(new URL(name, directory), "utf8")),
  );
  expect(chunks.join("\n")).not.toMatch(
    /Preview clock \(Hebron\)|Confirm replacement|NO_ELIGIBLE_COOKIE_ALTERNATIVE.*Feedback inspector|demo-feedback-browser/,
  );
});
