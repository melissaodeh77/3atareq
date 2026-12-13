import {
  Award,
  BarChart3,
  Bell,
  ChevronRight,
  Coffee,
  Cookie,
  FileDown,
  Home,
  MapPin,
  Menu,
  ReceiptText,
  Settings,
  Sparkles,
  Users,
} from "lucide-react";
import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { Link, NavLink, useLocation, useSearchParams } from "react-router";
import { PageMetadata } from "../../app/PageMetadata";
import { SkipLink } from "../../app/layouts";
import { BrandLink } from "../../components/Brand";
import { LanguageSwitch } from "../../components/PublicChrome";
import { useCertificateStore } from "../certificates/context";
import { reportFilters } from "../analytics/filters";
import { selectDashboard } from "../analytics/selectors";
import { useDirectory } from "../demo/context";
import { useWorkLocale } from "../demo/workUi";
import { useFeedbackRepository } from "../feedback/context";
import { usePurchaseStore } from "../purchases/purchaseContext";
import { useRecommendationRepository } from "../recommendations/context";
import { AdminFilters, MetricGrid } from "./AdminData";
import { AdminCatalog, MarketingSettings } from "./AdminManagement";
import { AdminReports } from "./AdminReports";
import {
  BranchAnalytics,
  CertificateAnalytics,
  Customers,
  Executive,
  FeedbackAnalytics,
  Funnel,
  ProductAnalytics,
  PurchaseAnalytics,
  RecommendationAnalytics,
} from "./AdminSections";

