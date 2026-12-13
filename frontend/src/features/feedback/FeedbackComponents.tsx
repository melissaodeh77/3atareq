import { Cookie, Star } from "lucide-react";
import { useId, useRef, useState } from "react";
import { Link } from "react-router";
import { ActionLink } from "../../components/ui";
import { catalog } from "../purchases/catalog";
import type { Purchase } from "../purchases/purchase";
import { useFeedback, useFeedbackRepository } from "./context";
import { useFeedbackCopy } from "./copy";
import type { CookieFeedback, Experience } from "./domain";

export function feedbackPath(purchaseId: string, productId: string) {
  return "/app/purchases/" + purchaseId + "/feedback/" + productId;
}

export function CookieImage({ productId }: { productId: string }) {
  const { copy, language } = useFeedbackCopy();
  const product = catalog.find(({ id }) => id === productId);
  return product?.image ? (
    <img
      className="feedback-photo"
      src={product.image}
      alt={product.name[language] + " · " + copy.illustration}
    />
  ) : (
    <div className="feedback-photo feedback-photo--empty" aria-hidden="true">
      <Cookie size={34} />
    </div>
  );
}

export function FeedbackNotice({
  model,
}: {
  model: ReturnType<typeof useFeedback>;
}) {
  const { copy } = useFeedbackCopy();
  if (model.snapshot.storage === "ready" && !model.snapshot.invalid)
    return null;
  return (
    <div className="demo-notice" role="status">
      {model.snapshot.invalid && <p>{copy.invalid}</p>}
      {model.snapshot.storage !== "ready" && <p>{copy.session}</p>}
    </div>
  );
}

export function HomeCookieFeedback() {
  const model = useFeedback();
  const { copy, language, starText } = useFeedbackCopy();
  const focus = useRef<HTMLAnchorElement>(null);
  if (!model.profile || !model.taste) return null;
  const { prompt, taste } = model;
  const latest = taste.valid[0];
  const favorite = catalog.find(({ id }) => id === taste.explicitFavorite);
  function respond(experience: Experience, action: "later" | "skipped") {
    model.repository.prompt(
      experience.purchase.customerId,
      experience.purchase.purchaseId,
      experience.item.productId,
      action,
    );
    requestAnimationFrame(() => focus.current?.focus());
  }
  return (
    <section className="demo-surface feedback-home" aria-label={copy.link}>
      {prompt && (
        <div className="feedback-home-prompt">
          <CookieImage productId={prompt.item.productId} />
          <div>
            <h2>{prompt.first ? copy.first : copy.repeat}</h2>
            <p>
              {prompt.item.productNameSnapshot[language]} · {copy.opinion}
            </p>
            <div className="feedback-inline-actions">
              <ActionLink
                to={feedbackPath(
                  prompt.purchase.purchaseId,
                  prompt.item.productId,
                )}
              >
                {copy.rate}
              </ActionLink>
              <button
                type="button"
                className="feedback-text-button"
                onClick={() => respond(prompt, "later")}
              >
                {copy.later}
              </button>
              <button
                type="button"
                className="feedback-text-button"
                onClick={() => respond(prompt, "skipped")}
              >
                {copy.skip}
              </button>
            </div>
          </div>
        </div>
      )}
      {latest && !prompt && (
        <p>
          {copy.latest} · {latest.experience.item.productNameSnapshot[language]}{" "}
          · {starText(latest.review.rating)}
        </p>
      )}
      {favorite && !prompt && (
        <p>
          {copy.favorite} · {favorite.name[language]}
        </p>
      )}
      <Link ref={focus} className="feedback-link" to="/app/cookies">
        {copy.link}
      </Link>
      <FeedbackNotice model={model} />
    </section>
  );
}

