import { readFile, readdir } from "node:fs/promises";
import { expect, test } from "@playwright/test";
import type { Page, TestInfo } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { customerStorageKey } from "../../src/features/customer/customerRepository";
import type { CustomerProfile } from "../../src/features/customer/customer";
import { directoryKey } from "../../src/features/demo/directory";
import { purchaseStorageKey } from "../../src/features/purchases/purchaseRepository";
import type { Purchase } from "../../src/features/purchases/purchase";
import { scenarioPurchases } from "../../src/features/purchases/scenarios";
import { recommendationStorageKey } from "../../src/features/recommendations/repository";
import type { History } from "../../src/features/recommendations/engine";
import { simulatorOrigin } from "./preview";

const now = "2026-12-10T12:00:00.000Z";
const localUser = "demo-unrelated-admin";
const fixture: CustomerProfile = {
  kind: "profile",
  schemaVersion: 1,
  id: localUser,
  nickname: "Original profile",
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
    recommendations: false,
    locationReminders: false,
    promotions: false,
  },
};
const widths = [320, 375, 390, 430, 768, 1024, 1440, 1920];
const url = (path: string) => simulatorOrigin + path;
const eligible = (row: Purchase) =>
  row.status === "completed" && row.verificationStatus === "verified";

async function setup(page: Page) {
  await page.clock.setFixedTime(new Date(now));
  await page.addInitScript(
    ({ profile, data, keys }) => {
      if (sessionStorage.getItem("admin-original-fixture")) return;
      sessionStorage.setItem("admin-original-fixture", "1");
      localStorage.setItem("atareeq.language", "en");
      localStorage.setItem(keys.profile, JSON.stringify(profile));
      localStorage.setItem(
        keys.purchases,
        JSON.stringify({ schemaVersion: 1, records: data }),
      );
    },
    {
      profile: fixture,
      data: scenarioPurchases("coffee", localUser, now).slice(0, 2),
      keys: { profile: customerStorageKey, purchases: purchaseStorageKey },
    },
  );
}

async function capture(
  page: Page,
  info: TestInfo,
  name: string,
  folder = "phase-9",
) {
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({
    path: info.outputPath(
      folder,
      name +
        (info.project.name.includes("mobile") ? "-mobile" : "-desktop") +
        ".png",
    ),
    fullPage: true,
    scale: "css",
    animations: "disabled",
  });
}

async function purchases(page: Page) {
  return page.evaluate(
    (key) =>
      JSON.parse(localStorage.getItem(key) ?? "{}").records as Purchase[],
    purchaseStorageKey,
  );
}
function metric(page: Page, name: string) {
  return page.getByRole("region", { name, exact: true }).locator("strong");
}
async function generate(page: Page, size = "small") {
  await page.goto(url("/dev/demo-control"));
  await page.getByLabel("Reference ISO time in UTC").fill(now);
  await page.getByRole("combobox", { name: "Dataset size" }).selectOption(size);
  await page.getByRole("button", { name: "Generate dataset" }).click();
  await expect(page.getByText("Synthetic dataset generated.")).toBeVisible();
}

