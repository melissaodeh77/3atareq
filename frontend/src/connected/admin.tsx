import { useState, type FormEvent } from "react";
import { useMutation } from "@tanstack/react-query";
import { useLanguage } from "../i18n/context";
import type { ApiPage } from "../services/backendApi";
import {
  Failure,
  Panel,
  useRemote,
  useText,
  type Branch,
  type Product,
} from "./common";
import { money, receiptStatus, type Receipt } from "./purchases";
import { queryClient, request } from "./session";

type Metric = number | null;
type Count = { _id: string; count: number };
type Report = {
  period: { from: string; through: string; timezone: string };
  executive: Record<string, Metric>;
  comparison: {
    from: string;
    through: string;
    eligibleTransactions: Metric;
    recordedValueMinor: Metric;
    cookieTransactions: Metric;
  };
  funnel: Record<string, number>;
  purchases: {
    trend: (Count & { value: number })[];
    hours: { _id: number; count: number }[];
    products: {
      _id: string;
      transactions: number;
      quantity: number;
      attached: number;
      category: string;
      customers: number;
      repeatCustomers: number;
      value: number;
    }[];
    branches: (Count & {
      cookie: number;
      value: number;
      customers: number;
      firstCookies: number;
    })[];
    pairs: { _id: { drink: string; cookie: string }; count: number }[];
  };
  recommendations: Record<string, Metric> | null;
  feedback: {
    opportunities: number;
    responseRate: Metric;
    positiveRate: Metric;
    neutralRate: Metric;
    negativeRate: Metric;
    distribution?: Count[];
    improvement?: Count[];
    products?: (Count & { average: number })[];
    branches?: (Count & { average: number })[];
  };
  notifications: {
    generated: number;
    presented: number;
    opened: number;
    cta: number;
    openRate: Metric;
    ctaRate: Metric;
    nearbyPreferenceRate: Metric;
    promotionalPreferenceRate: Metric;
    branches: Count[];
    templates: Count[];
  };
  certificates: {
    counts: Count[];
    trend: Count[];
    historicallyIssued: number;
    approaching: number;
    eligibleCustomers: number;
    completionRate: Metric;
  };
  insights: { branchId: string; sample: number; attachment: number }[];
};
const funnelLabels = {
  coffee: ["عملاء اشتروا قهوة", "Coffee purchasers"],
  eligible: [
    "تولّد لهم اقتراح للكوكي الأولى",
    "First-trial suggestion generated",
  ],
  viewed: ["شافوا الاقتراح", "Viewed suggestion"],
  interacted: ["تفاعلوا مع الاقتراح", "Interacted with suggestion"],
  converted: ["أول شراء كوكي مرتبط بالنقر", "First cookie linked to a click"],
  repeat: ["كرروا شراء الكوكي", "Purchased cookies again"],
} as const;
const executiveLabels: Record<string, [string, string]> = {
  registered: ["العملاء المسجلون", "Registered customers"],
  active: ["العملاء النشطون", "Active customers"],
  eligibleTransactions: ["المشتريات المؤهلة", "Eligible transactions"],
  recordedValueMinor: ["قيمة المشتريات المسجلة", "Recorded purchase value"],
  cookieTransactions: ["مشتريات فيها كوكي", "Transactions with cookies"],
  cookieTrialRate: ["معدل شراء الكوكي", "Cookie trial rate"],
  cookieRepeatRate: ["معدل تكرار شراء الكوكي", "Cookie repeat rate"],
  recommendationClickRate: ["معدل نقر الاقتراحات", "Suggestion click rate"],
  recommendationConversionRate: [
    "معدل التحويل للفئات المكتملة",
    "Mature suggestion conversion",
  ],
  averageRating: ["متوسط التقييم", "Average rating"],
  activeCertificates: ["الشهادات السارية", "Active certificates"],
};
const recLabels: Record<string, [string, string]> = {
  generated: ["الاقتراحات المتولّدة", "Suggestions generated"],
  viewed: ["اقتراحات تمت مشاهدتها", "Unique suggestions viewed"],
  clicks: ["اقتراحات تم النقر عليها", "Unique suggestions clicked"],
  impressions: ["مرات الظهور المؤهلة", "Qualifying impressions"],
  saved: ["محفوظة", "Saved"],
  dismissed: ["مخفية", "Dismissed"],
  mature: ["اكتملت نافذة قياسها", "Mature cohort"],
  attributed: ["مشتريات مرتبطة", "Attributed purchases"],
  matureAttributed: [
    "اقتراحات مكتملة لها مشتريات مرتبطة",
    "Mature suggestions with purchases",
  ],
  first: ["أول شراء كوكي", "First cookie purchases"],
  repeat: ["شراء كوكي متكرر", "Repeat cookie purchases"],
  pair: ["مطابقة الاقتران", "Pairing matches"],
  clickThrough: ["مرتبطة بنقرة", "Click-through"],
  viewThrough: ["مرتبطة بمشاهدة", "View-through"],
  offer: ["مطابقة عرض توضيحي", "Demonstration offer matches"],
};

