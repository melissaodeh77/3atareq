import { useRef, useState } from "react";
import { useLocation } from "react-router";
import { ActionLink } from "../../components/ui";
import { useReconcileCustomer } from "../demo/useReconcileCustomer";
import { useWorkLocale } from "../demo/workUi";
import { businessDate } from "../purchases/businessTime";
import { branchLabel, categories } from "../purchases/catalog";
import {
  chronological,
  oneOf,
  purchaseStatuses,
  transitionReasons,
} from "../purchases/purchase";
import type { Purchase, TransitionReason } from "../purchases/purchase";
import { usePurchaseStore } from "../purchases/purchaseContext";
import { useStaffSession } from "./context";
import { ReceiptItems } from "./PurchaseBuilder";
import { staffActors } from "./session";

const states: Record<Purchase["status"], readonly [string, string]> = {
  completed: ["مكتمل", "Completed"],
  cancelled: ["ملغى", "Cancelled"],
  refunded: ["مسترد بالكامل", "Fully refunded"],
} as const;
export const reasonLabels: Record<TransitionReason, readonly [string, string]> =
  {
    "incorrect-items": ["بنود غير صحيحة", "Incorrect items"],
    "customer-request": ["طلب العميل", "Customer request"],
    "duplicate-entry": ["إدخال مكرر", "Duplicate entry"],
    other: ["سبب تشغيلي آخر", "Other operational reason"],
  };

export function StaffHistory({ rows }: { rows: readonly Purchase[] }) {
  const { tr, date, amount, language } = useWorkLocale();
  const [status, setStatus] = useState("");
  const [category, setCategory] = useState("");
  const [ref, setRef] = useState("");
  const [from, setFrom] = useState("");
  const [through, setThrough] = useState("");
  const [limit, setLimit] = useState(20);
  const filtered = rows
    .filter(
      (row) =>
        (!status || row.status === status) &&
        (!category || row.items.some((item) => item.category === category)) &&
        row.purchaseId.includes(ref.trim().toLowerCase()) &&
        (!from || businessDate(row.purchasedAt) >= from) &&
        (!through || businessDate(row.purchasedAt) <= through),
    )
    .sort(chronological)
    .reverse();

  return (
    <section className="demo-surface">
      <div className="work-filters">
        <label className="demo-field">
          {tr("مرجع الطلب", "Purchase reference")}
          <input
            className="demo-input"
            type="search"
            value={ref}
            onChange={(event) => {
              setRef(event.currentTarget.value);
              setLimit(20);
            }}
          />
        </label>
        <label className="demo-field">
          {tr("الحالة", "Status")}
          <select
            className="demo-input"
            value={status}
            onChange={(event) => {
              setStatus(event.currentTarget.value);
              setLimit(20);
            }}
          >
            <option value="">{tr("الكل", "All")}</option>
            {purchaseStatuses.map((value) => (
              <option key={value} value={value}>
                {tr(...states[value])}
              </option>
            ))}
          </select>
        </label>
        <label className="demo-field">
          {tr("الفئة", "Category")}
          <select
            className="demo-input"
            value={category}
            onChange={(event) => {
              setCategory(event.currentTarget.value);
              setLimit(20);
            }}
          >
            <option value="">{tr("الكل", "All")}</option>
            {categories.map((value, index) => (
              <option key={value} value={value}>
                {language === "ar"
                  ? ["مشروبات", "كوكيز", "أخرى"][index]
                  : value}
              </option>
            ))}
          </select>
        </label>
        <label className="demo-field">
          {tr("من تاريخ", "From date")}
          <input
            className="demo-input"
            type="date"
            value={from}
            onChange={(event) => setFrom(event.currentTarget.value)}
          />
        </label>
        <label className="demo-field">
          {tr("لغاية تاريخ", "Through date")}
          <input
            className="demo-input"
            type="date"
            value={through}
            onChange={(event) => setThrough(event.currentTarget.value)}
          />
        </label>
      </div>
      {from && through && from > through && (
        <p role="alert">
          {tr("اختار نطاق تاريخ صحيح.", "Choose a valid date range.")}
        </p>
      )}
      {!filtered.length && (
        <p>
          {tr(
            "ما في طلبات مطابقة لهالفرع.",
            "No matching records at this branch.",
          )}
        </p>
      )}
      <ul className="staff-history">
        {filtered.slice(0, limit).map((row) => (
          <li key={row.purchaseId}>
            <div>
              <strong>
                <bdi>{row.purchaseId}</bdi>
              </strong>
              <p>
                {date(row.purchasedAt)} · <bdi>{row.customerId.slice(-8)}</bdi>
              </p>
              <p>
                {row.items
                  .map(
                    (item) =>
                      item.productNameSnapshot[language] +
                      " × " +
                      item.quantity,
                  )
                  .join(" · ")}
              </p>
            </div>
            <div>
              <strong>{amount(row.totalMinorUnits)}</strong>
              <p>{tr(...states[row.status])}</p>
              <p>
                {staffActors.find(({ id }) => id === row.staffId)?.[language]}
              </p>
            </div>
            <ActionLink
              to={"/staff/purchases/" + row.purchaseId}
              variant="outline"
            >
              {tr("شوف الطلب", "View receipt")}
            </ActionLink>
          </li>
        ))}
      </ul>
      {filtered.length > limit && (
        <button
          className="button button--outline"
          type="button"
          onClick={() => setLimit(limit + 20)}
        >
          {tr("اعرض المزيد", "Show more")}
        </button>
      )}
    </section>
  );
}

