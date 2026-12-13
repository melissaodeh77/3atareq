import {
  ClipboardCheck,
  QrCode,
  ReceiptText,
  Settings,
  Store,
} from "lucide-react";
import { useState } from "react";
import { Link, NavLink, useLocation } from "react-router";
import { PageMetadata } from "../../app/PageMetadata";
import { SkipLink } from "../../app/layouts";
import { BrandLink } from "../../components/Brand";
import { LanguageSwitch } from "../../components/PublicChrome";
import { ActionLink } from "../../components/ui";
import { useCatalog } from "../demo/context";
import { useWorkLocale } from "../demo/workUi";
import { businessDate } from "../purchases/businessTime";
import { chronological, isEligible } from "../purchases/purchase";
import type { Purchase } from "../purchases/purchase";
import { usePurchaseStore } from "../purchases/purchaseContext";
import { useStaffSession } from "./context";
import { PurchaseBuilder } from "./PurchaseBuilder";
import { QrScanner } from "./QrScanner";
import { staffActors } from "./session";
import { StaffHistory, StaffReceipt } from "./StaffHistory";

function StaffEntry() {
  const { tr, language } = useWorkLocale();
  const { repository, snapshot } = useStaffSession();
  const { snapshot: catalog } = useCatalog();
  const branches = catalog.value.branches.filter(({ active }) => active);
  const [staffId, setStaffId] = useState(
    snapshot.value.session?.staffId ?? "cashier-a",
  );
  const [branchId, setBranchId] = useState(
    snapshot.value.session?.branchId ?? branches[0]?.id ?? "",
  );
  return (
    <form
      className="demo-surface work-form staff-entry"
      onSubmit={(event) => {
        event.preventDefault();
        if (branches.some(({ id }) => id === branchId))
          repository.start({
            staffId,
            branchId,
            startedAt: new Date().toISOString(),
          });
      }}
    >
      <h2>{tr("جلسة الكاشير", "Cashier session")}</h2>
      <p>
        {tr(
          "اختار هوية وفرع تجريبيّين. الجلسة للتجربة المحلية.",
          "Choose a demo identity and branch. This session is for the local demonstration.",
        )}
      </p>
      <label className="demo-field">
        {tr("هوية الكاشير", "Demo staff identity")}
        <select
          className="demo-input"
          value={staffId}
          onChange={(event) => setStaffId(event.currentTarget.value)}
        >
          {staffActors.map((row) => (
            <option key={row.id} value={row.id}>
              {row[language]}
            </option>
          ))}
        </select>
      </label>
      <label className="demo-field">
        {tr("الفرع", "Branch")}
        <select
          className="demo-input"
          value={branchId}
          onChange={(event) => setBranchId(event.currentTarget.value)}
        >
          <option value="">{tr("اختار فرع", "Select a branch")}</option>
          {branches.map(({ id, name }) => (
            <option key={id} value={id}>
              {name[language]}
            </option>
          ))}
        </select>
      </label>
      <div className="demo-actions">
        <button
          className="button button--primary"
          type="submit"
          disabled={!branches.some(({ id }) => id === branchId)}
        >
          {tr("ابدأ الجلسة", "Start session")}
        </button>
        {snapshot.value.session && (
          <button
            className="button button--outline"
            type="button"
            onClick={repository.end}
          >
            {tr("أنهِ الجلسة", "End session")}
          </button>
        )}
      </div>
      {snapshot.storage !== "ready" && (
        <p role="status">
          {tr(
            "الجلسة متاحة بدون حفظ بعد التحديث.",
            "This session may not survive a reload.",
          )}
        </p>
      )}
    </form>
  );
}

