import { Cookie } from "lucide-react";
import { useState } from "react";
import type { FormEvent } from "react";
import { Link } from "react-router";
import { PageMetadata } from "../../app/PageMetadata";
import { ActionLink, IconTile } from "../../components/ui";
import { isChoice } from "../customer/customer";
import { useCustomer } from "../customer/customerContext";
import { catalog, favoriteCookieIds } from "../purchases/catalog";
import { usePurchaseStore } from "../purchases/purchaseContext";
import {
  CookieImage,
  FeedbackEntry,
  FeedbackNotice,
  feedbackPath,
} from "./FeedbackComponents";
import { useFeedback } from "./context";
import { useFeedbackCopy } from "./copy";
import { experienceKeyOf } from "./domain";

type Model = ReturnType<typeof useFeedback>;
type Taste = NonNullable<Model["taste"]>;

function FavoriteForm({
  taste,
  customerId,
}: {
  taste: Taste;
  customerId: string;
}) {
  const { copy, language } = useFeedbackCopy();
  const { repository, snapshot } = useCustomer();
  const [selection, setSelection] = useState(taste.explicitFavorite ?? "");
  const [state, setState] = useState<"saved" | "error" | null>(null);
  const choices = favoriteCookieIds.filter(
    (id) =>
      taste.products.some((row) => row.id === id) ||
      id === taste.explicitFavorite,
  );
  if (!choices.length && !taste.explicitFavorite) return null;

  function apply(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const favorite = choices.find((id) => id === selection);
    if (selection && !favorite) {
      setState("error");
      return;
    }
    setState(
      repository.selectFavorite(customerId, favorite ?? null)
        ? "saved"
        : "error",
    );
  }

  return (
    <form className="demo-surface feedback-favorite" onSubmit={apply}>
      <h2>{copy.choose}</h2>
      <p>{copy.chooseHelp}</p>
      <label className="demo-field">
        <span>{copy.favorite}</span>
        <select
          className="demo-input"
          value={selection}
          onChange={(event) => {
            const id = event.currentTarget.value;
            setSelection(isChoice(choices, id) ? id : "");
            setState(null);
          }}
        >
          <option value="">{copy.chooseNone}</option>
          {choices.map((id) => (
            <option key={id} value={id}>
              {taste.products.find((row) => row.id === id)?.item
                .productNameSnapshot[language] ??
                catalog.find((row) => row.id === id)?.name[language]}
            </option>
          ))}
        </select>
      </label>
      <div className="demo-actions">
        <button type="submit" className="button button--primary">
          {copy.favoriteSave}
        </button>
        {taste.explicitFavorite && (
          <button
            type="button"
            className="button button--outline"
            onClick={() => {
              if (repository.selectFavorite(customerId, null)) {
                setSelection("");
                setState("saved");
              } else setState("error");
            }}
          >
            {copy.favoriteClear}
          </button>
        )}
      </div>
      {state === "saved" && (
        <p role="status">
          {snapshot.storage === "ready" ? copy.favoriteSaved : copy.session}
        </p>
      )}
      {state === "error" && <p role="alert">{copy.failed}</p>}
    </form>
  );
}

