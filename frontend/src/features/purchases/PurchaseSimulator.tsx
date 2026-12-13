import { useId, useRef, useState } from "react";
import type { FormEvent } from "react";
import { PageMetadata } from "../../app/PageMetadata";
import { ActionLink } from "../../components/ui";
import { branches, catalog, isBranch } from "./catalog";
import { businessDateTime, fromBusinessDateTime } from "./businessTime";
import {
  maxLines,
  maxQuantity,
  oneOf,
  purchaseStatuses,
  verificationStatuses,
} from "./purchase";
import type { PurchaseStatus, VerificationStatus } from "./purchase";
import { PurchaseNotice, usePurchaseCopy } from "./PurchasePresentation";
import { usePurchases } from "./purchaseContext";
import { scenarioIds, scenarioPurchases } from "./scenarios";
import type { Scenario } from "./scenarios";

const scenarioDescriptions = {
  new: { ar: "جديد · بلا مشتريات", en: "New customer · 0 purchases" },
  coffee: {
    ar: "قهوة فقط · ٨ كابتشينو و٢ لاتيه",
    en: "Coffee only · 8 cappuccino and 2 latte purchases",
  },
  "first-cookie": {
    ar: "أول كوكيز · بعد ١٠ مشاوير قهوة",
    en: "First cookie · after 10 coffee purchases",
  },
  repeat: {
    ar: "كوكيز متكرّرة · ثلاثة أنواع وعدة فروع",
    en: "Repeat cookies · three types and several branches",
  },
  threshold: {
    ar: "محطة الشهادة · ١٥ طلب مؤهّل",
    en: "Certificate threshold · 15 eligible purchases",
  },
  mixed: {
    ar: "حالات مختلطة · طلب واحد مؤهّل من ٥",
    en: "Mixed states · 1 eligible purchase out of 5",
  },
  multiple: {
    ar: "طلب واحد · ٣ مشروبات و٥ كوكيز",
    en: "Multiple products · 3 drinks and 5 cookies in one purchase",
  },
} satisfies Record<Scenario, { ar: string; en: string }>;

const en = {
  title: "Purchase simulator",
  lead: "Development only. These local transactions simulate verification for a demo customer.",
  profile: "Active demo customer",
  missing: "Finish demo onboarding to enable the simulator.",
  begin: "Go to onboarding",
  builder: "Manual transaction",
  timestamp: "Purchase time in Asia/Hebron",
  add: "Add product",
  remove: "Remove",
  submit: "Create demo purchase",
  scenarios: "Preset scenarios",
  load: "Load scenario",
  reset: "Reset demo purchases",
  confirmTitle: "Replace this customer’s demo purchases?",
  confirmText:
    "This action removes the current purchases from this demo profile before applying the selection.",
  confirm: "Confirm replacement",
  cancel: "Cancel",
  saved: "Demo purchase data saved.",
  session: "Changed for this session only.",
  invalid:
    "Check the branch, date, quantities, and discount. Use a valid past time in Asia/Hebron.",
  duplicate: "This demo reference already exists.",
  missingRecord: "That purchase is unavailable.",
  current: "Manage current demo purchases",
  accountLink: "Open customer home",
  inspectorLink: "Recommendation inspector",
};
const ar: typeof en = {
  title: "محاكي المشتريات",
  lead: "للتطوير فقط. هالطلبات المحلية بتحاكي التحقّق لملف عميل تجريبي.",
  profile: "العميل التجريبي الحالي",
  missing: "كمّل إعداد ملفّك التجريبي عشان تستخدم المحاكي.",
  begin: "روح للإعداد",
  builder: "إدخال طلب يدوي",
  timestamp: "وقت الطلب بتوقيت آسيا/الخليل",
  add: "أضف منتج",
  remove: "احذف",
  submit: "أنشئ طلب تجريبي",
  scenarios: "سيناريوهات جاهزة",
  load: "حمّل السيناريو",
  reset: "امسح المشتريات التجريبية",
  confirmTitle: "استبدال مشتريات هالملف؟",
  confirmText: "هالعملية بتمسح مشتريات هالملف التجريبي قبل تطبيق الاختيار.",
  confirm: "أكّد الاستبدال",
  cancel: "إلغاء",
  saved: "انحفظت بيانات المشتريات التجريبية.",
  session: "التغييرات لهالجلسة فقط.",
  invalid:
    "راجع الفرع والتاريخ والكميات والخصم. اختار وقت سابق صالح بتوقيت الخليل.",
  duplicate: "رقم الطلب التجريبي موجود.",
  missingRecord: "هالطلب مش متاح.",
  current: "إدارة المشتريات التجريبية الحالية",
  accountLink: "افتح صفحة العميل",
  inspectorLink: "فحص الاقتراحات",
};

