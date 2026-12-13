import { useLanguage } from "../../i18n/context";
import { businessZone } from "./businessTime";
import type { PurchaseBehavior } from "./behavior";
import { branchLabel } from "./catalog";
import { purchaseCopy } from "./purchaseCopy";
import type { Purchase } from "./purchase";
import { usePurchaseStore } from "./purchaseContext";
import { useCustomer } from "../customer/customerContext";

export function usePurchaseCopy() {
  const { language } = useLanguage();
  const copy = purchaseCopy[language];
  const amount = (minor: number) =>
    new Intl.NumberFormat(language, {
      currency: "ILS",
      style: "currency",
    }).format(minor / 100);
  const number = (value: number) =>
    new Intl.NumberFormat(language).format(value);
  const date = (timestamp: string, includeTime = false) =>
    new Intl.DateTimeFormat(language, {
      timeZone: businessZone,
      dateStyle: "medium",
      ...(includeTime ? { timeStyle: "short" } : {}),
    }).format(new Date(timestamp));
  return { copy, language, amount, number, date };
}

export function PurchaseNotice() {
  const { copy } = usePurchaseCopy();
  const { snapshot } = usePurchaseStore();
  const messages = [
    snapshot.invalid ? copy.invalidData : null,
    snapshot.storage === "unavailable" ? copy.noStorage : null,
    snapshot.storage === "write-error" ? copy.saveError : null,
  ].filter(Boolean);
  return messages.length ? (
    <p className="demo-notice" role="status">
      {messages.join(" ")}
    </p>
  ) : null;
}

export function CertificateProgress({
  behavior,
  showMessage = true,
}: {
  behavior: PurchaseBehavior;
  showMessage?: boolean;
}) {
  const { copy, number } = usePurchaseCopy();
  const { copy: customerCopy } = useCustomer();
  const { count, target, value, remaining, achieved } = behavior.certificate;
  const message = achieved
    ? copy.certificateReached
    : remaining === 1
      ? copy.certificateNear
      : count
        ? copy.certificateWaiting(number(remaining))
        : copy.certificateEmpty;
  return (
    <div className="purchase-progress">
      {showMessage && <p>{message}</p>}
      <div className="journey-meter">
        <span>{copy.count}</span>
        <strong dir="ltr">
          {number(count)} / {number(target)}
        </strong>
        <progress
          aria-label={customerCopy.progressLabel}
          max={target}
          value={value}
        />
      </div>
    </div>
  );
}

export function PurchaseStates({ purchase }: { purchase: Purchase }) {
  const { copy } = usePurchaseCopy();
  return (
    <div className="purchase-states">
      <span>{copy.status[purchase.status]}</span>
      <span>{copy.verified[purchase.verificationStatus]}</span>
    </div>
  );
}

export function RecentPurchase({ purchase }: { purchase: Purchase }) {
  const { copy, language, date, amount } = usePurchaseCopy();
  return (
    <dl className="preference-summary">
      <div>
        <dt>{copy.date}</dt>
        <dd>
          <time dateTime={purchase.purchasedAt}>
            {date(purchase.purchasedAt, true)}
          </time>
        </dd>
      </div>
      <div>
        <dt>{copy.branch}</dt>
        <dd>
          {branchLabel(
            purchase.branchId,
            language,
            purchase.branchNameSnapshot,
          )}
        </dd>
      </div>
      <div>
        <dt>{copy.total}</dt>
        <dd>{amount(purchase.totalMinorUnits)}</dd>
      </div>
    </dl>
  );
}
