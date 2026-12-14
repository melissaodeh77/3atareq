import { test, expect } from "@playwright/test";

test("laptop menu keeps search and category when returning from a size selection", async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, "Laptop menu");
  await page.goto("/");
  await page
    .locator(".house-top nav")
    .getByRole("link", { name: "المنيو" })
    .click();
  await page.getByRole("button", { name: "باردة" }).click();
  const search = page.getByRole("textbox", { name: "البحث بالمنيو" });
  await search.pressSequentially("iced latte", { delay: 80 });
  await expect(search).toBeFocused();
  await expect(page.locator(".roast-grid a")).toHaveCount(1);
  await page.getByRole("link", { name: /آيس لاتيه/ }).click();
  await page.getByRole("button", { name: "كبير" }).click();
  await expect(page.locator("fieldset strong")).toHaveText("₪12");
  await page.getByRole("link", { name: /رجوع للمنيو/ }).click();
  await expect(search).toHaveValue("iced latte");
  await expect(page.getByRole("button", { name: "باردة" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await search.fill("اسبريسو");
  await page.getByRole("button", { name: "عرض الكل" }).click();
  await expect(page.locator(".roast-grid a")).toHaveCount(15);
});
