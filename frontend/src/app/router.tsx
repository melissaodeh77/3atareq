import {
  createBrowserRouter,
  createRoutesFromElements,
  Outlet,
  Route,
  ScrollRestoration,
} from "react-router";
import { LoadingIndicator } from "../components/ui";
import { customerSections } from "../features/previews/customerSections";
import { EntryLayout, PublicLayout } from "./layouts";
import { MissingPage, PrivacyPage, RoutingError } from "./status";
import { RouteFocus } from "./RouteFocus";

function Root() {
  return (
    <>
      <Outlet />
      <ScrollRestoration />
      <RouteFocus />
    </>
  );
}

export function createAppRoutes() {
  return createRoutesFromElements(
    <Route
      element={<Root />}
      errorElement={<RoutingError />}
      hydrateFallbackElement={<LoadingIndicator />}
    >
      <Route element={<PublicLayout />}>
        <Route
          index
          lazy={async () => ({
            Component: (await import("../features/landing/LandingPage"))
              .LandingPage,
          })}
        />
        <Route path="privacy" element={<PrivacyPage />} />
        <Route path="*" element={<MissingPage />} />
      </Route>
      <Route element={<EntryLayout />}>
        <Route
          path="welcome"
          lazy={async () => ({
            Component: (await import("../features/entry/WelcomePage"))
              .WelcomePage,
          })}
        />
        <Route
          path="onboarding"
          lazy={async () => ({
            Component: (await import("../features/entry/OnboardingPage"))
              .OnboardingPage,
          })}
        />
      </Route>
      <Route
        path="app"
        lazy={async () => ({
          Component: (await import("../features/previews/CustomerPreview"))
            .CustomerLayout,
        })}
      >
        {customerSections.map((section) => (
          <Route
            key={section}
            index={section === "home"}
            path={section === "home" ? undefined : section}
            lazy={async () => {
              const { CustomerSection } =
                await import("../features/previews/CustomerPreview");
              return { Component: () => <CustomerSection section={section} /> };
            }}
          />
        ))}
        <Route path="*" element={<MissingPage />} />
      </Route>
      <Route
        path="staff"
        lazy={async () => ({
          Component: (await import("../features/previews/WorkplacePreviews"))
            .StaffPreview,
        })}
      />
      <Route
        path="admin"
        lazy={async () => ({
          Component: (await import("../features/previews/WorkplacePreviews"))
            .AdminPreview,
        })}
      />
    </Route>,
  );
}

export const router = createBrowserRouter(createAppRoutes());
