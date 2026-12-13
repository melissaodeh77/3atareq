import { test, expect } from "@playwright/test";

test("public home and menu offer optional sign-in on laptops", async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, "Desktop navigation");
  await page.goto("/");
  const header = page.locator(".cafe-bar");
  await expect(page.locator(".house-hero")).toBeVisible();
  await expect(page.getByRole("textbox")).toHaveCount(0);
  await expect(
    header.getByRole("link", { name: "تسجيل الدخول" }),
  ).toHaveAttribute("href", "/login");
  await header.getByRole("link", { name: "المنيو" }).click();
  await header.getByRole("link", { name: "تسجيل الدخول" }).click();
  await expect(page).toHaveURL("/login");
  await page.getByRole("link", { name: "ابدأ أو كمّل ملفك" }).click();
  await expect(page).toHaveURL("/onboarding");
  await header.locator('a[href="/#branches"]').click();
  await expect(page.locator("#branches")).toBeFocused();
});
