import { mkdir, readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { expect, test } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { certificateStorageKey } from "../../src/features/certificates/certificate";
import { customerStorageKey } from "../../src/features/customer/customerRepository";
import type { CustomerProfile } from "../../src/features/customer/customer";
import { purchaseStorageKey } from "../../src/features/purchases/purchaseRepository";
import { scenarioPurchases } from "../../src/features/purchases/scenarios";

test("certificate milestone, Arabic or English artwork, downloads, sharing fallback and revocation", async ({
  page,
  isMobile,
}) => {
  test.setTimeout(75000);
  const now = "2026-12-10T12:00:00.000Z";
  const language = isMobile ? "ar" : "en";
  const profile: CustomerProfile = {
    kind: "profile",
    schemaVersion: 1,
    id: "demo-certificate-browser",
    nickname:
      language === "ar"
        ? "عبد الرحمن الخطيب الطويل"
        : "Alexandra Nour Al Tareeq",
    completedAt: now,
    createdAt: now,
    updatedAt: now,
    preferencesUpdatedAt: now,
    entrySource: null,
    settings: {
      language,
      recommendations: false,
      locationReminders: false,
      promotions: false,
    },
    declared: {
      favoriteDrink: null,
      cookieExperience: null,
      favoriteCookie: null,
    },
  };
  const rows = scenarioPurchases("threshold", profile.id, now);
  await page.clock.setFixedTime(new Date(now));
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.addInitScript(
    ({ profile, customerKey, purchaseKey, rows }) => {
      Object.defineProperty(navigator, "canShare", {
        value: () => false,
        configurable: true,
      });
      if (sessionStorage.getItem("certificate-fixture")) return;
      localStorage.setItem(customerKey, JSON.stringify(profile));
      localStorage.setItem(
        purchaseKey,
        JSON.stringify({ schemaVersion: 1, records: rows.slice(0, 14) }),
      );
      localStorage.setItem("atareeq.language", profile.settings.language);
      sessionStorage.setItem("certificate-fixture", "1");
    },
    {
      profile,
      customerKey: customerStorageKey,
      purchaseKey: purchaseStorageKey,
      rows,
    },
  );
  const folder = new URL("../../../artifacts/phase-7/", import.meta.url);
  await mkdir(folder, { recursive: true });
  await page.goto("/app/certificate");
  await expect(page.getByRole("progressbar")).toHaveAttribute("value", "14");
  await expect(page.locator("canvas")).toBeVisible();
  await expect(page.locator(".certificate-frame figcaption")).toHaveCount(0);
  await page.screenshot({
    path: fileURLToPath(new URL("fourteen-" + language + ".png", folder)),
    fullPage: true,
    scale: "css",
  });
  await page.evaluate(
    ({ key, rows }) =>
      localStorage.setItem(
        key,
        JSON.stringify({ schemaVersion: 1, records: rows }),
      ),
    { key: purchaseStorageKey, rows },
  );
  await page.reload();
  await expect(page.getByRole("progressbar")).toHaveAttribute("value", "15");
  await expect(page.locator(".certificate-achievement")).toBeVisible();
  const image = page.getByRole("button", {
    name: language === "ar" ? "احفظ صورة" : "Save image",
  });
  await expect(image).toBeEnabled();
  const [png] = await Promise.all([
    page.waitForEvent("download"),
    image.click(),
  ]);
  const pngPath = fileURLToPath(
    new URL("certificate-" + language + ".png", folder),
  );
  await png.saveAs(pngPath);
  const pixels = await readFile(pngPath);
  expect(pixels.readUInt32BE(16)).toBe(1080);
  expect(pixels.readUInt32BE(20)).toBe(1350);
  const [pdf] = await Promise.all([
    page.waitForEvent("download"),
    page
      .getByRole("button", {
        name: language === "ar" ? "احفظ PDF" : "Save PDF",
      })
      .click(),
  ]);
  const pdfPath = fileURLToPath(
    new URL("certificate-" + language + ".pdf", folder),
  );
  await pdf.saveAs(pdfPath);
  const document = await readFile(pdfPath);
  expect(document.subarray(0, 4).toString()).toBe("%PDF");
  expect(document.length).toBeGreaterThan(20_000);
  await page
    .getByRole("button", {
      name: language === "ar" ? "شارك الشهادة" : "Share certificate",
    })
    .click();
  await expect(page.locator("textarea[readonly]")).toBeVisible();
  await page.screenshot({
    path: fileURLToPath(new URL("issued-" + language + ".png", folder)),
    fullPage: true,
    scale: "css",
  });
  if (!isMobile) {
    expect(
      (await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze())
        .violations,
    ).toEqual([]);
  }
  await page.reload();
  await expect(page.locator(".certificate-achievement")).toHaveCount(0);
  await expect(image).toBeEnabled();
  const records = await page.evaluate(
    (key) => Object.keys(JSON.parse(localStorage.getItem(key) ?? "{}").data),
    certificateStorageKey,
  );
  expect(records).toEqual([profile.id]);
  await page.evaluate(
    ({ key, rows }) =>
      localStorage.setItem(
        key,
        JSON.stringify({
          schemaVersion: 1,
          records: rows.map((row, index) =>
            index === 0 ? { ...row, status: "refunded" } : row,
          ),
        }),
      ),
    { key: purchaseStorageKey, rows },
  );
  await page.reload();
  await expect(
    page.getByRole("heading", {
      name: language === "ar" ? "الشهادة موقوفة" : "Certificate suspended",
    }),
  ).toBeVisible();
  await expect(image).toHaveCount(0);
});
