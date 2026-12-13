import { useRef, useState } from "react";
import { Link } from "react-router";
import { PageMetadata } from "../../app/PageMetadata";
import { ActionLink } from "../../components/ui";
import { useCustomer } from "../customer/customerContext";
import { analyzePurchases } from "../purchases/behavior";
import {
  businessDateTime,
  fromBusinessDateTime,
} from "../purchases/businessTime";
import { usePurchaseStore } from "../purchases/purchaseContext";
import { useRecommendations } from "../recommendations/context";
import { rankRecommendations } from "../recommendations/engine";
import { feedbackAnalytics } from "./analytics";
import { useFeedback } from "./context";
import { experienceKeyOf, feedbackPolicy, selectPrompt } from "./domain";
import { feedbackPath } from "./FeedbackComponents";
import { analyzeTaste } from "./taste";

function InspectorData({ label, value }: { label: string; value: unknown }) {
  return (
    // eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- Keyboard users need to scroll this data region.
    <pre tabIndex={0} role="region" aria-label={label}>
      {JSON.stringify(value, null, 2)}
    </pre>
  );
}

export function FeedbackInspector() {
  const model = useFeedback();
  const recommendations = useRecommendations();
  const { snapshot: purchases } = usePurchaseStore();
  const { repository: customers } = useCustomer();
  const [clock, setClock] = useState("");
  const [status, setStatus] = useState("");
  const dialog = useRef<HTMLDialogElement>(null);
  const now = fromBusinessDateTime(clock) ?? model.now;
  const { profile, history } = model;
  const records = purchases.records.filter(
    (row) => row.customerId === profile?.id,
  );
  const behavior = analyzePurchases(records, profile?.id ?? "", now);
  const taste = profile ? analyzeTaste(profile, behavior, history, now) : null;
  const prominent = taste
    ? selectPrompt(taste.pending, history.prompts, now)
    : null;
  const decision = profile
    ? rankRecommendations(
        profile,
        behavior,
        recommendations.history,
        now,
        recommendations.products,
        recommendations.config,
        taste?.evidence,
      )
    : null;
  const metrics = profile
    ? feedbackAnalytics(records, { [profile.id]: history }, now)
    : null;

  function reset() {
    if (!profile) return;
    const success = model.repository.reset(
      profile.id,
      () =>
        profile.declared.favoriteCookieSelection?.source !==
          "cookie-experience-selection" ||
        customers.selectFavorite(profile.id, null),
    );
    dialog.current?.close();
    setStatus(
      success
        ? "Feedback and prompt data cleared for this customer."
        : "The stored feedback could not be cleared.",
    );
  }

  return (
    <section
      className="frame recommendation-inspector customer-demo-page feedback-page"
      lang="en"
      dir="ltr"
    >
      <PageMetadata title="Feedback inspector" index={false} />
      <header className="demo-surface profile-heading">
        <p className="eyebrow">Development only · Local demonstration</p>
        <h1>Feedback inspector</h1>
        <p>
          Preview cookie experiences, timing rules, and satisfaction metrics for
          the active demo customer.
        </p>
        <div className="demo-actions">
          <ActionLink to="/dev/purchase-simulator" variant="outline">
            Purchase simulator
          </ActionLink>
          <ActionLink to="/dev/recommendation-inspector" variant="outline">
            Recommendation inspector
          </ActionLink>
          <ActionLink to="/app/cookies" variant="outline">
            Customer cookie experiences
          </ActionLink>
        </div>
      </header>
      {profile && taste ? (
        <>
          <section className="demo-surface">
            <h2>Customer and reference time</h2>
            <p>
              <bdi>{profile.id}</bdi>
            </p>
            <label className="demo-field">
              Preview clock (Hebron)
              <input
                className="demo-input"
                type="datetime-local"
                value={clock || businessDateTime(model.now)}
                onChange={(event) => setClock(event.currentTarget.value)}
              />
            </label>
            <p>
              This clock previews calculations only. Customer screens use the
              browser clock.
            </p>
            <div className="demo-actions">
              <button
                type="button"
                className="button button--outline"
                onClick={() => setClock("")}
              >
                Use current time
              </button>
              <button
                type="button"
                className="button button--outline"
                onClick={() => dialog.current?.showModal()}
              >
                Reset customer feedback
              </button>
            </div>
            {status && <p role="status">{status}</p>}
            <dialog
              className="reset-dialog"
              ref={dialog}
              aria-labelledby="feedback-reset-heading"
            >
              <h2 id="feedback-reset-heading">
                Reset this customer’s feedback?
              </h2>
              <p>
                This clears local ratings, reminders, and the favorite picked
                through Cookie Experiences.
              </p>
              <div className="demo-actions">
                <form method="dialog">
                  <button type="submit" className="button button--outline">
                    Cancel
                  </button>
                </form>
                <button
                  type="button"
                  className="button button--primary"
                  onClick={reset}
                >
                  Confirm feedback reset
                </button>
              </div>
            </dialog>
          </section>
          <section className="demo-surface">
            <h2>Feedback opportunities</h2>
            <p>
              {taste.experiences.length} eligible · {taste.pending.length}{" "}
              pending · {taste.valid.length} valid · {taste.invalidated.length}{" "}
              invalidated
            </p>
            <p>
              Prominent prompt:{" "}
              {prominent ? experienceKeyOf(prominent) : "none"}
            </p>
            <InspectorData
              label="Prompt timing and state"
              value={{
                delayMinutes: feedbackPolicy.promptDelay / 60000,
                cooldownHours: feedbackPolicy.promptCooldown / 3600000,
                windowDays: feedbackPolicy.promptWindow / 86400000,
                prompts: history.prompts,
              }}
            />
            <ul>
              {taste.experiences.map((row) => (
                <li key={experienceKeyOf(row)}>
                  <Link
                    className="feedback-link"
                    to={feedbackPath(
                      row.purchase.purchaseId,
                      row.item.productId,
                    )}
                  >
                    {row.item.productNameSnapshot.en} ·{" "}
                    {row.purchase.purchaseId}
                  </Link>
                </li>
              ))}
            </ul>
          </section>
          <section className="demo-surface">
            <h2>Taste profile and validity</h2>
            <InspectorData
              label="Taste data"
              value={{
                explicitFavorite: taste.explicitFavorite,
                mostPurchased: taste.mostPurchased?.productId,
                highestRated: taste.highest?.id,
                ratings: taste.ratingSummary,
                products: taste.products.map(
                  ({ id, ratings, evidence, avoidedUntil, purchases }) => ({
                    id,
                    ratings,
                    evidence,
                    avoidedUntil,
                    purchases,
                  }),
                ),
                valid: taste.valid.map(({ review }) => review),
                invalidated: taste.invalidated,
              }}
            />
          </section>
          <section className="demo-surface">
            <h2>Feedback-aware recommendation ranking</h2>
            <InspectorData label="Candidate data" value={decision} />
          </section>
          <section className="demo-surface">
            <h2>Local demonstration satisfaction metrics</h2>
            <InspectorData label="Satisfaction data" value={metrics} />
          </section>
        </>
      ) : (
        <section className="demo-surface">
          <p>Finish onboarding to inspect a demo profile.</p>
          <ActionLink to="/onboarding">Go to onboarding</ActionLink>
        </section>
      )}
    </section>
  );
}
