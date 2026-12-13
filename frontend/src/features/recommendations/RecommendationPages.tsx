import { Bookmark, X } from "lucide-react";
import { useRef, useState } from "react";
import { Link, useParams } from "react-router";
import { PageMetadata } from "../../app/PageMetadata";
import { ActionLink } from "../../components/ui";
import { useLanguage } from "../../i18n/context";
import { usePurchaseCopy } from "../purchases/PurchasePresentation";
import { useRecommendations } from "./context";
import { recommendationCopy, recommendationMessage } from "./copy";
import { isActionable, saved } from "./engine";
import type { Offer, Recommendation, Surface } from "./engine";
import { useImpression } from "./useImpression";

type Model = ReturnType<typeof useRecommendations>;
type CardSurface = Exclude<Surface, "engine">;

function OfferTerms({
  offer,
  surface,
  model,
}: {
  offer: Offer;
  surface: CardSurface;
  model: Model;
}) {
  const { language } = useLanguage();
  const { date } = usePurchaseCopy();
  const copy = recommendationCopy[language];
  const cookie = model.products.find(({ id }) => id === offer.cookie);
  const drink = model.products.find(({ id }) => id === offer.drink);
  const visibility = useImpression(`${offer.id}-${surface}`, () =>
    model.track(offer.recommendationId, "offer-viewed", surface),
  );
  if (!cookie || !drink) return null;
  const percent = new Intl.NumberFormat(language, { style: "percent" }).format(
    offer.percent / 100,
  );
  return (
    <aside ref={visibility} className="recommendation-offer">
      <strong>{copy.offer}</strong>
      <p>
        {copy.offerTerms(
          percent,
          cookie.name[language],
          drink.name[language],
          date(offer.expiresAt, true),
        )}
      </p>
      <p className="demo-help">{copy.offerNote}</p>
    </aside>
  );
}

function RecommendationCard({
  rec,
  surface,
  model,
  onDismiss,
}: {
  rec: Recommendation;
  surface: CardSurface;
  model: Model;
  onDismiss?: () => void;
}) {
  const { language } = useLanguage();
  const copy = recommendationCopy[language];
  const { amount } = usePurchaseCopy();
  const live = model.active?.id === rec.id ? model.active : undefined;
  const latest =
    live && model.evidence?.byCookie.get(rec.cookie)?.latest.rating;
  const message = recommendationMessage(
    rec,
    language,
    live?.reasons,
    latest,
    model.products,
  );
  const offer = model.offer?.recommendationId === rec.id ? model.offer : null;
  const visibility = useImpression(`${rec.id}-${surface}`, () =>
    model.track(rec.id, "impression", surface),
  );
  if (!message) return null;
  const cookie = model.products.find(({ id }) => id === rec.cookie);
  const drink = model.products.find(({ id }) => id === rec.drink);
  const isSaved = saved(model.history, rec.id);
  const isDetail = surface === "details";
  return (
    <>
      <article className="recommendation-card" ref={visibility}>
        <figure>
          <img
            src={cookie?.image ?? "/images/cappuccino-pairing-560.webp"}
            alt={`${cookie?.name[language] ?? message.pairing} · ${copy.illustration}`}
            width="440"
            height="460"
          />
        </figure>
        <div className="recommendation-content">
          <p className="eyebrow">{copy.label}</p>
          <h2>{message.title}</h2>
          <p>{message.body}</p>
          <strong>{message.pairing}</strong>
          {isDetail ? (
            <>
              <p>{message.reason}</p>
              <dl className="recommendation-prices">
                {[cookie, drink]
                  .filter((item) => item !== undefined)
                  .map((item) => (
                    <div key={item.id}>
                      <dt>
                        {item.category === "drink" && item.image && (
                          <img src={item.image} alt="" width="60" height="60" />
                        )}
                        {item.name[language]}
                      </dt>
                      <dd>
                        {copy.price} {amount(item.price)}
                      </dd>
                    </div>
                  ))}
              </dl>
            </>
          ) : (
            <details>
              <summary>{copy.why}</summary>
              <p>{message.reason}</p>
            </details>
          )}
          <div className="demo-actions">
            {!isDetail && (
              <Link
                className="button button--primary"
                to={`/app/recommendations/${rec.id}`}
                onClick={() => model.track(rec.id, "clicked", surface)}
              >
                {copy.details}
              </Link>
            )}
            {isDetail && (
              <button
                type="button"
                className="button button--primary"
                aria-pressed={isSaved}
                onClick={() =>
                  model.track(rec.id, isSaved ? "unsaved" : "saved", surface)
                }
              >
                <Bookmark size={17} aria-hidden="true" />
                {isSaved ? copy.unsave : copy.save}
              </button>
            )}
            <button
              type="button"
              className="button button--outline"
              onClick={() => {
                model.track(rec.id, "dismissed", surface);
                onDismiss?.();
              }}
            >
              <X size={17} aria-hidden="true" />
              {copy.dismiss}
            </button>
          </div>
        </div>
      </article>
      {offer && <OfferTerms offer={offer} surface={surface} model={model} />}
    </>
  );
}

