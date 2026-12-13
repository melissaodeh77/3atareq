import { QrCode } from "lucide-react";
import { useEffect, useState } from "react";
import { PageMetadata } from "../../app/PageMetadata";
import { ActionLink, IconTile } from "../../components/ui";
import { useCustomer } from "../customer/customerContext";
import { useWorkLocale } from "../demo/workUi";
import { usePurchaseStore } from "../purchases/purchaseContext";
import { useTokens, useVerificationClock } from "./context";
import { tokenCopy } from "./qrCopy";
import { inspectToken, qrPrefix } from "./tokens";

function QrImage({
  payload,
  label,
  error,
}: {
  payload: string;
  label: string;
  error: string;
}) {
  const [source, setSource] = useState("");
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let mounted = true;
    void import("qrcode")
      .then(({ default: qr }) =>
        qr.toDataURL(payload, {
          width: 384,
          margin: 4,
          errorCorrectionLevel: "M",
        }),
      )
      .then((value) => {
        if (mounted) setSource(value);
      })
      .catch(() => {
        if (mounted) setFailed(true);
      });
    return () => {
      mounted = false;
    };
  }, [payload]);
  return failed ? (
    <p role="alert">{error}</p>
  ) : source ? (
    <img
      className="customer-qr-image"
      src={source}
      alt={label}
      width={384}
      height={384}
    />
  ) : null;
}

export function PurchaseQr() {
  const { tr, language } = useWorkLocale();
  const { snapshot: customer } = useCustomer();
  const { snapshot: purchases } = usePurchaseStore();
  const { repository, snapshot } = useTokens();
  const now = useVerificationClock();
  const [error, setError] = useState(false);
  const profile = customer.record?.kind === "profile" ? customer.record : null;
  const token = [...snapshot.value]
    .reverse()
    .find((row) => row.customerId === profile?.id);
  const state = token ? inspectToken(token, purchases.records, now) : null;
  const seconds =
    token && state === "active"
      ? Math.ceil((Date.parse(token.expiresAt) - Date.parse(now)) / 1000)
      : 0;
  const countdown =
    Math.floor(seconds / 60) + ":" + String(seconds % 60).padStart(2, "0");
  const title = tr("خلّي مشوارك ينحسب.", "Make your stop count.");
  return (
    <div className="customer-demo-page">
      <PageMetadata title={title} index={false} />
      <section className="demo-surface purchase-qr-panel">
        <IconTile icon={QrCode} />
        <h1>{title}</h1>
        {profile ? (
          <>
            <p>
              {tr(
                "ورجي الكاشير هالرمز بعد طلبك عشان ينضاف لمشوارك.",
                "Show the cashier this code after your order so they can record it in your journey.",
              )}
            </p>
            <p className="demo-help">
              {tr(
                "رمز تجريبي لمرة واحدة. افتح بوابة الكاشير بنفس المتصفح وعلى نفس عنوان الموقع.",
                "A single-use demo code. Open the cashier portal in the same browser and site origin.",
              )}
            </p>
            {state && (
              <p role="status">
                <strong>{tokenCopy[language][state]}</strong>
              </p>
            )}
            {token && state === "active" && (
              <>
                <QrImage
                  key={token.tokenId}
                  payload={qrPrefix + token.opaqueToken}
                  label={tr("رمز شراء العميل", "Customer purchase QR")}
                  error={tr(
                    "تعذّر رسم الرمز. استخدم الرمز النصي.",
                    "The QR image could not be drawn. Use the fallback code.",
                  )}
                />
                <dl className="qr-code-meta">
                  <div>
                    <dt>{tr("الرمز النصي", "Fallback code")}</dt>
                    <dd>
                      <code data-testid="fallback-code" dir="ltr">
                        {token.fallbackCode}
                      </code>
                    </dd>
                  </div>
                  <div>
                    <dt>{tr("الوقت المتبقّي", "Time left")}</dt>
                    <dd>
                      <bdi>{countdown}</bdi>
                    </dd>
                  </div>
                </dl>
              </>
            )}
            <button
              className="button button--primary"
              type="button"
              onClick={() => {
                setError(
                  !repository.issue(profile.id, new Date().toISOString()),
                );
              }}
            >
              {token
                ? tr("رمز جديد", "Generate new code")
                : tr("جهّز رمز الشراء", "Generate purchase code")}
            </button>
            {(error || snapshot.storage !== "ready") && (
              <p role="alert" className="demo-error">
                {tokenCopy[language].unavailable}
              </p>
            )}
            <ActionLink to="/app/purchases" variant="outline" icon="back">
              {tr("ارجع للمشتريات", "Back to purchases")}
            </ActionLink>
          </>
        ) : (
          <ActionLink to="/onboarding">
            {tr("كمّل ملفّك التجريبي", "Complete your demo profile")}
          </ActionLink>
        )}
      </section>
    </div>
  );
}
