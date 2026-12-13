import { ProductThumb } from "../customer/Member";
import { Award, Compass, ReceiptText } from "lucide-react";
import type { ReactNode } from "react";
import { useParams, useSearchParams } from "react-router";
import { PageMetadata } from "../../app/PageMetadata";
import { ActionLink, IconTile } from "../../components/ui";
import { useLanguage } from "../../i18n/context";
import {
  CertificateAchievement,
  CertificateExperience,
} from "../certificates/CertificateExperience";
import { certificateCopy } from "../certificates/artwork";
import { useCurrentCertificate } from "../certificates/context";
import { useCustomer } from "../customer/customerContext";
import {
  PurchaseFeedback,
  useFeedbackMilestones,
} from "../feedback/FeedbackComponents";
import { journeyMilestones } from "./behavior";
import { businessDate } from "./businessTime";
import { branchLabel, branches } from "./catalog";
import { isTimestamp } from "./purchase";
import {
  CertificateProgress,
  PurchaseNotice,
  PurchaseStates,
  RecentPurchase,
  usePurchaseCopy,
} from "./PurchasePresentation";
import { usePurchases } from "./purchaseContext";

function PurchasePage({
  title,
  lead,
  children,
}: {
  title: string;
  lead?: string;
  children: ReactNode;
}) {
  const { copy } = usePurchaseCopy();
  return (
    <section className="customer-demo-page purchase-page">
      <PageMetadata title={title} index={false} />
      <header className="demo-surface profile-heading">
        <p className="eyebrow">{copy.demo}</p>
        <h1>{title}</h1>
        {lead && <p>{lead}</p>}
      </header>
      <PurchaseNotice />
      {children}
    </section>
  );
}
function MissingProfile() {
  const { t } = useLanguage();
  const { copy } = usePurchaseCopy();
  const { snapshot, copy: customerCopy } = useCustomer();
  return (
    <section className="demo-surface">
      <p>{copy.noProfile}</p>
      <ActionLink to="/onboarding">
        {snapshot.record?.kind === "draft" ? customerCopy.resume : t.start}
      </ActionLink>
    </section>
  );
}
function readDate(value: string | null) {
  return value && isTimestamp(`${value}T00:00:00.000Z`) ? value : "";
}

