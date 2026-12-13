import { mkdir } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import type { Page, TestInfo } from "@playwright/test";
import { customerStorageKey } from "../../src/features/customer/customerRepository";

const ar = {
  next: "كمّل",
  start: "ابدأ رحلتك",
  skip: "تخطّى",
  enter: "يلا نبلّش",
  nickname: /اسم مستعار/,
  drink: "آيس لاتيه",
  updateDrink: "إسبريسو",
  cookie: "جربتها مرة",
  updateCookie: "الكوكيز جزء من طلبي",
  favoriteCookie: "الكوكيز المفضّلة",
  sampleCookie: "قطع الشوكولاتة",
  changedCookie: "شوكولاتة مضاعفة",
  recommendations: "اقتراحات حسب ذوقك",
  promotions: "تنبيهات العروض مستقبلاً",
  location: "تذكير بقرب الفروع مستقبلاً",
  greeting: "أهلًا فيك، قمر",
  visits: "زيارات موثقة",
  settings: "ملفّي وإعداداتي",
  drinkField: "قهوتك المفضّلة",
  save: "احفظ التعديلات",
  saved: "تم حفظ تعديلاتك على هالمتصفح.",
  reset: "صفّر التجربة",
  resetTitle: "متأكد بدّك تصفّر التجربة؟",
  cancel: "إلغاء",
  confirm: "نعم، صفّر التجربة",
  cookies: "شو حكايتك مع الكوكيز؟",
};
const en: typeof ar = {
  next: "Continue",
  start: "Start your journey",
  skip: "Skip",
  enter: "Let’s get started",
  nickname: /nickname/i,
  drink: "Iced latte",
  updateDrink: "Espresso",
  cookie: "I’ve tried them once",
  updateCookie: "Cookies are part of my usual order",
  favoriteCookie: "Favorite cookie",
  sampleCookie: "Chocolate chunk",
  changedCookie: "Double chocolate",
  recommendations: "Suggestions for my tastes",
  promotions: "Offer notifications in the future",
  location: "Nearby shop reminders in the future",
  greeting: "Welcome, Moon",
  visits: "Verified visits",
  settings: "Profile and settings",
  drinkField: "Favorite drink",
  save: "Save changes",
  saved: "Your changes are saved in this browser.",
  reset: "Reset demo",
  resetTitle: "Reset your demo experience?",
  cancel: "Cancel",
  confirm: "Yes, reset demo",
  cookies: "What’s your cookie story?",
};
const widths = [320, 375, 390, 430, 768, 1024, 1440, 1920];

async function verifyScreen(
  page: Page,
  info: TestInfo,
  language: string,
  name: string,
) {
  await expect(
    name === "08-reset"
      ? page.getByRole("dialog")
      : page.getByRole("heading", { level: 1 }),
  ).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  const viewport = page.viewportSize();
  if (info.project.name === "chromium-desktop") {
    for (const width of widths) {
      await page.setViewportSize({ width, height: 880 });
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth),
        `${language} ${name} at ${width}px`,
      ).toBeLessThanOrEqual(width);
    }
    if (viewport) await page.setViewportSize(viewport);
  }
  const results = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"])
    .analyze();
  expect(results.violations, `${language} ${name} accessibility`).toEqual([]);
  const folder = new URL("../../../artifacts/phase-2/", import.meta.url);
  await mkdir(folder, { recursive: true });
  await page.screenshot({
    path: fileURLToPath(
      new URL(`${language}-${info.project.name}-${name}.png`, folder),
    ),
    fullPage: name !== "08-reset",
    animations: "disabled",
  });
}

