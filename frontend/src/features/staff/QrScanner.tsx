import { Camera, ScanLine } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { ActionLink } from "../../components/ui";
import { useCatalog, useDirectory } from "../demo/context";
import { useWorkLocale } from "../demo/workUi";
import { analyzePurchases } from "../purchases/behavior";
import { usePurchaseStore } from "../purchases/purchaseContext";
import { useStaffSession, useTokens } from "./context";
import { tokenCopy } from "./qrCopy";
import { resolveToken } from "./tokens";
import type { Resolution } from "./tokens";

export function QrScanner() {
  const { tr, language, number } = useWorkLocale();
  const staff = useStaffSession();
  const tokens = useTokens();
  const directory = useDirectory();
  const purchases = usePurchaseStore();
  const { snapshot: catalog } = useCatalog();
  const [code, setCode] = useState(staff.snapshot.value.code);
  const [result, setResult] = useState<Resolution | null>(null);
  const [decoded, setDecoded] = useState(false);
  const [camera, setCamera] = useState<
    "idle" | "opening" | "scanning" | "denied" | "unsupported" | "failed"
  >("idle");
  const [imageError, setImageError] = useState(false);
  const video = useRef<HTMLVideoElement>(null);
  const stream = useRef<MediaStream | null>(null);
  const timer = useRef<number | undefined>(undefined);
  const operation = useRef(0);
  const branch = catalog.value.branches.find(
    ({ id }) => id === staff.snapshot.value.session?.branchId,
  );

  useEffect(
    () => () => {
      operation.current++;
      window.clearTimeout(timer.current);
      stream.current?.getTracks().forEach((track) => track.stop());
    },
    [],
  );

  function stop() {
    operation.current++;
    window.clearTimeout(timer.current);
    stream.current?.getTracks().forEach((track) => track.stop());
    stream.current = null;
    if (video.current) video.current.srcObject = null;
    setCamera("idle");
  }

  function resolve(value: string, scanned: boolean) {
    tokens.repository.refresh();
    directory.repository.refresh();
    purchases.repository.refresh();
    const data = tokens.repository.getSnapshot();
    const response: Resolution =
      data.storage === "unavailable"
        ? { status: "unavailable" }
        : resolveToken(
            value,
            data.value,
            directory.repository.getSnapshot().value,
            purchases.repository.getSnapshot().records,
            new Date().toISOString(),
          );
    setDecoded(scanned);
    setResult(response);
    staff.repository.select(
      response.status === "active" ? response.token.fallbackCode : "",
    );
  }

  async function start() {
    if (!navigator.mediaDevices?.getUserMedia) {
      setCamera("unsupported");
      return;
    }
    stop();
    const id = operation.current;
    setCamera("opening");
    try {
      const media = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: "environment" } },
        audio: false,
      });
      if (operation.current !== id || !video.current) {
        media.getTracks().forEach((track) => track.stop());
        return;
      }
      stream.current = media;
      const target = video.current;
      target.srcObject = media;
      await target.play();
      const { decodeQrFrame } = await import("./decodeQr");
      if (operation.current !== id) return;
      setCamera("scanning");
      function scan() {
        if (operation.current !== id) return;
        try {
          const payload = decodeQrFrame(
            target,
            target.videoWidth,
            target.videoHeight,
          );
          if (payload) {
            stop();
            resolve(payload, true);
          } else timer.current = window.setTimeout(scan, 230);
        } catch {
          stop();
          setCamera("failed");
        }
      }
      scan();
    } catch (cause) {
      if (operation.current !== id) return;
      stop();
      setCamera(
        cause instanceof DOMException && cause.name === "NotAllowedError"
          ? "denied"
          : "failed",
      );
    }
  }

  async function scanImage(file: File | undefined) {
    setImageError(false);
    if (!file) return;
    if (!file.type.startsWith("image/") || file.size > 8_000_000) {
      setImageError(true);
      return;
    }
    stop();
    const id = operation.current;
    try {
      const { decodeQrFrame } = await import("./decodeQr");
      const bitmap = await createImageBitmap(file);
      try {
        if (id !== operation.current) return;
        const payload = decodeQrFrame(bitmap, bitmap.width, bitmap.height);
        if (payload) resolve(payload, true);
        else setImageError(true);
      } finally {
        bitmap.close();
      }
    } catch {
      if (id === operation.current) setImageError(true);
    }
  }

  const cameraMessages = {
    idle: "",
    opening: tr("عم نفتح الكاميرا…", "Opening camera…"),
    scanning: tr("قرّب الرمز لوسط الصورة.", "Center the code in the camera."),
    unsupported: tr(
      "الكاميرا غير مدعومة. استخدم الرمز النصي.",
      "Camera access is unsupported. Use the fallback code.",
    ),
    denied: tr(
      "تم رفض إذن الكاميرا. استخدم الرمز النصي.",
      "Camera permission was denied. Use the fallback code.",
    ),
    failed: tr(
      "الكاميرا غير متاحة. استخدم الرمز النصي.",
      "Camera unavailable. Use the fallback code.",
    ),
  };
  return (
    <div className="staff-columns">
      <section className="demo-surface">
        <h2>
          <Camera size={20} aria-hidden="true" />{" "}
          {tr("مسح الرمز", "Scan a QR code")}
        </h2>
        <p>
          {tr(
            "الكاميرا بتشتغل بس لما تطلبها، والصورة تظل على جهازك.",
            "The camera starts when requested. Its frames stay on this device.",
          )}
        </p>
        <video
          ref={video}
          muted
          playsInline
          hidden={camera !== "scanning"}
          aria-label={tr("معاينة الكاميرا", "Camera preview")}
        />
        <div className="demo-actions">
          <button
            type="button"
            className="button button--primary"
            onClick={() => void start()}
            disabled={camera === "opening" || camera === "scanning"}
          >
            {tr("شغّل الكاميرا", "Start camera")}
          </button>
          {(camera === "opening" || camera === "scanning") && (
            <button
              type="button"
              className="button button--outline"
              onClick={stop}
            >
              {tr("أوقف الكاميرا", "Stop camera")}
            </button>
          )}
        </div>
        {cameraMessages[camera] && (
          <p role="status">{cameraMessages[camera]}</p>
        )}
        <label className="demo-field">
          {tr("افتح صورة رمز", "Open QR image")}
          <input
            className="demo-input"
            type="file"
            accept="image/*"
            onChange={(event) => void scanImage(event.currentTarget.files?.[0])}
          />
        </label>
        {imageError && (
          <p role="alert" className="demo-error">
            {tr(
              "ما قدرنا نقرأ رمز من الصورة.",
              "No readable QR code was found in the image.",
            )}
          </p>
        )}
      </section>
      <section className="demo-surface">
        <h2>
          <ScanLine size={20} aria-hidden="true" />{" "}
          {tr("الرمز النصي", "Fallback code")}
        </h2>
        <form
          className="work-form"
          onSubmit={(event) => {
            event.preventDefault();
            resolve(code, false);
          }}
        >
          <label className="demo-field">
            {tr("رمز شراء العميل", "Customer purchase code")}
            <input
              className="demo-input"
              dir="ltr"
              maxLength={64}
              value={code}
              onChange={(event) => setCode(event.currentTarget.value)}
              autoComplete="off"
            />
          </label>
          <button className="button button--primary" type="submit">
            {tr("تحقّق من الرمز", "Resolve code")}
          </button>
        </form>
        {decoded && (
          <p role="status">
            {tr("تمت قراءة صورة الرمز.", "QR image decoded.")}
          </p>
        )}
        {result && <p role="status">{tokenCopy[language][result.status]}</p>}
        {result?.status === "active" && (
          <>
            <p>
              <strong>
                {result.customer.nickname ?? tr("عميل تجريبي", "Demo customer")}
              </strong>{" "}
              · <bdi>{result.customer.id.slice(-8)}</bdi>
            </p>
            <p>
              {tr("الطلبات المؤهّلة", "Eligible visits")} ·{" "}
              {number(
                analyzePurchases(
                  purchases.snapshot.records,
                  result.customer.id,
                  new Date().toISOString(),
                ).count,
              )}
            </p>
            {branch?.active && (
              <ActionLink to="/staff/purchases/new">
                {tr("سجّل الطلب", "Record purchase")}
              </ActionLink>
            )}
          </>
        )}
      </section>
    </div>
  );
}
