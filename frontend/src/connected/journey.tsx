import { useMutation } from "@tanstack/react-query";
import { Link } from "react-router";
import type { Certificate } from "../../../packages/shared-domain/src/certificates/rules";
import { useLanguage } from "../i18n/context";
import { ApiFailure } from "../services/backendApi";
import { Failure, Panel, useRemote, useText } from "./common";
import { request } from "./session";

type Progress = {
  count: number;
  value: number;
  target: number;
  remaining: number;
  achieved: boolean;
};
type Journey = {
  milestones: { key: string; date: string | null }[];
  certificateProgress: Progress;
};
const labels: Record<string, [string, string]> = {
  started: ["بدأت رحلتك", "Journey started"],
  firstPurchase: ["أول طلب", "First purchase"],
  firstDrinkPurchase: ["أول شراء مشروب", "First drink purchase"],
  drinkPattern: ["بدأت عادتك مع القهوة", "Your drink routine began"],
  firstCookie: ["أول كوكي", "First cookie"],
  fifthPurchase: ["الطلب الخامس", "Fifth purchase"],
  firstCookieWithDrink: ["أول كوكي مع مشروب", "First cookie with a drink"],
  repeatCookie: ["كرّرت شراء الكوكي", "Bought cookies again"],
  checkpoint5: ["الطلب الخامس", "Fifth purchase"],
  checkpoint10: ["الطلب العاشر", "Tenth purchase"],
  checkpoint15: ["الطلب الخامس عشر", "Fifteenth purchase"],
  tenthPurchase: ["الطلب العاشر", "Tenth purchase"],
  fifteenthPurchase: ["الطلب الخامس عشر", "Fifteenth purchase"],
  firstFeedback: ["أول تقييم", "First review"],
  certificateIssued: ["صدرت الشهادة", "Certificate issued"],
};

function ProgressView({ row }: { row: Progress }) {
  const t = useText();
  return (
    <label className="live-progress">
      <span>
        {t("مشتريات مؤهلة", "Eligible purchases")} · {row.count} / {row.target}
      </span>
      <progress value={row.value} max={row.target} />
    </label>
  );
}

export function JourneyPage() {
  const t = useText();
  const { language } = useLanguage();
  const result = useRemote<Journey>("/customers/me/journey", true, 20_000);
  return (
    <Panel title={t("رحلتي مع عَ الطريق", "My Atareeq journey")}>
      <Failure error={result.error} />
      {result.isPending && (
        <p role="status">{t("جاري تحميل الرحلة…", "Loading your journey…")}</p>
      )}
      {result.data && (
        <>
          <ProgressView row={result.data.certificateProgress} />
          <ul className="live-list">
            {result.data.milestones.map((item) => {
              const label = labels[item.key];
              return (
                label && (
                  <li key={item.key}>
                    {t(...label)} ·{" "}
                    {item.date ? (
                      <time dateTime={item.date}>
                        {new Date(item.date).toLocaleDateString(
                          language === "ar" ? "ar-PS" : "en-GB",
                          { timeZone: "Asia/Hebron" },
                        )}
                      </time>
                    ) : (
                      t("لم تصل بعد", "Upcoming")
                    )}
                  </li>
                )
              );
            })}
          </ul>
          <Link to="/app/certificates">
            {t("عرض الشهادة", "View certificate")}
          </Link>
        </>
      )}
    </Panel>
  );
}

export function CertificatesPage() {
  const t = useText();
  const { language } = useLanguage();
  const progress = useRemote<Progress>(
    "/customers/me/certificate-progress",
    true,
    30_000,
  );
  const records = useRemote<Certificate[]>(
    "/customers/me/certificates",
    true,
    30_000,
  );
  const certificate = records.data?.[0];
  const download = useMutation({
    mutationFn: async ({
      id,
      format,
    }: {
      id: string;
      format: "png" | "pdf" | "share";
    }) => {
      const row = await request<Certificate>(
        `/customers/me/certificates/${id}`,
      );
      if (row.status !== "issued")
        throw new ApiFailure(409, "CERTIFICATE_REVOKED", null);
      const art = await import("../features/certificates/artwork");
      const canvas = document.createElement("canvas");
      await art.paintCertificate(canvas, language, row);
      if (format === "pdf") {
        const { exportCertificatePdf } =
          await import("../features/certificates/exportPdf");
        art.downloadFile(exportCertificatePdf(canvas), "atareeq-journey.pdf");
      } else {
        const blob = await art.certificateImage(canvas);
        const file = new File([blob], "atareeq-journey.png", {
          type: "image/png",
        });
        if (format === "share" && navigator.canShare?.({ files: [file] }))
          await navigator.share({ files: [file] });
        else art.downloadFile(file, file.name);
      }
    },
    onError: () => {
      void records.refetch();
      void progress.refetch();
    },
  });
  return (
    <Panel title={t("شهادة الرحلة", "Journey certificate")}>
      <Failure error={progress.error ?? records.error ?? download.error} />
      {(progress.isPending || records.isPending) && (
        <p role="status">{t("جاري تحميل الشهادة…", "Loading certificate…")}</p>
      )}
      {progress.data && <ProgressView row={progress.data} />}
      {records.data && !certificate && (
        <p>
          {t(
            "تتوفر الشهادة بعد ١٥ عملية شراء مؤهلة.",
            "The certificate becomes available after 15 eligible purchases.",
          )}
        </p>
      )}
      {certificate?.status === "revoked" && (
        <p role="status">
          {t(
            "أوقفت الشهادة بعد تغيّر عدد المشتريات المؤهلة.",
            "The certificate was revoked after the eligible purchase count changed.",
          )}
        </p>
      )}
      {certificate?.status === "issued" && (
        <article className="live-card live-certificate">
          <h2>
            {certificate.customerDisplayNameSnapshot ??
              t("رفيق عَ الطريق", "Atareeq companion")}
          </h2>
          <p>
            {t(
              "شكرًا على ١٥ مشوار مع عَ الطريق.",
              "Thank you for 15 visits with Atareeq.",
            )}
          </p>
          <p>
            {t("شهادة تقدير", "Journey recognition")} ·{" "}
            <bdi>{certificate.certificateId}</bdi>
          </p>
          <div className="live-actions">
            {(["png", "pdf", "share"] as const).map((format) => (
              <button
                key={format}
                disabled={download.isPending}
                onClick={() =>
                  download.mutate({ format, id: certificate.certificateId })
                }
              >
                {format === "share"
                  ? t("مشاركة", "Share")
                  : t("تنزيل", "Download") + " " + format.toUpperCase()}
              </button>
            ))}
          </div>
        </article>
      )}
    </Panel>
  );
}
