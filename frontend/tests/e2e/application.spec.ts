import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";

const routes = [
  "/",
  "/welcome",
  "/onboarding",
  "/app",
  "/staff",
  "/admin",
  "/privacy",
  "/missing",
];
const widths = [320, 375, 390, 430, 768, 1024, 1440, 1920];

async function switchToEnglish(page: Page) {
  await page.getByRole("button", { name: "Switch to English" }).first().click();
  await expect(page.locator("html")).toHaveAttribute("dir", "ltr");
}

test("public journey, anchored navigation, and browser history", async ({
  page,
}) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    /كل مشوار.*إله حكاية/,
  );
  await page.getByRole("link", { name: /اكتشف التجربة|استكشف المنيو/ }).click();
  await expect(page).toHaveURL("/#experience");
  await expect(page.locator("#experience")).toBeFocused();
  await page.goBack();
  await expect(page).toHaveURL("/");
  await page
    .getByRole("main")
    .getByRole("link", { name: "ابدأ رحلتك", exact: true })
    .click();
  await expect(page).toHaveURL("/onboarding");
  await expect(page.getByText("تجربة محلية", { exact: true })).toBeVisible();
  await page.goBack();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(/كل مشوار/);
  await page.goForward();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    "من هون بتبلّش حكايتك.",
  );
});

test("cup entry, language preference, direction, and customer navigation", async ({
  page,
}) => {
  await page.goto("/welcome?source=cup-qr&purchase=123");
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
  await expect(page.getByText("أهلاً فيك من كوبك")).toBeVisible();
  await switchToEnglish(page);
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
  await page
    .getByRole("link", { name: "Start your journey", exact: true })
    .click();
  await expect(page).toHaveURL("/onboarding?source=cup-qr");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    "Your story starts here.",
  );
  await page.reload();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    "Your story starts here.",
  );
  await expect(page.locator("html")).toHaveAttribute("dir", "ltr");
  await page.getByRole("link", { name: "Preview your journey space" }).click();
  await expect(page).toHaveURL("/app");
  await page.getByRole("link", { name: "My purchases" }).click();
  await expect(
    page.getByRole("link", { name: "My purchases" }),
  ).toHaveAttribute("aria-current", "page");
  await page.reload();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    "Your recorded visits",
  );
});

test("direct staff, admin, privacy and missing routes", async ({ page }) => {
  await page.goto("/staff");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    "بوابة فريق عَ الطريق",
  );
  await expect(page.getByText("معاينة للتطوير")).toBeVisible();
  await page.goto("/admin");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    "إدارة تجربة عَ الطريق",
  );
  await expect(page.getByText("تحليلات التسويق")).toBeVisible();
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute(
    "content",
    "noindex",
  );
  await page.goto("/privacy");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    "خصوصيتك في التجربة",
  );
  await page.goto("/never-a-route");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    "هالمشوار أخد لفة.",
  );
  await page
    .getByRole("main")
    .getByRole("link", { name: "ارجع للرئيسية" })
    .click();
  await expect(page).toHaveURL("/");
});

test("keyboard users can bypass header navigation", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  const skip = page.getByRole("link", { name: "تخطّى للمحتوى" });
  await expect(skip).toHaveCSS("clip-path", "inset(50%)");
  await page.keyboard.press("Tab");
  await expect(skip).toBeFocused();
  await expect(skip).toHaveCSS("clip-path", "none");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("main")).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(
    page
      .getByRole("main")
      .getByRole("link", { name: "ابدأ رحلتك", exact: true }),
  ).toBeFocused();
});

test("mobile menu opens, closes with Escape, and navigates", async ({
  page,
  isMobile,
}) => {
  test.skip(!isMobile, "The menu disclosure is specific to mobile widths.");
  await page.goto("/");
  const menu = page.getByRole("button", { name: "افتح القائمة" });
  await menu.click();
  await expect(
    page.getByRole("button", { name: "سكّر القائمة" }),
  ).toHaveAttribute("aria-expanded", "true");
  const nav = page.getByRole("navigation", { name: "التنقل الرئيسي" });
  await nav.getByRole("link", { name: "الرحلة" }).focus();
  await page.keyboard.press("Escape");
  await expect(menu).toBeFocused();
  await expect(nav).toBeHidden();
  await menu.click();
  await nav.getByRole("link", { name: "الشهادة" }).click();
  await expect(page).toHaveURL("/#certificate");
  await expect(page.locator("#certificate")).toBeFocused();
  await expect(nav).toBeHidden();
});

test("reduced-motion preference suppresses the hero entrance and CSS transitions", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await expect(page.locator(".hero-copy")).toHaveCSS("transform", "none");
  await expect(page.locator(".hero-copy")).toHaveCSS("opacity", "1");
  await expect(
    page
      .getByRole("main")
      .getByRole("link", { name: "ابدأ رحلتك", exact: true }),
  ).toHaveCSS("transition-duration", "1e-05s");
});

for (const language of ["ar", "en"] as const) {
  test(`the ${language} layouts fit all eight required viewports`, async ({
    page,
    isMobile,
  }) => {
    test.skip(isMobile, "The viewport matrix is executed once in Chromium.");
    test.setTimeout(100000);
    await page.goto("/welcome");
    if (language === "en") await switchToEnglish(page);

    for (const route of [...routes, "/app/certificate"]) {
      await page.goto(route);
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      await page.evaluate(() => document.fonts.ready);
      for (const width of widths) {
        await page.setViewportSize({ width, height: 850 });
        const actualWidth = await page.evaluate(
          () => document.documentElement.scrollWidth,
        );
        expect(
          actualWidth,
          `${language} ${route} at ${width}px`,
        ).toBeLessThanOrEqual(width);
      }
    }
  });
}

for (const route of routes) {
  test(`automated WCAG A/AA checks on ${route}`, async ({ page, isMobile }) => {
    await page.goto(route);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    if (isMobile) await switchToEnglish(page);
    const results = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"])
      .analyze();
    expect(results.violations).toEqual([]);
  });
}
