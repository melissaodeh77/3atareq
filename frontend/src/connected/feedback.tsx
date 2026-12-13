import { ProductThumb } from "../features/customer/Member";
import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import {
  reasonCodes,
  type CookieFeedback,
} from "../../../packages/shared-domain/src/feedback/domain";
import { useLanguage } from "../i18n/context";
import type { ApiPage } from "../services/backendApi";
import { Failure, Panel, useRemote, useText, type Product } from "./common";
import { queryClient, request } from "./session";

type Opportunity = {
  purchaseId: string;
  productId: string;
  first: boolean;
  purchasedAt: string;
};
type Review = Omit<CookieFeedback, "customerId" | "schemaVersion"> & {
  eligible: boolean;
};
type Taste = {
  mostPurchasedCookie: string | null;
  highestRatedCookie: string | null;
  explicitFavorite: string | null;
  productRatings: {
    productId: string;
    purchases: number;
    latestRating: number | null;
    avoidedUntil: string | null;
  }[];
};
type Experience = {
  opportunities: ApiPage<Opportunity>;
  taste: Taste;
  prompt: Opportunity | null;
};
const base = "/customers/me/feedback";
const reasons = {
  taste: ["الطعم", "Taste"],
  texture: ["القوام", "Texture"],
  size: ["الحجم", "Size"],
  sweetness: ["الحلاوة", "Sweetness"],
  "coffee-pairing": ["مع القهوة", "Coffee pairing"],
  freshness: ["الطزاجة", "Freshness"],
  other: ["أخرى", "Other"],
} as const;
const invalidate = () =>
  queryClient.invalidateQueries({
    predicate: ({ queryKey }) =>
      /^\/customers\/me(?:$|\/(?:feedback|cookie-experience|recommendations|taste-profile|offers))/.test(
        String(queryKey[1]),
      ),
  });