export function CookieExperience() {
  const model = useFeedback();
  const { copy, language, date, number, starText } = useFeedbackCopy();
  const { snapshot: purchases } = usePurchaseStore();
  const { taste, profile } = model;
  const favorite = catalog.find(({ id }) => id === taste?.explicitFavorite);
  return (
    <section className="customer-demo-page feedback-page">
      <PageMetadata title={copy.title} index={false} />
      <header className="demo-surface feedback-hero cookie-story-hero">
        <CookieImage productId={taste?.products[0]?.id ?? "chocolate-chunk"} />
        <div>
          <h1>{copy.title}</h1>
          <p>{copy.intro}</p>
        </div>
      </header>
      <FeedbackNotice model={model} />
      {taste && profile ? (
        <>
          {taste.products.length ? (
            <>
              <section
                className="demo-surface feedback-overview"
                aria-label={copy.link}
              >
                <dl className="feedback-counts">
                  {[
                    [copy.distinct, taste.products.length],
                    [copy.purchases, taste.cookiePurchaseCount],
                    [copy.rated, taste.ratedProducts],
                    [copy.submissions, taste.ratingSummary.count],
                  ].map(([label, value]) => (
                    <div key={label}>
                      <dt>{label}</dt>
                      <dd>{number(Number(value))}</dd>
                    </div>
                  ))}
                </dl>
                <dl className="preference-summary">
                  <div>
                    <dt>{copy.most}</dt>
                    <dd>
                      {taste.mostPurchased?.productNameSnapshot[language] ??
                        copy.noValue}
                    </dd>
                  </div>
                  <div>
                    <dt>{copy.highest}</dt>
                    <dd>
                      {taste.highest
                        ? taste.highest.item.productNameSnapshot[language] +
                          " · " +
                          copy.sample(
                            number(taste.highest.ratings.count),
                            taste.highest.ratings.count === 1,
                          )
                        : copy.noValue}
                    </dd>
                  </div>
                  <div>
                    <dt>{copy.favorite}</dt>
                    <dd>{favorite?.name[language] ?? copy.noValue}</dd>
                  </div>
                </dl>
              </section>
              <section>
                <h2>{copy.tried}</h2>
                <div className="feedback-tried-grid">
                  {taste.products.map((row) => (
                    <article
                      className="demo-surface feedback-product"
                      key={row.id}
                    >
                      <CookieImage productId={row.id} />
                      <div>
                        <h3>{row.item.productNameSnapshot[language]}</h3>
                        {row.id === taste.explicitFavorite && (
                          <p className="demo-help">{copy.favorite}</p>
                        )}
                        <dl className="preference-summary">
                          <div>
                            <dt>{copy.dates}</dt>
                            <dd>
                              <time dateTime={row.first.purchase.purchasedAt}>
                                {date(row.first.purchase.purchasedAt)}
                              </time>{" "}
                              ·{" "}
                              <time dateTime={row.last.purchase.purchasedAt}>
                                {date(row.last.purchase.purchasedAt)}
                              </time>
                            </dd>
                          </div>
                          <div>
                            <dt>{copy.purchases}</dt>
                            <dd>{number(row.purchases)}</dd>
                          </div>
                          <div>
                            <dt>{copy.latest}</dt>
                            <dd>
                              {row.latest
                                ? starText(row.latest.rating)
                                : copy.noValue}
                            </dd>
                          </div>
                          <div>
                            <dt>{copy.average}</dt>
                            <dd>
                              {row.ratings.average === null
                                ? copy.evidence.none
                                : number(row.ratings.average) +
                                  " / 5 · " +
                                  copy.sample(
                                    number(row.ratings.count),
                                    row.ratings.count === 1,
                                  )}
                            </dd>
                          </div>
                        </dl>
                        {row.latest && (
                          <p className="demo-help">
                            {copy.evidence[row.evidence]}
                          </p>
                        )}
                        {row.id === taste.explicitFavorite &&
                          row.latest &&
                          row.latest.rating <= 2 && (
                            <p className="feedback-muted-state">
                              {copy.conflict}
                            </p>
                          )}
                        <Link
                          className="feedback-link"
                          to={"/app/purchases/" + row.last.purchase.purchaseId}
                        >
                          {copy.purchase}
                        </Link>
                      </div>
                    </article>
                  ))}
                </div>
              </section>
            </>
          ) : (
            <section className="demo-surface">
              <IconTile icon={Cookie} />
              <h2>{copy.empty}</h2>
              <p>{copy.emptyBody}</p>
              <ActionLink to="/app/recommendations" variant="outline">
                {copy.discover}
              </ActionLink>
            </section>
          )}
          <FavoriteForm
            key={profile.id}
            taste={taste}
            customerId={profile.id}
          />
          {taste.pending.length > 0 && (
            <section className="demo-surface">
              <h2>{copy.pending}</h2>
              <ul className="feedback-pending">
                {[...taste.pending].reverse().map((row) => (
                  <li key={experienceKeyOf(row)}>
                    <div>
                      <strong>{row.item.productNameSnapshot[language]}</strong>
                      <p>
                        {row.first ? copy.first : copy.repeat} ·{" "}
                        <time dateTime={row.purchase.purchasedAt}>
                          {date(row.purchase.purchasedAt)}
                        </time>
                      </p>
                    </div>
                    <ActionLink
                      to={feedbackPath(
                        row.purchase.purchaseId,
                        row.item.productId,
                      )}
                      variant="outline"
                    >
                      {copy.rate}
                    </ActionLink>
                  </li>
                ))}
              </ul>
            </section>
          )}
          <section className="demo-surface">
            <h2 id="feedback-history-heading" tabIndex={-1}>
              {copy.history}
            </h2>
            {!model.history.feedback.length && <p>{copy.noFeedback}</p>}
            {taste.valid.map(({ review, experience }) => (
              <FeedbackEntry
                key={review.feedbackId}
                review={review}
                name={experience.item.productNameSnapshot[language]}
                valid
              />
            ))}
            {taste.invalidated.map((review) => {
              const item = purchases.records
                .find(
                  (row) =>
                    row.customerId === profile.id &&
                    row.purchaseId === review.purchaseId,
                )
                ?.items.find(({ productId }) => productId === review.productId);
              return (
                <FeedbackEntry
                  key={review.feedbackId}
                  review={review}
                  name={item?.productNameSnapshot[language] ?? review.productId}
                  valid={false}
                />
              );
            })}
          </section>
        </>
      ) : (
        <section className="demo-surface">
          <p>{copy.account}</p>
          <ActionLink to="/onboarding">{copy.start}</ActionLink>
        </section>
      )}
    </section>
  );
}
