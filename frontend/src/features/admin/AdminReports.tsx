import { useState } from "react";
import { downloadFile } from "../certificates/artwork";
import {
  reportColumns,
  reportKinds,
  reportValues,
  safeCsv,
} from "../analytics/reports";
import type { ReportKind } from "../analytics/reports";
import type { Dashboard } from "../analytics/selectors";
import { oneOf } from "../purchases/purchase";
import { DataTable, useAdminLocale } from "./AdminData";

export function AdminReports({ data }: { data: Dashboard }) {
  const { tr, date, product, branch } = useAdminLocale();
  const [kind, setKind] = useState<ReportKind>("summary");
  const { filters } = data;
  const titles = [
    tr("ملخص التسويق", "Executive marketing summary"),
    tr("العملاء", "Customer analytics"),
    tr("الطلبات", "Purchase analytics"),
    tr("المنتجات", "Product performance"),
    tr("الفروع", "Branch performance"),
    tr("مسار تجربة الكوكيز", "Cookie conversion funnel"),
    tr("الاقتراحات", "Recommendation performance"),
    tr("التقييمات", "Feedback and satisfaction"),
    tr("الإشعارات", "Notifications"),
    tr("الشهادات", "Certificates"),
  ];
  const title = titles[reportKinds.indexOf(kind)] ?? tr("التقرير", "Report");
  const range =
    filters.from || filters.through
      ? (filters.from || "…") + " — " + (filters.through || "…")
      : tr("كل الوقت", "All time");
  const detail = tr(
    "القيمة مسجّلة تجريبيًا. النسب تستخدم العينات المؤهّلة حسب النطاق الظاهر.",
    "Recorded demonstration values. Rates use the eligible samples in the selected scope.",
  );
  const columns = reportColumns(kind);
  const rows = reportValues(data, kind).map((row) =>
    row.map((cell, index) =>
      index === 0 && typeof cell === "string"
        ? kind === "products"
          ? product(cell)
          : kind === "branches"
            ? branch(cell)
            : cell
        : cell,
    ),
  );
  function csv() {
    const bytes = safeCsv([
      [title, tr("بيانات تجريبية", "Demonstration data")],
      [tr("وقت التوليد", "Generated at"), new Date().toISOString()],
      [tr("الفترة", "Period"), range],
      [tr("الفرع", "Branch"), filters.branch ? branch(filters.branch) : ""],
      [
        tr("المنتج", "Product"),
        filters.product ? product(filters.product) : "",
      ],
      [tr("الحالة", "Transaction status"), filters.status],
      [detail],
      [],
      columns,
      ...rows,
    ]);
    downloadFile(
      new Blob([bytes], { type: "text/csv;charset=utf-8" }),
      "atareeq-" + kind + ".csv",
    );
  }
  return (
    <>
      <section className="demo-surface admin-report-controls">
        <label className="demo-field">
          {tr("نوع التقرير", "Report category")}
          <select
            className="demo-input"
            value={kind}
            onChange={(event) => {
              if (oneOf(reportKinds, event.currentTarget.value))
                setKind(event.currentTarget.value);
            }}
          >
            {reportKinds.map((key, index) => (
              <option key={key} value={key}>
                {titles[index]}
              </option>
            ))}
          </select>
        </label>
        <div className="demo-actions">
          <button
            className="button button--primary"
            type="button"
            onClick={csv}
          >
            {tr("نزّل CSV", "Download CSV")}
          </button>
          <button
            className="button button--outline"
            type="button"
            onClick={() => window.print()}
          >
            {tr("اطبع التقرير", "Print report")}
          </button>
        </div>
      </section>
      <article className="admin-report" data-print-report>
        <header className="demo-surface">
          <h2>{title}</h2>
          <p>
            {tr("بيانات تجريبية", "Demonstration data")} · <bdi>{range}</bdi>
          </p>
          <p>
            {tr("وقت التقرير", "Report time")} ·{" "}
            <bdi>{date(new Date().toISOString())}</bdi>
          </p>
          <p>{detail}</p>
        </header>
        <DataTable
          key={kind}
          title={tr("نتائج التقرير", "Report values")}
          columns={columns}
          pageSize={25}
          rows={rows.map((cells, index) => ({
            key: String(index),
            cells: cells.map((cell) => cell ?? "—"),
          }))}
        />
        <table className="admin-print-only" aria-label={title}>
          <thead>
            <tr>
              {columns.map((name) => (
                <th key={name}>{name}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row, index) => (
              <tr key={index}>
                {row.map((cell, col) => (
                  <td key={col}>{cell ?? "—"}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </article>
    </>
  );
}
