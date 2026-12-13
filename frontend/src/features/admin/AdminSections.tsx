import { lazy, Suspense, useState } from "react";
import { Link, useLocation } from "react-router";
import type { Dashboard } from "../analytics/selectors";
import { customerTaste, rate } from "../analytics/selectors";
import { marketingInsights } from "../analytics/insights";
import { useFeedbackRepository } from "../feedback/context";
import { chronological } from "../purchases/purchase";
import { ActionLink } from "../../components/ui";
import { DataTable, MetricGrid, useAdminLocale } from "./AdminData";

const AdminTrend = lazy(() =>
  import("./AdminCharts").then((module) => ({ default: module.AdminTrend })),
);

export function Funnel({ data }: { data: Dashboard }) {
  const { tr, number, percent } = useAdminLocale();
  const labels = [
    tr("عملاء اشتروا قهوة", "Coffee customers"),
    tr("ظهر لهم اقتراح تجربة أولى", "First-trial recommendation generated"),
    tr("شافوا اقتراح التجربة", "Qualified impression"),
    tr("ضغطوا الاقتراح بعد المشاهدة", "Click after impression"),
    tr("أول طلب كوكيز مرتبط بالضغط", "Attributed first cookie purchase"),
    tr("رجعوا طلبوا كوكيز", "Later cookie purchase"),
  ];
  const base = data.funnel[0]?.count ?? 0;
  return (
    <section className="demo-surface admin-funnel">
      <h2>
        {tr("من فنجان القهوة لأول كوكيز", "From coffee to the first cookie")}
      </h2>
      <p>
        {tr(
          "مسار عملاء متتابع من المشاهدة إلى الضغط والطلب داخل النطاق.",
          "An ordered customer cohort from impression to click and purchase in the selected scope.",
        )}
      </p>
      {base > 0 ? (
        <ol>
          {data.funnel.map((row, index) => (
            <li key={labels[index]}>
              <span>{labels[index]}</span>
              <strong>{number(row.count)}</strong>
              <div role="presentation" className="admin-funnel-track">
                <span
                  style={{
                    inlineSize: Math.round((row.count / base) * 100) + "%",
                  }}
                />
              </div>
              {index > 0 && (
                <small>
                  {percent(row.rate)} · {number(row.drop)}{" "}
                  {tr("لم ينتقلوا", "did not advance")}
                </small>
              )}
            </li>
          ))}
        </ol>
      ) : (
        <p className="demo-help">
          {tr(
            "ما في عينة قهوة مؤهّلة بهاي الفترة.",
            "No eligible coffee customer cohort in this scope.",
          )}
        </p>
      )}
      <p className="demo-help">
        {tr("التحويل الكلي", "Overall progression")} ·{" "}
        {percent(rate(data.funnel.at(-1)?.count ?? 0, base))}
      </p>
      <p className="demo-help">
        {tr(
          "عمليات شراء مرتبطة بالمشاهدة",
          "View-through purchase associations",
        )}{" "}
        · {number(data.recommendation.viewThrough)}
      </p>
    </section>
  );
}