for (const [language, copy] of [
  ["ar", ar],
  ["en", en],
] as const) {
  test(`full ${language} onboarding, profile edits, layout, accessibility and reset`, async ({
    page,
  }, info) => {
    test.setTimeout(180000);
    await page.addInitScript(() => {
      const mark = (permission: string) => {
        const count = Number(sessionStorage.getItem(permission) ?? 0);
        sessionStorage.setItem(permission, String(count + 1));
      };
      navigator.geolocation.getCurrentPosition = () => mark("geo");
      navigator.geolocation.watchPosition = () => {
        mark("geo");
        return 1;
      };
      navigator.permissions.query = () => {
        mark("permissions");
        return Promise.reject(
          new Error("The demo must not query browser permissions"),
        );
      };
      Notification.requestPermission = () => {
        mark("notification");
        return Promise.resolve("denied");
      };
      localStorage.setItem("unrelated", "preserve");
    });
    if (language === "ar") {
      await page.goto("/welcome?source=cup-qr&purchase=ignore");
    } else {
      await page.goto("/");
      await page
        .getByRole("button", { name: "Switch to English" })
        .first()
        .click();
    }
    await expect(page.locator("html")).toHaveAttribute(
      "dir",
      language === "ar" ? "rtl" : "ltr",
    );
    await page
      .getByRole("main")
      .getByRole("link", { name: copy.start, exact: true })
      .click();
    await expect(page).toHaveURL(
      language === "ar" ? "/onboarding?source=cup-qr" : "/onboarding",
    );
    await page.getByRole("button", { name: copy.start }).click();
    await expect(page.getByRole("heading", { level: 1 })).toBeFocused();
    await page
      .getByRole("textbox", { name: copy.nickname })
      .fill(language === "ar" ? "قمر" : "Moon");
    await verifyScreen(page, info, language, "01-identity");
    await page.getByRole("button", { name: copy.next }).click();
    // The native radio group is focusable and changes selection from the keyboard.
    const cappuccino = page.getByRole("radio", {
      name: language === "ar" ? "كابتشينو" : "Cappuccino",
    });
    await cappuccino.focus();
    await page.keyboard.press("Space");
    await expect(cappuccino).toBeChecked();
    await page.keyboard.press("ArrowDown");
    await expect(
      page.getByRole("radio", {
        name: language === "ar" ? "لاتيه" : "Latte",
        exact: true,
      }),
    ).toBeChecked();
    await page.getByText(copy.drink, { exact: true }).click();
    await expect(page.getByRole("radio", { name: copy.drink })).toBeChecked();
    await expect(page.locator(".drink-choice img")).toHaveCount(6);
    await expect
      .poll(() =>
        page
          .locator(".drink-choice img")
          .evaluateAll((images) =>
            images.every(
              (image) =>
                image instanceof HTMLImageElement && image.naturalWidth > 0,
            ),
          ),
      )
      .toBe(true);
    await verifyScreen(page, info, language, "02-drink");
    await page.getByRole("button", { name: copy.next }).click();
    await expect(
      page.getByRole("heading", { name: copy.cookies }),
    ).toBeVisible();
    await page.getByRole("radio", { name: copy.cookie }).check();
    await page.getByLabel(copy.favoriteCookie).selectOption("chocolate-chunk");
    await verifyScreen(page, info, language, "03-cookies");
    await page.getByRole("button", { name: copy.next }).click();
    await expect(
      page.getByRole("checkbox", { name: copy.location }),
    ).not.toBeChecked();
    await expect(
      page.getByRole("checkbox", { name: copy.promotions }),
    ).not.toBeChecked();
    await page.getByRole("checkbox", { name: copy.recommendations }).check();
    await page.getByRole("checkbox", { name: copy.location }).check();
    await verifyScreen(page, info, language, "04-preferences");
    await page.getByRole("button", { name: copy.next }).click();
    await expect(
      page.getByText(copy.sampleCookie, { exact: true }),
    ).toBeVisible();
    await verifyScreen(page, info, language, "05-complete");
    await page.getByRole("button", { name: copy.enter }).click();
    await expect(page).toHaveURL("/app");
    await expect(
      page.getByRole("heading", { name: copy.greeting }),
    ).toBeVisible();
    await expect(page.getByText(copy.drink, { exact: true })).toBeVisible();
    await expect(
      page.getByRole("progressbar", { name: copy.visits }),
    ).toHaveAttribute("value", "0");
    await expect(
      page.getByRole("progressbar", { name: copy.visits }),
    ).toHaveAttribute("max", "15");
    await verifyScreen(page, info, language, "06-home");
    await page
      .getByRole("main")
      .getByRole("link", { name: copy.settings })
      .click();
    await page.getByLabel(copy.drinkField).selectOption("espresso");
    await page.getByRole("radio", { name: copy.updateCookie }).check();
    await page.getByLabel(copy.favoriteCookie).selectOption("double-chocolate");
    await page.getByRole("checkbox", { name: copy.promotions }).check();
    await page.getByRole("checkbox", { name: copy.location }).uncheck();
    await page.getByRole("button", { name: copy.save }).click();
    await expect(page.getByRole("status")).toHaveText(copy.saved);
    await page.reload();
    await expect(page.getByLabel(copy.drinkField)).toHaveValue("espresso");
    await expect(
      page.getByRole("checkbox", { name: copy.promotions }),
    ).toBeChecked();
    await expect(
      page.getByRole("checkbox", { name: copy.location }),
    ).not.toBeChecked();
    await expect(
      page.getByRole("radio", { name: copy.updateCookie }),
    ).toBeChecked();
    await verifyScreen(page, info, language, "07-account");
    await page.goto("/app");
    await expect(
      page.getByText(copy.updateDrink, { exact: true }),
    ).toBeVisible();
    await expect(
      page.getByText(copy.changedCookie, { exact: true }),
    ).toBeVisible();
    await expect(
      page.getByRole("progressbar", { name: copy.visits }),
    ).toHaveAttribute("value", "0");
    await page
      .getByRole("main")
      .getByRole("link", { name: copy.settings })
      .click();
    await page.getByRole("button", { name: copy.reset }).click();
    const dialog = page.getByRole("dialog", { name: copy.resetTitle });
    await expect(
      dialog.getByRole("button", { name: copy.cancel }),
    ).toBeFocused();
    await verifyScreen(page, info, language, "08-reset");
    await dialog.getByRole("button", { name: copy.cancel }).click();
    await expect(dialog).toBeHidden();
    await expect(page.getByRole("button", { name: copy.reset })).toBeFocused();
    await expect(page.getByLabel(copy.drinkField)).toHaveValue("espresso");
    await page.getByRole("button", { name: copy.reset }).click();
    await dialog.getByRole("button", { name: copy.confirm }).click();
    await expect(page).toHaveURL("/onboarding");
    expect(
      await page.evaluate(
        (key) => ({
          record: localStorage.getItem(key),
          language: localStorage.getItem("atareeq.language"),
          unrelated: localStorage.getItem("unrelated"),
          geo: sessionStorage.getItem("geo"),
          notifications: sessionStorage.getItem("notification"),
          permissions: sessionStorage.getItem("permissions"),
        }),
        customerStorageKey,
      ),
    ).toEqual({
      record: null,
      language,
      unrelated: "preserve",
      geo: null,
      notifications: null,
      permissions: null,
    });
  });
}

