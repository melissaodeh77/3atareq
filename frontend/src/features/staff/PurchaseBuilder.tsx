import { useRef, useState } from "react";
import { Link, useNavigate } from "react-router";
import { ActionLink } from "../../components/ui";
import { useCertificateStore } from "../certificates/context";
import { useCatalog, useDirectory } from "../demo/context";
import { useReconcileCustomer } from "../demo/useReconcileCustomer";
import { useWorkLocale } from "../demo/workUi";
import { buildPurchase } from "../purchases/purchase";
import type { Purchase } from "../purchases/purchase";
import { usePurchaseStore } from "../purchases/purchaseContext";
import { useStaffSession, useTokens, useVerificationClock } from "./context";
import { tokenCopy } from "./qrCopy";
import { staffActors } from "./session";
import { resolveToken } from "./tokens";
import { confirmStaffPurchase } from "./verifyPurchase";

function discountMinor(text: string) {
  if (!text) return 0;
  const parts = /^(\d{1,7})(?:[.,](\d{1,2}))?$/.exec(text.trim());
  return parts
    ? Number(parts[1]) * 100 + Number((parts[2] ?? "").padEnd(2, "0"))
    : null;
}

export function ReceiptItems({ purchase }: { purchase: Purchase }) {
  const { tr, language, amount, number } = useWorkLocale();
  return (
    <>
      <ul className="staff-receipt">
        {purchase.items.map((item) => (
          <li key={item.itemId}>
            <span>
              {item.productNameSnapshot[language]} ·{" "}
              <bdi>
                {number(item.quantity)} × {amount(item.unitPriceMinorUnits)}
              </bdi>
            </span>
            <strong>{amount(item.lineTotalMinorUnits)}</strong>
          </li>
        ))}
      </ul>
      <dl className="preference-summary">
        <div>
          <dt>{tr("المجموع الفرعي", "Subtotal")}</dt>
          <dd>{amount(purchase.subtotalMinorUnits)}</dd>
        </div>
        <div>
          <dt>{tr("الخصم التجريبي", "Demo discount")}</dt>
          <dd>{amount(purchase.discountMinorUnits)}</dd>
        </div>
        <div>
          <dt>{tr("قيمة الطلب", "Recorded total")}</dt>
          <dd>
            <strong>{amount(purchase.totalMinorUnits)}</strong>
          </dd>
        </div>
      </dl>
    </>
  );
}

