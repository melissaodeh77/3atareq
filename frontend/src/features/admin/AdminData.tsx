import { useId, useState } from "react";
import type { ReactNode } from "react";
import { useSearchParams } from "react-router";
import { periods } from "../analytics/filters";
import type { Dashboard } from "../analytics/selectors";
import { useCatalog } from "../demo/context";
import { useWorkLocale } from "../demo/workUi";
import { purchaseStatuses } from "../purchases/purchase";

export function numberOrDash(
  value: number | null,
  format: (value: number) => string,
) {
  return value === null ? "—" : format(value);
}

export function useAdminLocale() {
  const locale = useWorkLocale();
  const { language, tr, number } = locale;
  const { snapshot: catalog } = useCatalog();
  const percent = (value: number | null) =>
    value === null
      ? "—"
      : new Intl.NumberFormat(language, {
          style: "percent",
          maximumFractionDigits: 1,
        }).format(value);
  const decimal = (value: number | null) => numberOrDash(value, number);
  const product = (id: string) =>
    catalog.value.products.find((row) => row.id === id)?.name[language] ?? id;
  const branch = (id: string) =>
    catalog.value.branches.find((row) => row.id === id)?.name[language] ?? id;
  const status = (value: string) =>
    ({
      completed: tr("مكتمل", "Completed"),
      refunded: tr("مسترد", "Refunded"),
      cancelled: tr("ملغى", "Cancelled"),
      issued: tr("سارية", "Issued"),
      revoked: tr("موقوفة", "Revoked"),
    })[value] ?? value;
  const segment = (value: string) =>
    ({
      "cold-start": tr("بداية الرحلة", "New / limited history"),
      "coffee-only": tr("قهوة فقط", "Coffee only"),
      "first-cookie": tr("أول كوكيز", "First cookie"),
      "repeat-cookie": tr("كوكيز متكرّرة", "Repeat cookie"),
      explorer: tr("مستكشف كوكيز", "Cookie explorer"),
      reactivation: tr("غاب عن الكوكيز", "Cookie reactivation"),
      inactive: tr("غير نشط منذ ٣٠ يوم", "Inactive for at least 30 days"),
      disabled: tr("التخصيص مطفأ", "Personalization off"),
    })[value] ?? value;
  return { ...locale, percent, decimal, product, branch, status, segment };
}

export function AdminFilters({ data }: { data: Dashboard }) {
  const { tr, language, status } = useAdminLocale();
  const [search, setSearch] = useSearchParams();
  const { snapshot } = useCatalog();
  const { filters } = data;
  const options = [
    tr("كل الوقت", "All time"),
    tr("اليوم", "Today"),
    tr("آخر ٧ أيام", "Last 7 days"),
    tr("آخر ٣٠ يوم", "Last 30 days"),
    tr("آخر ٩٠ يوم", "Last 90 days"),
    tr("نطاق محدد", "Custom range"),
  ];
  function change(key: string, value: string) {
    const next = new URLSearchParams(search);
    if (value) next.set(key, value);
    else next.delete(key);
    if (key === "period" && value !== "custom") {
      next.delete("from");
      next.delete("through");
    }
    setSearch(next, {
      replace: true,
      preventScrollReset: true,
      flushSync: true,
    });
  }
  return (
    <section
      className="demo-surface admin-filterbar"
      aria-label={tr("مرشحات التقرير", "Report filters")}
    >
      <div className="work-filters">
        <label className="demo-field">
          {tr("الفترة", "Period")}
          <select
            className="demo-input"
            value={filters.period}
            onChange={(event) => change("period", event.currentTarget.value)}
          >
            {periods.map((period, index) => (
              <option value={period} key={period}>
                {options[index]}
              </option>
            ))}
          </select>
        </label>
        <label className="demo-field">
          {tr("الفرع", "Branch")}
          <select
            className="demo-input"
            value={filters.branch}
            onChange={(event) => change("branch", event.currentTarget.value)}
          >
            <option value="">{tr("كل الفروع", "All branches")}</option>
            {snapshot.value.branches.map((row) => (
              <option value={row.id} key={row.id}>
                {row.name[language]}
              </option>
            ))}
          </select>
        </label>
        <label className="demo-field">
          {tr("المنتج", "Product")}
          <select
            className="demo-input"
            value={filters.product}
            onChange={(event) => change("product", event.currentTarget.value)}
          >
            <option value="">{tr("كل المنتجات", "All products")}</option>
            {snapshot.value.products.map((row) => (
              <option value={row.id} key={row.id}>
                {row.name[language]}
              </option>
            ))}
          </select>
        </label>
        <label className="demo-field">
          {tr("حالة الطلب", "Transaction status")}
          <select
            className="demo-input"
            value={filters.status}
            onChange={(event) => change("status", event.currentTarget.value)}
          >
            <option value="">{tr("كل الحالات", "All statuses")}</option>
            {purchaseStatuses.map((key) => (
              <option value={key} key={key}>
                {status(key)}
              </option>
            ))}
          </select>
        </label>
        {filters.period === "custom" && (
          <>
            <label className="demo-field">
              {tr("من تاريخ", "From date")}
              <input
                type="date"
                className="demo-input"
                value={search.get("from") ?? ""}
                onChange={(event) => change("from", event.currentTarget.value)}
              />
            </label>
            <label className="demo-field">
              {tr("لغاية تاريخ", "Through date")}
              <input
                type="date"
                className="demo-input"
                value={search.get("through") ?? ""}
                onChange={(event) =>
                  change("through", event.currentTarget.value)
                }
              />
            </label>
          </>
        )}
      </div>
      <p className="demo-help">
        {tr(
          "التواريخ بتوقيت الخليل. عدد الملفات والشهادات الحالية يعكس كل السجل.",
          "Dates use Hebron time. Registered profiles and current certificates use lifetime records.",
        )}
      </p>
      {filters.from && filters.through && !filters.invalid && (
        <p className="demo-help">
          {tr("من", "From")} <bdi>{filters.from}</bdi> {tr("إلى", "through")}{" "}
          <bdi>{filters.through}</bdi>
        </p>
      )}
      {filters.invalid && (
        <p className="demo-error" role="alert">
          {tr("اختار نطاق تاريخ صحيح.", "Choose a valid date range.")}
        </p>
      )}
      {search.size > 0 && (
        <button
          className="button button--outline"
          type="button"
          onClick={() =>
            setSearch("", {
              replace: true,
              preventScrollReset: true,
              flushSync: true,
            })
          }
        >
          {tr("صفّر المرشحات", "Reset filters")}
        </button>
      )}
    </section>
  );
}