function Insights({ data }: { data: Dashboard }) {
  const { tr, number, percent, product, branch } = useAdminLocale();
  const { search } = useLocation();
  const results = marketingInsights(data);
  const notes = [
    results.coffee && {
      href: "products",
      observation:
        tr("الطلبات دون كوكيز", "Transactions without cookies") +
        " · " +
        product(results.coffee.id) +
        " · " +
        number(results.coffee.transactions - results.coffee.attached) +
        " / " +
        number(results.coffee.transactions),
      action: tr(
        "جرّب اقتراح كوكيز مع هالمشروب.",
        "Test a relevant cookie pairing with this drink.",
      ),
    },
    results.branch && {
      href: "branches",
      observation:
        branch(results.branch.id) +
        " · " +
        percent(results.branch.attachment) +
        " · " +
        number(results.branch.drinks) +
        " " +
        tr("طلب مشروب", "drink transactions"),
      action: tr(
        "راجع فرص عرض الكوكيز بهالفرع.",
        "Review cookie pairing opportunities at this branch.",
      ),
    },
    results.retention && {
      href: "products",
      observation:
        product(results.retention.id) +
        " · " +
        percent(results.retention.repeatRate) +
        " · " +
        number(results.retention.customers) +
        " " +
        tr("عميل", "customers"),
      action: tr(
        "راجع تكرار الطلب قبل تجربة حملة.",
        "Review repeat behavior before designing a promotion.",
      ),
    },
    results.satisfaction && {
      href: "feedback",
      observation:
        product(results.satisfaction.product) +
        " · " +
        results.satisfaction.reason.code +
        " · " +
        number(results.satisfaction.reason.count) +
        " / " +
        number(results.satisfaction.sample),
      action: tr(
        "راجع سبب التحسين المتكرر.",
        "Review the recurring structured improvement reason.",
      ),
    },
    results.recommendation && {
      href: "recommendations",
      observation:
        results.recommendation.label +
        " · " +
        percent(results.recommendation.clickRate) +
        " / " +
        percent(results.recommendation.conversionRate) +
        " · " +
        number(results.recommendation.viewed),
      action: tr(
        "راجع العلاقة بين التفاعل والشراء.",
        "Review the gap between engagement and attributed purchases.",
      ),
    },
    results.certificate > 0 && {
      href: "certificates",
      observation:
        number(results.certificate) +
        " " +
        tr("عميل اقترب من ١٥ طلب", "customers approaching 15 visits"),
      action: tr(
        "تابع تقدمهم نحو الشهادة.",
        "Track progress toward the certificate.",
      ),
    },
  ].filter((row) => Boolean(row));
  return (
    <section className="demo-surface admin-insights">
      <h2>{tr("فرص تستحق المراجعة", "Opportunities to review")}</h2>
      <p className="demo-help">
        {tr(
          "ملاحظات وصفية ضمن نطاق التقرير. معظم المقارنات تبدأ من عينة ٢٠.",
          "Descriptive signals for this report. Most comparisons require at least 20 observations.",
        )}
      </p>
      {!notes.length && (
        <p>
          {tr(
            "العينة الحالية صغيرة لعرض فرص مقارنة.",
            "The current sample is too small for comparative insights.",
          )}
        </p>
      )}
      <ul>
        {notes.map(
          (note, index) =>
            note && (
              <li key={note.href + index}>
                <strong>{note.observation}</strong>
                <p>{note.action}</p>
                <Link
                  className="work-text-link"
                  to={"/admin/" + note.href + search}
                >
                  {tr("شوف البيانات", "View evidence")}
                </Link>
              </li>
            ),
        )}
      </ul>
    </section>
  );
}

