import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createMemoryRouter, RouterProvider } from "react-router";
import { describe, expect, it } from "vitest";
import { createAppRoutes } from "../src/app/router";
import { languageKey } from "../src/i18n/context";
import { LanguageProvider } from "../src/i18n/LanguageProvider";

function renderRoute(path: string) {
  const router = createMemoryRouter(createAppRoutes(), {
    initialEntries: [path],
  });
  const view = render(
    <LanguageProvider>
      <RouterProvider router={router} />
    </LanguageProvider>,
  );
  return { ...view, router };
}

describe("Phase 1 routes", () => {
  it("renders the Arabic landing, branded photo, and certificate preview", async () => {
    renderRoute("/");
    expect(
      await screen.findByRole("heading", {
        level: 1,
        name: /كل مشوار.*إله حكاية/,
      }),
    ).toBeVisible();
    expect(document.documentElement).toHaveAttribute("lang", "ar");
    expect(document.documentElement).toHaveAttribute("dir", "rtl");
    expect(
      screen.getByRole("img", { name: /فنجان كابتشينو تركوازي/ }),
    ).toBeVisible();
    expect(screen.getByText("معاينة للشهادة")).toBeVisible();
  });

  it("switches language and restores it when the provider remounts", async () => {
    const view = renderRoute("/welcome");
    await screen.findByRole("heading", { name: "عَ الطريق معك" });
    await userEvent.click(
      screen.getByRole("button", { name: "Switch to English" }),
    );
    expect(
      screen.getByRole("heading", { name: "A Tareeq With You" }),
    ).toBeVisible();
    expect(document.documentElement).toHaveAttribute("dir", "ltr");
    expect(window.localStorage.getItem(languageKey)).toBe("en");
    view.unmount();
    renderRoute("/onboarding");
    expect(
      await screen.findByRole("heading", { name: "Your story starts here." }),
    ).toBeVisible();
    expect(document.documentElement).toHaveAttribute("lang", "en");
  });

  it("preserves safe QR context on the way to onboarding", async () => {
    const { router } = renderRoute(
      "/welcome?source=cup-qr&purchase=license-to-ignore",
    );
    expect(await screen.findByText("أهلاً فيك من كوبك")).toBeVisible();
    await userEvent.click(screen.getByRole("link", { name: "ابدأ رحلتك" }));
    expect(
      await screen.findByRole("heading", { name: "من هون بتبلّش حكايتك." }),
    ).toBeVisible();
    expect(router.state.location.search).toBe("?source=cup-qr");
    expect(screen.getByText("قريباً في المرحلة الثانية")).toBeVisible();
    expect(screen.queryByRole("textbox")).toBeNull();
  });

  it.each([
    ["/app", "أهلاً فيك بمساحة رحلتك."],
    ["/staff", "بوابة فريق عَ الطريق"],
    ["/admin", "إدارة تجربة عَ الطريق"],
    ["/unknown", "هالمشوار أخد لفة."],
  ])("renders the right public preview for %s", async (path, name) => {
    renderRoute(path);
    expect(
      await screen.findByRole("heading", { name, level: 1 }),
    ).toBeVisible();
  });
});
