import { mkdir } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import { fileURLToPath } from "node:url";
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Browser, type Page } from "@playwright/test";

const origin =
  "http://127.0.0.1:" + (process.env.PLAYWRIGHT_CONNECTED_PORT ?? "4181");
const secret = ["Integration", "password", "42"].join("-");
const artifacts = (folder: string) =>
  fileURLToPath(new URL(`../../../artifacts/${folder}/`, import.meta.url));
async function capture(page: Page, folder: string, name: string) {
  const directory = artifacts(folder);
  await mkdir(directory, { recursive: true });
  await page.screenshot({
    path: directory + name + ".png",
    fullPage: true,
    animations: "disabled",
  });
}

async function workspace(browser: Browser, language = "en") {
  const context = await browser.newContext({
    baseURL: origin,
    viewport: { width: 1350, height: 960 },
  });
  await context.addInitScript(
    (value) => localStorage.setItem("atareeq.language", value),
    language,
  );
  return context;
}
async function login(page: Page, email: string) {
  await page.goto("/login");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(secret);
  await page.getByRole("button", { name: "Sign in" }).click();
}

async function register(
  page: Page,
  email: string,
  name: string,
  promo = false,
) {
  await page.goto("/register");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(secret);
  await page.getByRole("button", { name: "Create account" }).click();
  await page.getByLabel("Nickname").fill(name);
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByLabel("Favorite drink").selectOption("cappuccino");
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByLabel("How often have you tried").selectOption("never");
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByLabel("Allow personalized recommendations").check();
  if (promo) await page.getByLabel("Allow promotional notifications").check();
  await page.getByRole("button", { name: "Save and start" }).click();
  await expect(
    page.getByRole("heading", { name: "Welcome, " + name }),
  ).toBeVisible();
}

test("separate customer and staff sessions synchronize a real database purchase and review", async ({
  browser,
}) => {
  const customer = await workspace(browser);
  const cashier = await workspace(browser);
  const app = await customer.newPage();
  const staff = await cashier.newPage();
  try {
    await app.goto("/login");
    await expect(app.getByRole("heading", { name: "Sign in" })).toBeVisible();
    await capture(app, "phase-13", "00-authentication");
    await register(app, "journey-browser@example.test", "Browser Runner");
    await expect(app.getByText("Loading suggestions…")).toHaveCount(0);
    await capture(app, "phase-13", "01-customer-home");
    await app.getByRole("link", { name: "Purchase code", exact: true }).click();
    await app.getByRole("button", { name: "Generate code" }).click();
    const manual = app.locator("strong[dir=ltr]");
    await expect(manual).toHaveText(/^[0-9A-F]{10}$/);
    const code = (await manual.textContent()) ?? "";
    await capture(app, "phase-13", "02-purchase-code");

    await login(staff, "connected-staff@example.test");
    await expect(
      staff.getByRole("heading", { name: "Record a customer purchase" }),
    ).toBeVisible();
    await staff.getByLabel("Customer code").fill(code);
    await staff.getByRole("button", { name: "Verify code" }).click();
    await expect(
      staff.getByText("Customer verified Browser Runner"),
    ).toBeVisible();
    await staff.getByRole("spinbutton", { name: /Cappuccino/ }).fill("1");
    await staff.getByRole("spinbutton", { name: /Chocolate chunk/ }).fill("1");
    await staff.getByRole("button", { name: /Review purchase/ }).click();
    await capture(staff, "phase-13", "03-staff-review");
    await staff.getByRole("button", { name: "Confirm purchase" }).click();
    await expect(staff.getByText("Purchase recorded.")).toBeVisible();
    await staff.getByLabel("Customer code").fill(code);
    await staff.getByRole("button", { name: "Verify code" }).click();
    await expect(staff.getByRole("alert")).toBeVisible();

    await app.getByRole("link", { name: "Purchases", exact: true }).click();
    await expect(app.getByRole("link", { name: /^AT-/ })).toHaveCount(1);
    await capture(app, "phase-13", "04-purchases");
    await app
      .getByRole("link", { name: "Cookie experience", exact: true })
      .click();
    await app.getByRole("button", { name: "Add review" }).click();
    await app.getByLabel("Rating from 1 to 5").selectOption("2");
    await app
      .getByRole("combobox", { name: "Reason", exact: true })
      .selectOption("texture");
    await app
      .getByRole("combobox", { name: "Feedback type" })
      .selectOption("improvement");
    await app.getByRole("button", { name: "Save review" }).click();
    await expect(
      app.getByRole("heading", { name: "Chocolate chunk · 2 / 5" }),
    ).toBeVisible();
    await capture(app, "phase-13", "05-feedback");
    await app.reload();
    await expect(
      app.getByRole("heading", { name: "Chocolate chunk · 2 / 5" }),
    ).toBeVisible();
    expect(await app.evaluate(() => Object.keys(localStorage))).toEqual([
      "atareeq.language",
    ]);
    const refreshCookie = (await customer.cookies()).find(
      ({ name }) => name === "atareeq_refresh",
    );
    expect(refreshCookie).toMatchObject({
      httpOnly: true,
      sameSite: "Strict",
      path: "/api/v1/auth",
    });
  } finally {
    await customer.close();
    await cashier.close();
  }
});

