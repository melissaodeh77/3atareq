import { mkdir } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import type { CustomerProfile } from "../../src/features/customer/customer";
import { customerStorageKey } from "../../src/features/customer/customerRepository";
import { purchaseStorageKey } from "../../src/features/purchases/purchaseRepository";
import { scenarioPurchases } from "../../src/features/purchases/scenarios";

test("QR image decoding, fallback, cross-tab sale, replay protection and refund reconciliation", async ({
  page,
  context,
  isMobile,
}) => {
  test.setTimeout(100000);
  const now = new Date("2026-12-10T12:00:00.000Z");
  const profile: CustomerProfile = {
    kind: "profile",
    schemaVersion: 1,
    id: "demo-staff-browser",
    nickname: "Nour",
    completedAt: now.toISOString(),
    createdAt: now.toISOString(),
    updatedAt: now.toISOString(),
    preferencesUpdatedAt: now.toISOString(),
    entrySource: null,
    declared: {
      favoriteDrink: "cappuccino",
      cookieExperience: null,
      favoriteCookie: null,
    },
    settings: {
      language: "en",
      recommendations: true,
      locationReminders: false,
      promotions: false,
    },
  };
  const folder = new URL("../../../artifacts/phase-8/", import.meta.url);
  await mkdir(folder, { recursive: true });
  const capture = (target: Page, name: string) =>
    target.screenshot({
      path: fileURLToPath(
        new URL(name + (isMobile ? "-mobile.png" : "-desktop.png"), folder),
      ),
      fullPage: true,
      scale: "css",
    });
  await page.clock.setFixedTime(now);
  await page.addInitScript(
    ({ profile, profileKey, purchasesKey, rows }) => {
      if (sessionStorage.getItem("cashier-fixture")) return;
      localStorage.setItem(profileKey, JSON.stringify(profile));
      localStorage.setItem(
        purchasesKey,
        JSON.stringify({ schemaVersion: 1, records: rows }),
      );
      localStorage.setItem("atareeq.language", "en");
      sessionStorage.setItem("cashier-fixture", "1");
    },
    {
      profile,
      profileKey: customerStorageKey,
      purchasesKey: purchaseStorageKey,
      rows: scenarioPurchases("threshold", profile.id, now.toISOString()).slice(
        0,
        14,
      ),
    },
  );
  await page.goto("/app/purchase-qr");
  await page.getByRole("button", { name: "Generate purchase code" }).click();
  const code = await page.getByTestId("fallback-code").innerText();
  const qr = page.getByRole("img", { name: "Customer purchase QR" });
  await expect(qr).toBeVisible();
  expect(code).toMatch(/^[A-F0-9]{10}$/);
  await capture(page, "customer-purchase-code");

  const staff = await context.newPage();
  await staff.clock.setFixedTime(now);
  await staff.addInitScript(() => {
    if (navigator.mediaDevices)
      Object.defineProperty(navigator.mediaDevices, "getUserMedia", {
        value: async () => {
          throw new DOMException("denied for test", "NotAllowedError");
        },
      });
  });
  await staff.goto("/staff");
  await capture(staff, "cashier-entry");
  await staff.getByRole("combobox", { name: "Branch" }).selectOption("academy");
  await staff.getByRole("button", { name: "Start session" }).click();
  await staff.getByRole("link", { name: "Open scanner" }).click();
  await staff.getByRole("button", { name: "Start camera" }).click();
  await expect(
    staff.getByText("Camera permission was denied. Use the fallback code."),
  ).toBeVisible();
  await capture(staff, "scanner-fallback");
  const source = await qr.getAttribute("src");
  if (!source) throw new Error("QR was not drawn");
  await staff.getByLabel("Open QR image").setInputFiles({
    name: "local-qr.png",
    mimeType: "image/png",
    buffer: Buffer.from(source.split(",")[1] ?? "", "base64"),
  });
  await expect(staff.getByText("QR image decoded.")).toBeVisible();
  await expect(staff.getByText("Code ready")).toBeVisible();
  await capture(staff, "customer-resolved");
  await staff
    .getByRole("main")
    .getByRole("link", { name: "Record purchase" })
    .click();
  await staff
    .getByRole("combobox", { name: "Category" })
    .selectOption("cookie");
  await staff.getByRole("button", { name: "Add Oat cookie" }).click();
  await staff.getByRole("combobox", { name: "Category" }).selectOption("drink");
  await staff
    .getByRole("searchbox", { name: "Find product" })
    .fill("cappuccino");
  await staff.getByRole("button", { name: "Add Cappuccino" }).click();
  await staff
    .getByRole("spinbutton", { name: "Quantity for Cappuccino" })
    .fill("2");
  await staff.getByLabel("Optional discount (ILS)").fill("1.00");
  await capture(staff, "purchase-builder");
  if (!isMobile) {
    expect(
      (
        await new AxeBuilder({ page: staff })
          .withTags(["wcag2a", "wcag2aa"])
          .analyze()
      ).violations,
    ).toEqual([]);
    for (const width of [320, 375, 390, 430, 768, 1024, 1440, 1920]) {
      await staff.setViewportSize({ width, height: 850 });
      expect(
        await staff.evaluate(() => document.documentElement.scrollWidth),
      ).toBeLessThanOrEqual(width);
    }
    await staff.setViewportSize({ width: 1440, height: 1000 });
  }
  await staff.getByRole("button", { name: "Review purchase" }).click();
  const review = staff.getByRole("dialog", {
    name: "Confirm the recorded purchase",
  });
  await expect(review).toBeVisible();
  await capture(staff, "purchase-review");
  await review.getByRole("button", { name: "Confirm purchase" }).click();
  await expect(staff.getByText("Demo purchase recorded.")).toBeVisible();
  await capture(staff, "purchase-recorded");
  await expect(
    page.getByText("This code has already been used."),
  ).toBeVisible();
  const receipt = await staff.evaluate(
    (key) =>
      JSON.parse(localStorage.getItem(key) ?? "{}").records.find(
        (row: { source: string }) => row.source === "demo-staff",
      ),
    purchaseStorageKey,
  );
  expect(receipt).toMatchObject({
    totalMinorUnits: 3000,
    customerId: profile.id,
    status: "completed",
  });
  await page.goto("/app/journey");
  await expect(page.locator(".certificate-achievement")).toBeVisible();
  await page.reload();
  await expect(page.locator(".certificate-achievement")).toHaveCount(0);
  await page.goto("/app/certificate");
  await expect(page.getByRole("progressbar")).toHaveAttribute("value", "15");
  await expect(
    page.getByRole("heading", { name: "Your certificate is ready" }),
  ).toBeVisible();
  const admin = await context.newPage();
  await admin.clock.setFixedTime(now);
  await admin.goto("/admin");
  const currentCertificates = admin
    .getByRole("region", { name: "Current certificates" })
    .locator("strong");
  await expect(currentCertificates).toHaveText("1");
  await page.goto("/app/purchases/" + receipt.purchaseId);
  await expect(
    page.getByRole("link", { name: "Rate your experience" }),
  ).toHaveCount(1);
  const receiptUrl = staff.url();
  await staff.getByRole("link", { name: "Scan customer" }).click();
  await staff
    .getByRole("textbox", { name: "Customer purchase code" })
    .fill(code);
  await staff.getByRole("button", { name: "Resolve code" }).click();
  await expect(
    staff.getByText("This code has already been used."),
  ).toBeVisible();
  await staff.goto(receiptUrl);
  await staff.getByRole("button", { name: "Record full refund" }).click();
  const refund = staff.getByRole("dialog", { name: "Confirm full refund" });
  await expect(refund).toBeVisible();
  await capture(staff, "refund-confirmation");
  await refund.getByRole("button", { name: "Confirm change" }).click();
  await expect(
    staff.getByText("Fully refunded", { exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("link", { name: "Rate your experience" }),
  ).toHaveCount(0);
  await page.goto("/app/certificate");
  await expect(
    page.getByRole("heading", { name: "Certificate suspended" }),
  ).toBeVisible();
  await expect(page.getByRole("progressbar")).toHaveAttribute("value", "14");
  await expect(currentCertificates).toHaveText("0");
  await staff.goto("/staff/purchases");
  await capture(staff, "staff-transactions");
  await staff.getByRole("button", { name: "التبديل إلى العربية" }).click();
  await expect(staff.locator("html")).toHaveAttribute("dir", "rtl");
  await capture(staff, "staff-arabic");
  await staff.getByRole("button", { name: "Switch to English" }).click();
  await page.goto("/app/purchase-qr");
  await page.getByRole("button", { name: "Generate new code" }).click();
  await page.clock.setFixedTime(new Date(now.getTime() + 5 * 60_000));
  await page.reload();
  await expect(page.getByText("This code expired.")).toBeVisible();
  await capture(page, "expired-purchase-code");
});
