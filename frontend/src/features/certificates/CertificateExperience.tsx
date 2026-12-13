import { Award, Download, FileText, Share2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { ActionLink, IconTile } from "../../components/ui";
import { useLanguage } from "../../i18n/context";
import { analyzePurchases } from "../purchases/behavior";
import { usePurchases } from "../purchases/purchaseContext";
import {
  certificateCopy,
  certificateDate,
  certificateHeight,
  certificateImage,
  certificateWidth,
  downloadFile,
  paintCertificate,
} from "./artwork";
import type { Certificate } from "./certificate";
import { useCurrentCertificate } from "./context";

export function CertificateAchievement() {
  const { behavior } = usePurchases();
  const { record } = useCurrentCertificate();
  return record?.status === "issued" && behavior.certificate.achieved ? (
    <Achievement key={record.certificateId} record={record} />
  ) : null;
}

function Achievement({ record }: { record: Certificate }) {
  const { language } = useLanguage();
  const { repository } = useCurrentCertificate();
  const [visible] = useState(!record.presentedAt);
  const copy = certificateCopy[language];
  useEffect(() => {
    if (visible)
      repository.present(record.customerId, new Date().toISOString());
  }, [visible, repository, record.customerId]);
  if (!visible) return null;
  return (
    <aside className="certificate-achievement" role="status">
      <IconTile icon={Award} />
      <div>
        <h2>{copy.congratulations}</h2>
        <p>{copy.recognize}</p>
      </div>
    </aside>
  );
}

export function CertificateExperience() {
  const { behavior, profile } = usePurchases();
  const { record, snapshot } = useCurrentCertificate();
  const { language } = useLanguage();
  const copy = certificateCopy[language];
  if (!profile) return null;
  const valid = behavior.certificate.achieved && record?.status === "issued";
  return (
    <section className="demo-surface certificate-experience">
      <CertificateAchievement />
      <div>
        <p className="eyebrow">{copy.demo}</p>
        <h2>{valid ? copy.issued : record ? copy.revoked : copy.preview}</h2>
        {valid ? (
          <p>
            {copy.milestone} ·{" "}
            <time dateTime={record.milestoneReachedAt}>
              {certificateDate(record.milestoneReachedAt, language)}
            </time>{" "}
            · <bdi>{record.certificateId}</bdi>
          </p>
        ) : (
          <p>{record ? copy.suspend : copy.locked}</p>
        )}
      </div>
      {snapshot.storage !== "ready" && (
        <p role="status">
          {language === "ar"
            ? "حفظ الشهادة متاح خلال هالجلسة."
            : "Certificate storage is available for this session."}
        </p>
      )}
      <CertificateArtwork
        key={
          language +
          "/" +
          (valid ? record.certificateId + record.milestoneReachedAt : "preview")
        }
        record={valid ? record : undefined}
      />
    </section>
  );
}

function CertificateArtwork({ record }: { record?: Certificate }) {
  const { language } = useLanguage();
  const { repository } = useCurrentCertificate();
  const { repository: purchases } = usePurchases();
  const copy = certificateCopy[language];
  const canvas = useRef<HTMLCanvasElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState(false);
  const [busy, setBusy] = useState(false);
  const [caption, setCaption] = useState(false);
  const [message, setMessage] = useState("");
  useEffect(() => {
    const target = canvas.current;
    if (!target) return;
    let current = true;
    void paintCertificate(target, language, record)
      .then(async () => {
        const blob = record ? await certificateImage(target) : null;
        if (!current) return;
        setReady(true);
        if (blob && record)
          setFile(
            new File([blob], record.certificateId + ".png", {
              type: "image/png",
            }),
          );
      })
      .catch(() => {
        if (current) setError(true);
      });
    return () => {
      current = false;
    };
  }, [language, record]);

  function canExport() {
    if (
      !record ||
      repository.getSnapshot().value[record.customerId]?.status !== "issued"
    )
      return false;
    const current = analyzePurchases(
      purchases.list(record.customerId),
      record.customerId,
      new Date().toISOString(),
    );
    return (
      current.eligible[record.milestoneThreshold - 1]?.purchasedAt ===
      record.milestoneReachedAt
    );
  }

  async function pdf() {
    if (!canvas.current || !canExport()) return;
    setBusy(true);
    setError(false);
    try {
      const { exportCertificatePdf } = await import("./exportPdf");
      if (!canvas.current || !canExport() || !record) return;
      downloadFile(
        exportCertificatePdf(canvas.current),
        record.certificateId + ".pdf",
      );
    } catch {
      setError(true);
    } finally {
      setBusy(false);
    }
  }

  async function share() {
    if (!file || !canExport()) return;
    setError(false);
    try {
      if (navigator.canShare?.({ files: [file] }) && navigator.share) {
        await navigator.share({ files: [file], text: copy.caption });
      } else setCaption(true);
    } catch (cause) {
      if (!(cause instanceof DOMException && cause.name === "AbortError")) {
        setCaption(true);
        setError(true);
      }
    }
  }

  return (
    <>
      <figure className="certificate-frame" data-locked={!record}>
        <canvas
          ref={canvas}
          width={certificateWidth}
          height={certificateHeight}
          role="img"
          aria-label={
            copy.artwork +
            " · " +
            (record?.customerDisplayNameSnapshot ??
              (record ? copy.fallback : copy.preview))
          }
        />
        {!ready && !error && <figcaption>{copy.busy}</figcaption>}
      </figure>
      {record && (
        <>
          <div className="demo-actions">
            <button
              type="button"
              className="button button--primary"
              disabled={!file}
              onClick={() => {
                if (file && canExport()) downloadFile(file, file.name);
              }}
            >
              <Download size={17} aria-hidden="true" /> {copy.png}
            </button>
            <button
              type="button"
              className="button button--outline"
              disabled={!file || busy}
              onClick={() => void pdf()}
            >
              <FileText size={17} aria-hidden="true" />{" "}
              {busy ? copy.busy : copy.pdf}
            </button>
            <button
              type="button"
              className="button button--outline"
              disabled={!file}
              onClick={() => void share()}
            >
              <Share2 size={17} aria-hidden="true" /> {copy.share}
            </button>
          </div>
          {caption && (
            <div className="demo-field">
              <p>{copy.shareFallback}</p>
              <textarea
                className="demo-input"
                aria-label={copy.copy}
                readOnly
                value={copy.caption}
              />
              <button
                className="button button--outline"
                type="button"
                onClick={() => {
                  void navigator.clipboard
                    ?.writeText(copy.caption)
                    .then(() => setMessage(copy.copied))
                    .catch(() => setError(true));
                }}
              >
                {copy.copy}
              </button>
            </div>
          )}
        </>
      )}
      {message && <p role="status">{message}</p>}
      {error && (
        <p className="demo-error" role="alert">
          {copy.failed}
        </p>
      )}
      <ActionLink variant="outline" to="/app/journey" icon="back">
        {language === "ar" ? "ارجع لرحلتك" : "Back to your journey"}
      </ActionLink>
    </>
  );
}
