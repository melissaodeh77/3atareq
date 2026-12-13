import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { useWorkLocale } from "../demo/workUi";
import { DataTable } from "./AdminData";

export function AdminTrend({
  data,
}: {
  data: { day: string; total: number; cookies: number }[];
}) {
  const { tr, number } = useWorkLocale();
  const title = tr("الطلبات المؤهّلة حسب اليوم", "Eligible transactions by day");
  const shown = data.slice(-30);
  return (
    <section className="demo-surface admin-trend">
      <h2>{title}</h2>
      {shown.length ? (
        <>
          <p className="demo-help">
            {tr(
              "آخر ٣٠ يوم فيه معاملات مطابقة كحد أقصى.",
              "Up to 30 recent days with matching activity.",
            )}
          </p>
          <div dir="ltr" className="admin-trend-chart" aria-hidden="true">
            <ResponsiveContainer width="100%" height={238}>
              <BarChart data={shown} accessibilityLayer={false}>
                <CartesianGrid strokeDasharray="3 4" vertical={false} />
                <XAxis
                  dataKey="day"
                  tickFormatter={(day: string) => day.slice(5)}
                  tick={{ fontSize: 11 }}
                />
                <YAxis
                  allowDecimals={false}
                  width={28}
                  tick={{ fontSize: 11 }}
                />
                <Tooltip />
                <Legend />
                <Bar
                  dataKey="total"
                  name={tr("كل الطلبات", "All eligible")}
                  fill="#1f6569"
                  isAnimationActive={false}
                  radius={[3, 3, 0, 0]}
                />
                <Bar
                  dataKey="cookies"
                  name={tr("طلبات كوكيز", "With cookies")}
                  fill="#9e8852"
                  isAnimationActive={false}
                  radius={[3, 3, 0, 0]}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
          <details className="admin-chart-data">
            <summary>{tr("بيانات الرسم", "Chart data")}</summary>
            <DataTable
              title={tr("البيانات اليومية", "Daily chart values")}
              columns={[
                tr("التاريخ", "Date"),
                tr("كل المؤهّل", "All eligible"),
                tr("مع كوكيز", "With cookies"),
              ]}
              rows={shown.map(({ day, total, cookies }) => ({
                key: day,
                cells: [day, number(total), number(cookies)],
              }))}
            />
          </details>
        </>
      ) : (
        <p>
          {tr(
            "الخط الزمني بيظهر بعد تسجيل معاملات مؤهّلة.",
            "The trend appears when eligible transactions are recorded.",
          )}
        </p>
      )}
    </section>
  );
}
