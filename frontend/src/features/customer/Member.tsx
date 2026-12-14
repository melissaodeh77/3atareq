import type { ReactNode } from "react";
import { Link, NavLink, useLocation } from "react-router";
import {
  Award,
  Bell,
  Coffee,
  Cookie,
  MapPin,
  Navigation,
  QrCode,
  ReceiptText,
  Route,
  Sparkles,
  Ticket,
  UserRound,
} from "lucide-react";
import { useLanguage } from "../../i18n/context";
import { catalog } from "../purchases/catalog";
import { useLaptop } from "../landing/useLaptopHome";
import { photos } from "../landing/menuCopy";
import "./member.css";

export function ProductThumb({ id }: { id?: string | null }) {
  if (!useLaptop() || !catalog.find((p) => p.id === id)?.image) return null;
  return (
    <img
      className="member-thumb"
      alt=""
      src={photos + id + ".webp"}
      width="60"
      height="60"
    />
  );
}

export function MemberDesk({
  nickname,
  children,
  bell,
  compactNav,
}: {
  nickname?: string | null;
  children: ReactNode;
  bell?: ReactNode;
  compactNav: ReactNode;
}) {
  const { language, t } = useLanguage();
  const ar = language === "ar";
  const live = !!bell;
  const wide = useLaptop();
  const { pathname } = useLocation();
  const demo = t.preview.customerSections;
  const links = [
    ["", Coffee, live ? (ar ? "الرئيسية" : "Home") : demo[0]],
    ["purchase-qr", QrCode, ar ? "رمز الشراء" : "Purchase code"],
    ["journey", Route, live ? (ar ? "رحلتي" : "Journey") : demo[1]],
    [
      "purchases",
      ReceiptText,
      live ? (ar ? "المشتريات" : "Purchases") : demo[2],
    ],
    ["recommendations", Sparkles, ar ? "الاقتراحات" : "Suggestions"],
    [
      live ? "cookie-experience" : "cookies",
      Cookie,
      ar ? "تجربة الكوكي" : "Cookie experience",
    ],
    [
      live ? "certificates" : "certificate",
      Award,
      live ? (ar ? "الشهادة" : "Certificate") : demo[3],
    ],
    ...(live
      ? ([
          ["offers", Ticket, ar ? "العروض" : "Offers"],
          ["branches", MapPin, ar ? "الفروع" : "Branches"],
          [
            "settings/location",
            Navigation,
            ar ? "إعدادات الموقع" : "Location settings",
          ],
        ] as const)
      : []),
    [
      live ? "profile" : "account",
      UserRound,
      live ? (ar ? "ملفي" : "Profile") : demo[4],
    ],
  ] as const;
  return (
    <div
      className={
        wide ? "member-desk" : live ? undefined : "frame customer-grid"
      }
    >
      {wide ? (
        <aside>
          <div className="member-name">
            <span>{nickname?.slice(0, 1) || <UserRound />}</span>
            <div>
              <small>
                {live
                  ? ar
                    ? "مساحتي"
                    : "My space"
                  : ar
                    ? "ملف تجريبي"
                    : "Demo profile"}
              </small>
              <strong>
                {nickname || (ar ? "ضيف عَ الطريق" : "Atareeq guest")}
              </strong>
            </div>
          </div>
          <nav
            aria-label={
              live
                ? ar
                  ? "حساب العميل"
                  : "Customer account"
                : t.preview.customerNav
            }
          >
            {links.map(([path, Icon, label]) => (
              <NavLink
                key={path}
                end={!path}
                to={path ? "/app/" + path : "/app"}
              >
                <Icon size={18} aria-hidden />
                {label}
              </NavLink>
            ))}
            {bell && (
              <div className="member-bell">
                <Bell size={18} aria-hidden />
                {bell}
              </div>
            )}
          </nav>
        </aside>
      ) : (
        compactNav
      )}
      <div
        className={wide ? "member-content" : undefined}
        data-page={pathname.split("/")[2] || "home"}
      >
        {children}
      </div>
    </div>
  );
}

export function MemberHero({
  title,
  favorite,
  latest,
  count,
  target,
  value,
}: {
  title: ReactNode;
  favorite?: string | null;
  latest?: { id: string; name: string };
  count?: number;
  target?: number;
  value?: number;
}) {
  const { language } = useLanguage();
  const ar = language === "ar";
  const drink = catalog.find((p) => p.id === favorite);
  return (
    <div className="member-summary">
      <div className="member-hero">
        <small>{ar ? "عَ الطريق معك" : "A TAREEQ WITH YOU"}</small>
        <h1>{title}</h1>
        <p>
          {ar
            ? "ورجي رمزك عند الكاشير عشان تنضاف زيارتك لرحلتك."
            : "Show your code at the counter to add a visit to your journey."}
        </p>
        <div>
          <Link to="/app/purchase-qr">
            <QrCode size={20} />
            {ar ? "إظهار رمز شراء" : "Show a purchase code"}
          </Link>
          <Link to="/app/journey">
            {ar ? "تابع رحلتك" : "See your journey"}
          </Link>
        </div>
      </div>
      <div className="member-stats">
        <div>
          <small>{ar ? "زياراتك الموثّقة" : "Verified visits"}</small>
          <strong>{count ?? "—"}</strong>
          {!!target && value != null && (
            <span className="member-line">
              <i
                style={{ width: Math.min(100, (value / target) * 100) + "%" }}
              />
            </span>
          )}
        </div>
        <div>
          <ProductThumb id={drink?.id} />
          <small>{ar ? "مشروبك المفضّل" : "Favorite drink"}</small>
          <strong>
            {drink?.name[language] ?? (ar ? "غير محدّد" : "Not set")}
          </strong>
        </div>
        <div>
          <ProductThumb id={latest?.id} />
          <small>{ar ? "من آخر طلب" : "From your last order"}</small>
          <strong>{latest?.name ?? "—"}</strong>
        </div>
      </div>
    </div>
  );
}
