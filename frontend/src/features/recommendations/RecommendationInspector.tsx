import { useRef, useState } from "react";
import { ActionLink } from "../../components/ui";
import { PageMetadata } from "../../app/PageMetadata";
import { useFeedbackRepository } from "../feedback/context";
import { analyzeTaste } from "../feedback/taste";
import { analyzePurchases } from "../purchases/behavior";
import {
  businessDateTime,
  fromBusinessDateTime,
} from "../purchases/businessTime";
import { usePurchaseStore } from "../purchases/purchaseContext";
import { useRecommendations } from "./context";
import {
  policy,
  rankRecommendations,
  reconcileRecommendations,
  emptyHistory,
  offerStatus,
  activeRecommendation,
  dismissed,
  saved,
} from "./engine";
import { attributePurchases, metrics } from "./tracking";

export function RecommendationInspector() {
  const model = useRecommendations();
  const feedback = useFeedbackRepository();
  const { snapshot } = usePurchaseStore();
  const [clock, setClock] = useState("");
  const [excludeCookies, setExcludeCookies] = useState(false);
  const [message, setMessage] = useState("");
  const dialog = useRef<HTMLDialogElement>(null);
  const previewTime = fromBusinessDateTime(clock);
  const now = previewTime ?? model.now;
  const profile = model.profile;
  const behavior = analyzePurchases(snapshot.records, profile?.id ?? "", now);
  const evidence = profile
    ? analyzeTaste(profile, behavior, feedback.get(profile.id), now).evidence
    : undefined;
  const products = excludeCookies
    ? model.products.map((product) =>
        product.category === "cookie" ? { ...product, active: false } : product,
      )
    : model.products;
  const decision = profile
    ? rankRecommendations(
        profile,
        behavior,
        model.history,
        now,
        products,
        model.config,
        evidence,
      )
    : null;
  const projected = profile
    ? reconcileRecommendations(
        profile,
        behavior,
        model.history,
        now,
        products,
        model.config,
        evidence,
      )
    : emptyHistory;
  const attributions = profile
    ? attributePurchases(profile.id, model.behavior, model.history)
    : [];
  const summary = metrics(model.history, attributions);

  function reset() {
    if (!profile) return;
    const success = model.repository.reset(profile.id);
    dialog.current?.close();
    setMessage(
      success
        ? "Recommendation history cleared. Recalculate to start another local instance."
        : "The stored history could not be removed.",
    );
  }

  return (
    <section
      className="frame recommendation-inspector customer-demo-page"
      lang="en"
      dir="ltr"
    >
      <PageMetadata title="Recommendation inspector" index={false} />
      <header className="demo-surface profile-heading">
        <p className="eyebrow">Local demonstration · development only</p>
        <h1>Recommendation inspector</h1>
        <p>
          Inspect the rules, qualified events, and purchase associations for the
          active demo profile.
        </p>
        <div className="demo-actions">
          <ActionLink to="/dev/purchase-simulator" variant="outline">
            Purchase simulator
          </ActionLink>
          <ActionLink to="/app/recommendations" variant="outline">
            Customer pairings
          </ActionLink>
          <ActionLink to="/dev/feedback-inspector" variant="outline">
            Feedback inspector
          </ActionLink>
        </div>
      </header>
      {!profile ? (
        <section className="demo-surface">
          <p>Finish onboarding to inspect a demo profile.</p>
          <ActionLink to="/onboarding">Go to onboarding</ActionLink>
        </section>
      ) : (
        <>
          <section className="demo-surface">
            <h2>Decision controls</h2>
            <p>
              Active customer <bdi>{profile.nickname ?? profile.id}</bdi>
            </p>
            <label className="demo-field">
              Preview clock (Asia/Hebron)
              <input
                className="demo-input"
                type="datetime-local"
                value={clock}
                onChange={(event) => setClock(event.currentTarget.value)}
              />
            </label>
            <p className="demo-help">
              Preview time {businessDateTime(now)}. The override is read-only
              and applies only to this screen.
            </p>
            {clock && !previewTime && (
              <p className="demo-error" role="status">
                Choose a valid local time.
              </p>
            )}
            <label>
              <input
                type="checkbox"
                checked={excludeCookies}
                onChange={(event) =>
                  setExcludeCookies(event.currentTarget.checked)
                }
              />{" "}
              Preview with every cookie unavailable
            </label>
            <div className="demo-actions">
              <button
                type="button"
                className="button button--primary"
                onClick={() => {
                  model.repository.reconcile(
                    profile,
                    model.behavior,
                    model.now,
                    model.evidence,
                    model.products,
                    model.config,
                  );
                  setMessage(
                    "Recalculated with the current clock and catalog.",
                  );
                }}
              >
                Recalculate now
              </button>
              <button
                type="button"
                className="button button--outline"
                onClick={() => dialog.current?.showModal()}
              >
                Reset recommendation data
              </button>
            </div>
            {message && <p role="status">{message}</p>}
          </section>
          <Diagnostic
            title="Customer evidence"
            data={{
              declared: profile.declared,
              personalization: profile.settings.recommendations,
              eligiblePurchases: behavior.count,
              drinkTransactions: behavior.drinkPurchaseCount,
              observedDrink: behavior.favoriteDrink?.item.productId,
              observedCookie: behavior.favoriteCookie?.item.productId,
              cookieTransactions: behavior.cookiePurchaseCount,
              distinctCookies: behavior.distinctCookies,
              repeatByCookie: behavior.repeatByCookie,
              lastCookie: behavior.lastCookieDate,
            }}
          />
          <Diagnostic title="Candidates and exclusions" data={decision} />
          <Diagnostic
            title="Active and projected pairings"
            data={{
              active: model.active,
              projected: activeRecommendation(projected, now),
              offer: model.history.offer,
              projectedOfferStatus: offerStatus(
                projected,
                profile,
                behavior,
                now,
                products,
              ),
              lifecycle: model.history.recommendations.map((row) => ({
                id: row.id,
                states: [
                  ...(model.active?.id === row.id ? ["active"] : []),
                  ...(model.history.events.some(
                    (event) =>
                      event.recommendationId === row.id &&
                      event.type === "impression",
                  )
                    ? ["viewed"]
                    : []),
                  ...(model.history.events.some(
                    (event) =>
                      event.recommendationId === row.id &&
                      event.type === "clicked",
                  )
                    ? ["interacted"]
                    : []),
                  ...(saved(model.history, row.id) ? ["saved"] : []),
                  ...(dismissed(model.history, row.id) ? ["dismissed"] : []),
                  ...(attributions.some(
                    (entry) => entry.recommendationId === row.id,
                  )
                    ? ["converted"]
                    : []),
                  ...(row.expiresAt <= now ? ["expired"] : []),
                  ...(row.supersededAt ? ["superseded"] : []),
                ],
              })),
            }}
          />
          <Diagnostic title="Local demonstration metrics" data={summary} />
          <Diagnostic title="Purchase attribution" data={attributions} />
          <Diagnostic
            title="Recommendation events"
            data={model.history.events}
          />
          <Diagnostic title="Policy" data={policy} />
          <dialog
            className="reset-dialog"
            aria-labelledby="recommendation-reset-title"
            ref={dialog}
          >
            <h2 id="recommendation-reset-title">
              Clear this profile’s recommendation data?
            </h2>
            <p>
              This clears pairings, events, and the demo offer for this profile.
              Its purchase records stay available.
            </p>
            <div className="demo-actions">
              <form method="dialog">
                <button className="button button--outline" type="submit">
                  Cancel
                </button>
              </form>
              <button
                type="button"
                className="button button--primary"
                onClick={reset}
              >
                Clear recommendation data
              </button>
            </div>
          </dialog>
        </>
      )}
    </section>
  );
}
function Diagnostic({ title, data }: { title: string; data: unknown }) {
  return (
    <section className="demo-surface">
      <h2>{title}</h2>
      <pre>{JSON.stringify(data, null, 2)}</pre>
    </section>
  );
}