export function AdminDashboard() {
  const t = useText();
  const { language } = useLanguage();
  const [filter, setFilter] = useState("");
  const result = useRemote<Report>(`/admin/analytics${filter}`);
  const branches = useRemote<ApiPage<Branch>>("/admin/branches?limit=100");
  const products = useRemote<ApiPage<Product>>("/admin/products?limit=100");
  const label = (id: string) =>
    [...(branches.data?.items ?? []), ...(products.data?.items ?? [])].find(
      (row) => row.id === id,
    )?.name[language] ?? id;
  const csv = useMutation({
    mutationFn: () =>
      request<string>(`/admin/analytics/report${filter}`, {
        responseType: "text",
      }),
    onSuccess: async (data) => {
      const { downloadFile } = await import("../features/certificates/artwork");
      downloadFile(
        new Blob(["\ufeff", data], { type: "text/csv;charset=utf-8" }),
        "atareeq-analytics.csv",
      );
    },
  });
  const percent = (value: Metric) =>
    value === null
      ? t("غير متاح", "Unavailable")
      : new Intl.NumberFormat(language, {
          style: "percent",
          maximumFractionDigits: 1,
        }).format(value);
  const counts = (rows: { label: string; value: string | number }[]) => (
    <dl className="live-data">
      {rows.map((row) => (
        <div key={row.label}>
          <dt>{row.label}</dt>
          <dd>{row.value}</dd>
        </div>
      ))}
    </dl>
  );
  const report = result.data;
  return (
    <Panel title={t("لوحة التسويق", "Marketing dashboard")}>
      <form
        className="live-form"
        onSubmit={(event) => {
          event.preventDefault();
          const parameters = new URLSearchParams();
          for (const [key, value] of new FormData(event.currentTarget))
            if (String(value)) parameters.set(key, String(value));
          setFilter(parameters.size ? "?" + parameters : "");
        }}
      >
        <label>
          {t("من", "From")}
          <input type="date" name="from" />
        </label>
        <label>
          {t("إلى", "Through")}
          <input type="date" name="through" />
        </label>
        <label>
          {t("الفرع", "Branch")}
          <select name="branchId">
            <option value="">{t("كل الفروع", "All branches")}</option>
            {branches.data?.items.map((row) => (
              <option key={row.id} value={row.id}>
                {row.name[language]}
              </option>
            ))}
          </select>
        </label>
        <label>
          {t("المنتج", "Product")}
          <select name="productId">
            <option value="">{t("كل المنتجات", "All products")}</option>
            {products.data?.items.map((row) => (
              <option key={row.id} value={row.id}>
                {row.name[language]}
              </option>
            ))}
          </select>
        </label>
        <label>
          {t("الحالة", "Status")}
          <select name="status">
            <option value="completed">{t("مكتملة", "Completed")}</option>
            <option value="cancelled">{t("ملغاة", "Cancelled")}</option>
            <option value="refunded">{t("مستردّة", "Refunded")}</option>
          </select>
        </label>
        <div className="live-actions">
          <button>{t("اعرض التقرير", "Apply filters")}</button>
          <button
            type="button"
            disabled={csv.isPending || !report}
            onClick={() => csv.mutate()}
          >
            {t("تنزيل CSV", "Download CSV")}
          </button>
        </div>
      </form>
      <Failure
        error={result.error ?? csv.error ?? branches.error ?? products.error}
      />
      {result.isPending && (
        <p role="status">{t("جاري حساب المؤشرات…", "Calculating metrics…")}</p>
      )}
      {report && (
        <>
          <p dir="ltr">
            {report.period.from} – {report.period.through} ·{" "}
            {report.period.timezone}
          </p>
          {counts(
            Object.entries(executiveLabels).map(([key, copy]) => ({
              label: t(...copy),
              value:
                report.executive[key] === null
                  ? t("غير متاح", "Unavailable")
                  : key === "recordedValueMinor"
                    ? money(report.executive[key] ?? 0, "ILS", language)
                    : key.endsWith("Rate")
                      ? percent(report.executive[key] ?? null)
                      : typeof report.executive[key] === "number"
                        ? report.executive[key].toLocaleString(language, {
                            maximumFractionDigits: 2,
                          })
                        : "–",
            })),
          )}
          <section className="live-card">
            <h2>{t("من القهوة إلى الكوكي", "Coffee-to-cookie funnel")}</h2>
            <p>
              {t(
                "الحساب لكل عميل. ارتباط الشراء بالاقتراح يعتمد على ترتيب الأحداث داخل فترة التقرير.",
                "Counts are per customer. Purchase associations use chronological events in the reporting period.",
              )}
            </p>
            {Object.entries(funnelLabels).map(([key, copy], index, entries) => {
              const count = report.funnel[key] ?? 0;
              const previous = entries[index - 1]?.[0];
              const prior = previous ? (report.funnel[previous] ?? 0) : count;
              return (
                <label key={key} className="live-progress">
                  <span>
                    {t(copy[0], copy[1])} · {count}{" "}
                    {index > 0 &&
                      `· ${percent(prior ? count / prior : null)} · −${prior - count}`}
                  </span>
                  <progress
                    value={count}
                    max={Math.max(1, report.funnel.coffee ?? 0)}
                  />
                </label>
              );
            })}
            <p>
              {t(
                "تكرار الشراء من مجموعة القهوة",
                "Repeat conversion across the coffee cohort",
              )}{" "}
              ·{" "}
              {percent(
                report.funnel.coffee
                  ? (report.funnel.repeat ?? 0) / report.funnel.coffee
                  : null,
              )}
            </p>
            <p>
              {t("ارتباط بالمشاهدة", "View-through associations")} ·{" "}
              {report.funnel.viewThrough ?? 0}
            </p>
          </section>
          <h2>{t("مقارنة الفترة السابقة", "Previous-period comparison")}</h2>
          <p dir="ltr">
            {report.comparison.from} – {report.comparison.through}
          </p>
          {counts(
            (
              [
                "eligibleTransactions",
                "recordedValueMinor",
                "cookieTransactions",
              ] as const
            ).map((key) => ({
              label: t(...executiveLabels[key]!),
              value: percent(report.comparison[key]),
            })),
          )}
          <h2>{t("المشتريات حسب اليوم", "Purchases by day")}</h2>
          <ul className="live-list">
            {report.purchases.trend.map((row) => (
              <li key={row._id}>
                {row._id} · {row.count} · {money(row.value, "ILS", language)}
              </li>
            ))}
          </ul>
          {report.purchases.hours.length > 0 && (
            <details>
              <summary>
                {t("المشتريات حسب الساعة", "Purchases by business hour")}
              </summary>
              <ul className="live-list">
                {report.purchases.hours.map((row) => (
                  <li key={row._id}>
                    <bdi>{String(row._id).padStart(2, "0")}:00</bdi> ·{" "}
                    {row.count}
                  </li>
                ))}
              </ul>
            </details>
          )}
          <h2>
            {t("أداء المنتجات والفروع", "Product and branch performance")}
          </h2>
          <ul className="live-list">
            {report.purchases.products.map((row) => (
              <li key={row._id}>
                {label(row._id)} · {row.quantity} {t("قطعة", "units")} ·{" "}
                {row.transactions} {t("طلب", "transactions")} ·{" "}
                {money(row.value, "ILS", language)} · {row.repeatCustomers} /{" "}
                {row.customers} {t("عميل كرّر الشراء", "repeat customers")}
                {row.category === "drink" &&
                  ` · ${percent(row.transactions ? row.attached / row.transactions : null)} ${t("مع كوكي", "with cookies")}`}
              </li>
            ))}
            {report.purchases.branches.map((row) => (
              <li key={row._id}>
                {label(row._id)} · {row.count} {t("طلب", "transactions")} ·{" "}
                {percent(row.count ? row.cookie / row.count : null)}{" "}
                {t("مع كوكي", "with cookies")} · {row.customers}{" "}
                {t("عميل", "customers")} · {row.firstCookies}{" "}
                {t("أول شراء كوكي", "first-cookie purchases")} ·{" "}
                {money(row.value, "ILS", language)}
              </li>
            ))}
            {report.purchases.pairs.map((row) => (
              <li key={row._id.drink + ":" + row._id.cookie}>
                {label(row._id.drink)} + {label(row._id.cookie)} · {row.count}
              </li>
            ))}
          </ul>
          <h2>{t("الاقتراحات", "Suggestions")}</h2>
          {report.recommendations &&
            counts(
              Object.entries(recLabels).map(([key, copy]) => ({
                label: t(...copy),
                value: report.recommendations?.[key] ?? 0,
              })),
            )}
          {!report.recommendations && (
            <p>
              {t(
                "لا يوجد سجل اقتراحات لهذه الفترة.",
                "There are no suggestion records for this period.",
              )}
            </p>
          )}
          <h2>{t("التقييمات", "Feedback")}</h2>
          <p>
            {t("معدل الاستجابة", "Feedback response rate")} ·{" "}
            {percent(report.feedback.responseRate)} ·{" "}
            {report.feedback.opportunities}{" "}
            {t("فرصة تقييم", "review opportunities")}
          </p>
          {counts(
            (report.feedback.distribution ?? []).map((row) => ({
              label: `${row._id} / 5`,
              value: row.count,
            })),
          )}
          {counts([
            {
              label: t("تقييم إيجابي", "Positive ratings"),
              value: percent(report.feedback.positiveRate),
            },
            {
              label: t("تقييم محايد", "Neutral ratings"),
              value: percent(report.feedback.neutralRate),
            },
            {
              label: t("تقييم سلبي", "Negative ratings"),
              value: percent(report.feedback.negativeRate),
            },
          ])}
          {((report.feedback.products?.length ?? 0) > 0 ||
            (report.feedback.branches?.length ?? 0) > 0) && (
            <details>
              <summary>
                {t(
                  "متوسط التقييم حسب المنتج والفرع",
                  "Rating averages by product and branch",
                )}
              </summary>
              <ul className="live-list">
                {(
                  [
                    ["product", report.feedback.products],
                    ["branch", report.feedback.branches],
                  ] as const
                ).flatMap(([kind, rows]) =>
                  (rows ?? []).map((row) => (
                    <li key={kind + row._id}>
                      {label(row._id)} ·{" "}
                      {row.average.toLocaleString(language, {
                        maximumFractionDigits: 2,
                      })}{" "}
                      / 5 · {row.count} {t("تقييم", "ratings")}
                    </li>
                  )),
                )}
              </ul>
            </details>
          )}
          <h2>{t("الإشعارات", "Notifications")}</h2>
          {counts([
            {
              label: t("متولّدة", "Generated"),
              value: report.notifications.generated,
            },
            {
              label: t("ظهرت", "Presented"),
              value: report.notifications.presented,
            },
            {
              label: t("مفتوحة", "Opened"),
              value: report.notifications.opened,
            },
            { label: t("نقرات", "Actions"), value: report.notifications.cta },
            {
              label: t("معدل الفتح", "Open rate"),
              value: percent(report.notifications.openRate),
            },
            {
              label: t("معدل النقر", "Action rate"),
              value: percent(report.notifications.ctaRate),
            },
            {
              label: t("موافقة التذكيرات", "Nearby opt-in"),
              value: percent(report.notifications.nearbyPreferenceRate),
            },
            {
              label: t("موافقة الترويج", "Promotional opt-in"),
              value: percent(report.notifications.promotionalPreferenceRate),
            },
          ])}
          <p>
            {t("القناة المتاحة داخل التطبيق.", "In-app delivery is available.")}
          </p>
          {report.notifications.branches.length > 0 && (
            <ul className="live-list">
              {report.notifications.branches.map((row) => (
                <li key={row._id}>
                  {label(row._id)} · {row.count}
                </li>
              ))}
            </ul>
          )}
          {counts([
            {
              label: t("تذكيرات عامة", "Neutral reminders"),
              value:
                report.notifications.templates.find(
                  (row) => row._id === "nearby-branch",
                )?.count ?? 0,
            },
            {
              label: t("تذكيرات شخصية", "Personalized reminders"),
              value: report.notifications.templates
                .filter((row) => row._id !== "nearby-branch")
                .reduce((sum, row) => sum + row.count, 0),
            },
          ])}
          <h2>{t("الشهادات", "Certificates")}</h2>
          {counts(
            report.certificates.counts.map((row) => ({
              label:
                row._id === "issued"
                  ? t("سارية", "Active")
                  : t("موقوفة", "Revoked"),
              value: row.count,
            })),
          )}
          {counts([
            {
              label: t("إجمالي الشهادات التي صدرت", "Historically issued"),
              value: report.certificates.historicallyIssued,
            },
            {
              label: t(
                "عملاء عند ١٠ إلى ١٤ طلباً مؤهلاً",
                "Customers at 10–14 eligible purchases",
              ),
              value: report.certificates.approaching,
            },
            {
              label: t("إكمال محطة الـ١٥", "15-purchase milestone completion"),
              value: percent(report.certificates.completionRate),
            },
            {
              label: t(
                "عملاء لديهم طلب مؤهل",
                "Customers with eligible purchases",
              ),
              value: report.certificates.eligibleCustomers,
            },
          ])}
          <ul className="live-list">
            {report.certificates.trend.map((row) => (
              <li key={row._id}>
                {row._id} · {row.count} {t("شهادة صدرت", "certificates issued")}
              </li>
            ))}
          </ul>
          <h2>{t("ملاحظات تسويقية", "Marketing insights")}</h2>
          {!report.insights.length && (
            <p>
              {t(
                "العينة الحالية غير كافية للمقارنات المحددة.",
                "The current sample is insufficient for the configured comparisons.",
              )}
            </p>
          )}
          <ul className="live-list">
            {report.insights.map((row) => (
              <li key={row.branchId}>
                {label(row.branchId)} · {percent(row.attachment)} · {row.sample}{" "}
                {t("طلب", "transactions")}.{" "}
                {t(
                  "جرّب عرض اقتراح الكوكي مع القهوة وراقب نسبة الإضافة خلال فترة مماثلة.",
                  "Test showing a cookie pairing and observe attachment during a comparable period.",
                )}
              </li>
            ))}
          </ul>
        </>
      )}
    </Panel>
  );
}

