import {
  Award,
  Coffee,
  Compass,
  ReceiptText,
  Route,
  UserRound,
} from "lucide-react";
import { NavLink, Outlet } from "react-router";
import { PageMetadata } from "../../app/PageMetadata";
import { SkipLink } from "../../app/layouts";
import { BrandLink } from "../../components/Brand";
import { LanguageSwitch } from "../../components/PublicChrome";
import { ActionLink, PreviewState } from "../../components/ui";
import { useLanguage } from "../../i18n/context";
import { customerSections } from "./customerSections";
import type { CustomerSectionKey } from "./customerSections";

const icons = {
  home: Coffee,
  journey: Route,
  purchases: ReceiptText,
  certificate: Award,
  account: UserRound,
};

export function CustomerLayout() {
  const { t } = useLanguage();

  return (
    <div className="customer-shell">
      <SkipLink />
      <header className="frame customer-header">
        <BrandLink />
        <p>{t.preview.customerName}</p>
        <LanguageSwitch />
      </header>
      <div className="frame customer-grid">
        <nav className="customer-nav" aria-label={t.preview.customerNav}>
          {customerSections.map((section, index) => {
            const home = section === "home";
            const Icon = icons[section];
            return (
              <NavLink
                end={home}
                key={section}
                to={home ? "/app" : `/app/${section}`}
              >
                <Icon size={20} aria-hidden="true" />
                <span>{t.preview.customerSections[index]}</span>
              </NavLink>
            );
          })}
        </nav>
        <main id="main-content" tabIndex={-1}>
          <Outlet />
        </main>
      </div>
    </div>
  );
}

export function CustomerSection({ section }: { section: CustomerSectionKey }) {
  const { t } = useLanguage();
  const index = customerSections.indexOf(section);
  const title = t.preview.customerTitles[index] ?? t.preview.customerName;
  const body = t.preview.customerBodies[index] ?? "";

  return (
    <section className="customer-panel">
      <PageMetadata
        title={t.preview.customerSections[index]}
        description={body}
        index={false}
      />
      <p className="eyebrow">{t.preview.customerLabel}</p>
      <PreviewState icon={icons[section]} title={title} body={body} />
      <ActionLink to="/#journey" variant="outline">
        {t.discover}
      </ActionLink>
      <Compass
        className="customer-decoration"
        aria-hidden="true"
        strokeWidth={0.3}
      />
    </section>
  );
}
