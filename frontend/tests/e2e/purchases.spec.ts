import { mkdir, readdir } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import type { Page, TestInfo } from "@playwright/test";
import {
  createCustomerRepository,
  customerStorageKey,
} from "../../src/features/customer/customerRepository";
import { buildPurchase } from "../../src/features/purchases/purchase";
import { purchaseStorageKey } from "../../src/features/purchases/purchaseRepository";
import { simulatorOrigin } from "./preview";

const demoId = "demo-nour-e2e-0001";
const foreignId = "demo-foreign-e2e-0002";
const timestamp = "2026-01-08T14:00:00.000Z";
const widths = [320, 375, 390, 430, 768, 1024, 1440, 1920];
const simulator = `${simulatorOrigin}/dev/purchase-simulator`;
test.use({ actionTimeout: 15000 });

async function seed(page: Page, language: "ar" | "en", foreign = false) {
  const storage = {
    getItem: () => null,
    setItem: () => {},
    removeItem: () => {},
  };
  const repository = createCustomerRepository(
    () => storage,
    () => timestamp,
    () => demoId,
  );
  const draft = repository.begin(language, null);
  for (const step of ["identity", "drink", "cookies", "preferences"] as const) {
    repository.saveDraft(
      step,
      {
        ...draft,
        nickname: language === "ar" ? "نور" : "Nour",
        declared: { ...draft.declared, favoriteDrink: "latte" },
      },
      true,
    );
  }
  const profile = repository.complete();
  const record = foreign
    ? buildPurchase(
        {
          branchId: "academy",
          purchasedAt: timestamp,
          discountMinorUnits: 0,
          status: "completed",
          verificationStatus: "verified",
          items: [{ productId: "mocha", quantity: 8 }],
        },
        foreignId,
        "other-customer-reference",
        timestamp,
      )
    : null;
  await page.addInitScript(
    ({ profileKey, purchaseKey, profile, record, language }) => {
      if (sessionStorage.getItem("phase3-seeded")) return;
      if (!localStorage.getItem(profileKey))
        localStorage.setItem(profileKey, JSON.stringify(profile));
      localStorage.setItem("atareeq.language", language);
      if (record)
        localStorage.setItem(
          purchaseKey,
          JSON.stringify({ schemaVersion: 1, records: [record] }),
        );
      sessionStorage.setItem("phase3-seeded", "1");
    },
    {
      profileKey: customerStorageKey,
      purchaseKey: purchaseStorageKey,
      profile,
      record,
      language,
    },
  );
}

async function inspect(page: Page, info: TestInfo, filename: string) {
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  const viewport = page.viewportSize();
  if (info.project.name === "chromium-desktop") {
    for (const width of widths) {
      await page.setViewportSize({ width, height: 920 });
      const scrollWidth = await page.evaluate(
        () => document.documentElement.scrollWidth,
      );
      expect(scrollWidth, `${filename} at ${width}px`).toBeLessThanOrEqual(
        width,
      );
    }
    if (viewport) await page.setViewportSize(viewport);
  }
  const results = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"])
    .analyze();
  expect(results.violations, filename).toEqual([]);
  const folder = new URL("../../../artifacts/phase-3/", import.meta.url);
  await mkdir(folder, { recursive: true });
  await page.screenshot({
    path: fileURLToPath(new URL(`${filename}.png`, folder)),
    fullPage: true,
    animations: "disabled",
  });
}

test("production excludes the developer simulator and its bundle", async ({
  page,
}) => {
  await page.goto("/dev/purchase-simulator");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    "هالمشوار أخد لفة.",
  );
  const assets = await readdir(
    new URL("../../dist-demo/assets/", import.meta.url),
  );
  expect(assets.some((asset) => asset.includes("PurchaseSimulator"))).toBe(
    false,
  );
});

