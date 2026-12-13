import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createMemoryRouter, RouterProvider } from "react-router";
import { describe, expect, it } from "vitest";
import { createAppRoutes } from "../src/app/router";
import { customerStorageKey } from "../src/features/customer/customerRepository";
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
    expect(screen.getByText("تجربة محلية")).toBeVisible();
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

describe("Phase 2 onboarding routes", () => {
  it("restores a saved choice after the application remounts", async () => {
    window.localStorage.setItem(languageKey, "en");
    const user = userEvent.setup();
    const view = renderRoute("/onboarding?source=cup-qr");
    await user.click(
      await screen.findByRole("button", { name: "Start your journey" }),
    );
    await user.type(
      await screen.findByRole("textbox", { name: /nickname/i }),
      "Moon",
    );
    await user.click(screen.getByRole("button", { name: "Continue" }));
    await user.click(await screen.findByRole("radio", { name: "Iced latte" }));
    view.unmount();
    renderRoute("/onboarding");
    await user.click(
      await screen.findByRole("button", { name: /pick up where/i }),
    );
    expect(
      await screen.findByRole("radio", { name: "Iced latte" }),
    ).toBeChecked();
    expect(
      JSON.parse(window.localStorage.getItem(customerStorageKey) ?? "{}"),
    ).toMatchObject({
      kind: "draft",
      nickname: "Moon",
      entrySource: "cup-qr",
    });
  });

  it("sends incomplete deep links back to the entry screen", async () => {
    window.localStorage.setItem(languageKey, "en");
    const { router } = renderRoute(
      "/onboarding/complete?source=cup-qr&purchase=unknown",
    );
    expect(
      await screen.findByRole("heading", { name: "Your story starts here." }),
    ).toBeVisible();
    expect(router.state.location.pathname + router.state.location.search).toBe(
      "/onboarding?source=cup-qr",
    );
    expect(window.localStorage.getItem(customerStorageKey)).toBeNull();
  });
});
