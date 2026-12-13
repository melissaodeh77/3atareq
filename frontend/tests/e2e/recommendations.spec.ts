import { mkdir, readdir } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import type { Page, TestInfo } from "@playwright/test";
import {
  createCustomerRepository,
  customerStorageKey,
} from "../../src/features/customer/customerRepository";
import { businessDateTime } from "../../src/features/purchases/businessTime";
import { purchaseStorageKey } from "../../src/features/purchases/purchaseRepository";
import { scenarioPurchases } from "../../src/features/purchases/scenarios";
import { recommendationStorageKey } from "../../src/features/recommendations/repository";
import type { History } from "../../src/features/recommendations/engine";
import { simulatorOrigin } from "./preview";

const time = "2026-12-08T12:30:00.000Z";
const purchaseTime = "2026-12-08T12:32:00.000Z";
const customerId = "demo-pairing-customer";
const foreignId = "demo-pairing-foreign";
const widths = [320, 375, 390, 430, 768, 1024, 1440, 1920];
test.use({ actionTimeout: 12000 });

async function seed(
  page: Page,
  language: "ar" | "en",
  scenario: "new" | "coffee" | "repeat" = "new",
) {
  const port = { getItem: () => null, setItem: () => {}, removeItem: () => {} };
  const repository = createCustomerRepository(
    () => port,
    () => time,
    () => customerId,
  );
  const draft = repository.begin(language, null);
  for (const step of ["identity", "drink", "cookies", "preferences"] as const)
    repository.saveDraft(
      step,
      {
        ...draft,
        nickname: language === "ar" ? "نور" : "Nour",
        declared: {
          ...draft.declared,
          favoriteDrink: "latte",
          cookieExperience: "once",
        },
        settings: { ...draft.settings, recommendations: true },
      },
      true,
    );
  const profile = repository.complete();
  await page.clock.setFixedTime(new Date(time));
  const records = scenarioPurchases(scenario, customerId, time);
  await page.addInitScript(
    ({
      profile,
      profileKey,
      purchaseKey,
      trackingKey,
      records,
      language,
      foreignId,
    }) => {
      if (sessionStorage.getItem("phase4-seeded")) return;
      localStorage.setItem(profileKey, JSON.stringify(profile));
      localStorage.setItem(
        purchaseKey,
        JSON.stringify({ schemaVersion: 1, records }),
      );
      localStorage.setItem(
        trackingKey,
        JSON.stringify({
          schemaVersion: 1,
          customers: {
            [foreignId]: { recommendations: [], events: [], offer: null },
          },
        }),
      );
      localStorage.setItem("atareeq.language", language);
      sessionStorage.setItem("phase4-seeded", "1");
    },
    {
      profile,
      profileKey: customerStorageKey,
      purchaseKey: purchaseStorageKey,
      trackingKey: recommendationStorageKey,
      records,
      language,
      foreignId,
    },
  );
}

async function read(page: Page) {
  return page.evaluate(
    ({ key, customer }) => {
      const record = JSON.parse(localStorage.getItem(key) ?? "{}");
      return (record.customers?.[customer] ?? {
        recommendations: [],
        events: [],
        offer: null,
      }) as History;
    },
    { key: recommendationStorageKey, customer: customerId },
  );
}

async function capture(page: Page, info: TestInfo, name: string, audit = true) {
  await page.evaluate(() => document.fonts.ready);
  const viewport = page.viewportSize();
  if (info.project.name === "chromium-desktop" && audit) {
    for (const width of widths) {
      await page.setViewportSize({ width, height: 930 });
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth),
        `${name} at ${width}px`,
      ).toBeLessThanOrEqual(width);
    }
    if (viewport) await page.setViewportSize(viewport);
  }
  if (audit) {
    const results = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"])
      .analyze();
    expect(results.violations, name).toEqual([]);
  }
  const directory = new URL("../../../artifacts/phase-4/", import.meta.url);
  await mkdir(directory, { recursive: true });
  await page.screenshot({
    path: fileURLToPath(new URL(`${name}.png`, directory)),
    fullPage: true,
    animations: "disabled",
  });
}