function RecommendationNotice({ model }: { model: Model }) {
  const { language } = useLanguage();
  const copy = recommendationCopy[language];
  const message = [
    model.stored.invalid && copy.invalid,
    model.stored.storage !== "ready" && copy.noStorage,
  ]
    .filter(Boolean)
    .join(" ");
  return message ? (
    <p className="demo-notice" role="status">
      {message}
    </p>
  ) : null;
}

export function HomeRecommendation() {
  const model = useRecommendations();
  const { language } = useLanguage();
  const copy = recommendationCopy[language];
  const heading = useRef<HTMLAnchorElement>(null);
  const [dismissed, setDismissed] = useState(false);
  if (!model.profile) return null;
  if (!model.profile.settings.recommendations)
    return (
      <section className="recommendation-quiet">
        <Link to="/app/recommendations">{copy.discover}</Link>
      </section>
    );
  return (
    <section className="recommendation-section">
      <RecommendationNotice model={model} />
      {model.active ? (
        <RecommendationCard
          key={model.active.id}
          rec={model.active}
          surface="home"
          model={model}
          onDismiss={() => {
            setDismissed(true);
            heading.current?.focus();
          }}
        />
      ) : (
        <p>{copy.none}</p>
      )}
      {dismissed && (
        <p className="sr-only" role="status">
          {copy.dismissed}
        </p>
      )}
      <Link
        ref={heading}
        to="/app/recommendations"
        className="recommendation-link"
      >
        {copy.discover}
      </Link>
    </section>
  );
}

export function RecommendationsPage() {
  const model = useRecommendations();
  const { language } = useLanguage();
  const copy = recommendationCopy[language];
  const heading = useRef<HTMLHeadingElement>(null);
  const enabled = model.profile?.settings.recommendations;
  const stored = enabled
    ? model.history.recommendations.filter(
        (rec) =>
          saved(model.history, rec.id) &&
          isActionable(
            model.history,
            rec,
            model.behavior,
            model.now,
            model.products,
            model.evidence,
            model.config,
          ),
      )
    : [];
  return (
    <section className="customer-demo-page recommendation-section">
      <PageMetadata title={copy.heading} index={false} />
      <header className="demo-surface profile-heading">
        <p className="eyebrow">{copy.label}</p>
        <h1 tabIndex={-1} ref={heading}>
          {copy.heading}
        </h1>
        <p>{copy.lead}</p>
      </header>
      <RecommendationNotice model={model} />
      {!model.profile ? (
        <div className="demo-surface">
          <p>{copy.missing}</p>
          <ActionLink to="/onboarding">{copy.start}</ActionLink>
        </div>
      ) : !enabled ? (
        <div className="demo-surface">
          <p>{copy.disabled}</p>
          <ActionLink to="/app/account" variant="outline">
            {copy.settings}
          </ActionLink>
        </div>
      ) : (
        <>
          {model.active ? (
            <RecommendationCard
              key={model.active.id}
              rec={model.active}
              surface="discovery"
              model={model}
              onDismiss={() => heading.current?.focus()}
            />
          ) : (
            <p className="demo-surface">{copy.none}</p>
          )}
          <section className="demo-surface">
            <h2>{copy.saved}</h2>
            {stored.length ? (
              <ul className="recommendation-saved">
                {stored.map((rec) => (
                  <li key={rec.id}>
                    <Link
                      to={`/app/recommendations/${rec.id}`}
                      onClick={() =>
                        model.track(rec.id, "clicked", "discovery")
                      }
                    >
                      {
                        recommendationMessage(
                          rec,
                          language,
                          undefined,
                          undefined,
                          model.products,
                        )?.pairing
                      }
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <p>{copy.noSaved}</p>
            )}
          </section>
        </>
      )}
    </section>
  );
}

export function RecommendationDetails() {
  const { recommendationId } = useParams();
  const model = useRecommendations();
  const { language } = useLanguage();
  const copy = recommendationCopy[language];
  const back = useRef<HTMLAnchorElement>(null);
  const rec = model.history.recommendations.find(
    ({ id }) => id === recommendationId,
  );
  const usable =
    model.profile?.settings.recommendations &&
    rec &&
    (model.active?.id === rec.id || saved(model.history, rec.id)) &&
    isActionable(
      model.history,
      rec,
      model.behavior,
      model.now,
      model.products,
      model.evidence,
      model.config,
    );
  return (
    <section className="customer-demo-page recommendation-section">
      <PageMetadata title={copy.details} index={false} />
      <header className="demo-surface profile-heading">
        <h1>{copy.details}</h1>
      </header>
      <RecommendationNotice model={model} />
      {usable && rec ? (
        <RecommendationCard
          key={rec.id}
          rec={rec}
          surface="details"
          model={model}
          onDismiss={() => back.current?.focus()}
        />
      ) : (
        <p className="demo-surface">
          {model.profile && !model.profile.settings.recommendations
            ? copy.disabled
            : copy.unavailable}
        </p>
      )}
      <Link
        className="recommendation-link"
        ref={back}
        to="/app/recommendations"
      >
        {copy.back}
      </Link>
    </section>
  );
}