function CountBars({
  title,
  rows,
  unit,
}: {
  title: string;
  rows: readonly (readonly [string, number])[];
  unit: string;
}) {
  const { tr, number } = useAdminLocale();
  const max = Math.max(1, ...rows.map(([, count]) => count));
  return (
    <section className="demo-surface admin-count-bars">
      <h2>{title}</h2>
      <p className="demo-help">{unit}</p>
      {rows.length ? (
        <ol>
          {rows.map(([label, count]) => (
            <li key={label}>
              <span>{label}</span>
              <strong>{number(count)}</strong>
              <div className="admin-funnel-track" aria-hidden="true">
                <span
                  style={{ inlineSize: Math.round((count / max) * 100) + "%" }}
                />
              </div>
            </li>
          ))}
        </ol>
      ) : (
        <p>{tr("ما في سجلات ضمن الفترة.", "No records in this scope.")}</p>
      )}
      {rows.length > 0 && (
        <details>
          <summary>{tr("بيانات الرسم", "Chart data")}</summary>
          <DataTable
            title={tr("قيم الرسم", "Chart values")}
            columns={[tr("المجموعة", "Group"), unit]}
            rows={rows.map(([label, count]) => ({
              key: label,
              cells: [label, number(count)],
            }))}
          />
        </details>
      )}
    </section>
  );
}
export function Executive({ data }: { data: Dashboard }) {
  const { tr, number, amount, percent, decimal, product, branch, segment } =
    useAdminLocale();
  return (
    <>
      {!data.registered && (
        <section className="demo-surface">
          <h2>{tr("لوحة التجربة فاضية", "Your demo dashboard is empty")}</h2>
          <p>
            {tr(
              "سجّل ملف وطلبات تجريبية لتظهر تحليلاتها هون.",
              "Record demo profiles and purchases to see their analytics here.",
            )}
          </p>
        </section>
      )}
      <MetricGrid
        items={[
          [
            tr("الملفات المسجّلة", "Registered profiles"),
            number(data.registered),
            tr("كل السجل", "Lifetime"),
          ],
          [
            tr("العملاء النشطون", "Active customers"),
            number(data.active),
            tr("طلب مؤهّل بالفترة", "Eligible visit in scope"),
          ],
          [
            tr("الطلبات المؤهّلة", "Eligible transactions"),
            number(data.eligible.length),
            data.comparison
              ? tr("الفترة السابقة ", "Previous equivalent period ") +
                number(data.comparison.count)
              : tr("لا توجد مقارنة سابقة", "Previous comparison unavailable"),
          ],
          [
            tr("قيمة الطلبات المؤهّلة", "Eligible recorded value"),
            amount(data.value),
            data.comparison
              ? tr("الفترة السابقة ", "Previous equivalent period ") +
                amount(data.comparison.value)
              : tr("قيمة مسجلة في التجربة", "Recorded demo value"),
          ],
          [tr("تجربة الكوكيز", "Cookie trial rate"), percent(data.trialRate)],
          [tr("تكرار الكوكيز", "Cookie repeat rate"), percent(data.repeatRate)],
          [
            tr("تحويل الاقتراحات", "Recommendation conversion"),
            percent(
              data.recommendation.viewed
                ? data.recommendation.conversionRate
                : null,
            ),
          ],
          [
            tr("متوسط تقييم الكوكيز", "Average cookie rating"),
            decimal(data.feedback.average),
            number(data.feedback.count) + " " + tr("تقييم", "ratings"),
          ],
          [
            tr("الشهادات السارية", "Current certificates"),
            number(data.certificates.issued),
            tr("كل السجل", "Lifetime"),
          ],
        ]}
      />
      <div className="admin-analysis-grid">
        <Suspense
          fallback={
            <p role="status">{tr("عم نحمّل الرسم…", "Loading chart…")}</p>
          }
        >
          <AdminTrend data={data.timeline} />
        </Suspense>
        <Funnel data={data} />
      </div>
      <div className="admin-analysis-grid">
        <CountBars
          title={tr("المشروبات والكوكيز", "Coffee and cookies")}
          unit={tr("طلبات", "Transactions")}
          rows={[
            [tr("فيها مشروب", "With drinks"), data.coffee],
            [tr("فيها كوكيز", "With cookies"), data.cookies],
          ]}
        />
        <CountBars
          title={tr("الكوكيز الأكثر طلبًا", "Top cookie products")}
          unit={tr("قطع", "Units")}
          rows={data.products
            .filter(({ category }) => category === "cookie")
            .slice(0, 6)
            .map((row) => [product(row.id), row.quantity])}
        />
        <CountBars
          title={tr("مقارنة الفروع", "Branch comparison")}
          unit={tr("طلبات مؤهّلة", "Eligible transactions")}
          rows={data.branches.map((row) => [branch(row.id), row.count])}
        />
        <CountBars
          title={tr("توقيت الطلبات", "Time of day")}
          unit={tr("طلبات", "Transactions")}
          rows={data.times.map((row) => [
            {
              morning: tr("صباح", "Morning"),
              midday: tr("ظهر", "Midday"),
              afternoon: tr("بعد الظهر", "Afternoon"),
              evening: tr("مسا", "Evening"),
              night: tr("ليل", "Night"),
            }[row.key] ?? row.key,
            row.count,
          ])}
        />
        <CountBars
          title={tr("مراحل العملاء", "Customer lifecycle")}
          unit={tr("عملاء", "Customers")}
          rows={data.segments.map((row) => [segment(row.key), row.count])}
        />
        <Insights data={data} />
      </div>
    </>
  );
}

