import { useRef, useState, useSyncExternalStore } from "react";
import { useNavigate } from "react-router";
import { PageMetadata } from "../../app/PageMetadata";
import { ActionLink } from "../../components/ui";
import { useCertificateStore } from "../certificates/context";
import { useCustomer } from "../customer/customerContext";
import { useFeedbackRepository } from "../feedback/context";
import {
  isCustomerId,
  isObject,
  isTimestamp,
  oneOf,
} from "../purchases/purchase";
import { usePurchaseStore } from "../purchases/purchaseContext";
import { useRecommendationRepository } from "../recommendations/context";
import { useTokens } from "../staff/context";
import { useDirectory } from "./context";
import { createDemoStore } from "./store";
import { demoPersonaNames, demoSizes, generateDemoDataset } from "./dataset";
import type { DemoSize } from "./dataset";
import { useWorkLocale } from "./workUi";

type Batch = {
  seed: number;
  size: DemoSize;
  reference: string;
  ids: readonly string[];
  userId: string | null;
  transactions: number;
  elapsed: number;
};
function decode(value: unknown): { batch: Batch | null } | null {
  if (!isObject(value)) return null;
  if (value.batch === null) return { batch: null };
  if (!isObject(value.batch)) return null;
  const { seed, size, reference, ids, userId, transactions, elapsed } =
    value.batch;
  if (
    typeof seed !== "number" ||
    !Number.isSafeInteger(seed) ||
    seed < 1 ||
    seed > 999999 ||
    !oneOf(["small", "standard", "large"], size) ||
    !isTimestamp(reference) ||
    !Array.isArray(ids) ||
    ids.length !== demoSizes[size] ||
    !ids.every(
      (id, index) =>
        isCustomerId(id) && id === `demo-synthetic-${seed}-${index}`,
    ) ||
    (userId !== null && !isCustomerId(userId)) ||
    typeof transactions !== "number" ||
    !Number.isSafeInteger(transactions) ||
    transactions < 0 ||
    typeof elapsed !== "number" ||
    !Number.isFinite(elapsed) ||
    elapsed < 0
  )
    return null;
  return {
    batch: { seed, size, reference, ids, userId, transactions, elapsed },
  };
}

