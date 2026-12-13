import { MemberDesk, MemberHero } from "../features/customer/Member";
import { useLanguage } from "../i18n/context";
import type { Receipt } from "./purchases";
import type { ApiPage } from "../services/backendApi";
import { CafeNav } from "../components/CafeNav";
import { CoffeeHouse } from "../features/landing/CoffeeHouse";
import { useLaptopHome, useLaptop } from "../features/landing/useLaptopHome";
import { useEffect } from "react";
import { QueryClientProvider, useMutation } from "@tanstack/react-query";
import {
  createBrowserRouter,
  Link,
  Navigate,
  Outlet,
  useLocation,
} from "react-router";
import { RouterProvider } from "react-router/dom";
import { BrandLink } from "../components/Brand";
import { LanguageSwitch } from "../components/PublicChrome";
import { RouteFocus } from "../app/RouteFocus";
import { AuthPage, Onboarding, ProfilePage, destinations } from "./account";
import { AdminDashboard, AdminManagement } from "./admin";
import { Failure, Panel, useRemote, useText, type Profile } from "./common";
import { CookieExperience } from "./feedback";
import { CertificatesPage, JourneyPage } from "./journey";
import {
  BranchDirectory,
  LocationProvider,
  LocationSettings,
  NotificationBell,
  Notifications,
} from "./location";
import { PurchaseDetail, PurchaseHistory, PurchaseQrPage } from "./purchases";
import {
  OffersPage,
  Recommendations,
  SuggestionDetails,
} from "./recommendations";
import { queryClient, restoreSession, signOut, useSession } from "./session";
import { StaffDesk } from "./staff";
import "./live.css";

function Frame() {
  const t = useText();
  const { user, state } = useSession();
  const logout = useMutation({ mutationFn: signOut });
  const recovery = useMutation({ mutationFn: restoreSession });
  useEffect(() => {
    void restoreSession().catch(() => {});
  }, []);
  const notice = (
    <>
      <Failure error={logout.error ?? recovery.error} />
      {state === "unavailable" && (
        <div className="live-banner" role="alert">
          <p>
            {t(
              "الاتصال بالخادم غير متاح حالياً.",
              "A connection to the server is unavailable.",
            )}
          </p>
          <button
            disabled={recovery.isPending}
            onClick={() => recovery.mutate()}
          >
            {t("حاول مرة ثانية", "Retry")}
          </button>
        </div>
      )}
    </>
  );
  const { pathname: path, search } = useLocation();
  const laptop = useLaptopHome();
  const wide = useLaptop();
  const exitButton = user ? (
    <button disabled={logout.isPending} onClick={() => logout.mutate()}>
      {t("خروج", "Sign out")}
    </button>
  ) : null;
  const navbar = (
    <CafeNav
      account={user ? destinations[user.role] : undefined}
      logout={exitButton}
    />
  );
  const suggestions = useRemote<{
    active: { drink: string | null; cookie: string } | null;
  }>("/customers/me/recommendations", laptop && user?.role === "customer");
  const progress = useRemote<{ value: number; target: number }>(
    "/customers/me/certificate-progress",
    laptop && user?.role === "customer",
  );
  if (/^\/menu(?:\/|$)/.test(path))
    return (
      <>
        <RouteFocus />
        {wide && navbar}
        <Outlet />
      </>
    );
  if (laptop)
    return (
      <>
        <RouteFocus />
        <CoffeeHouse
          connected
          account={user ? destinations[user.role] : undefined}
          customer={user?.role === "customer"}
          suggestion={suggestions.data?.active}
          notice={notice}
          progress={progress.data}
          logout={exitButton}
        />
      </>
    );
  return (
    <div className="live-frame" data-entry={path}>
      <a className="live-skip" href="#main-content">
        {t("انتقل إلى المحتوى", "Skip to content")}
      </a>
      {wide && !/^\/(staff|admin)(\/|$)/.test(path) ? (
        navbar
      ) : (
        <header className="live-header">
          <BrandLink />
          <div className="live-actions">
            <LanguageSwitch />
            {user ? (
              <button
                disabled={logout.isPending}
                onClick={() => logout.mutate()}
              >
                {t("خروج", "Sign out")}
              </button>
            ) : (
              <Link
                to={
                  path === "/welcome" ||
                  new URLSearchParams(search).get("source") === "cup-qr"
                    ? "/login?source=cup-qr"
                    : "/login"
                }
              >
                {t("دخول", "Sign in")}
              </Link>
            )}
          </div>
        </header>
      )}
      <main id="main-content" className="live-main" tabIndex={-1}>
        <RouteFocus />
        {notice}
        <Outlet />
      </main>
      <footer className="live-footer">
        <Link to="/privacy">{t("الخصوصية", "Privacy")}</Link>
      </footer>
    </div>
  );
}