export function Customers({
  data,
  customerId,
}: {
  data: Dashboard;
  customerId?: string;
}) {
  const { tr, number, percent, date, product, segment, status } =
    useAdminLocale();
  const { search } = useLocation();
  const [query, setQuery] = useState("");
  const [group, setGroup] = useState("");
  const selected = data.customers.find(
    ({ profile }) => profile.id === customerId,
  );
  if (customerId)
    return selected ? (
      <CustomerDetail key={customerId} row={selected} />
    ) : (
      <p className="demo-surface">
        {tr("الملف مش موجود.", "Customer record unavailable.")}
      </p>
    );
  const subset = data.customers.filter(
    ({ profile, segment, selected: inScope }) =>
      (!group || segment === group) &&
      (!(
        data.filters.branch ||
        data.filters.product ||
        data.filters.period !== "all" ||
        data.filters.status
      ) ||
        inScope.length > 0) &&
      ((profile.nickname ?? "") + " " + profile.id)
        .toLowerCase()
        .includes(query.trim().toLowerCase()),
  );
  const preferenceRows = (observed: boolean) => {
    const tally = new Map<string, number>();
    for (const row of subset) {
      const id = observed
        ? row.behavior.favoriteDrink?.item.productId
        : row.profile.declared.favoriteDrink;
      if (id) tally.set(id, (tally.get(id) ?? 0) + 1);
    }
    return [...tally]
      .sort((a, b) => b[1] - a[1])
      .map(([id, count]) => ({ key: id, cells: [product(id), number(count)] }));
  };
  return (
    <>
      <MetricGrid
        items={[
          [tr("النشطون", "Active in period"), number(data.active)],
          [
            tr(
              "متوسط الطلبات للعملاء النشطين",
              "Purchases per active customer",
            ),
            data.active ? number(data.eligible.length / data.active) : "—",
          ],
          [
            tr("العملاء المتكررون", "Repeat customer rate"),
            percent(data.repeatCustomerRate),
          ],
          [
            tr("الموافقة على التخصيص", "Personalization opt-in"),
            percent(data.optIn),
          ],
        ]}
      />
      <MetricGrid
        items={[
          [
            tr(
              "تفضيل تذكير الفروع مستقبلاً",
              "Future branch reminder preference",
            ),
            percent(data.locationPreference),
          ],
          [
            tr("تفضيل العروض مستقبلاً", "Future promotion preference"),
            percent(data.promotionPreference),
          ],
        ]}
      />
      <section className="demo-surface work-filters">
        <label className="demo-field">
          {tr("ابحث بالاسم أو المرجع", "Find by nickname or reference")}
          <input
            type="search"
            className="demo-input"
            value={query}
            onChange={(event) => setQuery(event.currentTarget.value)}
          />
        </label>
        <label className="demo-field">
          {tr("المرحلة", "Segment")}
          <select
            className="demo-input"
            value={group}
            onChange={(event) => setGroup(event.currentTarget.value)}
          >
            <option value="">{tr("الكل", "All")}</option>
            {data.segments.map(({ key }) => (
              <option key={key} value={key}>
                {segment(key)}
              </option>
            ))}
          </select>
        </label>
      </section>
      <DataTable
        key={query + group}
        title={tr("دليل العملاء التجريبيين", "Demo customer directory")}
        details={tr(
          "المرحلة والعداد والشهادة من كامل سجل العميل.",
          "Lifecycle, visit totals and certificates reflect each customer’s lifetime history.",
        )}
        columns={[
          tr("العميل", "Customer"),
          tr("المرحلة", "Segment"),
          tr("المؤهّل", "Eligible"),
          tr("طلبات كوكيز", "Cookie visits"),
          tr("آخر طلب", "Last eligible"),
          tr("الشهادة", "Certificate"),
        ]}
        rows={subset.map(
          ({ profile, behavior, segment: code, certificate }) => ({
            key: profile.id,
            cells: [
              <Link
                className="work-text-link"
                to={"/admin/customers/" + profile.id + search}
              >
                {profile.nickname ?? profile.id.slice(-12)}
              </Link>,
              segment(code),
              number(behavior.count),
              number(behavior.cookiePurchaseCount),
              behavior.latestPurchase
                ? date(behavior.latestPurchase.purchasedAt)
                : "—",
              certificate ? status(certificate.status) : "—",
            ],
          }),
        )}
      />
      <div className="admin-analysis-grid">
        <DataTable
          title={tr("المشروب المعلن", "Declared drinks")}
          columns={[tr("المشروب", "Drink"), tr("العملاء", "Customers")]}
          rows={preferenceRows(false)}
        />
        <DataTable
          title={tr("المشروب المرصود", "Observed drinks")}
          columns={[tr("المشروب", "Drink"), tr("العملاء", "Customers")]}
          rows={preferenceRows(true)}
        />
      </div>
    </>
  );
}