test("refresh, back and forward, resume, direct access, skipping, and reduced motion", async ({
  page,
}) => {
  await page.addInitScript(() => {
    if (localStorage.getItem("atareeq.language") === null)
      localStorage.setItem("atareeq.language", "en");
  });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/onboarding/complete?source=cup-qr&purchase=ignore");
  await expect(page).toHaveURL("/onboarding?source=cup-qr");
  await page.getByRole("button", { name: en.start }).click();
  await page.getByRole("textbox", { name: en.nickname }).fill("Moon");
  await page.reload();
  await expect(page.getByRole("textbox", { name: en.nickname })).toHaveValue(
    "Moon",
  );
  await page.getByRole("button", { name: en.next }).click();
  await page.getByText(en.drink, { exact: true }).click();
  await page.goBack();
  await expect(page.getByRole("textbox", { name: en.nickname })).toHaveValue(
    "Moon",
  );
  await page.goForward();
  await expect(page.getByRole("radio", { name: en.drink })).toBeChecked();
  await page.goto("/onboarding");
  await page
    .getByRole("button", { name: "Pick up where you left off" })
    .click();
  await expect(page).toHaveURL("/onboarding/drink?source=cup-qr");
  await page.goto("/onboarding/complete?source=cup-qr");
  await expect(page).toHaveURL("/onboarding/drink?source=cup-qr");
  await page.getByRole("button", { name: en.skip }).click();
  await page.getByRole("button", { name: en.skip }).click();
  await page.getByRole("combobox", { name: "App language" }).selectOption("ar");
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
  await page.getByRole("button", { name: ar.next }).click();
  await expect(page.locator(".demo-celebration svg")).toHaveCSS(
    "animation-duration",
    "1e-05s",
  );
  await page.getByRole("button", { name: ar.enter }).click();
  await expect(page.getByText("لسّه ما اخترت مشروب مفضّل.")).toBeVisible();
  await expect(
    page.getByRole("progressbar", { name: ar.visits }),
  ).toHaveAttribute("value", "0");
  await page.getByRole("main").getByRole("link", { name: ar.settings }).click();
  await page.getByRole("combobox", { name: "لغة التجربة" }).selectOption("en");
  await page.getByRole("button", { name: ar.save }).click();
  await expect(page.getByRole("status")).toHaveText(en.saved);
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("dir", "ltr");
  await expect(
    page.getByRole("combobox", { name: "App language" }),
  ).toHaveValue("en");
});