test("admin aggregates the shared dataset, filters and exports, preserves unrelated profiles on reset", async ({
  page,
  isMobile,
}, info) => {
  test.setTimeout(125000);
  await page.addInitScript(() => {
    localStorage.setItem("atareeq.language", "en");
  });
  await page.goto("/admin");
  await expect(page.getByText("Your demo dashboard is empty")).toBeVisible();
  await capture(page, info, "empty-dashboard");
  await setup(page);
  await generate(page, isMobile ? "small" : "standard");
  if (!isMobile) {
    const summary = await page
      .getByText(/Generation and storage time/)
      .innerText();
    console.log("Synthetic dataset benchmark " + summary);
  }
  await capture(page, info, "demo-control", "combined-frontend");
  const rows = await purchases(page);
  const expected = rows.filter(eligible);
  const customers = new Set(expected.map(({ customerId }) => customerId));
  const before = await page.evaluate(
    (key) => Object.keys(JSON.parse(localStorage.getItem(key) ?? "{}").data),
    directoryKey,
  );
  expect(before).toHaveLength(isMobile ? 13 : 281);
  await page.goto(url("/admin"));
  const renderStart = Date.now();
  await expect(metric(page, "Registered profiles")).toHaveText(
    String(before.length),
    { timeout: 20000 },
  );
  await expect(metric(page, "Eligible transactions")).toHaveText(
    expected.length.toLocaleString("en"),
  );
  await expect(metric(page, "Active customers")).toHaveText(
    customers.size.toLocaleString("en"),
  );
  if (!isMobile)
    console.log(
      "Admin KPI assertion completed in " +
        (Date.now() - renderStart) +
        " ms after navigation",
    );
  const trend = page.locator(".admin-trend-chart svg.recharts-surface").first();
  await expect(trend).toBeVisible({ timeout: 20000 });
  await capture(page, info, "executive-overview");
  if (!isMobile) {
    expect(
      (await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze())
        .violations,
    ).toEqual([]);
    for (const width of widths) {
      await page.setViewportSize({ width, height: 850 });
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth),
      ).toBeLessThanOrEqual(width);
    }
    await page.setViewportSize({ width: 1440, height: 1000 });
  } else {
    await page.getByRole("button", { name: "Dashboard menu" }).click();
    await expect(
      page.getByRole("navigation", { name: "Marketing analytics" }),
    ).toBeVisible();
    await capture(page, info, "mobile-navigation");
    await page.getByRole("button", { name: "Dashboard menu" }).click();
  }
  await page
    .getByRole("combobox", { name: "Branch", exact: true })
    .selectOption("academy");
  await page.getByRole("combobox", { name: "Period" }).selectOption("7");
  const scoped = expected.filter(
    (row) =>
      row.branchId === "academy" &&
      Date.parse(row.purchasedAt) >= Date.parse("2026-12-03T22:00:00.000Z") &&
      Date.parse(row.purchasedAt) < Date.parse("2026-12-10T22:00:00.000Z"),
  );
  await expect(page).toHaveURL(/branch=academy&period=7/);
  expect(await page.evaluate(() => new Date().toISOString())).toBe(now);
  await expect(
    page.getByText("From 2026-12-04 through 2026-12-10"),
  ).toBeVisible();
  await expect(metric(page, "Eligible transactions")).toHaveText(
    scoped.length.toLocaleString("en"),
  );
  await expect(trend).toBeVisible();
  await capture(page, info, "filtered-dashboard");
  const query = new URL(page.url()).search;
  for (const [route, heading] of [
    ["customers", "Demo customer directory"],
    ["funnel", "From coffee to the first cookie"],
    ["purchases", "Recorded transactions"],
    ["products", "Product performance"],
    ["branches", "Branch performance"],
    ["recommendations", "By recommendation type"],
    ["feedback", "Rating distribution"],
    ["notifications", "Notification data unavailable"],
    ["certificates", "Certificate directory"],
    ["settings", "Recommendation policies"],
  ] as const) {
    await page.goto(url("/admin/" + route + query));
    await expect(
      page.getByRole("heading", { name: heading, exact: true }),
    ).toBeVisible();
    await capture(page, info, "admin-" + route);
  }
  await page.goto(url("/admin/reports" + query));
  const [download] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("button", { name: "Download CSV" }).click(),
  ]);
  const file = await download.path();
  const csv = await readFile(file, "utf8");
  expect(csv).toContain('"Eligible transactions","' + scoped.length + '"');
  expect(csv).toContain('"Branch","Academy"');
  expect(csv).not.toContain(localUser);
  await capture(page, info, "admin-reports");
  await page.emulateMedia({ media: "print" });
  await expect(
    page.getByRole("table", { name: "Executive marketing summary" }),
  ).toBeVisible();
  await page.emulateMedia({ media: "screen" });

  await page.getByRole("button", { name: "التبديل إلى العربية" }).click();
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
  await capture(page, info, "report-arabic");
  if (!isMobile) {
    for (const width of widths) {
      await page.setViewportSize({ width, height: 850 });
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth),
      ).toBeLessThanOrEqual(width);
    }
  }
  await page.getByRole("button", { name: "Switch to English" }).click();
  await page.goto(url("/dev/demo-control"));
  await page.getByRole("button", { name: "Reset generated dataset" }).click();
  await page.getByRole("button", { name: "Confirm dataset change" }).click();
  await expect(page.getByText("Generated dataset reset.")).toBeVisible();
  expect((await purchases(page)).map(({ customerId }) => customerId)).toEqual([
    localUser,
    localUser,
  ]);
  expect(
    await page.evaluate(
      (key) => Object.keys(JSON.parse(localStorage.getItem(key) ?? "{}").data),
      directoryKey,
    ),
  ).toEqual([localUser]);
});