export function MetricGrid({
  items,
}: {
  items: readonly (readonly [string, ReactNode, string?])[];
}) {
  return (
    <div className="work-overview admin-metrics">
      {items.map(([label, value, note]) => (
        <section
          className="demo-surface work-metric"
          key={label}
          aria-label={label}
        >
          <h2>{label}</h2>
          <strong>{value}</strong>
          {note && <p className="demo-help">{note}</p>}
        </section>
      ))}
    </div>
  );
}

type DataRow = { key: string; cells: readonly ReactNode[] };
export function DataTable({
  title,
  columns,
  rows,
  details,
  pageSize = 15,
}: {
  title: string;
  columns: readonly string[];
  rows: readonly DataRow[];
  details?: string;
  pageSize?: number;
}) {
  const { tr, number } = useWorkLocale();
  const heading = useId();
  const [page, setPage] = useState(0);
  const maxPage = Math.max(0, Math.ceil(rows.length / pageSize) - 1);
  const current = Math.min(page, maxPage);
  return (
    <section
      className="demo-surface admin-table-card"
      aria-labelledby={heading}
    >
      <h2 id={heading}>{title}</h2>
      {details && <p className="demo-help">{details}</p>}
      {rows.length ? (
        <>
          {/* eslint-disable jsx-a11y/no-noninteractive-tabindex -- Keyboard access for horizontally scrollable tables. */}
          <div
            className="admin-table-scroll"
            tabIndex={0}
            role="region"
            aria-label={title}
          >
            <table className="admin-table" aria-label={title}>
              <thead>
                <tr>
                  {columns.map((col) => (
                    <th scope="col" key={col}>
                      {col}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows
                  .slice(current * pageSize, (current + 1) * pageSize)
                  .map(({ key, cells }) => (
                    <tr key={key}>
                      {cells.map((cell, index) =>
                        index === 0 ? (
                          <th key={columns[index]} scope="row">
                            {cell}
                          </th>
                        ) : (
                          <td key={columns[index]}>{cell}</td>
                        ),
                      )}
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
          {/* eslint-enable jsx-a11y/no-noninteractive-tabindex */}
          {maxPage > 0 && (
            <div className="demo-actions admin-pagination">
              <button
                type="button"
                className="button button--outline"
                disabled={current === 0}
                onClick={() => setPage(current - 1)}
              >
                {tr("السابق", "Previous")}
              </button>
              <p role="status">
                {number(current + 1)} / {number(maxPage + 1)}
              </p>
              <button
                type="button"
                className="button button--outline"
                disabled={current >= maxPage}
                onClick={() => setPage(current + 1)}
              >
                {tr("التالي", "Next")}
              </button>
            </div>
          )}
        </>
      ) : (
        <p>
          {tr("ما في بيانات مطابقة لهالنطاق.", "No records in this scope.")}
        </p>
      )}
    </section>
  );
}