export function PurchaseBuilder() {
  const { tr, language, amount } = useWorkLocale();
  const catalog = useCatalog();
  const directory = useDirectory();
  const certificates = useCertificateStore();
  const staff = useStaffSession();
  const tokens = useTokens();
  const purchases = usePurchaseStore();
  const now = useVerificationClock();
  const navigate = useNavigate();
  const reconcile = useReconcileCustomer();
  const dialog = useRef<HTMLDialogElement>(null);
  const submitting = useRef(false);
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("");
  const [lines, setLines] = useState<Record<string, string>>({});
  const [discount, setDiscount] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const { session, code } = staff.snapshot.value;
  const { products, branches } = catalog.snapshot.value;
  const branch = branches.find(({ id }) => id === session?.branchId);
  const resolved = resolveToken(
    code,
    tokens.snapshot.value,
    directory.snapshot.value,
    purchases.snapshot.records,
    now,
  );
  const items = Object.entries(lines).map(([productId, quantity]) => ({
    productId,
    quantity: Number(quantity),
  }));
  const price = discountMinor(discount);
  const draft =
    resolved.status === "active" && branch && session && price !== null
      ? buildPurchase(
          {
            branchId: branch.id,
            purchasedAt: now,
            items,
            discountMinorUnits: price,
            status: "completed",
            verificationStatus: "verified",
            externalReference: resolved.token.tokenId,
          },
          resolved.customer.id,
          "purchase-" + resolved.token.tokenId,
          now,
          { staffId: session.staffId, branch, products },
        )
      : null;

  async function confirm() {
    if (!draft || submitting.current || price === null) return;
    submitting.current = true;
    setBusy(true);
    setMessage("");
    try {
      const result = await confirmStaffPurchase(
        {
          staff: staff.repository,
          tokens: tokens.repository,
          directory: directory.repository,
          catalog: catalog.repository,
          purchases: purchases.repository,
          certificates: certificates.repository,
        },
        { items, discountMinorUnits: price },
        undefined,
        draft,
      );
      if (result.status === "recorded") {
        reconcile(result.purchase.customerId);
        dialog.current?.close();
        navigate("/staff/purchases/" + result.purchase.purchaseId, {
          state: { recorded: true },
        });
      } else
        setMessage(
          Object.hasOwn(tokenCopy[language], result.status)
            ? tokenCopy[language][result.status as keyof typeof tokenCopy.en]
            : tr(
                "راجع الجلسة والمنتجات والكميات وجرّب من جديد.",
                "Review the session, active products, quantities and prices, then try again.",
              ),
        );
    } catch {
      setMessage(tokenCopy[language].unavailable);
    } finally {
      submitting.current = false;
      setBusy(false);
    }
  }

  if (!session || !branch?.active || resolved.status !== "active")
    return (
      <section className="demo-surface">
        <p>
          {code && resolved.status !== "active"
            ? tokenCopy[language][resolved.status]
            : tr(
                "افتح رمز شراء صالح لعميل قبل تسجيل الطلب.",
                "Resolve a current customer purchase code before recording the sale.",
              )}
        </p>
        <ActionLink to="/staff/scan">
          {tr("افتح الماسح", "Open scanner")}
        </ActionLink>
      </section>
    );
  const filtered = products.filter(
    (row) =>
      row.active &&
      (!category || row.category === category) &&
      (row.name[language] + " " + row.id)
        .toLocaleLowerCase(language)
        .includes(search.trim().toLocaleLowerCase(language)),
  );
  return (
    <>
      <section className="staff-receipt-heading">
        <div>
          <span>{tr("العميل", "Customer")}</span>
          <strong>
            {resolved.customer.nickname ?? tr("عميل تجريبي", "Demo customer")} ·{" "}
            <bdi>{resolved.customer.id.slice(-8)}</bdi>
          </strong>
        </div>
        <div>
          <span>{tr("الفرع", "Branch")}</span>
          <strong>{branch.name[language]}</strong>
        </div>
        <Link to="/staff/scan">{tr("غيّر الرمز", "Change code")}</Link>
      </section>
      <div className="staff-columns staff-columns--builder">
        <section className="demo-surface">
          <h2>{tr("المنتجات", "Catalog")}</h2>
          <p className="demo-help">
            {tr(
              "الأسعار بالشيكل ولأغراض التجربة.",
              "Illustrative prices in ILS.",
            )}
          </p>
          <div className="work-filters">
            <label className="demo-field">
              {tr("ابحث عن منتج", "Find product")}
              <input
                className="demo-input"
                type="search"
                value={search}
                onChange={(event) => setSearch(event.currentTarget.value)}
              />
            </label>
            <label className="demo-field">
              {tr("الفئة", "Category")}
              <select
                className="demo-input"
                value={category}
                onChange={(event) => setCategory(event.currentTarget.value)}
              >
                <option value="">{tr("الكل", "All")}</option>
                <option value="drink">{tr("مشروبات", "Drinks")}</option>
                <option value="cookie">{tr("كوكيز", "Cookies")}</option>
                <option value="other">{tr("أخرى", "Other")}</option>
              </select>
            </label>
          </div>
          <ul className="staff-product-grid">
            {filtered.map((row) => (
              <li key={row.id}>
                <button
                  type="button"
                  className="staff-product"
                  onClick={() =>
                    setLines((current) => ({
                      ...current,
                      [row.id]: String(
                        Math.min(999, (Number(current[row.id]) || 0) + 1),
                      ),
                    }))
                  }
                  aria-label={tr("أضف ", "Add ") + row.name[language]}
                >
                  <strong>{row.name[language]}</strong>
                  <span>{amount(row.price)}</span>
                </button>
              </li>
            ))}
          </ul>
          {!filtered.length && (
            <p>{tr("ما في منتجات مطابقة.", "No matching products.")}</p>
          )}
        </section>
        <section className="demo-surface">
          <h2>{tr("بنود الطلب المسجّل", "Recorded items")}</h2>
          {!items.length && (
            <p>
              {tr(
                "اختار المنتجات اللي طلبها العميل.",
                "Select the products the customer already purchased.",
              )}
            </p>
          )}
          <ol className="staff-editor-lines">
            {Object.entries(lines).map(([id, quantity]) => {
              const name =
                products.find((row) => row.id === id)?.name[language] ?? id;
              return (
                <li key={id}>
                  <label className="demo-field">
                    {name}
                    <input
                      className="demo-input"
                      type="number"
                      min={1}
                      max={999}
                      step={1}
                      value={quantity}
                      aria-label={tr("كمية ", "Quantity for ") + name}
                      onChange={(event) =>
                        setLines({ ...lines, [id]: event.currentTarget.value })
                      }
                    />
                  </label>
                  <button
                    type="button"
                    className="button button--outline"
                    onClick={() =>
                      setLines(
                        Object.fromEntries(
                          Object.entries(lines).filter(([key]) => key !== id),
                        ),
                      )
                    }
                  >
                    {tr("احذف", "Remove")}{" "}
                    <span className="sr-only">{name}</span>
                  </button>
                </li>
              );
            })}
          </ol>
          <label className="demo-field">
            {tr("خصم اختياري (₪)", "Optional discount (ILS)")}
            <input
              className="demo-input"
              inputMode="decimal"
              value={discount}
              onChange={(event) => setDiscount(event.currentTarget.value)}
            />
          </label>
          {draft ? (
            <ReceiptItems purchase={draft} />
          ) : (
            items.length > 0 && (
              <p className="demo-error" role="status">
                {tr(
                  "راجع الكمية والخصم وتوفّر المنتجات.",
                  "Check the quantities, discount and product availability.",
                )}
              </p>
            )
          )}
          <button
            type="button"
            className="button button--primary"
            disabled={!draft}
            onClick={() => {
              setMessage("");
              dialog.current?.showModal();
            }}
          >
            {tr("راجع الطلب", "Review purchase")}
          </button>
        </section>
      </div>
      <dialog
        className="reset-dialog staff-review"
        ref={dialog}
        aria-labelledby="staff-review-title"
      >
        <h2 id="staff-review-title">
          {tr("تأكيد تسجيل الطلب", "Confirm the recorded purchase")}
        </h2>
        <p>
          {resolved.customer.nickname ?? tr("عميل تجريبي", "Demo customer")} ·{" "}
          {branch.name[language]} ·{" "}
          {staffActors.find(({ id }) => id === session.staffId)?.[language]}
        </p>
        <p>
          {tokenCopy[language].active} · <bdi>{draft?.purchaseId}</bdi>
        </p>
        {draft && <ReceiptItems purchase={draft} />}
        {message && (
          <p className="demo-error" role="alert">
            {message}
          </p>
        )}
        <div className="demo-actions">
          <button
            className="button button--primary"
            type="button"
            disabled={!draft || busy}
            onClick={() => void confirm()}
          >
            {tr("ثبّت الطلب", "Confirm purchase")}
          </button>
          <form method="dialog">
            <button className="button button--outline" type="submit">
              {tr("ارجع للتعديل", "Back to editing")}
            </button>
          </form>
        </div>
      </dialog>
    </>
  );
}
