import { useLaptopHome } from "../features/landing/useLaptopHome";
import { Outlet } from "react-router";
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

export function EntryLayout() {
  return (
    <div className="entry-layout">
      <SkipLink />
      <header className="frame entry-header">
        <BrandLink />
        <LanguageSwitch />
      </header>
      <main id="main-content" tabIndex={-1}>
        <Outlet />
      </main>
    </div>
  );
}