export function StaffReceipt({ purchase }: { purchase: Purchase }) {
  const { tr, language, date } = useWorkLocale();
  const { state } = useLocation();
  const { repository, snapshot } = useStaffSession();
  const { repository: purchases } = usePurchaseStore();
  const reconcile = useReconcileCustomer();
  const [action, setAction] = useState<"cancelled" | "refunded">("refunded");
  const [reason, setReason] = useState<TransitionReason>("customer-request");
  const [error, setError] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const live = snapshot.value.session;

  function update() {
    const session = repository.getSnapshot().value.session;
    if (
      session &&
      purchases.transitionStaff(
        purchase.purchaseId,
        session,
        action,
        reason,
      ) === "saved"
    ) {
      reconcile(purchase.customerId);
      dialog.current?.close();
    } else setError(true);
  }
  return (
    <section className="demo-surface staff-detail">
      {state?.recorded && (
        <p className="demo-notice" role="status">
          {tr("تم تسجيل الطلب التجريبي.", "Demo purchase recorded.")}
        </p>
      )}
      <dl className="preference-summary">
        <div>
          <dt>{tr("المرجع", "Reference")}</dt>
          <dd>
            <bdi>{purchase.purchaseId}</bdi>
          </dd>
        </div>
        <div>
          <dt>{tr("الفرع", "Branch")}</dt>
          <dd>
            {branchLabel(
              purchase.branchId,
              language,
              purchase.branchNameSnapshot,
            )}
          </dd>
        </div>
        <div>
          <dt>{tr("الوقت", "Time")}</dt>
          <dd>{date(purchase.purchasedAt)}</dd>
        </div>
        <div>
          <dt>{tr("العميل", "Customer reference")}</dt>
          <dd>
            <bdi>{purchase.customerId.slice(-8)}</bdi>
          </dd>
        </div>
        <div>
          <dt>{tr("الكاشير", "Staff")}</dt>
          <dd>
            {staffActors.find(({ id }) => id === purchase.staffId)?.[
              language
            ] ?? purchase.staffId}
          </dd>
        </div>
        <div>
          <dt>{tr("الحالة", "Status")}</dt>
          <dd>
            <strong>{tr(...states[purchase.status])}</strong>
          </dd>
        </div>
        {purchase.transition && (
          <div>
            <dt>{tr("آخر تغيير", "Last change")}</dt>
            <dd>
              {date(purchase.transition.at)} ·{" "}
              {tr(...reasonLabels[purchase.transition.reason])} ·{" "}
              <bdi>{purchase.transition.staffId}</bdi>
            </dd>
          </div>
        )}
      </dl>
      <ReceiptItems purchase={purchase} />
      <div className="demo-actions">
        {live &&
          purchase.status === "completed" &&
          (["cancelled", "refunded"] as const).map((value) => (
            <button
              key={value}
              className="button button--outline"
              type="button"
              onClick={() => {
                setAction(value);
                setError(false);
                dialog.current?.showModal();
              }}
            >
              {value === "refunded"
                ? tr("سجّل استرداد كامل", "Record full refund")
                : tr("ألغي الطلب", "Cancel transaction")}
            </button>
          ))}
        <ActionLink variant="outline" to="/staff/purchases">
          {tr("كل طلبات الفرع", "Branch transactions")}
        </ActionLink>
      </div>
      <dialog
        className="reset-dialog"
        ref={dialog}
        aria-labelledby="staff-transition-title"
      >
        <h2 id="staff-transition-title">
          {action === "refunded"
            ? tr("تأكيد الاسترداد الكامل", "Confirm full refund")
            : tr("تأكيد إلغاء الطلب", "Confirm cancellation")}
        </h2>
        <p>
          {tr(
            "التغيير تجريبي. الطلب رح يضل بالسجل، ورح يتغيّر احتسابه في الرحلة والتحليلات.",
            "This demo change keeps the receipt in history and updates its eligibility across the app.",
          )}
        </p>
        <label className="demo-field">
          {tr("السبب", "Reason")}
          <select
            className="demo-input"
            value={reason}
            onChange={(event) => {
              if (oneOf(transitionReasons, event.currentTarget.value))
                setReason(event.currentTarget.value);
            }}
          >
            {transitionReasons.map((value) => (
              <option key={value} value={value}>
                {tr(...reasonLabels[value])}
              </option>
            ))}
          </select>
        </label>
        {error && (
          <p role="alert" className="demo-error">
            {tr("تعذّر تحديث الطلب.", "The receipt could not be updated.")}
          </p>
        )}
        <div className="demo-actions">
          <button
            className="button button--primary"
            type="button"
            onClick={update}
          >
            {tr("أكّد التغيير", "Confirm change")}
          </button>
          <form method="dialog">
            <button className="button button--outline" type="submit">
              {tr("ارجع", "Go back")}
            </button>
          </form>
        </div>
      </dialog>
    </section>
  );
}