export function PurchaseHistory() {
  const { t } = useLanguage();
  const { copy, language, amount, number, date } = usePurchaseCopy();
  const { profile, records, behavior } = usePurchases();
  const [search, setSearch] = useSearchParams();
  const rawCategory = search.get("category");
  const category =
    rawCategory === "drink" || rawCategory === "cookie" ? rawCategory : "";
  const rawBranch = search.get("branch");
  const branch =
    rawBranch &&
    (Object.hasOwn(branches, rawBranch) ||
      records.some((row) => row.branchId === rawBranch))
      ? rawBranch
      : "";
  const from = readDate(search.get("from"));
  const through = readDate(search.get("through"));
  const oldest = search.get("sort") === "oldest";
  const badRange = Boolean(from && through && from > through);
  const filtered = badRange
    ? []
    : records.filter((row) => {
        const day = businessDate(row.purchasedAt);
        return (
          (!category || row.items.some((item) => item.category === category)) &&
          (!branch || row.branchId === branch) &&
          (!from || day >= from) &&
          (!through || day <= through)
        );
      });
  const rows = oldest ? [...filtered].reverse() : filtered;

  function filter(key: string, value: string) {
    const next = new URLSearchParams(search);
    if (value) next.set(key, value);
    else next.delete(key);
    setSearch(next, { replace: true, preventScrollReset: true });
  }

  if (!profile)
    return (
      <PurchasePage title={t.preview.customerTitles[2] ?? copy.history}>
        <MissingProfile />
      </PurchasePage>
    );

  return (
    <PurchasePage title={copy.history} lead={copy.historyLead}>
      <ActionLink variant="outline" to="/app/purchase-qr">
        {language === "ar" ? "رمز شراء للكاشير" : "Purchase QR for the cashier"}
      </ActionLink>
      <div className="demo-surface purchase-overview">
        <div className="purchase-count">
          <IconTile icon={ReceiptText} />
          <div>
            <strong>{number(behavior.count)}</strong>
            <p>{copy.count}</p>
          </div>
        </div>
        {records[0] && (
          <div className="purchase-recent">
            <h2>{copy.latest}</h2>
            <RecentPurchase purchase={records[0]} />
          </div>
        )}
      </div>
      <fieldset className="demo-surface purchase-filters">
        <legend>{copy.filters}</legend>
        <label className="demo-field">
          {copy.category}
          <select
            className="demo-input"
            value={category}
            onChange={(event) => filter("category", event.currentTarget.value)}
          >
            <option value="">{copy.all}</option>
            <option value="drink">{copy.drink}</option>
            <option value="cookie">{copy.cookie}</option>
          </select>
        </label>
        <label className="demo-field">
          {copy.branch}
          <select
            className="demo-input"
            value={branch}
            onChange={(event) => filter("branch", event.currentTarget.value)}
          >
            <option value="">{copy.allBranches}</option>
            {[
              ...new Set([
                ...Object.keys(branches),
                ...records.map((row) => row.branchId),
              ]),
            ].map((id) => (
              <option key={id} value={id}>
                {branchLabel(
                  id,
                  language,
                  records.find((row) => row.branchId === id)
                    ?.branchNameSnapshot,
                )}
              </option>
            ))}
          </select>
        </label>
        <label className="demo-field">
          {copy.from}
          <input
            className="demo-input"
            type="date"
            value={from}
            onChange={(event) => filter("from", event.currentTarget.value)}
          />
        </label>
        <label className="demo-field">
          {copy.through}
          <input
            className="demo-input"
            type="date"
            value={through}
            onChange={(event) => filter("through", event.currentTarget.value)}
          />
        </label>
        <label className="demo-field">
          {copy.sort}
          <select
            className="demo-input"
            value={oldest ? "oldest" : ""}
            onChange={(event) => filter("sort", event.currentTarget.value)}
          >
            <option value="">{copy.newest}</option>
            <option value="oldest">{copy.oldest}</option>
          </select>
        </label>
        <button
          type="button"
          className="button button--outline"
          onClick={() =>
            setSearch("", { replace: true, preventScrollReset: true })
          }
        >
          {copy.resetFilters}
        </button>
      </fieldset>
      {badRange && (
        <p className="demo-error" role="status">
          {copy.invalidRange}
        </p>
      )}
      {!rows.length ? (
        <section className="demo-surface">
          <h2>
            {records.length || category === "cookie"
              ? category === "cookie" &&
                !records.some((row) =>
                  row.items.some((item) => item.category === "cookie"),
                )
                ? copy.emptyCookie
                : copy.emptyFilter
              : copy.empty}
          </h2>
          {!records.length && category !== "cookie" && <p>{copy.emptyBody}</p>}
        </section>
      ) : (
        <ol className="purchase-list">
          {rows.map((row) => (
            <li key={row.purchaseId} className="demo-surface purchase-card">
              <div className="purchase-card-heading">
                <div>
                  <h2>
                    {branchLabel(
                      row.branchId,
                      language,
                      row.branchNameSnapshot,
                    )}
                  </h2>
                  <time dateTime={row.purchasedAt}>
                    {date(row.purchasedAt, true)}
                  </time>
                </div>
                <strong>{amount(row.totalMinorUnits)}</strong>
              </div>
              <ul className="purchase-products">
                {row.items.map((item) => (
                  <li key={item.itemId}>
                    <ProductThumb id={item.productId} />
                    {item.productNameSnapshot[language]}{" "}
                    <bdi>× {number(item.quantity)}</bdi>
                  </li>
                ))}
              </ul>
              <PurchaseStates purchase={row} />
              <ActionLink
                to={`/app/purchases/${row.purchaseId}${search.size ? `?${search}` : ""}`}
                variant="outline"
              >
                {copy.details}
                <span className="sr-only">
                  {" "}
                  <bdi>{row.purchaseId}</bdi>
                </span>
              </ActionLink>
            </li>
          ))}
        </ol>
      )}
    </PurchasePage>
  );
}

