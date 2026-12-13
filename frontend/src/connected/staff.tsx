import { useEffect, useRef, useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { Link } from "react-router";
import { useLanguage } from "../i18n/context";
import {
  ApiFailure,
  type ApiPage,
  type ConfirmPurchase,
} from "../services/backendApi";
import {
  Failure,
  Panel,
  useRemote,
  useText,
  type Branch,
  type Product,
} from "./common";
import { money, type Receipt } from "./purchases";
import { queryClient, request } from "./session";

type Resolution = { nickname: string | null; expiresAt: string };
type Review = { body: ConfirmPurchase; key: string; total: number };

export function StaffDesk() {
  const t = useText();
  const { language } = useLanguage();
  const branches = useRemote<Branch[]>("/staff/me/branches");
  const catalog = useRemote<ApiPage<Product>>("/products?limit=100");
  const [branchId, setBranchId] = useState("");
  const [code, setCode] = useState("");
  const [items, setItems] = useState<Record<string, number>>({});
  const [review, setReview] = useState<Review>();
  const [receipt, setReceipt] = useState<Receipt>();
  const [scanning, setScanning] = useState(false);
  const [scanError, setScanError] = useState(false);
  const [now, setNow] = useState(Date.now);
  const video = useRef<HTMLVideoElement>(null);
  const resolve = useMutation({
    mutationFn: (body: { branchId: string; code: string }) =>
      request<Resolution>("/staff/purchase-tokens/resolve", {
        method: "POST",
        body,
      }),
    onSuccess: () => setNow(Date.now()),
  });
  const confirm = useMutation({
    mutationFn: (next: Review) =>
      request<Receipt>("/staff/purchases", {
        method: "POST",
        body: next.body,
        idempotencyKey: next.key,
      }),
    onSuccess: (row) => {
      setReceipt(row);
      setReview(undefined);
      setItems({});
      setCode("");
      resolve.reset();
      void queryClient.invalidateQueries({
        predicate: ({ queryKey }) =>
          String(queryKey[1]).startsWith("/staff/purchases"),
      });
    },
    onError: (error) => {
      if (
        error instanceof ApiFailure &&
        ["PRICE_CHANGED", "PRODUCT_INACTIVE"].includes(error.code)
      ) {
        setReview(undefined);
        void catalog.refetch();
      }
    },
  });
  useEffect(() => {
    if (!scanning) return;
    let active = true;
    let stream: MediaStream | undefined;
    let timer: number | undefined;
    const view = video.current;
    const scan = async () => {
      if (!navigator.mediaDevices?.getUserMedia || !view)
        throw new Error("Camera unavailable");
      const camera = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: "environment" } },
        audio: false,
      });
      if (!active) {
        camera.getTracks().forEach((track) => track.stop());
        return;
      }
      stream = camera;
      view.srcObject = camera;
      await view.play();
      const { default: jsQR } = await import("jsqr");
      const canvas = document.createElement("canvas");
      const context = canvas.getContext("2d", { willReadFrequently: true });
      if (!context) throw new Error("Camera unavailable");
      const read = () => {
        if (!active) return;
        if (view.videoWidth > 0) {
          canvas.width = Math.min(view.videoWidth, 640);
          canvas.height = Math.round(
            (view.videoHeight * canvas.width) / view.videoWidth,
          );
          context.drawImage(view, 0, 0, canvas.width, canvas.height);
          const image = context.getImageData(0, 0, canvas.width, canvas.height);
          const found = jsQR(image.data, image.width, image.height)?.data;
          if (found && /^atq-purchase:v1:[A-Za-z0-9_-]{32}$/.test(found)) {
            setCode(found);
            setScanning(false);
            return;
          }
        }
        timer = window.setTimeout(read, 180);
      };
      read();
    };
    const hide = () => {
      if (document.visibilityState !== "visible") setScanning(false);
    };
    document.addEventListener("visibilitychange", hide);
    void scan().catch(() => {
      if (active) {
        setScanError(true);
        setScanning(false);
      }
    });
    return () => {
      active = false;
      stream?.getTracks().forEach((track) => track.stop());
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", hide);
      if (view) view.srcObject = null;
    };
  }, [scanning]);

  const activeBranch = branchId || branches.data?.[0]?.id || "";
  const selected = (catalog.data?.items ?? []).flatMap((product) => {
    const quantity = items[product.id] ?? 0;
    return quantity > 0 ? [{ product, quantity }] : [];
  });
  const total = selected.reduce(
    (sum, { product, quantity }) => sum + product.priceMinorUnits * quantity,
    0,
  );
  const expires = resolve.data?.expiresAt;
  useEffect(() => {
    if (!expires) return;
    const timer = window.setTimeout(
      () => setNow(Date.now()),
      Math.max(0, Date.parse(expires) - Date.now() + 10),
    );
    return () => window.clearTimeout(timer);
  }, [expires]);
  const verification = expires ? Date.parse(expires) > now : false;
  const failure = confirm.error instanceof ApiFailure ? confirm.error : null;
  return (
    <Panel title={t("تسجيل مشتريات العميل", "Record a customer purchase")}>
      <Failure
        error={
          branches.error ?? catalog.error ?? resolve.error ?? confirm.error
        }
      />
      {failure?.code === "PRICE_CHANGED" && (
        <p role="status">
          {t(
            "تغيّر السعر. راجع الأسعار الجديدة قبل التأكيد.",
            "A price changed. Review updated prices before confirming.",
          )}
        </p>
      )}
      {receipt && (
        <p role="status">
          {t("تم تسجيل العملية.", "Purchase recorded.")}{" "}
          <Link to={`/staff/purchases/${receipt.id}`}>{receipt.reference}</Link>
        </p>
      )}
      <form
        className="live-form"
        onSubmit={(event) => {
          event.preventDefault();
          setReceipt(undefined);
          setScanning(false);
          resolve.mutate({ branchId: activeBranch, code: code.trim() });
        }}
      >
        <label>
          {t("الفرع", "Branch")}
          <select
            value={activeBranch}
            disabled={Boolean(review) || resolve.isPending}
            onChange={(event) => {
              setBranchId(event.target.value);
              setCode("");
              setItems({});
              resolve.reset();
            }}
          >
            {!branches.data?.length && (
              <option value="">
                {t("لا يوجد فرع مخصّص", "No branch assigned")}
              </option>
            )}
            {branches.data?.map((row) => (
              <option key={row.id} value={row.id}>
                {row.name[language]}
              </option>
            ))}
          </select>
        </label>
        <label>
          {t("رمز العميل", "Customer code")}
          <input
            dir="ltr"
            value={code}
            maxLength={80}
            minLength={10}
            autoComplete="off"
            required
            disabled={Boolean(review) || resolve.isPending}
            onChange={(event) => {
              setCode(event.target.value);
              resolve.reset();
            }}
          />
        </label>
        <div className="live-actions">
          <button
            type="button"
            disabled={!activeBranch || Boolean(review) || resolve.isPending}
            onClick={() => {
              setScanError(false);
              resolve.reset();
              setScanning(!scanning);
            }}
          >
            {scanning
              ? t("أوقف الكاميرا", "Stop camera")
              : t("امسح رمز QR", "Scan QR code")}
          </button>
          <button
            disabled={!activeBranch || Boolean(review) || resolve.isPending}
          >
            {t("تحقّق من الرمز", "Verify code")}
          </button>
        </div>
      </form>
      {scanning && (
        <video
          ref={video}
          muted
          autoPlay
          playsInline
          aria-label={t("معاينة الكاميرا", "Camera preview")}
        />
      )}
      {scanError && (
        <p role="alert">
          {t(
            "الكاميرا غير متاحة. استخدم رمز العميل اليدوي.",
            "Camera unavailable. Enter the manual customer code.",
          )}
        </p>
      )}
      {resolve.data && (
        <p role="status">
          {t("تم التحقق من العميل", "Customer verified")}{" "}
          {resolve.data.nickname}
        </p>
      )}
      {resolve.data && !review && (
        <form
          className="live-form"
          onSubmit={(event) => {
            event.preventDefault();
            if (!verification || !selected.length) return;
            confirm.reset();
            setReview({
              total,
              key: crypto.randomUUID(),
              body: {
                branchId: activeBranch,
                code: code.trim(),
                items: selected.map(({ product, quantity }) => ({
                  productId: product.id,
                  quantity,
                  expectedUnitPriceMinorUnits: product.priceMinorUnits,
                })),
              },
            });
          }}
        >
          {(catalog.data?.items ?? []).map((product) => (
            <label key={product.id}>
              {product.name[language]} ·{" "}
              {money(product.priceMinorUnits, product.currency, language)}
              <input
                type="number"
                min={0}
                max={99}
                value={items[product.id] ?? 0}
                onChange={(event) =>
                  setItems({
                    ...items,
                    [product.id]: Number(event.target.value),
                  })
                }
              />
            </label>
          ))}
          <button
            disabled={!verification || !selected.length || catalog.isFetching}
          >
            {t("راجع الطلب", "Review purchase")} ·{" "}
            {money(total, "ILS", language)}
          </button>
        </form>
      )}
      {review && (
        <div
          className="live-list"
          aria-label={t("مراجعة الطلب", "Purchase review")}
        >
          <ul>
            {review.body.items.map((line) => (
              <li key={line.productId}>
                {catalog.data?.items.find(
                  (product) => product.id === line.productId,
                )?.name[language] ?? line.productId}{" "}
                × {line.quantity} ·{" "}
                {money(line.expectedUnitPriceMinorUnits ?? 0, "ILS", language)}
              </li>
            ))}
          </ul>
          <p>
            {t("المجموع", "Total")} · {money(review.total, "ILS", language)}
          </p>
          <div className="live-actions">
            <button
              disabled={confirm.isPending}
              onClick={() => confirm.mutate(review)}
            >
              {confirm.isError
                ? t("أعد إرسال التأكيد", "Retry confirmation")
                : t("أكّد الشراء", "Confirm purchase")}
            </button>
            <button
              disabled={confirm.isPending}
              onClick={() => {
                setReview(undefined);
                confirm.reset();
              }}
            >
              {t("تعديل الطلب", "Edit purchase")}
            </button>
          </div>
        </div>
      )}
    </Panel>
  );
}