export function AdminDashboard() {
  const { t, tr, number, language } = useWorkLocale();
  const { pathname, search } = useLocation();
  const [params] = useSearchParams();
  const [menu, setMenu] = useState(false);
  const [now, setNow] = useState(() => new Date().toISOString());
  const { snapshot: directory } = useDirectory();
  const { snapshot: purchases } = usePurchaseStore();
  const { snapshot: certificates } = useCertificateStore();
  const recommendation = useRecommendationRepository();
  const feedback = useFeedbackRepository();
  const histories = useSyncExternalStore(
    recommendation.subscribe,
    recommendation.getSnapshot,
  );
  const reviews = useSyncExternalStore(
    feedback.subscribe,
    feedback.getSnapshot,
  );
  const filters = useMemo(() => reportFilters(params, now), [params, now]);
  const data = useMemo(
    () =>
      selectDashboard(
        {
          profiles: Object.values(directory.value),
          purchases: purchases.records,
          histories: histories.customers,
          feedback: reviews.customers,
          certificates: certificates.value,
        },
        filters,
        now,
      ),
    [
      directory.value,
      purchases.records,
      histories.customers,
      reviews.customers,
      certificates.value,
      filters,
      now,
    ],
  );
  useEffect(() => {
    const interval = window.setInterval(
      () => setNow(new Date().toISOString()),
      60_000,
    );
    return () => window.clearInterval(interval);
  }, []);
  const [page = "", customerId] = pathname
    .replace(/^\/admin\/?/, "")
    .split("/");
  const links = [
    ["", tr("نظرة عامة", "Overview"), Home],
    ["customers", tr("العملاء", "Customers"), Users],
    ["funnel", tr("مسار الكوكيز", "Cookie funnel"), BarChart3],
    ["purchases", tr("الطلبات", "Purchases"), ReceiptText],
    ["products", tr("المنتجات", "Products"), Coffee],
    ["branches", tr("الفروع", "Branches"), MapPin],
    ["recommendations", tr("الاقتراحات", "Recommendations"), Sparkles],
    ["feedback", tr("التقييمات", "Feedback"), Cookie],
    ["certificates", tr("الشهادات", "Certificates"), Award],
    ["notifications", tr("الإشعارات", "Notifications"), Bell],
    ["reports", tr("التقارير", "Reports"), FileDown],
    ["settings", tr("الإعدادات", "Settings"), Settings],
  ] as const;
  const activePage = links.find(([key]) => key === page);
  const title = page
    ? (activePage?.[1] ?? tr("الصفحة غير متاحة", "Page unavailable"))
    : t.preview.adminTitle;
  return (
    <div className="admin-shell live-admin">
      <PageMetadata title={title} index={false} />
      <SkipLink />
      <aside className="admin-sidebar admin-navigation">
        <BrandLink />
        <p>{t.preview.adminArea}</p>
        <button
          className="admin-menu-button button button--outline"
          type="button"
          aria-expanded={menu}
          aria-controls="admin-navigation-items"
          onClick={() => setMenu(!menu)}
        >
          <Menu size={19} aria-hidden="true" />
          {tr("إظهار القائمة", "Dashboard menu")}
        </button>
        <nav
          id="admin-navigation-items"
          aria-label={t.preview.adminArea}
          data-open={menu}
        >
          {links.map(([key, label, Icon]) => (
            <NavLink
              key={key}
              to={"/admin" + (key ? "/" + key : "") + search}
              end={!key}
              onClick={() => setMenu(false)}
            >
              <Icon size={17} aria-hidden="true" />
              {label}
            </NavLink>
          ))}
        </nav>
      </aside>
      <div className="admin-content">
        <header className="admin-header">
          <p>{tr("لوحة تجريبية محلية", "Local demo workspace")}</p>
          <LanguageSwitch />
        </header>
        <main id="main-content" className="admin-main work-main" tabIndex={-1}>
          <header className="work-page-heading">
            <div>
              {page && (
                <nav
                  className="admin-breadcrumbs"
                  aria-label={tr("المسار", "Breadcrumb")}
                >
                  <Link to={"/admin" + search}>
                    {tr("نظرة عامة", "Overview")}
                  </Link>
                  <ChevronRight size={15} aria-hidden="true" />{" "}
                  <span lang={language}>{title}</span>
                </nav>
              )}
              <h1>{title}</h1>
            </div>
          </header>
          {(directory.invalid ||
            purchases.invalid ||
            histories.invalid ||
            reviews.invalid ||
            certificates.invalid ||
            directory.storage !== "ready" ||
            purchases.storage !== "ready" ||
            histories.storage !== "ready" ||
            reviews.storage !== "ready" ||
            certificates.storage !== "ready") && (
            <p role="status" className="demo-notice">
              {tr(
                "بعض السجلات المحلية غير متاحة أو محفوظة لهالجلسة.",
                "Some local records are unavailable or session-only.",
              )}
            </p>
          )}
          {activePage && !["settings", "notifications"].includes(page) && (
            <AdminFilters data={data} />
          )}
          {page === "" && <Executive data={data} />}
          {page === "customers" && (
            <Customers data={data} customerId={customerId} />
          )}
          {page === "funnel" && (
            <>
              <MetricGrid
                items={[
                  [
                    tr("أول طلب كوكيز", "First recorded cookie purchasers"),
                    number(data.firstCookies),
                  ],
                  [
                    tr("عملاء كرّروا الكوكيز", "Repeat cookie customers"),
                    number(data.repeatCookieCustomers),
                  ],
                  [
                    tr("أيام حتى الطلب التالي", "Average days to next cookie"),
                    data.averageDaysToRepeat === null
                      ? "—"
                      : number(data.averageDaysToRepeat),
                  ],
                  [
                    tr("طلبات فيها كوكيز", "Cookie-containing transactions"),
                    number(data.cookies),
                  ],
                  [
                    tr("أنواع كوكيز مجرّبة", "Distinct cookies tried"),
                    number(
                      data.products.filter(
                        ({ category }) => category === "cookie",
                      ).length,
                    ),
                  ],
                  [
                    tr("قطع كوكيز", "Cookie units"),
                    number(
                      data.products
                        .filter(({ category }) => category === "cookie")
                        .reduce((sum, row) => sum + row.quantity, 0),
                    ),
                  ],
                ]}
              />
              <Funnel data={data} />
              <ProductAnalytics data={data} />
            </>
          )}
          {page === "purchases" && <PurchaseAnalytics data={data} />}
          {page === "products" && (
            <>
              <AdminCatalog key="products" kind="products" />
              <ProductAnalytics data={data} />
            </>
          )}
          {page === "branches" && (
            <>
              <AdminCatalog key="branches" kind="branches" />
              <BranchAnalytics data={data} />
            </>
          )}
          {page === "recommendations" && (
            <RecommendationAnalytics data={data} />
          )}
          {page === "feedback" && <FeedbackAnalytics data={data} />}
          {page === "certificates" && <CertificateAnalytics data={data} />}
          {page === "notifications" && (
            <section className="demo-surface">
              <h2>
                {tr(
                  "بيانات الإشعارات غير متاحة",
                  "Notification data unavailable",
                )}
              </h2>
              <p>
                {tr(
                  "تحليلات الإشعارات تعتمد على سجلات المرحلة ٦ عند توفرها.",
                  "Notification analytics depend on Phase 6 records when they become available.",
                )}
              </p>
            </section>
          )}
          {page === "reports" && <AdminReports data={data} />}
          {page === "settings" && <MarketingSettings />}
        </main>
      </div>
    </div>
  );
}