function StaffOverview({ rows }: { rows: readonly Purchase[] }) {
  const { tr, number, amount, date } = useWorkLocale();
  const today = businessDate(new Date().toISOString());
  const todayRows = rows.filter(
    ({ purchasedAt }) => businessDate(purchasedAt) === today,
  );
  const eligible = todayRows.filter(isEligible);
  const value = eligible.reduce((sum, row) => sum + row.totalMinorUnits, 0);
  const cookies = eligible.reduce(
    (sum, row) =>
      sum +
      row.items
        .filter((item) => item.category === "cookie")
        .reduce((total, item) => total + item.quantity, 0),
    0,
  );
  return (
    <>
      <div className="work-overview">
        {[
          [tr("طلبات اليوم", "Recorded today"), number(todayRows.length)],
          [tr("طلبات مؤهّلة", "Eligible today"), number(eligible.length)],
          [
            tr("قيمة الطلبات المؤهّلة", "Eligible recorded value"),
            amount(value),
          ],
          [
            tr("قطع كوكيز بطلبات مؤهّلة", "Cookie units in eligible sales"),
            number(cookies),
          ],
        ].map(([label, count]) => (
          <section key={label} className="demo-surface work-metric">
            <h2>{label}</h2>
            <strong>{count}</strong>
          </section>
        ))}
      </div>
      <section className="demo-surface">
        <h2>{tr("ابدأ من رمز العميل", "Start from the customer’s code")}</h2>
        <ActionLink to="/staff/scan">
          {tr("افتح الماسح", "Open scanner")}
        </ActionLink>
        <h2>{tr("آخر الطلبات", "Recent transactions")}</h2>
        {!rows.length && (
          <p>
            {tr(
              "طلبات الفرع رح تظهر هون.",
              "Branch receipts will appear here.",
            )}
          </p>
        )}
        <ul className="staff-history">
          {[...rows]
            .sort(chronological)
            .reverse()
            .slice(0, 5)
            .map((row) => (
              <li key={row.purchaseId}>
                <Link to={"/staff/purchases/" + row.purchaseId}>
                  <bdi>{row.purchaseId}</bdi>
                </Link>
                <span>{date(row.purchasedAt)}</span>
              </li>
            ))}
        </ul>
      </section>
    </>
  );
}

export function StaffPortal() {
  const { tr, t, language } = useWorkLocale();
  const { pathname } = useLocation();
  const { snapshot: staff } = useStaffSession();
  const { snapshot: catalog } = useCatalog();
  const { snapshot: purchases } = usePurchaseStore();
  const session = staff.value.session;
  const branch = catalog.value.branches.find(
    ({ id }) => id === session?.branchId,
  );
  const rows = session
    ? purchases.records.filter(
        (row) =>
          row.source === "demo-staff" && row.branchId === session.branchId,
      )
    : [];
  const section = pathname.replace(/^\/staff\/?/, "");
  const receipt = section.startsWith("purchases/")
    ? rows.find((row) => row.purchaseId === section.slice("purchases/".length))
    : undefined;
  const pages = [
    ["", tr("نظرة سريعة", "Overview"), Store],
    ["scan", tr("امسح رمز", "Scan customer"), QrCode],
    ["purchases/new", tr("سجّل طلب", "Record purchase"), ClipboardCheck],
    ["purchases", tr("الطلبات", "Transactions"), ReceiptText],
    ["settings", tr("الجلسة", "Session"), Settings],
  ] as const;
  const title = !section
    ? t.preview.staffTitle
    : receipt
      ? tr("تفاصيل الطلب", "Receipt details")
      : (pages.find(([key]) => key === section)?.[1] ??
        tr("الطلب غير متاح", "Receipt unavailable"));
  return (
    <div className="staff-shell live-staff">
      <PageMetadata title={title} index={false} />
      <SkipLink />
      <header className="work-header frame">
        <BrandLink />
        <p>{t.preview.staffLabel}</p>
        <LanguageSwitch />
      </header>
      {session && (
        <nav className="frame staff-menu" aria-label={t.preview.staffLabel}>
          {pages.map(([key, label, Icon]) => (
            <NavLink key={key} to={"/staff" + (key ? "/" + key : "")} end>
              <Icon size={18} aria-hidden="true" />
              {label}
            </NavLink>
          ))}
        </nav>
      )}
      <main className="frame work-main" id="main-content" tabIndex={-1}>
        <header className="work-page-heading">
          <div>
            <p className="eyebrow">{t.preview.development}</p>
            <h1>{title}</h1>
          </div>
          {branch && (
            <p>
              <Store size={17} aria-hidden="true" /> {branch.name[language]}
            </p>
          )}
        </header>
        {!session || section === "settings" ? (
          <StaffEntry />
        ) : section === "" ? (
          <StaffOverview rows={rows} />
        ) : section === "scan" ? (
          <QrScanner />
        ) : section === "purchases/new" ? (
          <PurchaseBuilder />
        ) : section === "purchases" ? (
          <StaffHistory rows={rows} />
        ) : receipt ? (
          <StaffReceipt purchase={receipt} />
        ) : (
          <p className="demo-surface">
            {tr(
              "ما في طلب مطابق بهالجلسة.",
              "No receipt matches this branch session.",
            )}
          </p>
        )}
        {purchases.storage !== "ready" && (
          <p className="demo-notice" role="status">
            {tr(
              "حفظ الطلبات غير متاح حاليًا.",
              "Purchase storage is currently unavailable.",
            )}
          </p>
        )}
      </main>
    </div>
  );
}