function CustomerDetail({ row }: { row: Dashboard["customers"][number] }) {
  const { tr, number, product, segment, status, decimal, date, branch } =
    useAdminLocale();
  const feedback = useFeedbackRepository();
  const repository = feedback;
  const taste = customerTaste(
    row,
    feedback.get(row.profile.id),
    new Date().toISOString(),
  );
  const { profile, behavior, certificate, history } = row;
  return (
    <>
      <section className="demo-surface">
        <h2>{profile.nickname ?? tr("عميل تجريبي", "Demo customer")}</h2>
        <p>
          <bdi>{profile.id}</bdi> · {segment(row.segment)}
        </p>
        <dl className="preference-summary">
          <div>
            <dt>{tr("المشروب المعلن", "Declared drink")}</dt>
            <dd>
              {profile.declared.favoriteDrink
                ? product(profile.declared.favoriteDrink)
                : "—"}
            </dd>
          </div>
          <div>
            <dt>{tr("المشروب المرصود", "Observed drink")}</dt>
            <dd>
              {behavior.favoriteDrink
                ? product(behavior.favoriteDrink.item.productId)
                : "—"}
            </dd>
          </div>
          <div>
            <dt>{tr("الكوكيز المفضّلة", "Selected favorite")}</dt>
            <dd>
              {taste.explicitFavorite ? product(taste.explicitFavorite) : "—"}
            </dd>
          </div>
          <div>
            <dt>{tr("حالة الشهادة", "Certificate status")}</dt>
            <dd>{certificate ? status(certificate.status) : "—"}</dd>
          </div>
        </dl>
      </section>
      <MetricGrid
        items={[
          [tr("الطلبات المؤهّلة", "Eligible visits"), number(behavior.count)],
          [
            tr("الطلبات مع كوكيز", "Cookie visits"),
            number(behavior.cookiePurchaseCount),
          ],
          [
            tr("متوسط تقييم الكوكيز", "Average cookie rating"),
            decimal(taste.ratingSummary.average),
            number(taste.ratingSummary.count) + " " + tr("تقييم", "ratings"),
          ],
          [
            tr("الاقتراحات المتولّدة", "Recommendations generated"),
            number(history.recommendations.length),
          ],
        ]}
      />
      <p className="demo-help">
        {repository.getSnapshot().storage !== "ready"
          ? tr(
              "بعض التقييمات متاحة للجلسة الحالية.",
              "Some feedback may be session-only.",
            )
          : tr("ملخص خاص بالتجربة المحلية.", "Local demonstration summary.")}
      </p>
      <DataTable
        title={tr("آخر الطلبات المؤهّلة", "Recent eligible receipts")}
        columns={[
          tr("المرجع", "Reference"),
          tr("التاريخ", "Date"),
          tr("الفرع", "Branch"),
          tr("عدد البنود", "Product lines"),
        ]}
        rows={[...behavior.eligible]
          .reverse()
          .slice(0, 12)
          .map((row) => ({
            key: row.purchaseId,
            cells: [
              row.purchaseId,
              date(row.purchasedAt),
              branch(row.branchId),
              number(row.items.length),
            ],
          }))}
      />
      <ActionLink variant="outline" to="/admin/customers">
        {tr("ارجع لدليل العملاء", "Back to customer directory")}
      </ActionLink>
    </>
  );
}

export function PurchaseAnalytics({ data }: { data: Dashboard }) {
  const { tr, amount, date, branch, status, number } = useAdminLocale();
  return (
    <>
      <MetricGrid
        items={[
          [
            tr("كل المعاملات", "All transactions"),
            number(data.filtered.length),
          ],
          [
            tr("المعاملات المؤهّلة", "Eligible transactions"),
            number(data.eligible.length),
          ],
          [
            tr("قيمة مؤهّلة مسجّلة", "Eligible recorded value"),
            amount(data.value),
          ],
        ]}
      />
      <DataTable
        title={tr("المعاملات المسجّلة", "Recorded transactions")}
        columns={[
          tr("المرجع", "Reference"),
          tr("التاريخ", "Date"),
          tr("الفرع", "Branch"),
          tr("الحالة", "Status"),
          tr("القيمة", "Value"),
        ]}
        rows={[...data.filtered]
          .sort(chronological)
          .reverse()
          .map((row) => ({
            key: row.purchaseId,
            cells: [
              row.purchaseId,
              date(row.purchasedAt),
              branch(row.branchId),
              status(row.status),
              amount(row.totalMinorUnits),
            ],
          }))}
      />
    </>
  );
}