export function PurchaseSimulator() {
  const { copy, language, amount, date } = usePurchaseCopy();
  const { repository, profile, records, behavior } = usePurchases();
  const labels = language === "ar" ? ar : en;
  const [branch, setBranch] = useState("academy");
  const [time, setTime] = useState(() =>
    businessDateTime(new Date().toISOString()),
  );
  const [rows, setRows] = useState([
    { id: 0, productId: "cappuccino", quantity: "1" },
  ]);
  const rowIndex = useRef(1);
  const [discount, setDiscount] = useState("0");
  const [status, setStatus] = useState<PurchaseStatus>("completed");
  const [verification, setVerification] =
    useState<VerificationStatus>("verified");
  const [scenario, setScenario] = useState<Scenario>("new");
  const [result, setResult] = useState<ReturnType<
    typeof repository.create
  > | null>(null);
  const [submitted, setSubmitted] = useState(false);
  const once = useRef(false);
  const pending = useRef<Scenario>("new");
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const descriptionId = useId();
  const validProducts = catalog.filter((product) => product.active);
  const subtotal = rows.reduce(
    (sum, row) =>
      sum +
      (validProducts.find((item) => item.id === row.productId)?.price ?? 0) *
        (Number(row.quantity) || 0),
    0,
  );
  const discountMinor = moneyInput(discount);
  const reducedTotal = discountMinor === null ? null : subtotal - discountMinor;
  const message = result
    ? {
        saved: labels.saved,
        session: labels.session,
        invalid: labels.invalid,
        duplicate: labels.duplicate,
        missing: labels.missingRecord,
      }[result]
    : null;

  function resetSubmission() {
    once.current = false;
    setSubmitted(false);
    setResult(null);
  }
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!profile || once.current) return;
    const purchasedAt = fromBusinessDateTime(time);
    if (!isBranch(branch) || !purchasedAt || discountMinor === null) {
      setResult("invalid");
      return;
    }
    once.current = true;
    const next = repository.create(profile.id, {
      branchId: branch,
      purchasedAt,
      items: rows.map(({ productId, quantity }) => ({
        productId,
        quantity: Number(quantity),
      })),
      discountMinorUnits: discountMinor,
      status,
      verificationStatus: verification,
    });
    setResult(next);
    if (next === "saved" || next === "session") setSubmitted(true);
    else once.current = false;
  }
  function applyScenario(value: Scenario) {
    if (!profile) return;
    dialog.current?.close();
    setResult(
      repository.replace(
        profile.id,
        scenarioPurchases(value, profile.id, new Date().toISOString()),
      ),
    );
  }
  function requestScenario(value: Scenario) {
    if (records.length) {
      pending.current = value;
      dialog.current?.showModal();
    } else applyScenario(value);
  }

  return (
    <section className="frame purchase-simulator customer-demo-page">
      <PageMetadata title={labels.title} index={false} />
      <header className="demo-surface profile-heading">
        <p className="eyebrow">{copy.demo}</p>
        <h1>{labels.title}</h1>
        <p>{labels.lead}</p>
      </header>
      <PurchaseNotice />
      {profile ? (
        <>
          <div className="demo-surface">
            <p>
              {labels.profile}{" "}
              <strong>
                <bdi>{profile.nickname ?? profile.id}</bdi>
              </strong>
            </p>
            <div className="demo-actions">
              <ActionLink variant="outline" to="/app">
                {labels.accountLink}
              </ActionLink>
              <ActionLink variant="outline" to="/dev/feedback-inspector">
                {language === "ar" ? "فاحص التقييمات" : "Feedback inspector"}
              </ActionLink>
              <ActionLink variant="outline" to="/dev/recommendation-inspector">
                {labels.inspectorLink}
              </ActionLink>
            </div>
          </div>
          <form
            className="demo-surface"
            onSubmit={submit}
            onChange={resetSubmission}
          >
            <h2>{labels.builder}</h2>
            <div className="purchase-form-grid">
              <label className="demo-field">
                {copy.branch}
                <select
                  className="demo-input"
                  value={branch}
                  onChange={(event) => setBranch(event.currentTarget.value)}
                >
                  {Object.entries(branches)
                    .filter(([, item]) => item.active)
                    .map(([id, entry]) => (
                      <option key={id} value={id}>
                        {entry.name[language]}
                      </option>
                    ))}
                </select>
              </label>
              <label className="demo-field">
                {labels.timestamp}
                <input
                  className="demo-input"
                  type="datetime-local"
                  required
                  value={time}
                  onChange={(event) => setTime(event.currentTarget.value)}
                />
              </label>
              <label className="demo-field">
                {copy.state}
                <select
                  className="demo-input"
                  value={status}
                  onChange={(event) => {
                    if (oneOf(purchaseStatuses, event.currentTarget.value))
                      setStatus(event.currentTarget.value);
                  }}
                >
                  {purchaseStatuses.map((value) => (
                    <option key={value} value={value}>
                      {copy.status[value]}
                    </option>
                  ))}
                </select>
              </label>
              <label className="demo-field">
                {copy.verification}
                <select
                  className="demo-input"
                  value={verification}
                  onChange={(event) => {
                    if (oneOf(verificationStatuses, event.currentTarget.value))
                      setVerification(event.currentTarget.value);
                  }}
                >
                  {verificationStatuses.map((value) => (
                    <option key={value} value={value}>
                      {copy.verified[value]}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <ol className="purchase-list">
              {rows.map((row, index) => (
                <li key={row.id} className="purchase-builder-row">
                  <label className="demo-field">
                    {copy.product} {index + 1}
                    <select
                      className="demo-input"
                      value={row.productId}
                      onChange={(event) => {
                        const productId = event.currentTarget.value;
                        setRows(
                          rows.map((entry) =>
                            entry === row ? { ...entry, productId } : entry,
                          ),
                        );
                      }}
                    >
                      {validProducts.map((product) => (
                        <option key={product.id} value={product.id}>
                          {product.name[language]}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="demo-field">
                    {copy.quantity} {index + 1}
                    <input
                      type="number"
                      className="demo-input"
                      min="1"
                      max={maxQuantity}
                      step="1"
                      required
                      value={row.quantity}
                      onChange={(event) => {
                        const quantity = event.currentTarget.value;
                        setRows(
                          rows.map((entry) =>
                            entry === row ? { ...entry, quantity } : entry,
                          ),
                        );
                      }}
                    />
                  </label>
                  <p>
                    {copy.line}{" "}
                    <strong>
                      {amount(
                        (validProducts.find(
                          (product) => product.id === row.productId,
                        )?.price ?? 0) * (Number(row.quantity) || 0),
                      )}
                    </strong>
                  </p>
                  {rows.length > 1 && (
                    <button
                      type="button"
                      className="button button--outline"
                      onClick={() => {
                        setRows(rows.filter((entry) => entry !== row));
                        resetSubmission();
                      }}
                    >
                      {labels.remove} {index + 1}
                    </button>
                  )}
                </li>
              ))}
            </ol>
            {rows.length < maxLines && (
              <button
                className="button button--outline"
                type="button"
                onClick={() => {
                  setRows([
                    ...rows,
                    {
                      id: rowIndex.current++,
                      productId: "chocolate-chunk",
                      quantity: "1",
                    },
                  ]);
                  resetSubmission();
                }}
              >
                {labels.add}
              </button>
            )}
            <label className="demo-field">
              {copy.discount} (ILS)
              <input
                className="demo-input"
                type="text"
                inputMode="decimal"
                value={discount}
                onChange={(event) => setDiscount(event.currentTarget.value)}
              />
            </label>
            <p>
              {copy.subtotal} <strong>{amount(subtotal)}</strong> · {copy.total}{" "}
              <strong>
                {reducedTotal !== null && reducedTotal >= 0
                  ? amount(reducedTotal)
                  : "—"}
              </strong>
            </p>
            <button
              className="button button--primary"
              type="submit"
              disabled={submitted}
            >
              {labels.submit}
            </button>
          </form>
          <section className="demo-surface">
            <h2>{labels.scenarios}</h2>
            <label className="demo-field">
              {labels.scenarios}
              <select
                className="demo-input"
                value={scenario}
                onChange={(event) => {
                  if (oneOf(scenarioIds, event.currentTarget.value))
                    setScenario(event.currentTarget.value);
                }}
              >
                {scenarioIds.map((value) => (
                  <option key={value} value={value}>
                    {scenarioDescriptions[value][language]}
                  </option>
                ))}
              </select>
            </label>
            <div className="demo-actions">
              <button
                className="button button--primary"
                type="button"
                onClick={() => requestScenario(scenario)}
              >
                {labels.load}
              </button>
              {records.length > 0 && (
                <button
                  className="button button--outline"
                  type="button"
                  onClick={() => requestScenario("new")}
                >
                  {labels.reset}
                </button>
              )}
            </div>
          </section>
          {message && (
            <p className="demo-notice" role="status">
              {message}
            </p>
          )}
          <section className="demo-surface">
            <h2>{labels.current}</h2>
            <p>
              {copy.count} <strong>{behavior.count}</strong>
            </p>
            <ol className="purchase-list">
              {records.map((row) => (
                <li key={row.purchaseId} className="purchase-builder-row">
                  <ActionLink
                    to={`/app/purchases/${row.purchaseId}`}
                    variant="outline"
                  >
                    <bdi>{row.purchaseId}</bdi>
                  </ActionLink>
                  <time dateTime={row.purchasedAt}>
                    {date(row.purchasedAt, true)}
                  </time>
                  <label className="demo-field">
                    {copy.state}
                    <select
                      className="demo-input"
                      value={row.status}
                      onChange={(event) => {
                        const value = event.currentTarget.value;
                        if (oneOf(purchaseStatuses, value))
                          setResult(
                            repository.update(
                              profile.id,
                              row.purchaseId,
                              value,
                              row.verificationStatus,
                            ),
                          );
                      }}
                    >
                      {purchaseStatuses.map((value) => (
                        <option key={value} value={value}>
                          {copy.status[value]}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="demo-field">
                    {copy.verification}
                    <select
                      className="demo-input"
                      value={row.verificationStatus}
                      onChange={(event) => {
                        const value = event.currentTarget.value;
                        if (oneOf(verificationStatuses, value))
                          setResult(
                            repository.update(
                              profile.id,
                              row.purchaseId,
                              row.status,
                              value,
                            ),
                          );
                      }}
                    >
                      {verificationStatuses.map((value) => (
                        <option key={value} value={value}>
                          {copy.verified[value]}
                        </option>
                      ))}
                    </select>
                  </label>
                </li>
              ))}
            </ol>
          </section>
          <dialog
            className="reset-dialog"
            ref={dialog}
            aria-labelledby={titleId}
            aria-describedby={descriptionId}
          >
            <h2 id={titleId}>{labels.confirmTitle}</h2>
            <p id={descriptionId}>{labels.confirmText}</p>
            <div className="demo-actions">
              <form method="dialog">
                <button className="button button--outline" type="submit">
                  {labels.cancel}
                </button>
              </form>
              <button
                className="button button--primary"
                type="button"
                onClick={() => applyScenario(pending.current)}
              >
                {labels.confirm}
              </button>
            </div>
          </dialog>
        </>
      ) : (
        <div className="demo-surface">
          <p>{labels.missing}</p>
          <ActionLink to="/onboarding">{labels.begin}</ActionLink>
        </div>
      )}
    </section>
  );
}

function moneyInput(value: string) {
  if (!/^\d{1,7}(?:\.\d{1,2})?$/.test(value)) return null;
  const [whole, fraction = ""] = value.split(".");
  return Number(whole) * 100 + Number(fraction.padEnd(2, "0"));
}