export function DemoControl() {
  const { tr, language, date, number } = useWorkLocale();
  const [store] = useState(() =>
    createDemoStore<{ batch: Batch | null }>(
      "atareeq.synthetic-manifest.v1",
      { batch: null },
      decode,
    ),
  );
  const { value } = useSyncExternalStore(store.subscribe, store.getSnapshot);
  const directory = useDirectory();
  const { repository: customer } = useCustomer();
  const { repository: purchases } = usePurchaseStore();
  const { repository: certificates } = useCertificateStore();
  const { repository: tokens } = useTokens();
  const feedback = useFeedbackRepository();
  const recommendation = useRecommendationRepository();
  const navigate = useNavigate();
  const [seed, setSeed] = useState(String(value.batch?.seed ?? 42));
  const [reference, setReference] = useState(
    value.batch?.reference ?? new Date().toISOString(),
  );
  const [size, setSize] = useState<DemoSize>(value.batch?.size ?? "small");
  const [action, setAction] = useState<"replace" | "reset">("replace");
  const [message, setMessage] = useState("");
  const [failed, setFailed] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);

  function apply(intent: "replace" | "reset") {
    setMessage("");
    setFailed(false);
    store.refresh();
    const previous = store.getSnapshot().value.batch;
    const kept = customer.getSnapshot().record;
    const started = performance.now();
    try {
      if (
        intent === "replace" &&
        (!isTimestamp(reference) || reference > new Date().toISOString())
      )
        throw new Error("Invalid clock");
      const data =
        intent === "replace"
          ? generateDemoDataset(Number(seed), reference, size)
          : null;
      const ids = data?.profiles.map(({ id }) => id) ?? [];
      const scoped = new Set([...(previous?.ids ?? []), ...ids]);
      if (scoped.size === 0) return;
      const previousIds = new Set(previous?.ids ?? []);
      directory.repository.refresh();
      if (
        ids.some((id) => directory.repository.get(id) && !previousIds.has(id))
      )
        throw new Error("Dataset identity conflict");

      if (kept && previousIds.has(kept.id)) {
        const original = previous?.userId
          ? directory.repository.get(previous.userId)
          : null;
        if (!(original ? customer.activate(original) : customer.reset()))
          throw new Error("Cannot switch profiles");
      }
      const userId =
        kept?.kind === "profile" && !previousIds.has(kept.id)
          ? kept.id
          : (previous?.userId ?? null);
      const next: Batch | null = data
        ? {
            seed: data.seed,
            size: data.size,
            reference: data.reference,
            ids,
            userId,
            transactions: data.purchases.length,
            elapsed: 0,
          }
        : null;
      const completed = store.reset(
        () => ({ batch: next }),
        () =>
          tokens.resetCustomers(scoped, () =>
            directory.repository.replaceCustomers(
              scoped,
              data?.profiles ?? [],
              () =>
                feedback.replaceCustomers(scoped, data?.feedback ?? {}, () =>
                  recommendation.replaceCustomers(
                    scoped,
                    data?.histories ?? {},
                    () =>
                      certificates.replaceCustomers(
                        scoped,
                        data?.certificates ?? {},
                        () =>
                          purchases.replaceBatch(
                            scoped,
                            data?.purchases ?? [],
                          ) === "saved",
                      ),
                  ),
                ),
            ),
          ),
      );
      if (!completed) {
        if (kept?.kind === "profile" && previousIds.has(kept.id))
          customer.activate(kept);
        throw new Error("Shared stores write failed");
      }
      if (next)
        store.change(
          {
            batch: {
              ...next,
              elapsed: Math.round(performance.now() - started),
            },
          },
          true,
        );
      setMessage(
        data
          ? tr("تم توليد بيانات العرض.", "Synthetic dataset generated.")
          : tr("تم حذف بيانات العرض المحددة.", "Generated dataset reset."),
      );
      dialog.current?.close();
    } catch {
      setFailed(true);
      setMessage(
        tr(
          "تعذّر تحديث بيانات العرض. راجع التاريخ والمساحة المتاحة للمتصفح.",
          "Dataset update failed. Check the reference clock and browser storage.",
        ),
      );
    }
  }

  return (
    <section className="frame work-main demo-control">
      <PageMetadata
        title={tr("تجربة عرض محلية", "Demo control")}
        index={false}
      />
      <header className="work-page-heading">
        <div>
          <p className="eyebrow">{tr("للتطوير فقط", "Development only")}</p>
          <h1>{tr("إدارة بيانات العرض", "Demo control")}</h1>
          <p>
            {tr(
              "ولّد مجموعة بيانات اصطناعية وافتح تجربة العميل والكاشير والإدارة.",
              "Generate a reproducible synthetic dataset and open the customer, staff and admin workflows.",
            )}
          </p>
        </div>
      </header>
      <div className="demo-actions">
        <ActionLink to="/app">{tr("تجربة العميل", "Customer app")}</ActionLink>
        <ActionLink to="/staff" variant="outline">
          {tr("بوابة الكاشير", "Staff portal")}
        </ActionLink>
        <ActionLink to="/admin" variant="outline">
          {tr("لوحة الإدارة", "Admin dashboard")}
        </ActionLink>
      </div>
      <form
        className="demo-surface work-form"
        onSubmit={(event) => {
          event.preventDefault();
          setAction("replace");
          if (value.batch) dialog.current?.showModal();
          else apply("replace");
        }}
      >
        <div className="work-filters">
          <label className="demo-field">
            {tr("حجم البيانات", "Dataset size")}
            <select
              className="demo-input"
              value={size}
              onChange={(event) => {
                if (
                  oneOf(
                    ["small", "standard", "large"],
                    event.currentTarget.value,
                  )
                )
                  setSize(event.currentTarget.value);
              }}
            >
              <option value="small">
                {tr("صغيرة", "Small")} · {demoSizes.small}
              </option>
              <option value="standard">
                {tr("قياسية", "Standard")} · {demoSizes.standard}
              </option>
              <option value="large">
                {tr("كبيرة للأداء", "Performance")} · {demoSizes.large}
              </option>
            </select>
          </label>
          <label className="demo-field">
            {tr("بذرة البيانات", "Seed")}
            <input
              className="demo-input"
              type="number"
              min="1"
              max="999999"
              step="1"
              value={seed}
              required
              onChange={(event) => setSeed(event.currentTarget.value)}
            />
          </label>
          <label className="demo-field">
            {tr("وقت مرجعي ISO بتوقيت UTC", "Reference ISO time in UTC")}
            <input
              className="demo-input"
              dir="ltr"
              value={reference}
              required
              onChange={(event) => setReference(event.currentTarget.value)}
            />
          </label>
        </div>
        <div className="demo-actions">
          <button className="button button--primary" type="submit">
            {tr("ولّد بيانات العرض", "Generate dataset")}
          </button>
          {value.batch && (
            <button
              className="button button--outline"
              type="button"
              onClick={() => {
                setAction("reset");
                dialog.current?.showModal();
              }}
            >
              {tr("صفّر البيانات المولّدة", "Reset generated dataset")}
            </button>
          )}
        </div>
        {message && <p role="status">{message}</p>}
      </form>
      {value.batch && (
        <>
          <section className="demo-surface">
            <h2>{tr("ملخص بيانات العرض", "Synthetic dataset summary")}</h2>
            <p>
              {number(value.batch.ids.length)}{" "}
              {tr("ملف اصطناعي", "synthetic profiles")} ·{" "}
              {number(value.batch.transactions)} {tr("معاملة", "transactions")}{" "}
              · {date(value.batch.reference)}
            </p>
            <p>
              {tr("وقت التوليد والحفظ", "Generation and storage time")} ·{" "}
              {number(value.batch.elapsed)} ms
            </p>
          </section>
          <section className="demo-surface">
            <h2>{tr("شخصيات العرض", "Demo personas")}</h2>
            <div className="demo-actions">
              {demoPersonaNames.map(([ar, en], index) => (
                <button
                  key={index}
                  className="button button--outline"
                  type="button"
                  onClick={() => {
                    const id = value.batch?.ids[index];
                    const profile = id ? directory.repository.get(id) : null;
                    if (profile) {
                      customer.activate({
                        ...profile,
                        settings: { ...profile.settings, language },
                      });
                      navigate("/app");
                    }
                  }}
                >
                  {tr(ar, en)}
                </button>
              ))}
            </div>
          </section>
        </>
      )}
      <dialog
        className="reset-dialog"
        ref={dialog}
        aria-labelledby="dataset-confirm-heading"
      >
        <h2 id="dataset-confirm-heading">
          {tr("تأكيد تغيير بيانات العرض", "Confirm dataset change")}
        </h2>
        <p>
          {tr(
            "التغيير يخص المجموعة الاصطناعية المحددة. الملفات الأخرى بتضل محفوظة.",
            "This changes the selected synthetic batch. Other profiles stay in place.",
          )}
        </p>
        {failed && message && <p role="alert">{message}</p>}
        <div className="demo-actions">
          <button
            type="button"
            className="button button--primary"
            onClick={() => apply(action)}
          >
            {tr("أكّد", "Confirm dataset change")}
          </button>
          <form method="dialog">
            <button className="button button--outline" type="submit">
              {tr("إلغاء", "Cancel")}
            </button>
          </form>
        </div>
      </dialog>
    </section>
  );
}