export function ProductAnalytics({ data }: { data: Dashboard }) {
  const { tr, amount, number, percent, product, decimal } = useAdminLocale();
  return (
    <>
      <DataTable
        title={tr("أداء المنتجات", "Product performance")}
        columns={[
          tr("المنتج", "Product"),
          tr("القطع", "Units"),
          tr("العملاء", "Customers"),
          tr("الطلبات", "Transactions"),
          tr("التكرار", "Repeat"),
          tr("التقييم والعينة", "Rating and sample"),
          tr("قيمة البنود", "Line value"),
          tr("طلبات مرتبطة", "Attributed receipts"),
        ]}
        rows={data.products.map((row) => ({
          key: row.id,
          cells: [
            product(row.id),
            number(row.quantity),
            number(row.customers),
            number(row.transactions),
            percent(row.repeatRate),
            decimal(row.rating) + " · " + number(row.ratings),
            amount(row.recordedValue),
            number(row.associated),
          ],
        }))}
      />
      <div className="admin-analysis-grid">
        <DataTable
          title={tr("كوكيز مع كل مشروب", "Attachment by drink")}
          columns={[
            tr("المشروب", "Drink"),
            tr("الطلبات", "Transactions"),
            tr("فيها كوكيز", "With cookies"),
            tr("النسبة", "Rate"),
          ]}
          rows={data.pairing.drinks.map((row) => ({
            key: row.id,
            cells: [
              product(row.id),
              number(row.transactions),
              number(row.attached),
              percent(row.rate),
            ],
          }))}
        />
        <DataTable
          title={tr("التركيبات المسجّلة", "Recorded pairings")}
          columns={[
            tr("المشروب", "Drink"),
            tr("الكوكيز", "Cookie"),
            tr("الطلبات", "Transactions"),
            tr("العملاء", "Customers"),
          ]}
          rows={data.pairing.combos.map((row) => ({
            key: row.drink + row.cookie,
            cells: [
              product(row.drink),
              product(row.cookie),
              number(row.count),
              number(row.customers),
            ],
          }))}
        />
      </div>
    </>
  );
}

export function BranchAnalytics({ data }: { data: Dashboard }) {
  const { tr, branch, number, amount, percent, decimal, product } =
    useAdminLocale();
  return (
    <>
      <DataTable
        title={tr("مؤشرات الفروع", "Branch performance")}
        details={tr(
          "العميل قد يُحتسب بفرعين إذا اشترى فيهما. التجربة الأولى تُنسب لفرع الطلب الأول.",
          "A customer can count at multiple branches. First trial is assigned to the actual first purchase branch.",
        )}
        columns={[
          tr("الفرع", "Branch"),
          tr("الطلبات", "Transactions"),
          tr("العملاء", "Customers"),
          tr("القيمة", "Value"),
          tr("المشروب", "With drinks"),
          tr("الكوكيز", "With cookies"),
          tr("الإرفاق", "Attachment"),
          tr("أول تجربة", "First cookies"),
          tr("العملاء المكررون", "Repeat customers"),
          tr("التقييم والعينة", "Rating and sample"),
        ]}
        rows={data.branches.map((row) => ({
          key: row.id,
          cells: [
            branch(row.id),
            number(row.count),
            number(row.customers),
            amount(row.recordedValue),
            number(row.drinks),
            number(row.cookies),
            percent(row.attachment),
            number(row.first),
            number(row.repeated),
            decimal(row.rating) + " · " + number(row.ratings),
          ],
        }))}
      />
      <DataTable
        title={tr("تكرار الكوكيز حسب الفرع", "Cookie product repeat by branch")}
        details={tr(
          "القياس وصفي من الطلبات المؤهلة لكل فرع، مع حجم العينة.",
          "Each rate uses eligible receipts at the same branch and shows its customer sample.",
        )}
        columns={[
          tr("الفرع", "Branch"),
          tr("الكوكيز", "Cookie"),
          tr("العملاء", "Customers"),
          tr("العملاء المكررون", "Repeat customers"),
          tr("النسبة", "Rate"),
        ]}
        rows={data.branches.flatMap((location) =>
          location.cookieProducts.map((row) => ({
            key: location.id + "/" + row.id,
            cells: [
              branch(location.id),
              product(row.id),
              number(row.customers),
              number(row.repeatCustomers),
              percent(row.repeatRate),
            ],
          })),
        )}
      />
    </>
  );
}