function RequireAccount({
  accountType,
}: {
  accountType: keyof typeof destinations;
}) {
  const t = useText();
  const { user, state } = useSession();
  if (state === "loading")
    return (
      <p role="status">
        {t("جاري التحقق من الجلسة…", "Checking your session…")}
      </p>
    );
  if (state === "unavailable") return null;
  if (!user) return <Navigate to="/login" replace />;
  if (user.role !== accountType)
    return (
      <Panel title={t("الدخول مقيّد", "Access restricted")}>
        <Link to={destinations[user.role]}>
          {t("انتقل إلى مساحتك", "Go to your workspace")}
        </Link>
      </Panel>
    );
  return <Outlet key={user.id} />;
}

function Customer() {
  const t = useText();
  const profile = useRemote<Profile>("/customers/me");
  if (!profile.data)
    return profile.error ? (
      <Panel title={t("الحساب", "Account")}>
        <Failure error={profile.error} />
        <button onClick={() => void profile.refetch()}>
          {t("إعادة المحاولة", "Retry")}
        </button>
      </Panel>
    ) : (
      <p role="status">{t("جاري تحميل الحساب…", "Loading account…")}</p>
    );
  if (!profile.data.completedAt) return <Onboarding profile={profile.data} />;
  return (
    <LocationProvider>
      <MemberDesk
        nickname={profile.data.nickname}
        bell={<NotificationBell />}
        compactNav={
          <nav
            className="live-nav"
            aria-label={t("حساب العميل", "Customer account")}
          >
            <Link to="/app">{t("الرئيسية", "Home")}</Link>
            <Link to="/app/purchase-qr">
              {t("رمز الشراء", "Purchase code")}
            </Link>
            <Link to="/app/purchases">{t("المشتريات", "Purchases")}</Link>
            <Link to="/app/journey">{t("رحلتي", "Journey")}</Link>
            <Link to="/app/recommendations">
              {t("الاقتراحات", "Suggestions")}
            </Link>
            <Link to="/app/cookie-experience">
              {t("تجربة الكوكي", "Cookie experience")}
            </Link>
            <Link to="/app/certificates">{t("الشهادة", "Certificate")}</Link>
            <Link to="/app/branches">{t("الفروع", "Branches")}</Link>
            <NotificationBell />
            <Link to="/app/profile">{t("ملفي", "Profile")}</Link>
          </nav>
        }
      >
        <Outlet />
      </MemberDesk>
    </LocationProvider>
  );
}

function Home() {
  const t = useText();
  const profile = useRemote<Profile>("/customers/me");
  const wide = useLaptop();
  const { language } = useLanguage();
  const progress = useRemote<{ count: number; target: number; value: number }>(
    "/customers/me/certificate-progress",
    wide,
  );
  const recent = useRemote<ApiPage<Receipt>>(
    "/customers/me/purchases?page=1&limit=15",
    wide,
    15000,
  );
  const item = recent.data?.items.find((row) => row.status === "completed")
    ?.items[0];
  if (wide)
    return (
      <>
        <MemberHero
          title={
            profile.data?.nickname
              ? t("أهلاً، ", "Welcome, ") + profile.data.nickname
              : t("أهلاً في عَ الطريق معك", "Welcome to Atareeq")
          }
          favorite={profile.data?.declared.favoriteDrink}
          count={progress.data?.count}
          target={progress.data?.target}
          value={progress.data?.value}
          latest={item && { id: item.productId, name: item.name[language] }}
        />
        <Failure error={progress.error ?? recent.error} />
        <Recommendations home />
      </>
    );
  return (
    <>
      <Panel
        title={
          profile.data?.nickname
            ? t("أهلاً، ", "Welcome, ") + profile.data.nickname
            : t("أهلاً في عَ الطريق معك", "Welcome to Atareeq")
        }
      >
        <div className="live-actions">
          <Link to="/app/purchase-qr">
            {t("إظهار رمز شراء", "Show a purchase code")}
          </Link>
          <Link to="/app/journey">{t("تابع رحلتك", "See your journey")}</Link>
          <Link to="/app/settings/location">
            {t("إعدادات الموقع", "Location settings")}
          </Link>
        </div>
      </Panel>
      <Recommendations home />
    </>
  );
}

function Workplace({ admin }: { admin?: boolean }) {
  const t = useText();
  return (
    <>
      <nav className="live-nav" aria-label={t("مساحة العمل", "Workspace")}>
        {admin ? (
          <>
            <Link to="/admin">{t("لوحة المؤشرات", "Dashboard")}</Link>
            <Link to="/admin/manage">{t("الإدارة", "Management")}</Link>
          </>
        ) : (
          <>
            <Link to="/staff">{t("تسجيل شراء", "Record purchase")}</Link>
            <Link to="/staff/purchases">
              {t("سجل المشتريات", "Purchase history")}
            </Link>
          </>
        )}
      </nav>
      <Outlet />
    </>
  );
}

