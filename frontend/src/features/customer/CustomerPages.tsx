import { MemberHero } from "./Member";
import { useLaptop } from "../landing/useLaptopHome";
import { Coffee, Route } from "lucide-react";
import { useState } from "react";
import type { FormEvent } from "react";
import { PageMetadata } from "../../app/PageMetadata";
import { HomeCookieFeedback } from "../feedback/FeedbackComponents";
import { HomeRecommendation } from "../recommendations/RecommendationPages";
import { ActionLink, IconTile, PreviewState } from "../../components/ui";
import { useLanguage } from "../../i18n/context";
import {
  CookieFields,
  CustomerNotice,
  DrinkField,
  NicknameField,
  PreferenceSummary,
  SettingsFields,
} from "./CustomerFields";
import { customerValues, parseNickname } from "./customer";
import { branchLabel } from "../purchases/catalog";
import { usePurchases } from "../purchases/purchaseContext";
import {
  CertificateProgress,
  PurchaseNotice,
  RecentPurchase,
  usePurchaseCopy,
} from "../purchases/PurchasePresentation";
import type { CustomerProfile } from "./customer";
import { useCustomer } from "./customerContext";
import { DemoReset } from "./DemoReset";

function EmptyCustomerPage({ account = false }: { account?: boolean }) {
  const { t } = useLanguage();
  const { copy, snapshot } = useCustomer();
  const title = account
    ? copy.account
    : (t.preview.customerTitles[0] ?? t.preview.customerName);
  return (
    <section className="customer-panel">
      <PageMetadata title={title} index={false} />
      <p className="eyebrow">{copy.demo}</p>
      <PreviewState
        icon={Coffee}
        title={title}
        body={
          account ? copy.missing : (t.preview.customerBodies[0] ?? copy.missing)
        }
      />
      <CustomerNotice />
      <ActionLink to="/onboarding">
        {snapshot.record?.kind === "draft" ? copy.resume : t.start}
      </ActionLink>
    </section>
  );
}

export function CustomerHome() {
  const { language } = useLanguage();
  const { copy } = useCustomer();
  const { profile, behavior } = usePurchases();
  const { copy: purchaseCopy } = usePurchaseCopy();
  const wide = useLaptop();
  const item = behavior.latestPurchase?.items[0];
  if (!profile) return <EmptyCustomerPage />;
  return (
    <section className="customer-demo-page">
      <PageMetadata
        title={copy.hello}
        description={copy.homeLead}
        index={false}
      />
      {wide ? (
        <MemberHero
          title={
            <>
              {copy.hello}
              {profile.nickname && (
                <>
                  {language === "ar" ? "، " : ", "}
                  <bdi>{profile.nickname}</bdi>
                </>
              )}
            </>
          }
          favorite={profile.declared.favoriteDrink}
          count={behavior.count}
          target={behavior.certificate.target}
          value={behavior.certificate.value}
          latest={
            item && {
              id: item.productId,
              name: item.productNameSnapshot[language],
            }
          }
        />
      ) : (
        <div className="customer-home-hero">
          <div>
            <p className="eyebrow">{copy.demo}</p>
            <h1>
              {copy.hello}
              {profile.nickname && (
                <>
                  {language === "ar" ? "، " : ", "}
                  <bdi>{profile.nickname}</bdi>
                </>
              )}
            </h1>
            <p>{copy.homeLead}</p>
          </div>
          <img
            src="/images/coffee-cookies-640.webp"
            width="640"
            height="427"
            alt=""
          />
        </div>
      )}
      <CustomerNotice />
      <PurchaseNotice />
      <HomeRecommendation />
      <HomeCookieFeedback />
      <div className="customer-home-details">
        <section className="demo-surface">
          <IconTile icon={Coffee} />
          <h2>{copy.preferences}</h2>
          <PreferenceSummary hideDrink={wide} declared={profile.declared} />
          <ActionLink to="/app/account" variant="outline">
            {copy.account}
          </ActionLink>
        </section>
        <section className="demo-surface">
          <IconTile icon={Route} />
          <h2>{behavior.count ? purchaseCopy.journeyLink : copy.journey}</h2>
          <p>
            {behavior.count ? purchaseCopy.homeActive : purchaseCopy.homeEmpty}
          </p>
          <CertificateProgress
            behavior={behavior}
            showMessage={behavior.count > 0}
          />
          <div className="demo-actions">
            <ActionLink to="/app/journey" variant="outline">
              {purchaseCopy.journeyLink}
            </ActionLink>
            <ActionLink to="/app/purchases" variant="outline">
              {purchaseCopy.historyLink}
            </ActionLink>
          </div>
        </section>
        {behavior.latestPurchase && (
          <section className="demo-surface observed-purchases">
            <p className="eyebrow">{purchaseCopy.demo}</p>
            <h2>{purchaseCopy.latest}</h2>
            <RecentPurchase purchase={behavior.latestPurchase} />
            <p>
              {behavior.repeatedCookie
                ? purchaseCopy.cookieRepeat
                : behavior.cookiePurchaseCount
                  ? purchaseCopy.cookieFirst
                  : purchaseCopy.cookieNone}
            </p>
            <dl className="preference-summary">
              {behavior.favoriteDrink && (
                <div>
                  <dt>{purchaseCopy.observedDrink}</dt>
                  <dd>
                    {behavior.favoriteDrink.item.productNameSnapshot[language]}
                    {behavior.drinkPreferenceEmerging && (
                      <small className="demo-help"> {purchaseCopy.early}</small>
                    )}
                  </dd>
                </div>
              )}
              {behavior.favoriteCookie && (
                <div>
                  <dt>{purchaseCopy.observedCookie}</dt>
                  <dd>
                    {behavior.favoriteCookie.item.productNameSnapshot[language]}
                  </dd>
                </div>
              )}
              {behavior.favoriteBranch && (
                <div>
                  <dt>{purchaseCopy.observedBranch}</dt>
                  <dd>
                    {branchLabel(
                      behavior.favoriteBranch,
                      language,
                      behavior.eligible.find(
                        (row) => row.branchId === behavior.favoriteBranch,
                      )?.branchNameSnapshot,
                    )}
                  </dd>
                </div>
              )}
            </dl>
          </section>
        )}
      </div>
    </section>
  );
}