export function PurchaseDetails() {
  const { copy, language, number, date, amount } = usePurchaseCopy();
  const { profile, repository } = usePurchases();
  const { purchaseId } = useParams();
  const [search] = useSearchParams();
  const purchase =
    profile && purchaseId ? repository.get(profile.id, purchaseId) : null;
  const back = (
    <ActionLink
      variant="outline"
      icon="back"
      to={`/app/purchases${search.size ? `?${search}` : ""}`}
    >
      {copy.backHistory}
    </ActionLink>
  );
  if (!purchase)
    return (
      <PurchasePage title={copy.details}>
        <section className="demo-surface">
          <p>{copy.unavailable}</p>
          {back}
        </section>
      </PurchasePage>
    );
  return (
    <PurchasePage title={copy.details}>
      <section className="demo-surface">
        <dl className="preference-summary">
          <div>
            <dt>{copy.reference}</dt>
            <dd>
              <bdi>{purchase.purchaseId}</bdi>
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
            <dt>{copy.date}</dt>
            <dd>
              <time dateTime={purchase.purchasedAt}>
                {date(purchase.purchasedAt, true)}
              </time>
            </dd>
          </div>
          <div>
            <dt>{copy.state}</dt>
            <dd>{copy.status[purchase.status]}</dd>
          </div>
          <div>
            <dt>{copy.verification}</dt>
            <dd>{copy.verified[purchase.verificationStatus]}</dd>
          </div>
        </dl>
      </section>
      <section className="demo-surface">
        <h2>{copy.product}</h2>
        <ul className="purchase-lines">
          {purchase.items.map((item) => (
            <li key={item.itemId}>
              <ProductThumb id={item.productId} />
              <h3>{item.productNameSnapshot[language]}</h3>
              <dl className="purchase-line">
                <div>
                  <dt>{copy.quantity}</dt>
                  <dd>{number(item.quantity)}</dd>
                </div>
                <div>
                  <dt>{copy.unit}</dt>
                  <dd>{amount(item.unitPriceMinorUnits)}</dd>
                </div>
                <div>
                  <dt>{copy.line}</dt>
                  <dd>{amount(item.lineTotalMinorUnits)}</dd>
                </div>
              </dl>
            </li>
          ))}
        </ul>
        <dl className="preference-summary">
          <div>
            <dt>{copy.subtotal}</dt>
            <dd>{amount(purchase.subtotalMinorUnits)}</dd>
          </div>
          {purchase.discountMinorUnits > 0 && (
            <div>
              <dt>{copy.discount}</dt>
              <dd>{amount(purchase.discountMinorUnits)}</dd>
            </div>
          )}
          <div>
            <dt>{copy.total}</dt>
            <dd>{amount(purchase.totalMinorUnits)}</dd>
          </div>
        </dl>
        {back}
      </section>
      <PurchaseFeedback purchase={purchase} />
    </PurchasePage>
  );
}

export function CustomerJourney() {
  const { copy, date, language } = usePurchaseCopy();
  const { profile, behavior } = usePurchases();
  const { record: certificate } = useCurrentCertificate();
  const feedbackMilestones = useFeedbackMilestones();
  return (
    <PurchasePage title={copy.journey} lead={copy.journeyLead}>
      {profile ? (
        <>
          <section className="demo-surface">
            <IconTile icon={Compass} />
            <h2>{behavior.count ? copy.certificate : copy.empty}</h2>
            <CertificateProgress
              behavior={behavior}
              showMessage={behavior.count > 0}
            />
            <ActionLink to="/app/certificate" variant="outline">
              {copy.certificateLink}
            </ActionLink>
          </section>
          <CertificateAchievement />
          <ol className="purchase-timeline" aria-label={copy.journeyLink}>
            {journeyMilestones(behavior, profile.completedAt).map(
              (milestone) => (
                <li key={milestone.key} data-achieved={Boolean(milestone.date)}>
                  <div>
                    <span>
                      {milestone.date ? copy.achieved : copy.upcoming}
                    </span>
                    {milestone.date && (
                      <time dateTime={milestone.date}>
                        {date(milestone.date)}
                      </time>
                    )}
                  </div>
                  <h2>{copy.milestone[milestone.key]}</h2>
                </li>
              ),
            )}
            {certificate?.status === "issued" &&
              behavior.certificate.achieved && (
                <li data-achieved="true">
                  <div>
                    <span>{copy.achieved}</span>
                    <time dateTime={certificate.issuedAt}>
                      {date(certificate.issuedAt)}
                    </time>
                  </div>
                  <h2>{certificateCopy[language].journey}</h2>
                </li>
              )}
            {feedbackMilestones.map((milestone) => (
              <li key={milestone.key} data-achieved="true">
                <div>
                  <span>{copy.achieved}</span>
                  <time dateTime={milestone.date}>{date(milestone.date)}</time>
                </div>
                <h2>{milestone.label}</h2>
              </li>
            ))}
          </ol>
          <ActionLink to="/app/purchases" variant="outline">
            {copy.historyLink}
          </ActionLink>
        </>
      ) : (
        <MissingProfile />
      )}
    </PurchasePage>
  );
}

export function CustomerCertificate() {
  const { copy } = usePurchaseCopy();
  const { profile, behavior } = usePurchases();
  return (
    <PurchasePage title={copy.certificate} lead={copy.certificateNote}>
      {profile ? (
        <>
          <section className="demo-surface certificate-progress">
            <IconTile icon={Award} />
            <CertificateProgress behavior={behavior} />
            <ActionLink to="/app/journey" variant="outline">
              {copy.journeyLink}
            </ActionLink>
          </section>
          <CertificateExperience />
        </>
      ) : (
        <MissingProfile />
      )}
    </PurchasePage>
  );
}
