import { Star } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";
import { useParams } from "react-router";
import { PageMetadata } from "../../app/PageMetadata";
import { ActionLink } from "../../components/ui";
import { branchLabel } from "../purchases/catalog";
import { useFeedback } from "./context";
import { useFeedbackCopy } from "./copy";
import {
  feedbackPolicy,
  ratings,
  ratingTone,
  reasonCodes,
  sentiments,
} from "./domain";
import type {
  CookieFeedback,
  Experience,
  FeedbackReason,
  Rating,
} from "./domain";
import { CookieImage } from "./FeedbackComponents";

export function FeedbackForm() {
  const model = useFeedback();
  const { copy } = useFeedbackCopy();
  const { purchaseId, productId } = useParams();
  const experience = model.taste?.experiences.find(
    ({ purchase, item }) =>
      purchase.purchaseId === purchaseId && item.productId === productId,
  );
  const review = model.taste?.valid.find(
    ({ experience: row }) => row === experience,
  )?.review;
  return (
    <section className="customer-demo-page feedback-page">
      <PageMetadata title={copy.formTitle} index={false} />
      {experience &&
      model.profile &&
      !model.taste?.invalidated.some(
        (row) => row.purchaseId === purchaseId && row.productId === productId,
      ) ? (
        <FeedbackEditor
          key={model.profile.id + "/" + purchaseId + "/" + productId}
          experience={experience}
          review={review}
          model={model}
        />
      ) : (
        <section className="demo-surface">
          <h1>{copy.formTitle}</h1>
          <p>{model.profile ? copy.unavailable : copy.account}</p>
          <ActionLink to={model.profile ? "/app/cookies" : "/onboarding"}>
            {model.profile ? copy.link : copy.start}
          </ActionLink>
        </section>
      )}
    </section>
  );
}

