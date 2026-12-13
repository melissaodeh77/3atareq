import { CafeNav } from "../components/CafeNav";
import { usePurchases } from "../features/purchases/purchaseContext";
import { useLaptopHome, useLaptop } from "../features/landing/useLaptopHome";
import { Outlet, Link, useLocation } from "react-router";
import { BrandLink } from "../components/Brand";
import {
  LanguageSwitch,
  PublicFooter,
  PublicHeader,
} from "../components/PublicChrome";
import { useLanguage } from "../i18n/context";

export function SkipLink() {
  const { t } = useLanguage();
  return (
    <a className="skip-link" href="#main-content">
      {t.skip}
    </a>
  );
}

export function PublicLayout() {
  if (useLaptopHome()) return <Outlet />;
  return (
    <>
      <SkipLink />
      <PublicHeader />
      <main id="main-content" tabIndex={-1}>
        <Outlet />
      </main>
      <PublicFooter />
    </>
  );
}

export function DemoBar() {
  const { profile } = usePurchases();
  return <CafeNav account={profile ? "/app" : undefined} />;
}
export function MenuLayout() {
  return (
    <>
      {useLaptop() && <DemoBar />}
      <Outlet />
    </>
  );
}
export function DemoLogin() {
  const { language } = useLanguage();
  const { profile } = usePurchases();
  const ar = language === "ar";
  const source =
    new URLSearchParams(useLocation().search).get("source") === "cup-qr"
      ? "?source=cup-qr"
      : "";
  return (
    <section className="frame entry-grid welcome">
      <div className="entry-copy">
        <p className="eyebrow">{ar ? "النسخة التجريبية" : "Demo"}</p>
        <h1>{ar ? "أهلاً فيك" : "Welcome"}</h1>
        <p className="entry-description">
          {ar
            ? "هون بتقدر تفتح ملفك المحفوظ على هالمتصفح. تسجيل الدخول بالإيميل متاح بالنسخة المتصلة."
            : "Open your profile on this browser. Email sign-in is available on the connected site."}
        </p>
        <div className="entry-actions">
          <Link
            className="button button--primary"
            to={profile ? "/app" : "/onboarding" + source}
          >
            {ar
              ? profile
                ? "افتح مساحتي"
                : "ابدأ أو كمّل ملفك"
              : profile
                ? "Open my space"
                : "Start or resume"}
          </Link>
          <Link className="button" to="/menu">
            {ar ? "تصفّح المنيو" : "Browse menu"}
          </Link>
        </div>
      </div>
      <picture className="welcome-photo">
        <img src="/images/cappuccino-pairing-960.webp" alt="" />
      </picture>
    </section>
  );
}
export function EntryLayout() {
  const wide = useLaptop();
  return (
    <div className="entry-layout">
      <SkipLink />
      {wide ? (
        <DemoBar />
      ) : (
        <header className="frame entry-header">
          <BrandLink />
          <LanguageSwitch />
        </header>
      )}
      <main id="main-content" tabIndex={-1}>
        <Outlet />
      </main>
    </div>
  );
}
