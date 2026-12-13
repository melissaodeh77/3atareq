import { useEffect, useState, type ReactNode } from "react";
import { Link, useLocation } from "react-router";
import { UserRound } from "lucide-react";
import { BrandLink } from "./Brand";
import { LanguageSwitch } from "./PublicChrome";
import { useLanguage } from "../i18n/context";
import "./cafe-nav.css";

export function CafeNav({
  account,
  logout,
  overlay = false,
}: {
  account?: string;
  logout?: ReactNode;
  overlay?: boolean;
}) {
  const { t, language } = useLanguage();
  const ar = language === "ar";
  const { pathname, hash, search } = useLocation();
  const [solid, setSolid] = useState(false);
  useEffect(() => {
    if (!overlay) return;
    const onScroll = () => setSolid(window.scrollY > 24);
    onScroll();
    window.addEventListener("scroll", onScroll);
    return () => window.removeEventListener("scroll", onScroll);
  }, [overlay]);
  const source =
    pathname === "/welcome" ||
    new URLSearchParams(search).get("source") === "cup-qr"
      ? "?source=cup-qr"
      : "";
  const links = [
    ["/", t.home],
    ["/menu", ar ? "المنيو" : "Menu"],
    ["/#pairing", ar ? "ثنائيات" : "Pairings"],
    ["/#journey", t.journey],
    ["/#certificate", t.certificate],
    ["/#branches", ar ? "فروعنا" : "Our branches"],
  ] as const;
  return (
    <header
      className={
        "cafe-bar" +
        (overlay ? " house-top" : "") +
        (overlay && solid ? " solid" : "")
      }
    >
      <div className="frame">
        <BrandLink />
        <nav aria-label={t.mainNav}>
          {links.map(([to, label]) => (
            <Link
              key={to}
              to={to}
              aria-current={
                pathname + hash === to ||
                (to === "/menu" && pathname.startsWith("/menu/"))
                  ? "page"
                  : undefined
              }
            >
              {label}
            </Link>
          ))}
        </nav>
        <div className="cafe-tools">
          <LanguageSwitch />
          {logout}
          {pathname !== "/login" && (
            <Link className="cafe-account" to={account ?? "/login" + source}>
              <UserRound size={18} aria-hidden="true" />
              {account
                ? ar
                  ? "مساحتي"
                  : "My space"
                : ar
                  ? "تسجيل الدخول"
                  : "Sign in"}
            </Link>
          )}
        </div>
      </div>
    </header>
  );
}