test("foreground proximity sends only a branch ID and displays a persisted notification", async ({
  browser,
}) => {
  const context = await workspace(browser);
  await context.addInitScript(() => {
    let callback: PositionCallback | undefined;
    let firstAt = 0;
    Object.defineProperty(navigator, "geolocation", {
      value: {
        getCurrentPosition: () => {},
        watchPosition: (next: PositionCallback) => {
          callback = next;
          firstAt = Date.now() - 10_100;
          return 8;
        },
        clearWatch: () => {
          callback = undefined;
        },
      },
    });
    Object.defineProperty(window, "fixtureFix", {
      value: (second: boolean) => {
        callback?.({
          timestamp: second ? firstAt + 10_000 : firstAt,
          coords: {
            latitude: 0.0001,
            longitude: 0.0001,
            accuracy: 12,
            altitude: null,
            altitudeAccuracy: null,
            heading: null,
            speed: null,
          },
        } as GeolocationPosition);
        return Boolean(callback);
      },
    });
  });
  const page = await context.newPage();
  try {
    await register(page, "location-browser@example.test", "Location Runner");
    await page.getByRole("link", { name: "Location settings" }).click();
    await page.getByRole("checkbox", { name: /Enable location/ }).click();
    await expect(
      page.getByRole("checkbox", { name: /Enable location/ }),
    ).toBeChecked();
    await page
      .getByRole("checkbox", { name: /Nearby branch reminders/ })
      .click();
    await expect(
      page.getByRole("checkbox", { name: /Nearby branch reminders/ }),
    ).toBeChecked();
    await capture(page, "phase-6", "01-location-settings");
    await page.getByRole("button", { name: "Start monitoring" }).click();
    const sent = page.waitForRequest((request) =>
      request.url().endsWith("/notifications/nearby"),
    );
    await page.evaluate(() => {
      const inject = Reflect.get(window, "fixtureFix");
      inject(false);
      inject(true);
    });
    expect((await sent).postDataJSON()).toEqual({ branchId: "fixture-branch" });
    await expect(
      page.getByRole("complementary", { name: "Nearby branch reminder" }),
    ).toBeVisible();
    await capture(page, "phase-6", "02-foreground-reminder");
    await page
      .getByRole("link", { name: "View notification", exact: true })
      .click();
    await expect(page.getByText("Unread", { exact: false })).toBeVisible();
    await capture(page, "phase-6", "03-notification-center");
    await page
      .getByRole("button", { name: "Mark as read", exact: true })
      .click();
    await expect(
      page.getByRole("button", { name: "Mark as read", exact: true }),
    ).toHaveCount(0);
    await page.getByRole("link", { name: "Branches", exact: true }).click();
    await expect(
      page.getByRole("link", { name: "Directions to branch" }),
    ).toHaveCount(1);
    await capture(page, "phase-6", "04-branches");
    await page.evaluate(() => {
      Object.defineProperty(document, "visibilityState", {
        value: "hidden",
        configurable: true,
      });
      document.dispatchEvent(new Event("visibilitychange"));
    });
    expect(
      await page.evaluate(() => Reflect.get(window, "fixtureFix")(false)),
    ).toBe(false);
    expect(await page.evaluate(() => Object.keys(localStorage))).toEqual([
      "atareeq.language",
    ]);
  } finally {
    await context.close();
  }
});