function FeedbackEditor({
  experience,
  review,
  model,
}: {
  experience: Experience;
  review: CookieFeedback | undefined;
  model: ReturnType<typeof useFeedback>;
}) {
  const { copy, language, date, number, starText } = useFeedbackCopy();
  const [rating, setRating] = useState<Rating | null>(review?.rating ?? null);
  const [reasons, setReasons] = useState<readonly FeedbackReason[]>(
    review?.reasons ?? [],
  );
  const [comment, setComment] = useState(review?.comment ?? "");
  const [error, setError] = useState<"rating" | "save" | null>(null);
  const [result, setResult] = useState<"saved" | "session" | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const firstRating = useRef<HTMLInputElement>(null);
  const submitting = useRef(false);
  const { purchase, item, first } = experience;
  const returnTo = "/app/purchases/" + purchase.purchaseId;

  useEffect(() => {
    if (result) heading.current?.focus();
  }, [result]);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting.current) return;
    if (!rating) {
      setError("rating");
      firstRating.current?.focus();
      return;
    }
    submitting.current = true;
    const outcome = model.repository.write(
      purchase.customerId,
      purchase.purchaseId,
      item.productId,
      { rating, reasons, comment },
      review?.feedbackId,
    );
    if (outcome === "saved" || outcome === "session") {
      setError(null);
      setResult(outcome);
    } else {
      setError("save");
      submitting.current = false;
    }
  }

  if (result && rating) {
    const tone = ratingTone(rating);
    return (
      <section className="demo-surface feedback-completion" data-tone={tone}>
        <p className="eyebrow">{starText(rating)}</p>
        <h1 ref={heading} tabIndex={-1}>
          {copy.completed[tone]}
        </h1>
        <p>{copy.completionBody[tone]}</p>
        {result === "session" && <p role="status">{copy.session}</p>}
        <div className="demo-actions">
          <ActionLink to="/app">{copy.home}</ActionLink>
          <ActionLink to="/app/cookies" variant="outline">
            {copy.link}
          </ActionLink>
          <button
            className="button button--outline"
            type="button"
            onClick={() => {
              submitting.current = false;
              setResult(null);
              requestAnimationFrame(() => heading.current?.focus());
            }}
          >
            {copy.edit}
          </button>
        </div>
      </section>
    );
  }

  return (
    <>
      <header className="demo-surface feedback-hero">
        <CookieImage productId={item.productId} />
        <div>
          <p className="eyebrow">{first ? copy.first : copy.repeat}</p>
          <h1 ref={heading} tabIndex={-1}>
            {review ? copy.edit : copy.formTitle}
          </h1>
          <p>
            <strong>{item.productNameSnapshot[language]}</strong>
          </p>
          <p>
            {branchLabel(
              purchase.branchId,
              language,
              purchase.branchNameSnapshot,
            )}{" "}
            ·{" "}
            <time dateTime={purchase.purchasedAt}>
              {date(purchase.purchasedAt)}
            </time>
          </p>
          <p>{copy.opinion}</p>
        </div>
      </header>
      <form onSubmit={submit} className="demo-surface feedback-form" noValidate>
        <fieldset
          className="demo-fieldset"
          aria-describedby="feedback-rating-note"
        >
          <legend>{copy.rating}</legend>
          <div className="feedback-stars">
            {ratings.map((value) => (
              <label
                key={value}
                className="feedback-star"
                data-filled={rating !== null && value <= rating}
              >
                <input
                  type="radio"
                  name="rating"
                  value={value}
                  ref={value === 1 ? firstRating : undefined}
                  checked={rating === value}
                  onChange={() => {
                    setRating(value);
                    setError(null);
                  }}
                  aria-label={
                    starText(value) +
                    " · " +
                    (copy.ratingLabels[value - 1] ?? "")
                  }
                />
                <Star aria-hidden="true" size={25} />
                <span aria-hidden="true">{number(value)}</span>
              </label>
            ))}
          </div>
          <p
            id="feedback-rating-note"
            className="feedback-rating-caption"
            role={error === "rating" ? "alert" : undefined}
          >
            {error === "rating"
              ? copy.required
              : rating
                ? copy.ratingLabels[rating - 1]
                : ""}
          </p>
        </fieldset>
        {sentiments.map((sentiment) => (
          <fieldset key={sentiment} className="demo-fieldset">
            <legend>
              {copy[sentiment]}{" "}
              <span className="demo-help">· {copy.optional}</span>
            </legend>
            <div className="feedback-reasons">
              {reasonCodes.map((code) => {
                const checked = reasons.some(
                  (reason) =>
                    reason.code === code && reason.sentiment === sentiment,
                );
                return (
                  <label key={code} className="demo-choice">
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() =>
                        setReasons((previous) =>
                          checked
                            ? previous.filter(
                                (reason) =>
                                  reason.code !== code ||
                                  reason.sentiment !== sentiment,
                              )
                            : [...previous, { code, sentiment }],
                        )
                      }
                    />
                    {copy.reasons[code]}
                  </label>
                );
              })}
            </div>
          </fieldset>
        ))}
        <label className="demo-field">
          <span>
            {copy.comment} <span className="demo-help">· {copy.optional}</span>
          </span>
          <textarea
            className="demo-input feedback-comment"
            rows={3}
            value={comment}
            onChange={(event) => setComment(event.currentTarget.value)}
            aria-describedby="feedback-count feedback-privacy"
            maxLength={feedbackPolicy.commentLimit}
          />
        </label>
        <p id="feedback-count" className="demo-help">
          <bdi>
            {number(comment.length)} / {number(feedbackPolicy.commentLimit)}
          </bdi>
        </p>
        <p id="feedback-privacy" className="demo-help">
          {copy.private}
        </p>
        {error === "save" && (
          <p className="demo-error" role="alert">
            {copy.failed}
          </p>
        )}
        <div className="demo-actions">
          <button className="button button--primary" type="submit">
            {review ? copy.update : copy.submit}
          </button>
          <ActionLink to={returnTo} variant="outline">
            {copy.cancel}
          </ActionLink>
        </div>
      </form>
    </>
  );
}