test("returns to a non-QR welcome and can discard an unfinished draft", async ({
  page,
}) => {
  await page.goto("/welcome");
  await page.getByRole("main").getByRole("link", { name: ar.start }).click();
  await page.getByRole("button", { name: ar.start }).click();
  await page.getByRole("textbox", { name: ar.nickname }).fill("قمر");
  await page.getByRole("button", { name: "رجوع" }).click();
  await expect(page).toHaveURL("/welcome");
  await page.getByRole("main").getByRole("link", { name: ar.start }).click();
  await page.getByRole("button", { name: ar.reset }).click();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toBeHidden();
  await expect(
    page.getByRole("button", { name: "كمّل من محل ما وقفت" }),
  ).toBeVisible();
  await page.getByRole("button", { name: ar.reset }).click();
  await page.getByRole("button", { name: ar.confirm }).click();
  await expect(page.getByRole("button", { name: ar.start })).toBeVisible();
  expect(
    await page.evaluate((key) => localStorage.getItem(key), customerStorageKey),
  ).toBeNull();
});

test("invalid data and storage write errors receive customer-facing recovery messages", async ({
  page,
}) => {
  await page.addInitScript((key) => {
    localStorage.setItem("atareeq.language", "en");
    localStorage.setItem(key, '{"schemaVersion":12}');
    const setItem = Storage.prototype.setItem;
    Storage.prototype.setItem = function (name, value) {
      if (name === key)
        throw new DOMException("Demo storage is full", "QuotaExceededError");
      setItem.call(this, name, value);
    };
  }, customerStorageKey);
  await page.goto("/onboarding");
  await expect(page.getByRole("status")).toHaveText(/couldn’t read/);
  await page.getByRole("button", { name: en.start }).click();
  await expect(page.getByRole("status")).toHaveText(/couldn’t save/);
  await page.getByRole("button", { name: en.next }).click();
  await page.getByRole("button", { name: en.skip }).click();
  await page.getByRole("button", { name: en.skip }).click();
  await page.getByRole("button", { name: en.next }).click();
  await page.getByRole("button", { name: en.enter }).click();
  await expect(
    page.getByRole("progressbar", { name: en.visits }),
  ).toHaveAttribute("value", "0");
});
