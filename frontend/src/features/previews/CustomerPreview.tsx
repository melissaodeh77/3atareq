import { Award, Coffee, ReceiptText, Route, UserRound } from "lucide-react";
import { NavLink, Outlet } from "react-router";
import { MemberDesk } from "../customer/Member";
import { useLaptop } from "../landing/useLaptopHome";
import { usePurchases } from "../purchases/purchaseContext";
import { DemoBar, SkipLink } from "../../app/layouts";
import { BrandLink } from "../../components/Brand";
import { LanguageSwitch } from "../../components/PublicChrome";
import { useLanguage } from "../../i18n/context";
import { customerSections } from "./customerSections";

const icons = {
  home: Coffee,
  journey: Route,
  purchases: ReceiptText,
  certificate: Award,
  account: UserRound,
};

export function CustomerLayout() {
  const { t } = useLanguage();

  const { profile } = usePurchases();
  const wide = useLaptop();
  return (
    <div className="customer-shell">
      <SkipLink />
      {wide ? (
        <DemoBar />
      ) : (
        <header className="frame customer-header">
          <BrandLink />
          <p>{t.preview.customerName}</p>
          <LanguageSwitch />
        </header>
      )}
      <MemberDesk
        nickname={profile?.nickname}
        compactNav={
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
        }
      >
        <main id="main-content" tabIndex={-1}>
          <Outlet />
        </main>
      </MemberDesk>
    </div>
  );
}
