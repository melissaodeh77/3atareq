import {
  createBrowserRouter,
  createRoutesFromElements,
  Outlet,
  Route,
  ScrollRestoration,
} from "react-router";
import { LoadingIndicator } from "../components/ui";
import { CertificateProvider } from "../features/certificates/CertificateProvider";
import { CustomerProvider } from "../features/customer/CustomerProvider";
import { DemoProvider } from "../features/demo/DemoProvider";
import { FeedbackProvider } from "../features/feedback/FeedbackProvider";
import { PurchaseProvider } from "../features/purchases/PurchaseProvider";
import { RecommendationProvider } from "../features/recommendations/RecommendationProvider";
import { StaffProvider } from "../features/staff/StaffProvider";
import { customerSections } from "../features/previews/customerSections";
import { EntryLayout, PublicLayout, MenuLayout, DemoLogin } from "./layouts";
import { MissingPage, PrivacyPage, RoutingError } from "./status";
import { RouteFocus } from "./RouteFocus";

function Root() {
  return (
    <CustomerProvider>
      <DemoProvider>
        <PurchaseProvider>
          <FeedbackProvider>
            <RecommendationProvider>
              <CertificateProvider>
                <StaffProvider>
                  <Outlet />
                </StaffProvider>
              </CertificateProvider>
            </RecommendationProvider>
          </FeedbackProvider>
        </PurchaseProvider>
      </DemoProvider>
      <ScrollRestoration />
      <RouteFocus />
    </CustomerProvider>
  );
}

export function createAppRoutes() {
  return createRoutesFromElements(
    <Route
      element={<Root />}
      errorElement={<RoutingError />}
      hydrateFallbackElement={<LoadingIndicator />}
    >
      <Route element={<MenuLayout />}>
        <Route
          path="menu/:id?"
          lazy={async () => ({
            Component: (await import("../features/landing/Menu")).Menu,
          })}
        />
      </Route>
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
        <Route path="login" element={<DemoLogin />} />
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
        <Route
          path="onboarding/:step"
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
              if (section === "home" || section === "account") {
                const { CustomerHome, CustomerAccount } =
                  await import("../features/customer/CustomerPages");
                return {
                  Component:
                    section === "home" ? CustomerHome : CustomerAccount,
                };
              }
              const { PurchaseHistory, CustomerJourney, CustomerCertificate } =
                await import("../features/purchases/PurchasePages");
              const sections = {
                purchases: PurchaseHistory,
                journey: CustomerJourney,
                certificate: CustomerCertificate,
              };
              return { Component: sections[section] };
            }}
          />
        ))}
        <Route
          path="purchases/:purchaseId"
          lazy={async () => ({
            Component: (await import("../features/purchases/PurchasePages"))
              .PurchaseDetails,
          })}
        />
        <Route
          path="purchase-qr"
          lazy={async () => ({
            Component: (await import("../features/staff/PurchaseQr"))
              .PurchaseQr,
          })}
        />
        <Route
          path="cookies"
          lazy={async () => ({
            Component: (await import("../features/feedback/CookieExperience"))
              .CookieExperience,
          })}
        />
        <Route
          path="purchases/:purchaseId/feedback/:productId"
          lazy={async () => ({
            Component: (await import("../features/feedback/FeedbackForm"))
              .FeedbackForm,
          })}
        />
        <Route
          path="recommendations"
          lazy={async () => ({
            Component: (
              await import("../features/recommendations/RecommendationPages")
            ).RecommendationsPage,
          })}
        />
        <Route
          path="recommendations/:recommendationId"
          lazy={async () => ({
            Component: (
              await import("../features/recommendations/RecommendationPages")
            ).RecommendationDetails,
          })}
        />
        <Route path="*" element={<MissingPage />} />
      </Route>
      <Route
        path="staff/*"
        lazy={async () => ({
          Component: (await import("../features/staff/StaffPortal"))
            .StaffPortal,
        })}
      />
      <Route
        path="admin/*"
        lazy={async () => ({
          Component: (await import("../features/admin/AdminDashboard"))
            .AdminDashboard,
        })}
      />
      {import.meta.env.DEV && (
        <Route element={<PublicLayout />}>
          <Route
            path="dev/location-simulator"
            lazy={async () => ({
              Component: (
                await import("../features/location/LocationSimulator")
              ).LocationSimulator,
            })}
          />
          <Route
            path="dev/demo-control"
            lazy={async () => ({
              Component: (await import("../features/demo/DemoControl"))
                .DemoControl,
            })}
          />
          <Route
            path="dev/feedback-inspector"
            lazy={async () => ({
              Component: (
                await import("../features/feedback/FeedbackInspector")
              ).FeedbackInspector,
            })}
          />
          <Route
            path="dev/recommendation-inspector"
            lazy={async () => ({
              Component: (
                await import("../features/recommendations/RecommendationInspector")
              ).RecommendationInspector,
            })}
          />
          <Route
            path="dev/purchase-simulator"
            lazy={async () => ({
              Component: (
                await import("../features/purchases/PurchaseSimulator")
              ).PurchaseSimulator,
            })}
          />
        </Route>
      )}
    </Route>,
  );
}

export const router = createBrowserRouter(createAppRoutes());
