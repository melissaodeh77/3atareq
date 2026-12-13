import { test, expect } from "@playwright/test";

test("cup source survives sign-in switch and visual onboarding saves the selected products", async ({
  page,
}) => {
  await page.goto("/welcome?source=cup-qr");
  await page.getByRole("button", { name: "Switch to English" }).click();
  await page.getByRole("link", { name: "Start your journey" }).click();
  await page.getByRole("link", { name: "I have an account" }).click();
  await expect(page).toHaveURL(/login\?source=cup-qr/);
  await page.getByRole("link", { name: "Create a customer account" }).click();
  await page.getByLabel("Email").fill("laptop-entry@example.test");
  await page
    .getByLabel("Password", { exact: true })
    .fill("L4ptop-coffee-example");
  await page.getByRole("button", { name: "Show password" }).click();
  await expect(page.getByLabel("Password", { exact: true })).toHaveAttribute(
    "type",
    "text",
  );
  await page.getByRole("button", { name: "Hide password" }).click();
  await page.getByRole("button", { name: "Create account" }).click();
  const next = page.getByRole("button", { name: "Continue" });
  await page.getByLabel("Nickname").fill("Coffee Guest");
  await next.click();
  await page.getByRole("button", { name: "Cappuccino" }).click();
  await expect(page.getByLabel("Favorite drink")).toHaveValue("cappuccino");
  await next.click();
  await page.getByLabel("How often have you tried").selectOption("once");
  await next.click();
  await page.getByRole("button", { name: "Chocolate chunk" }).click();
  await next.click();
  await expect(
    page.getByLabel("Allow promotional notifications"),
  ).not.toBeChecked();
  const saved = page.waitForResponse(
    (res) =>
      res.url().endsWith("/customers/me/onboarding") &&
      res.request().method() === "PATCH",
  );
  await page.getByRole("button", { name: "Save and start" }).click();
  const result = await saved;
  expect(result.ok()).toBeTruthy();
  expect(result.request().postDataJSON()).toMatchObject({
    entrySource: "cup-qr",
    favoriteDrink: "cappuccino",
    favoriteCookie: "chocolate-chunk",
    promotions: false,
  });
  await expect(
    page.getByRole("heading", { name: "Welcome, Coffee Guest" }),
  ).toBeVisible();
});