export function CookieExperience() {
  const t = useText();
  const { language } = useLanguage();
  const [page, setPage] = useState(1);
  const [reviewPage, setReviewPage] = useState(1);
  const data = useRemote<Experience>(
    `/customers/me/cookie-experience?page=${page}&limit=15`,
    true,
    25_000,
  );
  const history = useRemote<ApiPage<Review>>(
    `${base}?page=${reviewPage}&limit=15`,
    true,
    25_000,
  );
  const catalog = useRemote<ApiPage<Product>>("/products?limit=100");
  const [editing, setEditing] = useState<Opportunity | Review>();
  const [remove, setRemove] = useState<string>();
  const [favorite, setFavorite] = useState<string>();
  const action = useMutation({
    mutationFn: ({
      route,
      method,
      body,
    }: {
      route: `/${string}`;
      method: "POST" | "PATCH" | "DELETE";
      body?: unknown;
    }) => request(route, { method, body }),
    onSuccess: () => {
      setEditing(undefined);
      setRemove(undefined);
      void invalidate();
    },
  });
  const name = (id: string | null) =>
    catalog.data?.items.find((item) => item.id === id)?.name[language] ?? id;
  const original = editing && "feedbackId" in editing ? editing : undefined;
  const summary = data.data?.taste;
  return (
    <Panel title={t("تجربة الكوكي", "Cookie experience")}>
      <Failure
        error={data.error ?? history.error ?? catalog.error ?? action.error}
      />
      {data.isPending && (
        <p role="status">
          {t("جاري تحميل تجربة الكوكي…", "Loading cookie experience…")}
        </p>
      )}
      {data.data?.prompt && (
        <div className="live-card">
          <h2>{t("كيف كانت الكوكي؟", "How was your cookie?")}</h2>
          <span>{name(data.data.prompt.productId)}</span>
          <div className="live-actions">
            <button onClick={() => setEditing(data.data?.prompt ?? undefined)}>
              {t("قيّم الآن", "Rate now")}
            </button>
            {(["later", "skipped"] as const).map((choice) => (
              <button
                key={choice}
                disabled={action.isPending}
                onClick={() => {
                  const prompt = data.data?.prompt;
                  if (prompt)
                    action.mutate({
                      route: `${base}/prompt`,
                      method: "POST",
                      body: {
                        purchaseId: prompt.purchaseId,
                        productId: prompt.productId,
                        action: choice,
                      },
                    });
                }}
              >
                {choice === "later" ? t("لاحقاً", "Later") : t("تخطّي", "Skip")}
              </button>
            ))}
          </div>
        </div>
      )}
      {summary && (
        <>
          <h2>{t("ذوقي", "My taste")}</h2>
          <dl className="live-data">
            <div>
              <dt>{t("الأكثر شراءً", "Most purchased")}</dt>
              <dd>{name(summary.mostPurchasedCookie) ?? "–"}</dd>
            </div>
            <div>
              <dt>{t("الأعلى تقييماً", "Highest rated")}</dt>
              <dd>{name(summary.highestRatedCookie) ?? "–"}</dd>
            </div>
            <div>
              <dt>{t("اختياري المفضل", "My favorite")}</dt>
              <dd>{name(summary.explicitFavorite) ?? "–"}</dd>
            </div>
          </dl>
          <form
            className="live-form"
            onSubmit={(event) => {
              event.preventDefault();
              action.mutate({
                route: "/customers/me/preferences/favorite-cookie",
                method: "PATCH",
                body: {
                  favoriteCookie:
                    (favorite ?? summary.explicitFavorite) || null,
                },
              });
            }}
          >
            <label>
              {t("اختَر الكوكي المفضّلة", "Choose a favorite cookie")}
              <select
                value={favorite ?? summary.explicitFavorite ?? ""}
                onChange={(event) => setFavorite(event.target.value)}
              >
                <option value="">{t("بدون اختيار", "No preference")}</option>
                {catalog.data?.items
                  .filter((item) => item.category === "cookie")
                  .map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.name[language]}
                    </option>
                  ))}
              </select>
            </label>
            <button disabled={action.isPending}>
              {t("حفظ المفضّلة", "Save favorite")}
            </button>
          </form>
        </>
      )}
      {editing && (
        <form
          key={editing.purchaseId + editing.productId}
          className="live-form live-card"
          onSubmit={(event) => {
            event.preventDefault();
            const values = new FormData(event.currentTarget);
            const rating = Number(values.get("rating"));
            const selected = String(values.get("reason") ?? "");
            const body = {
              rating,
              reasons: selected
                ? [{ code: selected, sentiment: values.get("sentiment") }]
                : [],
              comment: String(values.get("comment")),
            };
            action.mutate(
              original
                ? {
                    route: `${base}/${original.feedbackId}`,
                    method: "PATCH",
                    body,
                  }
                : {
                    route: base,
                    method: "POST",
                    body: {
                      ...body,
                      purchaseId: editing.purchaseId,
                      productId: editing.productId,
                    },
                  },
            );
          }}
        >
          <h2>
            <ProductThumb id={editing.productId} />
            {t("تقييم", "Rate")} {name(editing.productId)}
          </h2>
          <label>
            {t("التقييم من ١ إلى ٥", "Rating from 1 to 5")}
            <select
              name="rating"
              defaultValue={original?.rating ?? ""}
              required
            >
              <option value="">{t("اختر تقييمك", "Choose a rating")}</option>
              {[1, 2, 3, 4, 5].map((rating) => (
                <option key={rating} value={rating}>
                  {rating}
                </option>
              ))}
            </select>
          </label>
          <label>
            {t("السبب", "Reason")}
            <select
              name="reason"
              defaultValue={original?.reasons[0]?.code ?? ""}
            >
              <option value="">{t("اختياري", "Optional")}</option>
              {reasonCodes.map((reason) => (
                <option key={reason} value={reason}>
                  {t(reasons[reason][0], reasons[reason][1])}
                </option>
              ))}
            </select>
          </label>
          <label>
            {t("نوع الملاحظة", "Feedback type")}
            <select
              name="sentiment"
              defaultValue={original?.reasons[0]?.sentiment ?? "positive"}
            >
              <option value="positive">{t("أعجبني", "I liked it")}</option>
              <option value="improvement">
                {t("يحتاج تحسين", "Could improve")}
              </option>
            </select>
          </label>
          <label>
            {t("تعليق اختياري", "Optional comment")}
            <textarea
              name="comment"
              defaultValue={original?.comment}
              maxLength={500}
              rows={3}
            />
          </label>
          <div className="live-actions">
            <button disabled={action.isPending}>
              {t("حفظ التقييم", "Save review")}
            </button>
            <button type="button" onClick={() => setEditing(undefined)}>
              {t("إلغاء", "Cancel")}
            </button>
          </div>
        </form>
      )}
      <h2>{t("بانتظار التقييم", "Awaiting review")}</h2>
      {data.data && !data.data.opportunities.items.length && (
        <p>
          {t(
            "ما في مشتريات كوكي جديدة للتقييم.",
            "No new cookie purchases to review.",
          )}
        </p>
      )}
      <ul className="live-list">
        {data.data?.opportunities.items.map((row) => (
          <li key={row.purchaseId + row.productId}>
            <ProductThumb id={row.productId} />
            <span>{name(row.productId)}</span>
            <div>
              <button onClick={() => setEditing(row)}>
                {t("أضف تقييماً", "Add review")}
              </button>
            </div>
          </li>
        ))}
      </ul>
      <div className="live-actions">
        {page > 1 && (
          <button onClick={() => setPage(page - 1)}>
            {t("السابق", "Previous")}
          </button>
        )}
        {data.data?.opportunities.hasMore && (
          <button onClick={() => setPage(page + 1)}>
            {t("التالي", "Next")}
          </button>
        )}
      </div>
      <h2>{t("تقييماتي", "My reviews")}</h2>
      <ul className="live-list">
        {history.data?.items.map((row) => (
          <li key={row.feedbackId}>
            <h2>
              {name(row.productId)} · {row.rating} / 5
            </h2>
            {row.comment && <p>{row.comment}</p>}
            {!row.eligible && (
              <p>
                {t(
                  "الشراء غير مؤهل حالياً.",
                  "The purchase is currently ineligible.",
                )}
              </p>
            )}
            <div className="live-actions">
              <button
                disabled={action.isPending || !row.eligible}
                onClick={() => setEditing(row)}
              >
                {t("عدّل التقييم", "Edit review")}
              </button>
              {remove === row.feedbackId ? (
                <>
                  <button
                    disabled={action.isPending}
                    onClick={() =>
                      action.mutate({
                        route: `${base}/${row.feedbackId}`,
                        method: "DELETE",
                      })
                    }
                  >
                    {t("أكّد الحذف", "Confirm deletion")}
                  </button>
                  <button onClick={() => setRemove(undefined)}>
                    {t("إلغاء", "Cancel")}
                  </button>
                </>
              ) : (
                <button onClick={() => setRemove(row.feedbackId)}>
                  {t("حذف التقييم", "Delete review")}
                </button>
              )}
            </div>
          </li>
        ))}
      </ul>
      <div className="live-actions">
        {reviewPage > 1 && (
          <button onClick={() => setReviewPage(reviewPage - 1)}>
            {t("السابق", "Previous")}
          </button>
        )}
        {history.data?.hasMore && (
          <button onClick={() => setReviewPage(reviewPage + 1)}>
            {t("التالي", "Next")}
          </button>
        )}
      </div>
    </Panel>
  );
}