test("coffee-only to qualifying exposure, click, matching purchase, transition and refund", async ({
  page,
  isMobile,
}, info) => {
  test.setTimeout(110000);
  await seed(page, "en", "coffee");
  const suffix = isMobile ? "en-mobile" : "en-desktop";
  const viewport = page.viewportSize() ?? { width: 390, height: 844 };
  await page.setViewportSize({ ...viewport, height: 290 });
  await page.goto(`${simulatorOrigin}/app`);
  const card = page.locator(".recommendation-card");
  await expect(
    card.getByRole("heading", {
      name: "Your usual coffee has a new companion.",
    }),
  ).toBeVisible();
  await expect(
    card.getByText("Cappuccino + Chocolate chunk", { exact: true }),
  ).toBeVisible();
  await expect(page.getByText("Latte", { exact: true })).toBeVisible();
  const initial = await read(page);
  expect(initial.recommendations).toHaveLength(1);
  expect(initial.offer).toMatchObject({
    percent: 15,
    drink: "cappuccino",
    cookie: "chocolate-chunk",
  });
  await expect(
    page.getByText("Demo first-cookie offer", { exact: true }),
  ).toBeVisible();
  await expect
    .poll(async () => (await read(page)).events.length, { intervals: [1200] })
    .toBe(1);
  await page.waitForTimeout(1100);
  expect(
    (await read(page)).events.some(({ type }) => type === "impression"),
  ).toBe(false);
  await page.setViewportSize(viewport);
  await card.scrollIntoViewIfNeeded();
  await expect
    .poll(
      async () =>
        (await read(page)).events.filter(
          ({ type, surface }) => type === "impression" && surface === "home",
        ).length,
    )
    .toBe(1);
  await page.locator(".recommendation-offer").scrollIntoViewIfNeeded();
  await expect
    .poll(
      async () =>
        (await read(page)).events.filter(
          ({ type, surface }) => type === "offer-viewed" && surface === "home",
        ).length,
    )
    .toBe(1);
  await capture(page, info, `coffee-only-recommendation-${suffix}`);
  await page.getByRole("button", { name: "التبديل إلى العربية" }).click();
  await expect(
    card.getByRole("heading", { name: "قهوتك المعتادة إلها رفيق جديد." }),
  ).toBeVisible();
  await capture(
    page,
    info,
    `first-cookie-offer-${isMobile ? "ar-mobile" : "ar-desktop"}`,
  );
  await page.getByRole("button", { name: "Switch to English" }).click();
  await card.getByRole("link", { name: "Pairing details" }).click();
  await expect(
    page.getByRole("heading", { name: "Pairing details", exact: true }),
  ).toBeVisible();
  expect(
    (await read(page)).events.filter(({ type }) => type === "clicked"),
  ).toHaveLength(1);
  const oldUrl = page.url();
  expect(
    await page.evaluate(
      (key) => JSON.parse(localStorage.getItem(key) ?? "{}").records.length,
      purchaseStorageKey,
    ),
  ).toBe(10);
  await page.getByRole("button", { name: "Save for next time" }).click();
  await expect(
    page.getByRole("button", { name: "Remove from saved" }),
  ).toHaveAttribute("aria-pressed", "true");
  await capture(page, info, `recommendation-details-${suffix}`);
  await page.reload();
  await expect(
    page.getByRole("button", { name: "Remove from saved" }),
  ).toBeVisible();
  expect(page.url()).toBe(oldUrl);
  expect((await read(page)).recommendations).toHaveLength(1);
  expect(
    (await read(page)).events.filter(
      ({ type, surface }) => type === "impression" && surface === "home",
    ),
  ).toHaveLength(1);
  await page.getByRole("button", { name: "التبديل إلى العربية" }).click();
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
  await expect(
    page.getByRole("heading", { name: "تفاصيل الاقتراح" }),
  ).toBeVisible();
  expect(page.url()).toBe(oldUrl);
  expect((await read(page)).recommendations).toHaveLength(1);
  await capture(
    page,
    info,
    `recommendation-details-${isMobile ? "ar-mobile" : "ar-desktop"}`,
  );
  await page.getByRole("button", { name: "Switch to English" }).click();

  await page.goto(`${simulatorOrigin}/dev/purchase-simulator`);
  await page.getByRole("button", { name: "Add product" }).click();
  await page.getByRole("spinbutton", { name: "Quantity 2" }).fill("3");
  await page.clock.setFixedTime(new Date(purchaseTime));
  await page
    .getByLabel("Purchase time in Asia/Hebron")
    .fill(businessDateTime(purchaseTime));
  await page.getByRole("button", { name: "Create demo purchase" }).click();
  await expect(page.getByText("Demo purchase data saved.")).toBeVisible();
  await page.getByRole("link", { name: "Open customer home" }).click();
  await expect(
    card.getByRole("heading", { name: "Some stops are worth repeating." }),
  ).toBeVisible();
  await expect(
    page.getByText("Demo first-cookie offer", { exact: true }),
  ).toHaveCount(0);
  await expect(
    page.getByRole("progressbar", { name: "Verified visits" }),
  ).toHaveAttribute("value", "11");
  await capture(page, info, `first-to-repeat-${suffix}`);
  await page.goto(`${simulatorOrigin}/dev/recommendation-inspector`);
  const diagnostic = page
    .getByRole("heading", { name: "Purchase attribution", exact: true })
    .locator("..")
    .locator("pre");
  await expect(diagnostic).toContainText('"kind": "click-through"');
  await expect(diagnostic).toContainText('"fullPairing": true');
  await expect(diagnostic).toContainText('"firstCookie": true');
  await expect(diagnostic).toContainText('"offerMatch": true');
  expect(JSON.parse((await diagnostic.textContent()) ?? "[]")).toHaveLength(1);
  if (!isMobile)
    await capture(page, info, "recommendation-attribution-desktop", false);
  await page.goto(`${simulatorOrigin}/dev/purchase-simulator`);
  const manager = page
    .getByRole("heading", { name: "Manage current demo purchases" })
    .locator("..");
  await manager
    .getByRole("listitem")
    .first()
    .getByLabel("Transaction status")
    .selectOption("refunded");
  await page.goto(`${simulatorOrigin}/dev/recommendation-inspector`);
  await expect(diagnostic).toHaveText("[]");
  await page.goto(`${simulatorOrigin}/app/account`);
  await page.getByRole("button", { name: "Reset demo" }).click();
  await page.getByRole("button", { name: "Yes, reset demo" }).click();
  await expect(page).toHaveURL(/\/onboarding$/);
  expect((await read(page)).recommendations).toHaveLength(0);
  expect(
    await page.evaluate(
      (key) =>
        Object.keys(JSON.parse(localStorage.getItem(key) ?? "{}").customers),
      recommendationStorageKey,
    ),
  ).toEqual([foreignId]);
});