test("admin reads server aggregates, exports CSV, and can edit versioned policy", async ({
  browser,
}) => {
  const context = await workspace(browser);
  const page = await context.newPage();
  try {
    await login(page, "connected-admin@example.test");
    await expect(
      page.getByRole("heading", { name: "Coffee-to-cookie funnel" }),
    ).toBeVisible();
    await capture(page, "phase-13", "06-admin-dashboard");
    const download = page.waitForEvent("download");
    await page.getByRole("button", { name: "Download CSV" }).click();
    expect((await download).suggestedFilename()).toBe("atareeq-analytics.csv");
    await page.getByRole("link", { name: "Management", exact: true }).click();
    await page.getByLabel("Section").selectOption("marketing-configuration");
    await expect(page.getByText("Version 1")).toBeVisible();
    await page.getByLabel("Suggestion validity in days").fill("10");
    await page.getByRole("button", { name: "Save new version" }).click();
    await expect(page.getByText("Version 2")).toBeVisible();
    await capture(page, "phase-13", "07-admin-policy");
  } finally {
    await context.close();
  }
});

test("Arabic and English landing layouts fit eight viewport widths and pass targeted axe checks", async ({
  browser,
}, info) => {
  for (const language of ["ar", "en"]) {
    const context = await workspace(browser, language);
    const page = await context.newPage();
    try {
      await page.goto("/");
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      for (const width of [320, 375, 390, 430, 768, 1024, 1440, 1920]) {
        await page.setViewportSize({ width, height: 860 });
        expect(
          await page.evaluate(() => document.documentElement.scrollWidth),
        ).toBeLessThanOrEqual(width);
        if (width === 320 || width === 1440) {
          const results = await new AxeBuilder({ page })
            .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
            .analyze();
          expect(results.violations).toEqual([]);
          const suffix =
            info.project.name === "connected-chromium"
              ? ""
              : "-" + info.project.name.replace("connected-", "");
          await capture(
            page,
            "phase-14",
            `landing-${language}-${width}${suffix}`,
          );
        }
      }
    } finally {
      await context.close();
    }
  }
});

test("the fifteenth verified receipt unlocks exports and refund revokes eligibility", async ({
  browser,
  request,
}) => {
  const context = await workspace(browser);
  const page = await context.newPage();
  const email = "certificate-browser@example.test";
  try {
    await register(page, email, "Synthetic Journey Guest");
    const signin = async (address: string) => {
      const response = await request.post("/api/v1/auth/login", {
        data: { email: address, password: secret },
      });
      expect(response.status()).toBe(200);
      return { Authorization: "Bearer " + (await response.json()).accessToken };
    };
    const customer = await signin(email);
    const staff = await signin("connected-staff@example.test");
    const buy = async () => {
      const token = await request.post("/api/v1/customers/me/purchase-tokens", {
        headers: customer,
      });
      expect(token.status()).toBe(201);
      const purchase = await request.post("/api/v1/staff/purchases", {
        headers: { ...staff, "Idempotency-Key": randomUUID() },
        data: {
          code: (await token.json()).fallbackCode,
          branchId: "fixture-branch",
          items: [{ productId: "cappuccino", quantity: 1 }],
        },
      });
      expect(purchase.status()).toBe(201);
      return (await purchase.json()).id as string;
    };
    for (let i = 0; i < 14; i++) await buy();
    await page.getByRole("link", { name: "Certificate", exact: true }).click();
    await expect(page.getByText("Eligible purchases · 14 / 15")).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Download PDF" }),
    ).toHaveCount(0);
    const last = await buy();
    await page.reload();
    await expect(
      page.getByRole("heading", { name: "Synthetic Journey Guest" }),
    ).toBeVisible();
    await capture(page, "phase-13", "08-certificate");
    await mkdir(artifacts("final-project"), { recursive: true });
    for (const extension of ["png", "pdf"]) {
      const event = page.waitForEvent("download");
      await page
        .getByRole("button", { name: "Download " + extension.toUpperCase() })
        .click();
      await (
        await event
      ).saveAs(artifacts("final-project") + "synthetic-journey." + extension);
    }
    const refund = await request.post(
      `/api/v1/staff/purchases/${last}/refund`,
      {
        headers: staff,
        data: { reason: "customer-request" },
      },
    );
    expect(refund.status()).toBe(200);
    await page.reload();
    await expect(
      page.getByText("The certificate was revoked", { exact: false }),
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Download PDF" }),
    ).toHaveCount(0);
  } finally {
    await context.close();
  }
});
