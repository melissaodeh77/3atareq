import { useLaptop } from "../features/landing/useLaptopHome";
import { ProductThumb } from "../features/customer/Member";
import { useEffect, useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { Link, useParams } from "react-router";
import { toDataURL } from "qrcode";
import { useLanguage } from "../i18n/context";
import type { ApiPage, PurchaseCode } from "../services/backendApi";
import { Failure, Panel, useRemote, useText, type Label } from "./common";
import { request } from "./session";

export type Receipt = {
  id: string;
  reference: string;
  purchasedAt: string;
  branch: { id: string; name: Label };
  totalMinorUnits: number;
  currency: string;
  status: "completed" | "refunded" | "cancelled";
  items: {
    productId: string;
    name: Label;
    quantity: number;
    lineTotalMinorUnits: number;
  }[];
};

export function money(value: number, currency: string, language: string) {
  return new Intl.NumberFormat(language === "ar" ? "ar-PS" : "en-GB", {
    style: "currency",
    currency,
  }).format(value / 100);
}

export function receiptStatus(
  status: Receipt["status"],
  t: ReturnType<typeof useText>,
) {
  if (status === "completed") return t("مكتملة", "Completed");
  if (status === "cancelled") return t("ملغاة", "Cancelled");
  return t("مستردّة", "Refunded");
}

export function PurchaseHistory({ staff = false }: { staff?: boolean }) {
  const { language } = useLanguage();
  const t = useText();
  const [page, setPage] = useState(1);
  const wide = useLaptop();
  const base = staff ? "/staff" : "/customers/me";
  const path = staff ? "/staff" : "/app";
  const rows = useRemote<ApiPage<Receipt>>(
    `${base}/purchases?page=${page}&limit=15`,
    true,
    15_000,
  );
  return (
    <Panel title={t("سجلّ المشتريات", "Purchase history")}>
      <Failure error={rows.error} />
      {rows.isPending && (
        <p role="status">{t("جاري تحميل المشتريات…", "Loading purchases…")}</p>
      )}
      {rows.data && !rows.data.items.length && (
        <p>{t("لا توجد مشتريات مسجّلة.", "No purchases are recorded.")}</p>
      )}
      <ul className="live-list">
        {rows.data?.items.map((row) => (
          <li key={row.id}>
            {!staff && wide && (
              <>
                <ProductThumb id={row.items[0]?.productId} />
                <small>
                  {row.items.map((i) => i.name[language]).join(" · ")} ·{" "}
                  <time dateTime={row.purchasedAt}>
                    {new Date(row.purchasedAt).toLocaleDateString(language)}
                  </time>
                </small>
              </>
            )}
            <h2>
              <Link to={`${path}/purchases/${row.id}`}>{row.reference}</Link>
            </h2>
            <p>
              {row.branch.name[language]} · {receiptStatus(row.status, t)} ·{" "}
              {money(row.totalMinorUnits, row.currency, language)}
            </p>
          </li>
        ))}
      </ul>
      <div className="live-actions">
        {page > 1 && (
          <button onClick={() => setPage(page - 1)}>
            {t("السابق", "Previous")}
          </button>
        )}
        {rows.data?.hasMore && (
          <button onClick={() => setPage(page + 1)}>
            {t("التالي", "Next")}
          </button>
        )}
      </div>
    </Panel>
  );
}

export function PurchaseDetail({ staff = false }: { staff?: boolean }) {
  const t = useText();
  const { language } = useLanguage();
  const { id = "" } = useParams();
  const route =
    `${staff ? "/staff" : "/customers/me"}/purchases/${encodeURIComponent(id)}` as const;
  const result = useRemote<Receipt>(route, Boolean(id), 15_000);
  const [transition, setTransition] = useState<"cancel" | "refund">();
  const action = useMutation({
    mutationFn: ({
      operation,
      reason,
    }: {
      operation: "cancel" | "refund";
      reason: string;
    }) =>
      request<Receipt>(`${route}/${operation}`, {
        method: "POST",
        body: { reason },
      }),
    onSuccess: () => {
      setTransition(undefined);
      void result.refetch();
    },
  });
  const row = result.data;
  return (
    <Panel title={t("تفاصيل الشراء", "Purchase details")}>
      <Failure error={result.error ?? action.error} />
      {result.isPending && (
        <p role="status">{t("جاري التحميل…", "Loading…")}</p>
      )}
      {row && (
        <>
          <p>
            <bdi>{row.reference}</bdi> · {row.branch.name[language]} ·{" "}
            {receiptStatus(row.status, t)}
          </p>
          <p>
            <time dateTime={row.purchasedAt}>
              {new Date(row.purchasedAt).toLocaleString(
                language === "ar" ? "ar-PS" : "en-GB",
                { timeZone: "Asia/Hebron" },
              )}
            </time>
          </p>
          <ul className="live-list">
            {row.items.map((item) => (
              <li key={item.productId}>
                {!staff && <ProductThumb id={item.productId} />}
                {item.name[language]} × {item.quantity} ·{" "}
                {money(item.lineTotalMinorUnits, row.currency, language)}
              </li>
            ))}
          </ul>
          <p>
            {t("المجموع", "Total")} ·{" "}
            {money(row.totalMinorUnits, row.currency, language)}
          </p>
          {staff && row.status === "completed" && (
            <>
              <div className="live-actions">
                <button
                  onClick={() => setTransition("cancel")}
                  disabled={action.isPending}
                >
                  {t("إلغاء الشراء", "Cancel purchase")}
                </button>
                <button
                  onClick={() => setTransition("refund")}
                  disabled={action.isPending}
                >
                  {t("استرداد الشراء", "Refund purchase")}
                </button>
              </div>
              {transition && (
                <form
                  className="live-form"
                  onSubmit={(event) => {
                    event.preventDefault();
                    action.mutate({
                      operation: transition,
                      reason: String(
                        new FormData(event.currentTarget).get("reason"),
                      ),
                    });
                  }}
                >
                  <label>
                    {t("السبب", "Reason")}
                    <select name="reason">
                      <option value="customer-request">
                        {t("طلب العميل", "Customer request")}
                      </option>
                      <option value="other">{t("سبب آخر", "Other")}</option>
                    </select>
                  </label>
                  <button disabled={action.isPending}>
                    {transition === "cancel"
                      ? t("تأكيد الإلغاء", "Confirm cancellation")
                      : t("تأكيد الاسترداد", "Confirm refund")}
                  </button>
                </form>
              )}
            </>
          )}
        </>
      )}
      <Link to={staff ? "/staff/purchases" : "/app/purchases"}>
        {t("عودة للسجل", "Back to history")}
      </Link>
    </Panel>
  );
}

export function PurchaseQrPage() {
  const t = useText();
  const [code, setCode] = useState<PurchaseCode>();
  const [image, setImage] = useState<{ payload: string; src: string }>();
  const [imageError, setImageError] = useState<unknown>();
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    if (!code) return;
    let active = true;
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    void toDataURL(code.qrPayload, { width: 264, margin: 3 })
      .then((src) => {
        if (active) setImage({ payload: code.qrPayload, src });
      })
      .catch((error: unknown) => {
        if (active) setImageError(error);
      });
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [code]);
  const issue = useMutation({
    mutationFn: () =>
      request<PurchaseCode>("/customers/me/purchase-tokens", {
        method: "POST",
      }),
    onSuccess: (next) => {
      setImageError(undefined);
      setNow(Date.now());
      setCode(next);
    },
  });
  const revoke = useMutation({
    mutationFn: (id: string) =>
      request<void>(`/customers/me/purchase-tokens/${id}`, {
        method: "DELETE",
      }),
    onSuccess: () => {
      setCode(undefined);
      setImage(undefined);
    },
  });
  const status = useRemote<{
    status: "issued" | "consumed" | "revoked" | "expired";
    purchaseId: string | null;
  }>(
    `/customers/me/purchase-tokens/${code?.tokenId ?? ""}`,
    Boolean(code),
    8_000,
  );
  const active =
    code &&
    new Date(code.expiresAt).getTime() > now &&
    (!status.data || status.data.status === "issued")
      ? code
      : undefined;
  return (
    <Panel title={t("رمز إثبات الشراء", "Purchase verification code")}>
      <p>
        {t(
          "اعرض الرمز للموظف عند تسجيل مشترياتك.",
          "Show this code to staff when recording your purchase.",
        )}
      </p>
      <Failure
        error={issue.error ?? revoke.error ?? status.error ?? imageError}
      />
      {active && (
        <>
          {image?.payload === active.qrPayload && (
            <img
              width="264"
              height="264"
              alt={t("رمز QR لإثبات الشراء", "Purchase verification QR code")}
              src={image.src}
            />
          )}
          <p>
            {t("الرمز اليدوي", "Manual code")} ·{" "}
            <strong dir="ltr">{active.fallbackCode}</strong>
          </p>
          <p>
            {t("ينتهي خلال", "Expires in")}{" "}
            {Math.ceil((new Date(active.expiresAt).getTime() - now) / 1000)}{" "}
            {t("ثانية", "seconds")}
          </p>
        </>
      )}
      {code && !active && (
        <p role="status">
          {status.data?.status === "consumed"
            ? t("تم استخدام رمز الشراء.", "The purchase code was used.")
            : status.data?.status === "revoked"
              ? t("تم إلغاء الرمز.", "The code was revoked.")
              : t("انتهت صلاحية الرمز.", "The code expired.")}
        </p>
      )}
      {status.data?.purchaseId && (
        <Link to={`/app/purchases/${status.data.purchaseId}`}>
          {t("عرض عملية الشراء", "View recorded purchase")}
        </Link>
      )}
      <div className="live-actions">
        <button
          disabled={issue.isPending || revoke.isPending}
          onClick={() => issue.mutate()}
        >
          {active ? t("رمز جديد", "New code") : t("إنشاء رمز", "Generate code")}
        </button>
        {active && (
          <button
            disabled={issue.isPending || revoke.isPending}
            onClick={() => revoke.mutate(active.tokenId)}
          >
            {t("إلغاء الرمز", "Revoke code")}
          </button>
        )}
      </div>
      <Link to="/app/purchases">
        {t("عرض سجلّ المشتريات", "View purchase history")}
      </Link>
    </Panel>
  );
}
