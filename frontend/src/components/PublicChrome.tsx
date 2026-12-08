import { Globe2, Menu, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Link, useLocation } from "react-router";
import { useLanguage } from "../i18n/context";
import { BrandLink } from "./Brand";
import { ActionLink } from "./ui";

export function LanguageSwitch() {
  const { language, t, toggleLanguage } = useLanguage();

  return (
    <button
      type="button"
      className="language-switch"
      onClick={toggleLanguage}
      aria-label={t.language}
    >
      <Globe2 size={17} aria-hidden="true" strokeWidth={1.7} />
      <span lang={language === "ar" ? "en" : "ar"}>
        {language === "ar" ? "English" : "العربية"}
      </span>
    </button>
  );
}

export function PublicHeader() {
  const { t } = useLanguage();
  const location = useLocation();
  const [menuLocation, setMenuLocation] = useState<string | null>(null);
  const menuOpen = menuLocation === location.key;
  const menuToggle = useRef<HTMLButtonElement>(null);
  const items = [
    { label: t.experience, url: "/#experience" },
    { label: t.journey, url: "/#journey" },
    { label: t.certificate, url: "/#certificate" },
  ];

  function closeMenu() {
    setMenuLocation(null);
  }

  useEffect(() => {
    if (!menuOpen) return;
    function dismissMenu(event: KeyboardEvent) {
      if (
        event.key === "Escape" &&
        menuToggle.current?.getClientRects().length
      ) {
        setMenuLocation(null);
        menuToggle.current.focus();
      }
    }
    window.addEventListener("keydown", dismissMenu);
    return () => window.removeEventListener("keydown", dismissMenu);
  }, [menuOpen]);

  return (
    <header className="site-header">
      <div className="frame header-row">
        <BrandLink />
        <button
          type="button"
          className="icon-button mobile-nav-toggle"
          ref={menuToggle}
          aria-label={menuOpen ? t.closeMenu : t.menu}
          aria-expanded={menuOpen}
          aria-controls="public-nav"
          onClick={() => setMenuLocation(menuOpen ? null : location.key)}
        >
          {menuOpen ? (
            <X size={23} aria-hidden="true" />
          ) : (
            <Menu size={23} aria-hidden="true" />
          )}
        </button>
        <nav
          className={`public-nav ${menuOpen ? "is-open" : ""}`}
          aria-label={t.mainNav}
          id="public-nav"
        >
          {items.map(({ label, url }) => (
            <Link key={url} to={url} onClick={closeMenu}>
              {label}
            </Link>
          ))}
          <ActionLink
            to="/onboarding"
            variant="outline"
            icon="none"
            className="mobile-start"
          >
            {t.start}
          </ActionLink>
        </nav>
        <div className="header-actions">
          <LanguageSwitch />
          <ActionLink
            to="/onboarding"
            variant="outline"
            icon="none"
            className="desktop-start"
          >
            {t.start}
          </ActionLink>
        </div>
      </div>
    </header>
  );
}

export function PublicFooter() {
  const { t } = useLanguage();
  return (
    <footer className="site-footer">
      <div className="frame footer-row">
        <div className="footer-brand">
          <BrandLink />
          <p>{t.footerNote}</p>
        </div>
        <nav aria-label={t.footerLinks}>
          <Link to="/#experience">{t.experience}</Link>
          <Link to="/welcome">{t.welcome}</Link>
          <Link to="/privacy">{t.privacy}</Link>
          <a href="https://yummy.ps/3a-taree2">{t.external}</a>
        </nav>
        <LanguageSwitch />
      </div>
    </footer>
  );
}