type Staff = {
  id: string;
  displayName: string;
  email: string;
  branchIds: string[];
  status: string;
  canAdjust: boolean;
};
type Customer = {
  id: string;
  nickname: string | null;
  completedAt: string | null;
};
type Policy = {
  version: number;
  validityDays: number;
  attributionDays: number;
  avoidanceDays: number;
};
type Resource =
  | "products"
  | "branches"
  | "staff"
  | "customers"
  | "purchases"
  | "marketing-configuration";

export function AdminManagement() {
  const t = useText();
  const { language } = useLanguage();
  const [section, setSection] = useState<Resource>("products");
  const [page, setPage] = useState(1);
  const [edit, setEdit] = useState<Product | Branch | Staff | "new">();
  const [confirmation, setConfirmation] = useState<{
    route: `/${string}`;
    body: unknown;
    label: string;
  }>();
  const products = useRemote<ApiPage<Product>>(
    `/admin/products?page=${page}&limit=20`,
    section === "products",
  );
  const branches = useRemote<ApiPage<Branch>>(
    `/admin/branches?page=${page}&limit=20`,
    section === "branches",
  );
  const branchChoices = useRemote<ApiPage<Branch>>(
    "/admin/branches?limit=100",
    section === "staff",
  );
  const staff = useRemote<ApiPage<Staff>>(
    `/admin/staff?page=${page}&limit=20`,
    section === "staff",
  );
  const customers = useRemote<ApiPage<Customer>>(
    `/admin/customers?page=${page}&limit=20`,
    section === "customers",
  );
  const purchases = useRemote<ApiPage<Receipt>>(
    `/admin/purchases?page=${page}&limit=20`,
    section === "purchases",
  );
  const policy = useRemote<Policy>(
    "/admin/marketing-configuration",
    section === "marketing-configuration",
  );
  const current = {
    products,
    branches,
    staff,
    customers,
    purchases,
    "marketing-configuration": policy,
  }[section];
  const save = useMutation({
    mutationFn: ({
      route,
      method,
      body,
    }: {
      route: `/${string}`;
      method: "PATCH" | "POST";
      body: unknown;
    }) => request(route, { method, body }),
    onSuccess: () => {
      setEdit(undefined);
      setConfirmation(undefined);
      void queryClient.invalidateQueries({
        predicate: ({ queryKey }) => String(queryKey[1]).startsWith("/admin/"),
      });
    },
  });
  const active = edit && edit !== "new" ? edit : undefined;
  const catalog = active && "name" in active ? active : undefined;
  const operator = active && "displayName" in active ? active : undefined;
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const values = new FormData(event.currentTarget);
    const get = (key: string) => String(values.get(key) ?? "").trim();
    if (section === "staff") {
      const body = {
        displayName: get("displayName"),
        branches: values.getAll("branch"),
        canAdjust: values.has("canAdjust"),
      };
      save.mutate(
        active
          ? { route: `/admin/staff/${active.id}`, method: "PATCH", body }
          : {
              route: "/admin/staff",
              method: "POST",
              body: { ...body, email: get("email"), password: get("password") },
            },
      );
      return;
    }
    if (section !== "products" && section !== "branches") return;
    const names = { nameAr: get("nameAr"), nameEn: get("nameEn") };
    const branchVerification = values.has("verified")
      ? {
          coordinateStatus: "verified",
          coordinateSource: get("coordinateSource"),
          coordinates: {
            latitude: Number(get("latitude")),
            longitude: Number(get("longitude")),
          },
        }
      : {};
    const body =
      section === "products"
        ? {
            ...names,
            priceMinorUnits: Number(get("price")),
            ...(!active ? { category: get("category") } : {}),
          }
        : { ...names, ...branchVerification };
    if (
      section === "branches" &&
      values.has("verified") &&
      (!get("latitude") || !get("longitude") || !get("coordinateSource"))
    ) {
      event.currentTarget.reportValidity();
      return;
    }
    save.mutate(
      active
        ? { route: `/admin/${section}/${active.id}`, method: "PATCH", body }
        : {
            route: `/admin/${section}`,
            method: "POST",
            body: { ...body, slug: get("slug"), active: false },
          },
    );
  };
  return (
    <Panel title={t("إدارة عَ الطريق", "Atareeq management")}>
      <label className="live-form">
        {t("القسم", "Section")}
        <select
          value={section}
          onChange={(event) => {
            setSection(event.target.value as Resource);
            setPage(1);
            setEdit(undefined);
            setConfirmation(undefined);
            save.reset();
          }}
        >
          <option value="products">{t("المنتجات", "Products")}</option>
          <option value="branches">{t("الفروع", "Branches")}</option>
          <option value="staff">{t("الموظفون", "Staff")}</option>
          <option value="customers">{t("العملاء", "Customers")}</option>
          <option value="purchases">{t("المشتريات", "Purchases")}</option>
          <option value="marketing-configuration">
            {t("سياسة التسويق", "Marketing policy")}
          </option>
        </select>
      </label>
      <Failure error={current.error ?? save.error ?? branchChoices.error} />
      {current.isPending && (
        <p role="status">{t("جاري التحميل…", "Loading…")}</p>
      )}
      {save.isSuccess && (
        <p role="status">{t("تم حفظ التغيير.", "Change saved.")}</p>
      )}
      {["products", "branches", "staff"].includes(section) && (
        <button onClick={() => setEdit("new")}>{t("إضافة", "Add")}</button>
      )}
      {(
        (section === "products"
          ? products.data?.items
          : section === "branches"
            ? branches.data?.items
            : []) ?? []
      ).map((row) => (
        <article key={row.id} className="live-card">
          <h2>
            {row.name[language]} ·{" "}
            {row.active ? t("نشط", "Active") : t("غير نشط", "Inactive")}
          </h2>
          <div className="live-actions">
            <button onClick={() => setEdit(row)}>{t("تعديل", "Edit")}</button>
            <button
              onClick={() =>
                setConfirmation({
                  route:
                    section === "products"
                      ? `/admin/products/${row.id}/status`
                      : `/admin/branches/${row.id}`,
                  body: { active: !row.active },
                  label: row.name[language],
                })
              }
            >
              {row.active ? t("عطّل", "Deactivate") : t("فعّل", "Activate")}
            </button>
          </div>
        </article>
      ))}
      {section === "staff" &&
        staff.data?.items.map((row) => (
          <article key={row.id} className="live-card">
            <h2>{row.displayName}</h2>
            <p dir="ltr">{row.email}</p>
            <div className="live-actions">
              <button onClick={() => setEdit(row)}>{t("تعديل", "Edit")}</button>
              <button
                onClick={() =>
                  setConfirmation({
                    route: `/admin/staff/${row.id}`,
                    body: {
                      status: row.status === "active" ? "disabled" : "active",
                    },
                    label: row.displayName,
                  })
                }
              >
                {row.status === "active"
                  ? t("عطّل", "Deactivate")
                  : t("فعّل", "Activate")}
              </button>
            </div>
          </article>
        ))}
      {confirmation && (
        <div className="live-card">
          <p>
            {t("تأكيد تغيير الحالة", "Confirm status change")} ·{" "}
            {confirmation.label}
          </p>
          <div className="live-actions">
            <button
              disabled={save.isPending}
              onClick={() => save.mutate({ ...confirmation, method: "PATCH" })}
            >
              {t("تأكيد", "Confirm")}
            </button>
            <button onClick={() => setConfirmation(undefined)}>
              {t("إلغاء", "Cancel")}
            </button>
          </div>
        </div>
      )}
      {edit && (
        <form
          key={active?.id ?? "new"}
          className="live-form live-card"
          onSubmit={submit}
        >
          {section === "staff" ? (
            <>
              {!active && (
                <>
                  <label>
                    {t("البريد", "Email")}
                    <input name="email" dir="ltr" type="email" required />
                  </label>
                  <label>
                    {t("كلمة مرور أولية", "Initial password")}
                    <input
                      name="password"
                      type="password"
                      autoComplete="new-password"
                      minLength={12}
                      maxLength={128}
                      required
                    />
                  </label>
                </>
              )}
              <label>
                {t("الاسم", "Display name")}
                <input
                  name="displayName"
                  defaultValue={operator?.displayName}
                  maxLength={80}
                  required
                />
              </label>
              <fieldset>
                <legend>{t("الفروع المخصصة", "Assigned branches")}</legend>
                {branchChoices.data?.items.map((row) => (
                  <label className="live-toggle" key={row.id}>
                    <input
                      name="branch"
                      value={row.id}
                      type="checkbox"
                      defaultChecked={operator?.branchIds.includes(row.id)}
                    />
                    {row.name[language]}
                  </label>
                ))}
              </fieldset>
              <label className="live-toggle">
                <input
                  name="canAdjust"
                  type="checkbox"
                  defaultChecked={operator?.canAdjust}
                />
                {t("صلاحية الإلغاء والاسترداد", "Can cancel and refund")}
              </label>
            </>
          ) : (
            <>
              {!active && (
                <label>
                  {t("معرّف", "Slug")}
                  <input
                    name="slug"
                    dir="ltr"
                    pattern="[a-z0-9-]{2,80}"
                    required
                  />
                </label>
              )}
              <label>
                {t("الاسم بالعربية", "Arabic name")}
                <input
                  name="nameAr"
                  defaultValue={catalog?.name.ar}
                  maxLength={90}
                  required
                />
              </label>
              <label>
                {t("الاسم بالإنجليزية", "English name")}
                <input
                  name="nameEn"
                  defaultValue={catalog?.name.en}
                  maxLength={90}
                  required
                />
              </label>
              {section === "products" && (
                <>
                  {!active && (
                    <label>
                      {t("الفئة", "Category")}
                      <select name="category">
                        <option value="drink">{t("مشروب", "Drink")}</option>
                        <option value="cookie">{t("كوكي", "Cookie")}</option>
                      </select>
                    </label>
                  )}
                  <label>
                    {t("السعر بأغورة", "Price in agorot")}
                    <input
                      name="price"
                      type="number"
                      min={1}
                      defaultValue={
                        active && "priceMinorUnits" in active
                          ? active.priceMinorUnits
                          : undefined
                      }
                      required
                    />
                  </label>
                </>
              )}
              {section === "branches" && (
                <fieldset>
                  <legend>
                    {t("توثيق موقع الفرع", "Verify branch coordinates")}
                  </legend>
                  <label className="live-toggle">
                    <input type="checkbox" name="verified" />
                    {t(
                      "الإحداثيات مراجعة ومعتمدة",
                      "Coordinates reviewed and approved",
                    )}
                  </label>
                  <label>
                    {t("خط العرض", "Latitude")}
                    <input
                      name="latitude"
                      type="number"
                      min={-90}
                      max={90}
                      step="any"
                      defaultValue={
                        active && "coordinates" in active
                          ? active.coordinates?.latitude
                          : undefined
                      }
                    />
                  </label>
                  <label>
                    {t("خط الطول", "Longitude")}
                    <input
                      name="longitude"
                      type="number"
                      min={-180}
                      max={180}
                      step="any"
                      defaultValue={
                        active && "coordinates" in active
                          ? active.coordinates?.longitude
                          : undefined
                      }
                    />
                  </label>
                  <label>
                    {t("مصدر التوثيق", "Verification source")}
                    <input name="coordinateSource" maxLength={120} />
                  </label>
                </fieldset>
              )}
            </>
          )}
          <div className="live-actions">
            <button disabled={save.isPending}>{t("حفظ", "Save")}</button>
            <button type="button" onClick={() => setEdit(undefined)}>
              {t("إلغاء", "Cancel")}
            </button>
          </div>
        </form>
      )}
      {section === "customers" && (
        <ul className="live-list">
          {customers.data?.items.map((row) => (
            <li key={row.id}>
              {row.nickname ?? t("عميل", "Customer")} ·{" "}
              {row.completedAt
                ? t("أكمل التسجيل", "Onboarded")
                : t("قيد التسجيل", "Onboarding")}
            </li>
          ))}
        </ul>
      )}
      {section === "purchases" && (
        <ul className="live-list">
          {purchases.data?.items.map((row) => (
            <li key={row.id}>
              <details>
                <summary>
                  {row.reference} · {row.branch.name[language]} ·{" "}
                  {receiptStatus(row.status, t)}
                </summary>
                <p>{money(row.totalMinorUnits, row.currency, language)}</p>
                <ul>
                  {row.items.map((item) => (
                    <li key={item.productId}>
                      {item.name[language]} × {item.quantity}
                    </li>
                  ))}
                </ul>
              </details>
            </li>
          ))}
        </ul>
      )}
      {section === "marketing-configuration" && policy.data && (
        <form
          key={policy.data.version}
          className="live-form"
          onSubmit={(event) => {
            event.preventDefault();
            if (!policy.data) return;
            const values = new FormData(event.currentTarget);
            save.mutate({
              route: "/admin/marketing-configuration",
              method: "PATCH",
              body: {
                expectedVersion: policy.data.version,
                validityDays: Number(values.get("validityDays")),
                attributionDays: Number(values.get("attributionDays")),
                avoidanceDays: Number(values.get("avoidanceDays")),
              },
            });
          }}
        >
          <p>
            {t("الإصدار", "Version")} {policy.data.version}
          </p>
          <label>
            {t("صلاحية الاقتراح بالأيام", "Suggestion validity in days")}
            <input
              name="validityDays"
              type="number"
              min={1}
              max={30}
              defaultValue={policy.data.validityDays}
              required
            />
          </label>
          <label>
            {t("نافذة الارتباط بالأيام", "Attribution window in days")}
            <input
              name="attributionDays"
              type="number"
              min={1}
              max={30}
              defaultValue={policy.data.attributionDays}
              required
            />
          </label>
          <label>
            {t(
              "مدة تجنب الكوكي بعد تقييم سلبي",
              "Cookie avoidance after negative feedback",
            )}
            <input
              name="avoidanceDays"
              type="number"
              min={1}
              max={90}
              defaultValue={policy.data.avoidanceDays}
              required
            />
          </label>
          <button disabled={save.isPending}>
            {t("احفظ إصداراً جديداً", "Save new version")}
          </button>
        </form>
      )}
      <div className="live-actions">
        {page > 1 && (
          <button onClick={() => setPage(page - 1)}>
            {t("السابق", "Previous")}
          </button>
        )}
        {current.data && "hasMore" in current.data && current.data.hasMore && (
          <button onClick={() => setPage(page + 1)}>
            {t("التالي", "Next")}
          </button>
        )}
      </div>
    </Panel>
  );
}