export function RecommendationAnalytics({ data }: { data: Dashboard }) {
  const { tr, number, percent, product, segment } = useAdminLocale();
  const row = data.recommendation;
  return (
    <>
      <MetricGrid
        items={[
          [tr("اقتراحات متولّدة", "Generated instances"), number(row.generated)],
          [tr("اقتراحات شوهدت", "Viewed instances"), number(row.viewed)],
          [
            tr("مرّات الظهور المؤهّلة", "Qualified impressions"),
            number(row.impressions),
          ],
          [tr("اقتراحات نُقرت", "Clicked instances"), number(row.clicked)],
          [tr("المحفوظة", "Saved"), number(row.saved)],
          [tr("المستبعدة", "Dismissed"), number(row.dismissed)],
          [tr("معدل الضغط", "CTR"), percent(row.viewed ? row.clickRate : null)],
          [
            tr("معدل التحويل", "Conversion rate"),
            percent(row.viewed ? row.conversionRate : null),
          ],
          [
            tr("ضغط ثم شراء", "Click-to-purchase rate"),
            percent(row.clicked ? row.clickConversionRate : null),
          ],
          [tr("طلبات منسوبة", "Attributed purchases"), number(row.attributed)],
          [
            tr("أول كوكيز مرتبطة", "Attributed first cookies"),
            number(row.firstCookie),
          ],
          [
            tr("تركيبات مطابقة", "Full pairing matches"),
            number(row.fullPairing),
          ],
          [tr("مرتبط بالضغط", "Click-through"), number(row.clickThrough)],
          [tr("مرتبط بالمشاهدة", "View-through"), number(row.viewThrough)],
          [
            tr("مطابقة عرض تجريبي", "Demo offer matches"),
            number(row.offerMatches),
          ],
        ]}
      />
      <div className="admin-analysis-grid">
        {[
          [
            tr("حسب نوع الاقتراح", "By recommendation type"),
            row.byType,
            (value: string) => value,
          ],
          [tr("حسب المرحلة", "By customer segment"), row.bySegment, segment],
          [tr("حسب المشروب", "By paired drink"), row.byDrink, product],
          [tr("حسب الكوكيز", "By recommended cookie"), row.byCookie, product],
        ].map(([title, entries, label]) => {
          if (
            typeof title !== "string" ||
            typeof label !== "function" ||
            !Array.isArray(entries)
          )
            return null;
          return (
            <DataTable
              key={title}
              title={title}
              columns={[
                tr("المجموعة", "Group"),
                tr("ظهرت", "Viewed"),
                tr("ضغطات فريدة", "Clicked"),
                tr("طلبات", "Purchases"),
              ]}
              rows={entries.map((entry: (typeof row.byType)[number]) => ({
                key: entry.label,
                cells: [
                  label(entry.label),
                  number(entry.viewed),
                  number(entry.clicked),
                  number(entry.attributed),
                ],
              }))}
            />
          );
        })}
      </div>
      <DataTable
        title={tr("التفاعل حسب الشاشة", "Interactions by surface")}
        columns={[
          tr("الشاشة", "Surface"),
          tr("الظهور", "Impressions"),
          tr("الضغط", "Clicks"),
        ]}
        rows={row.bySurface.map((entry) => ({
          key: entry.surface,
          cells: [
            entry.surface,
            number(entry.impressions),
            number(entry.clicks),
          ],
        }))}
      />
    </>
  );
}