function Landing() {
  const t = useText();
  const { user } = useSession();
  const { pathname } = useLocation();
  const wide = useLaptop();
  if (wide && pathname === "/welcome")
    return (
      <Panel title={t("عَ الطريق معك", "Atareeq with you")}>
        <div className="entry-qr">
          <p>{t("أول رشفة، وأول خطوة.", "First sip, first step.")}</p>
          <p>
            {t(
              "اختار قهوتك المفضّلة، وورجي الموظف رمز الشراء من حسابك عشان تنحسب زيارتك.",
              "Choose your favorite drink and show your purchase code to the team to record your visit.",
            )}
          </p>
          <div className="live-actions">
            {user ? (
              <Link to={destinations[user.role]}>
                {t("اذهب إلى حسابي", "Go to my account")}
              </Link>
            ) : (
              <>
                <Link to="/register?source=cup-qr">
                  {t("ابدأ رحلتك", "Start your journey")}
                </Link>
                <Link to="/login?source=cup-qr">
                  {t("عندي حساب", "Sign in")}
                </Link>
              </>
            )}
          </div>
          <Link to="/menu">{t("استكشف المنيو", "Explore menu")}</Link>
        </div>
      </Panel>
    );
  return (
    <Panel title={t("عَ الطريق معك", "Atareeq with you")}>
      <p>
        {t(
          "سجّل مشترياتك، وتابع رحلتك من أول قهوة.",
          "Record your purchases and follow your journey from the first coffee.",
        )}
      </p>
      <div className="live-actions">
        {user ? (
          <Link to={destinations[user.role]}>
            {t("اذهب إلى حسابي", "Go to my account")}
          </Link>
        ) : (
          <>
            <Link
              to={
                pathname === "/welcome"
                  ? "/register?source=cup-qr"
                  : "/register"
              }
            >
              {t("إنشاء حساب", "Create account")}
            </Link>
            <Link to="/login">
              {t("دخول العملاء والموظفين", "Customer and staff sign in")}
            </Link>
          </>
        )}
      </div>
    </Panel>
  );
}

function Privacy() {
  const t = useText();
  return (
    <Panel title={t("الخصوصية", "Privacy")}>
      <p>
        {t(
          "نستخدم بيانات حسابك لتسجيل مشترياتك وإظهار تقدّمك. التوصيات والإشعارات اختيارية، وتقدر تغيّر موافقتك من الإعدادات.",
          "We use your account data to record purchases and show your progress. Recommendations and reminders are optional, and you can change consent in settings.",
        )}
      </p>
      <p>
        {t(
          "إحداثياتك تبقى في المتصفح أثناء الاستخدام. عند تفعيل تذكيرات الفروع، قد يحفظ النظام رقم الفرع ووقت التذكير لمدة تصل إلى ٣٠ يوماً. تقدر تحذف سجلّ الإشعارات.",
          "Your coordinates stay in your browser during use. When nearby reminders are enabled, the system may keep the branch ID and reminder time for up to 30 days. You can delete notification history.",
        )}
      </p>
    </Panel>
  );
}

function Missing() {
  const t = useText();
  return (
    <Panel title={t("الصفحة غير متاحة", "Page unavailable")}>
      <Link to="/">{t("الرئيسية", "Home")}</Link>
    </Panel>
  );
}

const router = createBrowserRouter([
  {
    element: <Frame />,
    children: [
      { index: true, element: <Landing /> },
      {
        path: "menu/:id?",
        lazy: async () => ({
          Component: (await import("../features/landing/Menu")).Menu,
        }),
      },
      { path: "welcome", element: <Landing /> },
      { path: "privacy", element: <Privacy /> },
      { path: "login", element: <AuthPage /> },
      { path: "register", element: <AuthPage register /> },
      {
        element: <RequireAccount accountType="customer" />,
        children: [
          {
            path: "app",
            element: <Customer />,
            children: [
              { index: true, element: <Home /> },
              { path: "profile", element: <ProfilePage /> },
              {
                path: "settings",
                element: <Navigate to="/app/settings/location" replace />,
              },
              { path: "settings/location", element: <LocationSettings /> },
              { path: "branches", element: <BranchDirectory /> },
              { path: "notifications", element: <Notifications /> },
              { path: "purchase-qr", element: <PurchaseQrPage /> },
              { path: "purchases", element: <PurchaseHistory /> },
              { path: "purchases/:id", element: <PurchaseDetail /> },
              { path: "journey", element: <JourneyPage /> },
              { path: "certificates", element: <CertificatesPage /> },
              { path: "recommendations", element: <Recommendations /> },
              { path: "recommendations/:id", element: <SuggestionDetails /> },
              { path: "offers", element: <OffersPage /> },
              { path: "cookie-experience", element: <CookieExperience /> },
            ],
          },
        ],
      },
      {
        element: <RequireAccount accountType="staff" />,
        children: [
          {
            path: "staff",
            element: <Workplace />,
            children: [
              { index: true, element: <StaffDesk /> },
              { path: "purchases", element: <PurchaseHistory staff /> },
              { path: "purchases/:id", element: <PurchaseDetail staff /> },
            ],
          },
        ],
      },
      {
        element: <RequireAccount accountType="admin" />,
        children: [
          {
            path: "admin",
            element: <Workplace admin />,
            children: [
              { index: true, element: <AdminDashboard /> },
              { path: "manage", element: <AdminManagement /> },
            ],
          },
        ],
      },
      { path: "*", element: <Missing /> },
    ],
  },
]);

export function ConnectedApp() {
  return (
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>
  );
}
