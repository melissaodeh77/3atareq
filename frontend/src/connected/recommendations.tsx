import { ProductThumb } from "../features/customer/Member";
import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { Link, useParams } from "react-router";
import { policy } from "../../../packages/shared-domain/src/recommendations/engine";
import { useImpression } from "../features/recommendations/useImpression";
import { useLanguage } from "../i18n/context";
import type {
  ApiPage,
  RecommendationInteraction,
} from "../services/backendApi";
import { Failure, Panel, useRemote, useText, type Product } from "./common";
import { queryClient, request } from "./session";

type Suggestion = {
  id: string;
  cookie: string;
  drink: string | null;
  expiresAt: string;
};
type Suggestions = {
  active: Suggestion | null;
  saved: Suggestion[];
  reason: string | null;
};
type Offer = {
  recommendationId: string;
  expiresAt: string;
  demonstration: boolean;
};
type Surface = RecommendationInteraction["surface"];
const base = "/customers/me/recommendations";

function record(
  id: string,
  surface: Surface,
  type: RecommendationInteraction["type"],
) {
  return request<{ accepted: boolean }>(`${base}/${id}/events`, {
    method: "POST",
    body: {
      key: crypto.randomUUID(),
      type,
      surface,
      ...(type === "impression"
        ? {
            visibleMs: policy.impressionMs,
            visibleRatio: policy.impressionRatio,
          }
        : {}),
    },
  });
}

function SuggestionCard({
  row,
  saved,
  surface,
}: {
  row: Suggestion;
  saved: boolean;
  surface: Surface;
}) {
  const t = useText();
  const { language } = useLanguage();
  const products = useRemote<ApiPage<Product>>("/products?limit=100");
  const [trackingError, setTrackingError] = useState<unknown>();
  const seen = useImpression(`${row.id}-${surface}`, () => {
    void record(row.id, surface, "impression").catch(setTrackingError);
  });
  const action = useMutation({
    mutationFn: (type: RecommendationInteraction["type"]) =>
      record(row.id, surface, type),
    onSuccess: () =>
      queryClient.invalidateQueries({
        predicate: ({ queryKey }) => String(queryKey[1]).startsWith(base),
      }),
  });
  const product = (id: string) =>
    products.data?.items.find((item) => item.id === id)?.name[language];
  return (
    <article ref={seen} className="live-card">
      <ProductThumb id={row.cookie} />
      <ProductThumb id={row.drink} />
      <h2>{product(row.cookie) ?? t("اقتراح كوكي", "Cookie suggestion")}</h2>
      {row.drink && product(row.drink) && (
        <p>
          {t("جرّبها مع", "Pair it with")} {product(row.drink)}
        </p>
      )}
      <Failure error={products.error ?? action.error ?? trackingError} />
      <div className="live-actions">
        {surface !== "details" && (
          <Link
            to={`/app/recommendations/${row.id}`}
            onClick={() =>
              void record(row.id, surface, "clicked").catch(setTrackingError)
            }
          >
            {t("تفاصيل الاقتراح", "Suggestion details")}
          </Link>
        )}
        <button
          disabled={action.isPending}
          onClick={() => action.mutate(saved ? "unsaved" : "saved")}
        >
          {saved
            ? t("إزالة من المحفوظات", "Remove from saved")
            : t("احفظ الاقتراح", "Save suggestion")}
        </button>
        <button
          disabled={action.isPending}
          onClick={() => action.mutate("dismissed")}
        >
          {t("إخفاء", "Dismiss")}
        </button>
      </div>
    </article>
  );
}

export function Recommendations({ home = false }: { home?: boolean }) {
  const t = useText();
  const rows = useRemote<Suggestions>(base);
  return (
    <Panel
      title={
        home
          ? t("اقتراح لك", "A suggestion for you")
          : t("اقتراحاتك", "Your suggestions")
      }
    >
      <Failure error={rows.error} />
      {rows.isPending && (
        <p role="status">
          {t("جاري تحميل الاقتراحات…", "Loading suggestions…")}
        </p>
      )}
      {rows.data && !rows.data.active && (
        <p>
          {rows.data.reason === "PERSONALIZATION_DISABLED"
            ? t(
                "التوصيات الشخصية متوقفة في إعداداتك.",
                "Personalized suggestions are off in your settings.",
              )
            : t(
                "لا يوجد اقتراح مناسب حالياً.",
                "There is no suitable suggestion right now.",
              )}
        </p>
      )}
      {rows.data?.active && (
        <SuggestionCard
          key={rows.data.active.id}
          row={rows.data.active}
          saved={rows.data.saved.some(
            (row) => row.id === rows.data?.active?.id,
          )}
          surface={home ? "home" : "discovery"}
        />
      )}
      {!home &&
        rows.data?.saved.some((row) => row.id !== rows.data?.active?.id) && (
          <>
            <h2>{t("المحفوظات", "Saved suggestions")}</h2>
            {rows.data.saved
              .filter((row) => row.id !== rows.data?.active?.id)
              .map((row) => (
                <SuggestionCard
                  key={row.id}
                  row={row}
                  saved
                  surface="discovery"
                />
              ))}
          </>
        )}
      <Link to={home ? "/app/recommendations" : "/app/offers"}>
        {home ? t("كل الاقتراحات", "All suggestions") : t("العروض", "Offers")}
      </Link>
    </Panel>
  );
}

export function SuggestionDetails() {
  const t = useText();
  const { id = "" } = useParams();
  const row = useRemote<Suggestion>(
    `${base}/${encodeURIComponent(id)}`,
    Boolean(id),
  );
  const suggestions = useRemote<Suggestions>(base);
  return (
    <Panel title={t("تفاصيل الاقتراح", "Suggestion details")}>
      <Failure error={row.error} />
      {row.isPending && (
        <p role="status">{t("جاري تحميل الاقتراح…", "Loading suggestion…")}</p>
      )}
      {row.data && !row.isError && (
        <SuggestionCard
          row={row.data}
          saved={Boolean(
            suggestions.data?.saved.some((item) => item.id === id),
          )}
          surface="details"
        />
      )}
      <Link to="/app/recommendations">
        {t("عودة إلى الاقتراحات", "Back to suggestions")}
      </Link>
    </Panel>
  );
}

export function OffersPage() {
  const t = useText();
  const data = useRemote<{ status: string; offer: Offer | null }>(
    "/customers/me/offers",
  );
  const open = useMutation({
    mutationFn: (id: string) => record(id, "discovery", "offer-viewed"),
  });
  return (
    <Panel title={t("العروض", "Offers")}>
      <Failure error={data.error ?? open.error} />
      {data.isPending && (
        <p role="status">{t("جاري تحميل العروض…", "Loading offers…")}</p>
      )}
      {data.data && !data.data.offer && (
        <p>
          {t("لا توجد عروض متاحة حالياً.", "No offers are currently available.")}
        </p>
      )}
      {data.data?.offer && (
        <article className="live-card">
          <h2>{t("تجربة أول كوكي", "First cookie experience")}</h2>
          <p>
            {t(
              "عرض توضيحي بانتظار اعتماد المقهى. السعر يعتمد على الفرع.",
              "Demonstration offer pending café approval. Pricing is confirmed by the branch.",
            )}
          </p>
          <Link
            to={`/app/recommendations/${data.data.offer.recommendationId}`}
            onClick={() => {
              if (data.data?.offer)
                open.mutate(data.data.offer.recommendationId);
            }}
          >
            {t("عرض الاقتراح المرتبط", "View linked suggestion")}
          </Link>
        </article>
      )}
    </Panel>
  );
}