export function FeedbackAnalytics({ data }: { data: Dashboard }) {
  const { tr, number, percent, decimal, product, branch } = useAdminLocale();
  const f = data.feedback;
  return (
    <>
      <MetricGrid
        items={[
          [tr("تقييمات مؤهّلة", "Valid feedback"), number(f.count)],
          [tr("متوسط التقييم", "Average rating"), decimal(f.average)],
          [tr("إيجابي", "Positive rate"), percent(f.positiveRate)],
          [tr("محايد", "Neutral rate"), percent(f.neutralRate)],
          [tr("سلبي", "Negative rate"), percent(f.negativeRate)],
          [
            tr("الاستجابة", "Response rate"),
            percent(f.response.rate),
            number(f.response.opportunities) +
              " " +
              tr("فرصة ناضجة", "mature opportunities"),
          ],
          [
            tr("استجابة أول تجربة", "First-cookie response"),
            percent(f.firstResponse.rate),
          ],
        ]}
      />
      <div className="admin-analysis-grid">
        <DataTable
          title={tr("توزيع النجوم", "Rating distribution")}
          columns={[tr("النجوم", "Stars"), tr("التقييمات", "Ratings")]}
          rows={Object.entries(f.distribution).map(([key, value]) => ({
            key,
            cells: [key, number(value)],
          }))}
        />
        <DataTable
          title={tr("أسباب التقييم", "Structured reasons")}
          columns={[
            tr("السبب", "Reason"),
            tr("النوع", "Type"),
            tr("العدد", "Count"),
          ]}
          rows={f.reasons.map(({ code, sentiment, count }) => ({
            key: code + sentiment,
            cells: [
              code,
              sentiment === "positive"
                ? tr("إيجابي", "Positive")
                : tr("للتحسين", "Improvement"),
              number(count),
            ],
          }))}
        />
        <DataTable
          title={tr("التقييم حسب المنتج", "Product satisfaction")}
          columns={[
            tr("المنتج", "Product"),
            tr("المتوسط", "Average"),
            tr("العينة", "Sample"),
            tr("الاستجابة", "Response"),
          ]}
          rows={f.products.map((item) => ({
            key: item.productId,
            cells: [
              product(item.productId),
              decimal(item.average),
              number(item.count),
              percent(item.response.rate),
            ],
          }))}
        />
        <DataTable
          title={tr("التقييم حسب الفرع", "Branch satisfaction")}
          columns={[
            tr("الفرع", "Branch"),
            tr("المتوسط", "Average"),
            tr("العينة", "Sample"),
            tr("إيجابي", "Positive rate"),
          ]}
          rows={f.branches.map((item) => ({
            key: item.branchId,
            cells: [
              branch(item.branchId),
              decimal(item.average),
              number(item.count),
              percent(item.positiveRate),
            ],
          }))}
        />
      </div>
      <DataTable
        title={tr("الشراء بعد التقييم", "Repeat purchase after rating")}
        columns={[
          tr("التقييم", "Rating tone"),
          tr("العينة الناضجة", "Mature observations"),
          tr("رجع اشترى", "Repurchased"),
        ]}
        details={tr(
          "المقارنة وصفية بعد نافذة ٣٠ يوم من آخر تعديل للتقييم.",
          "Observational comparison after a full 30 days from the latest rating write.",
        )}
        rows={(["positive", "negative"] as const).map((tone) => {
          const observations = f.repeat.filter((value) => value.tone === tone);
          return {
            key: tone,
            cells: [
              tone === "positive"
                ? tr("إيجابي", "Positive")
                : tr("سلبي", "Negative"),
              number(observations.length),
              number(observations.filter((item) => item.repeated).length),
            ],
          };
        })}
      />
    </>
  );
}

export function CertificateAnalytics({ data }: { data: Dashboard }) {
  const { tr, date, number, status } = useAdminLocale();
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("");
  const { certificates: c } = data;
  return (
    <>
      <MetricGrid
        items={[
          [tr("شهادات سارية", "Issued certificates"), number(c.issued)],
          [tr("إصدارات تاريخية", "Historical issues"), number(c.historical)],
          [tr("شهادات موقوفة", "Revoked certificates"), number(c.revoked)],
          [tr("اقتربوا من ١٥", "Approaching 15"), number(c.approaching)],
          [
            tr("مؤهّلون بانتظار الإصدار", "Eligible awaiting issuance"),
            number(c.waiting),
          ],
        ]}
      />
      <DataTable
        title={tr("محطات الرحلة", "Lifetime milestones")}
        columns={[tr("الزيارات", "Visits"), tr("العملاء", "Customers")]}
        rows={c.milestones.map((value) => ({
          key: String(value.count),
          cells: [number(value.count), number(value.customers)],
        }))}
      />
      <DataTable
        title={tr("تاريخ الإصدار بالفترة", "Issuance trend in period")}
        columns={[tr("اليوم", "Day"), tr("الشهادات", "Certificates")]}
        rows={c.trend.map((value) => ({
          key: value.day,
          cells: [value.day, number(value.count)],
        }))}
      />
      <section className="demo-surface work-filters">
        <label className="demo-field">
          {tr("مرجع الشهادة", "Certificate reference")}
          <input
            className="demo-input"
            type="search"
            value={search}
            onChange={(event) => setSearch(event.currentTarget.value)}
          />
        </label>
        <label className="demo-field">
          {tr("الحالة", "Status")}
          <select
            className="demo-input"
            value={filter}
            onChange={(event) => setFilter(event.currentTarget.value)}
          >
            <option value="">{tr("الكل", "All")}</option>
            <option value="issued">{status("issued")}</option>
            <option value="revoked">{status("revoked")}</option>
          </select>
        </label>
      </section>
      <DataTable
        key={search + filter}
        title={tr("سجل الشهادات", "Certificate directory")}
        columns={[
          tr("المرجع", "Reference"),
          tr("الحالة", "Status"),
          tr("الإصدار", "Issued"),
        ]}
        rows={c.records
          .filter(
            (row) =>
              (!filter || filter === row.status) &&
              row.certificateId.includes(search.trim().toLowerCase()),
          )
          .map((row) => ({
            key: row.certificateId,
            cells: [row.certificateId, status(row.status), date(row.issuedAt)],
          }))}
      />
    </>
  );
}