export function FeedbackEntry({
  review,
  name,
  valid,
}: {
  review: CookieFeedback;
  name: string;
  valid: boolean;
}) {
  const { copy, date, starText } = useFeedbackCopy();
  const repository = useFeedbackRepository();
  const dialog = useRef<HTMLDialogElement>(null);
  const title = useId();
  const description = useId();
  const [error, setError] = useState(false);

  function remove() {
    const result = repository.remove(review.customerId, review.feedbackId);
    if (result !== "invalid") {
      dialog.current?.close();
      requestAnimationFrame(() =>
        document.getElementById("feedback-history-heading")?.focus(),
      );
    } else setError(true);
  }

  return (
    <article className="feedback-entry">
      <h3>{name}</h3>
      <p className="feedback-rating-value">
        <Star size={18} aria-hidden="true" />
        {starText(review.rating)}
      </p>
      <p className="demo-help">
        {copy.updated} ·{" "}
        <time dateTime={review.updatedAt}>{date(review.updatedAt)}</time>
      </p>
      {!valid && <p className="feedback-muted-state">{copy.invalidated}</p>}
      {review.reasons.length > 0 && (
        <ul className="feedback-selected-reasons">
          {review.reasons.map(({ code, sentiment }) => (
            <li key={sentiment + "/" + code}>
              {copy[sentiment]} {copy.reasons[code]}
            </li>
          ))}
        </ul>
      )}
      {review.comment && (
        <p className="feedback-review-comment" dir="auto">
          {review.comment}
        </p>
      )}
      <div className="feedback-inline-actions">
        {valid && (
          <Link
            className="feedback-link"
            to={feedbackPath(review.purchaseId, review.productId)}
          >
            {copy.edit}
          </Link>
        )}
        <button
          className="feedback-text-button"
          type="button"
          onClick={() => {
            setError(false);
            dialog.current?.showModal();
          }}
        >
          {copy.remove}
        </button>
      </div>
      <dialog
        className="reset-dialog"
        ref={dialog}
        aria-labelledby={title}
        aria-describedby={description}
      >
        <h2 id={title}>{copy.removeTitle}</h2>
        <p id={description}>{copy.removeBody}</p>
        {error && (
          <p className="demo-error" role="alert">
            {copy.failed}
          </p>
        )}
        <div className="demo-actions">
          <form method="dialog">
            <button className="button button--outline" type="submit">
              {copy.cancel}
            </button>
          </form>
          <button
            className="button button--primary"
            type="button"
            onClick={remove}
          >
            {copy.remove}
          </button>
        </div>
      </dialog>
    </article>
  );
}

export function PurchaseFeedback({ purchase }: { purchase: Purchase }) {
  const model = useFeedback();
  const { copy, language } = useFeedbackCopy();
  const { taste } = model;
  if (!taste) return null;
  const products = new Map(
    purchase.items
      .filter(({ category }) => category === "cookie")
      .map((item) => [item.productId, item]),
  );
  const entries = [...products].flatMap(([productId, item]) => {
    const matches = (row: CookieFeedback) =>
      row.purchaseId === purchase.purchaseId && row.productId === productId;
    const valid = taste.valid.find(({ review }) => matches(review));
    const review = valid?.review ?? taste.invalidated.find(matches);
    if (review) {
      return [
        <FeedbackEntry
          key={productId}
          review={review}
          name={item.productNameSnapshot[language]}
          valid={Boolean(valid)}
        />,
      ];
    }
    const pending = taste.pending.some(
      (row) =>
        row.purchase.purchaseId === purchase.purchaseId &&
        row.item.productId === productId,
    );
    if (!pending) return [];
    return [
      <div className="feedback-entry" key={productId}>
        <h3>{item.productNameSnapshot[language]}</h3>
        <ActionLink
          variant="outline"
          to={feedbackPath(purchase.purchaseId, productId)}
        >
          {copy.rate}
        </ActionLink>
      </div>,
    ];
  });

  if (!entries.length) return null;
  return (
    <section className="demo-surface">
      <h2 id="feedback-history-heading" tabIndex={-1}>
        {copy.history}
      </h2>
      <FeedbackNotice model={model} />
      {entries}
    </section>
  );
}

export function useFeedbackMilestones() {
  const model = useFeedback();
  const { copy } = useFeedbackCopy();
  const dates = model.taste?.valid.map(({ review }) => review.createdAt).sort();
  const first = dates?.[0];
  const favorite = model.taste?.favoriteSelection?.at;
  return [
    ...(first
      ? [{ key: "feedback", date: first, label: copy.journeyReview }]
      : []),
    ...(favorite && favorite <= model.now
      ? [{ key: "favorite", date: favorite, label: copy.journeyFavorite }]
      : []),
  ].sort((a, b) => a.date.localeCompare(b.date));
}
