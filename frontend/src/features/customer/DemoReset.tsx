import { useId, useRef, useState } from "react";
import { useNavigate } from "react-router";
import { useCertificateStore } from "../certificates/context";
import { useDirectory } from "../demo/context";
import { useTokens } from "../staff/context";
import { useFeedbackRepository } from "../feedback/context";
import { usePurchaseStore } from "../purchases/purchaseContext";
import { useRecommendationRepository } from "../recommendations/context";
import { useCustomer } from "./customerContext";

export function DemoReset() {
  const { copy, repository, snapshot } = useCustomer();
  const { repository: purchases } = usePurchaseStore();
  const { repository: certificates } = useCertificateStore();
  const { repository: tokens } = useTokens();
  const { repository: directory } = useDirectory();
  const feedback = useFeedbackRepository();
  const recommendations = useRecommendationRepository();
  const navigate = useNavigate();
  const [resetError, setResetError] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const title = useId();
  const description = useId();

  function reset() {
    const current = snapshot.record;
    if (
      current
        ? tokens.resetCustomers(new Set([current.id]), () =>
            directory.remove(new Set([current.id]), () =>
              certificates.resetCustomer(current.id, () =>
                feedback.reset(current.id, () =>
                  recommendations.reset(current.id, () =>
                    purchases.resetCustomer(current.id, () =>
                      repository.reset(current.id),
                    ),
                  ),
                ),
              ),
            ),
          )
        : repository.reset()
    ) {
      dialog.current?.close();
      navigate("/onboarding", { replace: true });
    } else {
      setResetError(true);
    }
  }

  return (
    <>
      <button
        className="button button--outline"
        type="button"
        onClick={() => {
          setResetError(false);
          dialog.current?.showModal();
        }}
      >
        {copy.reset}
      </button>
      <dialog
        ref={dialog}
        className="reset-dialog"
        aria-labelledby={title}
        aria-describedby={description}
      >
        <h2 id={title}>{copy.resetTitle}</h2>
        <p id={description}>{copy.resetBody}</p>
        {resetError && (
          <p className="demo-error" role="alert">
            {copy.resetError}
          </p>
        )}
        <div className="demo-actions">
          <form method="dialog">
            <button type="submit" className="button button--primary">
              {copy.cancel}
            </button>
          </form>
          <button
            type="button"
            className="button button--outline"
            onClick={reset}
          >
            {copy.confirmReset}
          </button>
        </div>
      </dialog>
    </>
  );
}