test("coffee recommendation becomes an attributed staff purchase, feedback and catalog avoidance reconcile", async ({
  page,
  context,
}, info) => {
  test.setTimeout(130000);
  await setup(page);
  await generate(page);
  await page
    .getByRole("button", { name: "Nour the cappuccino regular" })
    .click();
  await expect(page).toHaveURL(/\/app$/);
  const customerId = await page.evaluate(
    (key) => JSON.parse(localStorage.getItem(key) ?? "{}").id as string,
    customerStorageKey,
  );
  expect(customerId).not.toBe(localUser);
  const previous = (await purchases(page)).filter(
    (row) => row.customerId === customerId,
  ).length;
  const rec = page.locator(".recommendation-card");
  await expect(
    rec.getByText("Cappuccino + Chocolate chunk", { exact: true }),
  ).toBeVisible();
  await rec.scrollIntoViewIfNeeded();
  const history = () =>
    page.evaluate(
      ({ key, customerId }) =>
        JSON.parse(localStorage.getItem(key) ?? "{}").customers[
          customerId
        ] as History,
      { key: recommendationStorageKey, customerId },
    );
  const start = (await history()).recommendations.at(-1);
  expect(start?.type).toBe("first-recorded-cookie-trial");
  await expect
    .poll(async () =>
      (await history()).events.some(
        (item) =>
          item.recommendationId === start?.id && item.type === "impression",
      ),
    )
    .toBe(true);
  await rec.getByRole("link", { name: "Pairing details" }).click();
  await expect
    .poll(async () =>
      (await history()).events.some(
        (item) =>
          item.recommendationId === start?.id && item.type === "clicked",
      ),
    )
    .toBe(true);
  const after = new Date(Date.parse(now) + 60_000);
  const admin = await context.newPage();
  await admin.clock.setFixedTime(after);
  await admin.goto(url("/admin/funnel"));
  const firstCookies = metric(admin, "First recorded cookie purchasers");
  const beforeTrial = Number(await firstCookies.innerText());
  await admin.goto(url("/admin/feedback"));
  const validRatings = metric(admin, "Valid feedback");
  const beforeRating = Number(await validRatings.innerText());
  await page.clock.setFixedTime(after);
  await page.goto(url("/app/purchase-qr"));
  await page.getByRole("button", { name: "Generate purchase code" }).click();
  const code = await page.getByTestId("fallback-code").innerText();
  const staff = await context.newPage();
  await staff.clock.setFixedTime(after);
  await staff.goto(url("/staff"));
  await staff.getByRole("button", { name: "Start session" }).click();
  await staff.getByRole("link", { name: "Open scanner" }).click();
  await staff
    .getByRole("textbox", { name: "Customer purchase code" })
    .fill(code);
  await staff.getByRole("button", { name: "Resolve code" }).click();
  await staff
    .getByRole("main")
    .getByRole("link", { name: "Record purchase" })
    .click();
  await staff.getByRole("button", { name: "Add Cappuccino" }).click();
  await staff.getByRole("button", { name: "Add Chocolate chunk" }).click();
  await staff.getByRole("button", { name: "Review purchase" }).click();
  await staff.getByRole("button", { name: "Confirm purchase" }).click();
  await expect(staff.getByText("Demo purchase recorded.")).toBeVisible();
  const sale = (await purchases(page)).find(
    (row) => row.customerId === customerId && row.source === "demo-staff",
  );
  if (!sale) throw new Error("Expected staff sale");
  const staffReceipt = staff.url();
  await page.goto(url("/app"));
  await expect(
    page.getByRole("progressbar", { name: "Verified visits" }),
  ).toHaveAttribute("value", String(previous + 1));
  await expect(
    page.getByText("Demo first-cookie offer", { exact: true }),
  ).toHaveCount(0);
  expect((await history()).recommendations.at(-1)?.type).toBe(
    "first-to-repeat",
  );
  await page.goto(url("/dev/recommendation-inspector"));
  const matching = page
    .getByRole("heading", { name: "Purchase attribution", exact: true })
    .locator("..")
    .locator("pre");
  await expect(matching).toContainText(sale.purchaseId);
  await expect(matching).toContainText('"kind": "click-through"');
  await page.goto(url("/app/purchases/" + sale.purchaseId));
  await page.getByRole("link", { name: "Rate your experience" }).click();
  await page.getByRole("radio", { name: /^2 out of 5/ }).check();
  await page.getByRole("button", { name: "Save feedback" }).click();
  await expect(page.getByText("Thanks for being honest.")).toBeVisible();
  await expect(validRatings).toHaveText(String(beforeRating + 1));
  await admin.goto(url("/admin/funnel"));
  await expect(firstCookies).toHaveText(String(beforeTrial + 1));
  await page.goto(url("/app"));
  await expect(
    rec.getByText("Cappuccino + Double chocolate", { exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("progressbar", { name: "Verified visits" }),
  ).toHaveAttribute("value", String(previous + 1));
  await page.goto(url("/admin/funnel"));
  await expect(
    page.getByRole("heading", { name: "From coffee to the first cookie" }),
  ).toBeVisible();
  await capture(page, info, "cohort-after-staff-purchase", "combined-frontend");
  await page.goto(url("/admin/products"));
  await page
    .getByRole("button", { name: "Deactivate Chocolate chunk" })
    .click();
  await page.getByRole("button", { name: "Confirm deactivation" }).click();
  await expect(
    page.getByRole("button", { name: "Activate Chocolate chunk" }),
  ).toBeVisible();
  await page.goto(url("/app/purchases/" + sale.purchaseId));
  await expect(page.getByRole("link", { name: "Edit feedback" })).toBeVisible();
  await page.goto(url("/app/purchase-qr"));
  await page.getByRole("button", { name: "Generate new code" }).click();
  const nextCode = await page.getByTestId("fallback-code").innerText();
  await staff.getByRole("link", { name: "Scan customer" }).click();
  await staff
    .getByRole("textbox", { name: "Customer purchase code" })
    .fill(nextCode);
  await staff.getByRole("button", { name: "Resolve code" }).click();
  await staff
    .getByRole("main")
    .getByRole("link", { name: "Record purchase" })
    .click();
  await expect(
    staff.getByRole("button", { name: "Add Chocolate chunk" }),
  ).toHaveCount(0);
  await staff.goto(staffReceipt);
  await staff.getByRole("button", { name: "Record full refund" }).click();
  await staff.getByRole("button", { name: "Confirm change" }).click();
  await expect(
    staff.getByText("Fully refunded", { exact: true }),
  ).toBeVisible();
  await page.goto(url("/app/purchases/" + sale.purchaseId));
  await expect(
    page.getByText(/This purchase is currently ineligible/),
  ).toBeVisible();
  await page.goto(url("/dev/recommendation-inspector"));
  await expect(matching).toHaveText("[]");
  await expect(firstCookies).toHaveText(String(beforeTrial));
  await admin.goto(url("/admin/feedback"));
  await expect(validRatings).toHaveText(String(beforeRating));
  await page.goto(url("/app/account"));
  await page.getByRole("button", { name: "Reset demo" }).click();
  await page.getByRole("button", { name: "Yes, reset demo" }).click();
  await expect(page).toHaveURL(/\/onboarding$/);
  expect(
    (await purchases(page)).some((row) => row.customerId === customerId),
  ).toBe(false);
  expect(
    (await purchases(page)).filter((row) => row.customerId === localUser),
  ).toHaveLength(2);
});

test("default bundle excludes the demo data generator", async ({ page }) => {
  await page.goto("/dev/demo-control");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    "هالمشوار أخد لفة.",
  );
  const assets = new URL("../../dist-demo/assets/", import.meta.url);
  const files = (await readdir(assets)).filter((key) => key.endsWith(".js"));
  expect(
    files.some((key) => /DemoControl|PurchaseSimulator|Inspector/.test(key)),
  ).toBe(false);
  const code = await Promise.all(
    files.map((name) => readFile(new URL(name, assets), "utf8")),
  );
  expect(code.join("\n")).not.toContain("atareeq.synthetic-manifest");
});