export function CustomerAccount() {
  const { snapshot } = useCustomer();
  if (snapshot.record?.kind !== "profile") return <EmptyCustomerPage account />;
  return <ProfileEditor key={snapshot.record.id} profile={snapshot.record} />;
}

function ProfileEditor({ profile }: { profile: CustomerProfile }) {
  const { language, setLanguage } = useLanguage();
  const { copy, repository, snapshot } = useCustomer();
  const [values, setValues] = useState(() => customerValues(profile));
  const [nickname, setNickname] = useState(profile.nickname ?? "");
  const [pendingLanguage, setPendingLanguage] = useState<
    typeof language | null
  >(null);
  const [invalid, setInvalid] = useState(false);
  const [saved, setSaved] = useState(false);
  const date = new Intl.DateTimeFormat(language, { dateStyle: "long" }).format(
    new Date(profile.createdAt),
  );

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const parsed = parseNickname(nickname);
    setInvalid(parsed === undefined);
    setSaved(false);
    if (parsed === undefined) return;

    const nextLanguage = pendingLanguage ?? language;
    if (
      repository.update({
        ...values,
        nickname: parsed,
        settings: { ...values.settings, language: nextLanguage },
      })
    ) {
      setNickname(parsed ?? "");
      setPendingLanguage(null);
      setLanguage(nextLanguage);
      setSaved(true);
    }
  }

  return (
    <section className="customer-demo-page">
      <PageMetadata title={copy.account} index={false} />
      <header className="demo-surface profile-heading">
        <p className="eyebrow">{copy.demo}</p>
        <h1>{copy.account}</h1>
        <p>
          {copy.created} <time dateTime={profile.createdAt}>{date}</time>
        </p>
      </header>
      <CustomerNotice />
      <form
        className="profile-form"
        onSubmit={save}
        onChange={() => setSaved(false)}
        noValidate
      >
        <section className="demo-surface">
          <h2>{copy.preferences}</h2>
          <NicknameField
            value={nickname}
            invalid={invalid}
            onChange={(value) => {
              setNickname(value);
              setInvalid(false);
            }}
          />
          <DrinkField
            value={values.declared.favoriteDrink}
            onChange={(favoriteDrink) =>
              setValues({
                ...values,
                declared: { ...values.declared, favoriteDrink },
              })
            }
          />
          <CookieFields
            declared={values.declared}
            onChange={(declared) => setValues({ ...values, declared })}
            clearable
          />
        </section>
        <section className="demo-surface">
          <h2>{copy.settings}</h2>
          <SettingsFields
            settings={{
              ...values.settings,
              language: pendingLanguage ?? language,
            }}
            onChange={(settings) => {
              setValues({ ...values, settings });
              setPendingLanguage(
                settings.language === language ? null : settings.language,
              );
            }}
          />
        </section>
        <div className="demo-actions profile-actions">
          <button type="submit" className="button button--primary">
            {copy.save}
          </button>
          {saved && (
            <p role="status">
              {snapshot.storage === "ready" ? copy.saved : copy.memorySaved}
            </p>
          )}
        </div>
      </form>
      <section className="demo-surface profile-privacy">
        <h2>{copy.demo}</h2>
        <p>{copy.privacy}</p>
        <DemoReset />
      </section>
    </section>
  );
}