test("Arabic discovery respects dismissal, clock preview, missing catalog and opting out", async ({
  page,
  isMobile,
}, info) => {
  test.setTimeout(110000);
  await seed(page, "ar");
  const suffix = isMobile ? "ar-mobile" : "ar-desktop";
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto(`${simulatorOrigin}/app`);
  const card = page.locator(".recommendation-card");
  await expect(
    card.getByRole("heading", { name: "نبلّش بإشي على ذوقك؟" }),
  ).toBeVisible();
  await expect(card).toHaveCSS("animation-duration", "1e-05s");
  await expect(
    card.getByText("لاتيه + كوكيز الشوفان", { exact: true }),
  ).toBeVisible();
  await capture(page, info, `cold-start-${suffix}`);
  const original = (await read(page)).recommendations[0];
  await card.getByRole("link", { name: "تفاصيل الاقتراح" }).click();
  await page.getByRole("button", { name: "احفظ للمرة الجاية" }).click();
  await page.getByRole("link", { name: "ارجع للاقتراحات" }).click();
  await expect(
    page.getByRole("heading", { name: "اقتراحاتك المحفوظة" }),
  ).toBeVisible();
  await expect(
    page.getByRole("link", { name: "لاتيه + كوكيز الشوفان" }),
  ).toBeVisible();
  await capture(page, info, `saved-recommendation-${suffix}`);
  await card.getByRole("button", { name: "استبعد الاقتراح" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toBeFocused();
  await expect(
    card.getByText("لاتيه + كوكيز الشوفان", { exact: true }),
  ).toHaveCount(0);
  await expect(
    page.getByRole("link", { name: "لاتيه + كوكيز الشوفان" }),
  ).toHaveCount(0);
  for (let remaining = 2; remaining > 0; remaining -= 1) {
    await card.getByRole("button", { name: "استبعد الاقتراح" }).click();
  }
  await expect(page.getByText("حالياً ما في تركيبة متاحة.")).toBeVisible();
  await capture(page, info, `no-available-recommendation-${suffix}`);
  await page.goto(`${simulatorOrigin}/app/recommendations/${original?.id}`);
  await expect(
    page.getByText("الاقتراح انتهت مدّته أو صار مش متاح."),
  ).toBeVisible();
  await capture(page, info, `unavailable-recommendation-${suffix}`);
  await page.goto(`${simulatorOrigin}/dev/recommendation-inspector`);
  const candidates = page
    .getByRole("heading", { name: "Candidates and exclusions" })
    .locator("..")
    .locator("pre");
  await expect(candidates).toContainText("RECENTLY_DISMISSED");
  await page
    .getByRole("checkbox", { name: "Preview with every cookie unavailable" })
    .check();
  await expect(candidates).toContainText("PRODUCT_UNAVAILABLE");
  await expect(candidates).toContainText('"candidates": []');
  if (!isMobile)
    await capture(page, info, "recommendation-inspector-desktop", false);
  await page.goto(`${simulatorOrigin}/app/account`);
  await page.getByRole("checkbox", { name: "اقتراحات حسب ذوقك" }).uncheck();
  await page.getByRole("button", { name: "احفظ التعديلات" }).click();
  await page.goto(`${simulatorOrigin}/app/recommendations`);
  await expect(page.getByText("الاقتراحات حسب ذوقك مطفّية.")).toBeVisible();
  const total = (await read(page)).events.length;
  await capture(page, info, `personalization-disabled-${suffix}`);
  await page.reload();
  expect((await read(page)).events).toHaveLength(total);
});

test("repeat-cookie suggestions expire and reconcile into reactivation on the business clock", async ({
  page,
  isMobile,
}, info) => {
  test.setTimeout(70000);
  await seed(page, "ar", "repeat");
  const suffix = isMobile ? "ar-mobile" : "ar-desktop";
  await page.goto(`${simulatorOrigin}/app`);
  await expect(
    page.getByRole("heading", { name: "تركيبة صارت مألوفة." }),
  ).toBeVisible();
  await capture(page, info, `repeat-cookie-recommendation-${suffix}`);
  const original = (await read(page)).recommendations[0];
  const later = "2026-12-23T12:30:00.000Z";
  await page.goto(`${simulatorOrigin}/dev/recommendation-inspector`);
  await page
    .getByLabel("Preview clock (Asia/Hebron)")
    .fill(businessDateTime(later));
  const projection = page
    .getByRole("heading", { name: "Active and projected pairings" })
    .locator("..")
    .locator("pre");
  await expect(projection).toContainText("cookie-reactivation");
  await expect(projection).toContainText("expired");
  expect((await read(page)).recommendations).toHaveLength(1);
  await page.clock.setFixedTime(new Date(later));
  await page.goto(`${simulatorOrigin}/app`);
  await expect(
    page.getByRole("heading", { name: "من زمان عن الكوكيز!" }),
  ).toBeVisible();
  await capture(page, info, `cookie-reactivation-${suffix}`);
  await page.goto(`${simulatorOrigin}/app/recommendations/${original?.id}`);
  await expect(
    page.getByText("الاقتراح انتهت مدّته أو صار مش متاح."),
  ).toBeVisible();
});

test("the default build excludes recommendation inspection and purchase simulation", async ({
  page,
}) => {
  for (const route of [
    "/dev/recommendation-inspector",
    "/dev/purchase-simulator",
  ]) {
    await page.goto(route);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(
      "هالمشوار أخد لفة.",
    );
  }
  const files = await readdir(
    new URL("../../dist-demo/assets/", import.meta.url),
  );
  expect(
    files.some((name) =>
      /RecommendationInspector|PurchaseSimulator/.test(name),
    ),
  ).toBe(false);
});