test("Arabic demo reconciles manual purchases, cookie milestones and profile reset", async ({
  page,
  isMobile,
}, info) => {
  test.setTimeout(220000);
  await seed(page, "ar", true);
  const suffix = isMobile ? "ar-mobile" : "ar-desktop";
  await page.goto(`${simulatorOrigin}/app`);
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
  const progress = page.getByRole("progressbar", { name: "زيارات موثقة" });
  await expect(progress).toHaveAttribute("value", "0");
  await inspect(page, info, `customer-home-empty-${suffix}`);
  await page.goto(simulator);
  await expect(
    page.getByRole("heading", { name: "محاكي المشتريات" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "أضف منتج" }).click();
  await page.getByRole("spinbutton", { name: "الكمية 1" }).fill("2");
  await page.getByRole("spinbutton", { name: "الكمية 2" }).fill("3");
  await page.getByRole("textbox", { name: /خصم تجريبي/ }).fill("3");
  await page.getByRole("button", { name: "أنشئ طلب تجريبي" }).click();
  await expect(
    page.getByRole("button", { name: "أنشئ طلب تجريبي" }),
  ).toBeDisabled();
  if (isMobile) await inspect(page, info, "purchase-simulator-mobile");
  await page.getByRole("link", { name: "افتح صفحة العميل" }).click();
  await expect(progress).toHaveAttribute("value", "1");
  await expect(page.getByText("لاتيه", { exact: true })).toBeVisible();
  await expect(page.getByText("كابتشينو", { exact: false })).toBeVisible();
  await expect(
    page.getByText("أول كوكيز مسجّلة صارت جزء من رحلتك معنا."),
  ).toBeVisible();
  const manual = await page.evaluate(
    (key) =>
      JSON.parse(localStorage.getItem(key) ?? "{}").records.find(
        (row: { customerId: string }) =>
          row.customerId === "demo-nour-e2e-0001",
      ),
    purchaseStorageKey,
  );
  expect(manual).toMatchObject({
    items: [
      { productId: "cappuccino", quantity: 2 },
      { productId: "chocolate-chunk", quantity: 3 },
    ],
    discountMinorUnits: 300,
    totalMinorUnits: 4200,
  });
  await inspect(page, info, `customer-home-active-${suffix}`);
  await page.getByRole("main").getByRole("link", { name: "رحلتي" }).click();
  const timeline = page.getByRole("list", { name: "رحلتي" });
  await expect(timeline.getByText("مشروبك صار إله رفيق جديد.")).toBeVisible();
  await expect(
    timeline.getByText("في تجارب بتستاهل تنعاد.").locator(".."),
  ).toHaveAttribute("data-achieved", "false");

  await page.goto(simulator);
  await page
    .getByRole("combobox", { name: "سيناريوهات جاهزة" })
    .selectOption("repeat");
  await page.getByRole("button", { name: "حمّل السيناريو" }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByRole("button", { name: "إلغاء" })).toBeFocused();
  await dialog.getByRole("button", { name: "إلغاء" }).click();
  await expect(page.getByRole("dialog")).toBeHidden();
  await expect(page.locator(".purchase-builder-row time")).toHaveCount(1);
  await page.getByRole("button", { name: "حمّل السيناريو" }).click();
  await dialog.getByRole("button", { name: "أكّد الاستبدال" }).click();

  await page.goto(`${simulatorOrigin}/app/journey`);
  await expect(
    timeline.getByText("في تجارب بتستاهل تنعاد.").locator(".."),
  ).toHaveAttribute("data-achieved", "true");
  await expect(progress).toHaveAttribute("value", "4");
  await inspect(page, info, `customer-journey-${suffix}`);
  await page.goto(`${simulatorOrigin}/app/purchases`);
  await expect(page.locator(".purchase-card")).toHaveCount(4);
  await page.getByLabel("محتويات الطلب").selectOption("cookie");
  await expect(page.locator(".purchase-card")).toHaveCount(3);
  await inspect(page, info, `purchase-history-${suffix}`);
  await page
    .getByRole("link", { name: /تفاصيل الطلب/ })
    .first()
    .click();
  await expect(
    page.getByRole("heading", { name: "تفاصيل الطلب" }),
  ).toBeVisible();
  await expect(page.getByText("تحقّق بالمحاكاة")).toBeVisible();
  await inspect(page, info, `purchase-details-${suffix}`);
  await page.goBack();
  await expect(page.getByLabel("محتويات الطلب")).toHaveValue("cookie");
  await page.reload();
  await expect(page.locator(".purchase-card")).toHaveCount(3);
  await page.goto(`${simulatorOrigin}/app/purchases/other-customer-reference`);
  await expect(
    page.getByText("هالطلب مش متاح ضمن ملفّك التجريبي الحالي."),
  ).toBeVisible();

  await page.goto(`${simulatorOrigin}/app/account`);
  await page.getByLabel("قهوتك المفضّلة").selectOption("mocha");
  await page.getByRole("button", { name: "احفظ التعديلات" }).click();
  await page.goto(`${simulatorOrigin}/app`);
  await expect(progress).toHaveAttribute("value", "4");
  await expect(page.getByText("موكا", { exact: true })).toBeVisible();
  await page.goto(`${simulatorOrigin}/app/account`);
  await page.getByRole("button", { name: "صفّر التجربة" }).click();
  await page.getByRole("button", { name: "نعم، صفّر التجربة" }).click();
  await expect(page).toHaveURL(/\/onboarding$/);
  const remaining = await page.evaluate(
    (key) => JSON.parse(localStorage.getItem(key) ?? "{}").records,
    purchaseStorageKey,
  );
  expect(remaining).toHaveLength(1);
  expect(remaining[0].customerId).toBe(foreignId);
});

test("English history filters, sorting, status transitions and certificate milestone", async ({
  page,
  isMobile,
}, info) => {
  test.setTimeout(230000);
  await seed(page, "en");
  const suffix = isMobile ? "en-mobile" : "en-desktop";
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto(simulator);
  await expect(page.locator("html")).toHaveAttribute("dir", "ltr");
  const scenario = page.getByLabel("Preset scenarios");
  const choose = page.getByRole("button", { name: "Load scenario" });
  const progress = page.getByRole("progressbar", { name: "Verified visits" });
  await scenario.selectOption("mixed");
  await choose.click();
  await expect(page.getByText("Demo purchase data saved.")).toBeVisible();
  const managed = page
    .getByRole("heading", { name: "Manage current demo purchases" })
    .locator("..");
  const completed = managed.getByRole("listitem").last();
  await completed.getByLabel("Transaction status").selectOption("cancelled");
  await expect(managed.getByText("0", { exact: true })).toBeVisible();
  await completed.getByLabel("Transaction status").selectOption("completed");
  await completed.getByLabel("Transaction status").selectOption("refunded");
  await expect(managed.getByText("0", { exact: true })).toBeVisible();
  await completed.getByLabel("Transaction status").selectOption("completed");
  await completed.getByLabel("Demo verification").selectOption("pending");
  await expect(managed.getByText("0", { exact: true })).toBeVisible();
  await completed.getByLabel("Demo verification").selectOption("verified");
  await expect(managed.getByText("1", { exact: true })).toBeVisible();
  if (!isMobile) await inspect(page, info, "purchase-simulator-desktop");
  await page.getByRole("link", { name: "Open customer home" }).click();
  await expect(progress).toHaveAttribute("value", "1");
  await inspect(page, info, `customer-home-active-${suffix}`);
  await page
    .getByRole("main")
    .getByRole("link", { name: "Purchase history" })
    .click();
  await expect(page.locator(".purchase-card")).toHaveCount(5);
  await expect(page.getByText("Fully refunded", { exact: true })).toBeVisible();
  await expect(page.getByText("Rejected", { exact: true })).toBeVisible();
  const firstNewest = await page
    .locator(".purchase-card time")
    .first()
    .getAttribute("datetime");
  await page.getByLabel("Sort").selectOption("oldest");
  if (!firstNewest) throw new Error("Expected a purchase date");
  await expect(page.locator(".purchase-card time").first()).not.toHaveAttribute(
    "datetime",
    firstNewest,
  );
  await page
    .getByRole("combobox", { name: "Branch", exact: true })
    .selectOption("city-center");
  await expect(page.locator(".purchase-card")).toHaveCount(1);
  await page.getByLabel("From date").fill("2099-01-01");
  await expect(
    page.getByText("No purchases match these filters."),
  ).toBeVisible();
  await page.getByRole("button", { name: "Clear filters" }).click();
  await expect(page.locator(".purchase-card")).toHaveCount(5);
  await inspect(page, info, `purchase-history-${suffix}`);

  await page
    .getByRole("link", { name: /Purchase details/ })
    .first()
    .click();
  await expect(
    page.getByRole("heading", { name: "Purchase details" }),
  ).toBeVisible();
  await expect(
    page.getByText("Double chocolate", { exact: true }),
  ).toBeVisible();
  await inspect(page, info, `purchase-details-${suffix}`);

  await page.goto(simulator);
  await scenario.selectOption("threshold");
  await choose.click();
  await page.getByRole("button", { name: "Confirm replacement" }).click();
  await page.goto(`${simulatorOrigin}/app/certificate`);
  await expect(progress).toHaveAttribute("value", "15");
  await expect(
    page.getByText("You’ve reached the 15-visit milestone."),
  ).toBeVisible();
  await inspect(
    page,
    info,
    isMobile ? "certificate-progress-15-mobile" : "certificate-progress-15",
  );
  await page
    .getByRole("main")
    .getByRole("link", { name: "My journey" })
    .click();
  await expect(page.locator(".purchase-timeline")).toHaveCSS(
    "animation-duration",
    "1e-05s",
  );
  await expect(
    page.getByText("Fifteen stops worth remembering.").locator(".."),
  ).toHaveAttribute("data-achieved", "true");
  await inspect(page, info, `customer-journey-${suffix}`);
});

test("malformed purchase storage reports an honest error and leaves customer progress empty", async ({
  page,
}, info) => {
  await seed(page, "en");
  await page.addInitScript((key) => {
    localStorage.setItem(key, "{");
  }, purchaseStorageKey);
  await page.goto("/app/purchases");
  await expect(page.getByRole("status")).toContainText(
    "Some saved purchase data could not be read.",
  );
  await expect(page.getByText("Your journey is just beginning.")).toBeVisible();
  await inspect(page, info, `purchase-history-error-${info.project.name}`);
});

test("laptop customer can open their space from the cafe and generate a purchase code", async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, "Desktop customer navigation");
  await seed(page, "en");
  await page.goto("/");
  await page
    .locator(".cafe-bar")
    .getByRole("link", { name: "My space" })
    .click();
  await expect(page.locator(".member-stats")).toContainText("Latte");
  await page.getByRole("link", { name: "Show a purchase code" }).click();
  await page.getByRole("button", { name: "Generate purchase code" }).click();
  await expect(
    page.getByRole("img", { name: "Customer purchase QR" }),
  ).toBeVisible();
  await expect(page.getByTestId("fallback-code")).not.toBeEmpty();
  const sidebar = page.locator(".member-desk aside");
  for (const path of [
    "purchases",
    "journey",
    "certificate",
    "cookies",
    "recommendations",
    "account",
  ]) {
    await sidebar.locator('a[href="/app/' + path + '"]').click();
    await expect(page.locator(".member-content")).toHaveAttribute(
      "data-page",
      path,
    );
    await expect(page.locator(".member-content h1").first()).toBeVisible();
  }
});
