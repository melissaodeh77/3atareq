import { Coffee, Cookie, Settings2, Sparkles, UserRound } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";
import { Navigate, useLocation, useNavigate, useParams } from "react-router";
import { PageMetadata } from "../../app/PageMetadata";
import { ActionLink, IconTile } from "../../components/ui";
import { useLanguage } from "../../i18n/context";
import {
  onboardingDestination,
  readEntryContext,
} from "../../services/entryContext";
import {
  customerValues,
  isChoice,
  onboardingSteps,
  parseNickname,
} from "../customer/customer";
import type {
  CustomerValues,
  EntrySource,
  OnboardingDraft,
  OnboardingStep,
} from "../customer/customer";
import {
  CookieFields,
  CustomerNotice,
  DrinkChoices,
  NicknameField,
  PreferenceSummary,
  SettingsFields,
} from "../customer/CustomerFields";
import { useCustomer } from "../customer/customerContext";
import { DemoReset } from "../customer/DemoReset";

const benefitIcons = [Coffee, Cookie, Settings2, UserRound];

function stepUrl(step: OnboardingStep, source: EntrySource) {
  return `/onboarding/${step}${source === "cup-qr" ? "?source=cup-qr" : ""}`;
}

export function OnboardingPage() {
  const { t, language } = useLanguage();
  const { copy, repository, snapshot } = useCustomer();
  const { search, state } = useLocation();
  const navigate = useNavigate();
  const { step } = useParams();
  const context = readEntryContext(search);
  const record = snapshot.record;
  const source = record ? record.entrySource : (context?.source ?? null);
  const fromWelcome = source === "cup-qr" || state?.fromWelcome === true;
  const backTo =
    source === "cup-qr"
      ? "/welcome?source=cup-qr"
      : fromWelcome
        ? "/welcome"
        : "/";

  if (step !== undefined) {
    if (record?.kind === "profile") return <Navigate replace to="/app" />;
    if (!record || !isChoice(onboardingSteps, step)) {
      return (
        <Navigate
          replace
          to={onboardingDestination(context)}
          state={{ fromWelcome }}
        />
      );
    }
    if (
      onboardingSteps.indexOf(step) > onboardingSteps.indexOf(record.reached)
    ) {
      return (
        <Navigate
          replace
          to={stepUrl(record.reached, record.entrySource)}
          state={{ fromWelcome }}
        />
      );
    }
    const canonical = new URL(
      stepUrl(step, record.entrySource),
      window.location.origin,
    );
    if (canonical.search !== search) {
      return (
        <Navigate
          replace
          to={canonical.pathname + canonical.search}
          state={{ fromWelcome }}
        />
      );
    }
    return (
      <OnboardingStepPage
        key={step}
        step={step}
        draft={record}
        backTo={backTo}
        fromWelcome={fromWelcome}
      />
    );
  }

  function start() {
    const draft = repository.begin(language, source);
    if (draft.kind === "profile") navigate("/app");
    else
      navigate(stepUrl(draft.reached, draft.entrySource), {
        state: { fromWelcome },
      });
  }

  return (
    <section className="frame entry-grid onboarding">
      <PageMetadata title={t.start} description={copy.intro} index={false} />
      <div className="entry-copy">
        <p className="eyebrow">
          {source === "cup-qr" ? t.entry.fromCup : t.brand}
        </p>
        <h1>{t.entry.onboardTitle}</h1>
        <p className="entry-description">{t.entry.onboardBody}</p>
        <div className="phase-note">
          <strong>{copy.demo}</strong>
          <p>{copy.privacy}</p>
        </div>
        <CustomerNotice />
        {record?.kind === "draft" && (
          <p className="demo-help">{copy.returning}</p>
        )}
        <div className="entry-actions">
          {record?.kind === "profile" ? (
            <ActionLink to="/app">{copy.enter}</ActionLink>
          ) : (
            <>
              <button
                type="button"
                className="button button--primary"
                onClick={start}
              >
                {record ? copy.resume : t.start}
              </button>
              <ActionLink to="/app" variant="outline" icon="none">
                {t.entry.previewCta}
              </ActionLink>
            </>
          )}
          <ActionLink to={backTo} variant="secondary" icon="back">
            {fromWelcome ? copy.back : t.backHome}
          </ActionLink>
          {record?.kind === "draft" && <DemoReset />}
        </div>
      </div>
      <ul className="benefit-list">
        {t.entry.benefits.map((benefit, index) => (
          <li key={benefit}>
            <IconTile icon={benefitIcons[index] ?? Sparkles} />
            <span>{benefit}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}

function OnboardingStepPage({
  step,
  draft,
  backTo,
  fromWelcome,
}: {
  step: OnboardingStep;
  draft: OnboardingDraft;
  backTo: string;
  fromWelcome: boolean;
}) {
  const { language, setLanguage, t } = useLanguage();
  const { copy, repository } = useCustomer();
  const navigate = useNavigate();
  const heading = useRef<HTMLHeadingElement>(null);
  const [nickname, setNickname] = useState(draft.nickname ?? "");
  const [invalid, setInvalid] = useState(false);
  const index = onboardingSteps.indexOf(step);
  const previous = onboardingSteps[index - 1];
  const next = onboardingSteps[index + 1];
  const values = customerValues(draft);
  const progress = new Intl.NumberFormat(language);
  const description = {
    identity: copy.intro,
    drink: copy.drinkIntro,
    cookies: copy.cookieIntro,
    preferences: null,
    complete: copy.completion,
  }[step];

  useEffect(() => {
    heading.current?.focus({ preventScroll: true });
  }, []);

  function save(changes: Partial<CustomerValues>) {
    repository.saveDraft(step, { ...values, ...changes });
  }

  function advance(changes: Partial<CustomerValues> = {}) {
    if (next && repository.saveDraft(step, { ...values, ...changes }, true)) {
      navigate(stepUrl(next, draft.entrySource), { state: { fromWelcome } });
    }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (step === "complete") {
      if (repository.complete()) navigate("/app", { replace: true });
    } else if (step === "identity") {
      const value = parseNickname(nickname);
      if (value === undefined) setInvalid(true);
      else advance({ nickname: value });
    } else {
      advance();
    }
  }

  return (
    <section className={`frame demo-step demo-step--${step}`}>
      <PageMetadata
        title={copy.titles[index]}
        description={description ?? copy.privacy}
        index={false}
      />
      <div className="demo-progress">
        <ol aria-label={copy.progress}>
          {copy.steps.map((label, position) => (
            <li
              key={label}
              aria-current={index === position ? "step" : undefined}
              data-complete={position < index}
            >
              <span>{progress.format(position + 1)}</span>
              <span className="demo-progress-name">{label}</span>
            </li>
          ))}
        </ol>
      </div>
      <div className="demo-step-grid">
        <div className="demo-step-copy">
          <p className="eyebrow">
            {step === "identity" && draft.entrySource === "cup-qr"
              ? t.entry.fromCup
              : copy.demo}
          </p>
          <h1 ref={heading} tabIndex={-1}>
            {copy.titles[index]}
          </h1>
          {description && <p className="entry-description">{description}</p>}
        </div>
        <form className="demo-step-form" onSubmit={submit} noValidate>
          <CustomerNotice />
          {step === "identity" && (
            <>
              <p className="demo-notice">{copy.privacy}</p>
              <NicknameField
                value={nickname}
                invalid={invalid}
                onChange={(input) => {
                  setNickname(input);
                  const parsed = parseNickname(input);
                  if (parsed !== undefined) {
                    setInvalid(false);
                    save({ nickname: parsed });
                  }
                }}
              />
            </>
          )}
          {step === "drink" && (
            <DrinkChoices
              value={values.declared.favoriteDrink}
              onChange={(favoriteDrink) =>
                save({ declared: { ...values.declared, favoriteDrink } })
              }
            />
          )}
          {step === "cookies" && (
            <CookieFields
              declared={values.declared}
              onChange={(declared) => save({ declared })}
            />
          )}
          {step === "preferences" && (
            <SettingsFields
              settings={{ ...values.settings, language }}
              onChange={(settings) => {
                save({ settings });
                if (settings.language !== language)
                  setLanguage(settings.language);
              }}
            />
          )}
          {step === "complete" && (
            <>
              <div className="demo-celebration">
                <Sparkles size={28} aria-hidden="true" />
                <p>
                  {copy.hello}
                  {values.nickname && (
                    <>
                      {language === "ar" ? "، " : ", "}
                      <bdi>{values.nickname}</bdi>
                    </>
                  )}
                </p>
              </div>
              <PreferenceSummary
                declared={values.declared}
                settings={values.settings}
              />
            </>
          )}
          <div className="demo-actions">
            <button type="submit" className="button button--primary">
              {step === "complete" ? copy.enter : copy.next}
            </button>
            <button
              type="button"
              className="button button--outline"
              onClick={() => {
                navigate(
                  previous ? stepUrl(previous, draft.entrySource) : backTo,
                  { state: { fromWelcome } },
                );
              }}
            >
              {copy.back}
            </button>
            {step === "drink" && (
              <button
                type="button"
                className="button button--outline"
                onClick={() =>
                  advance({
                    declared: { ...values.declared, favoriteDrink: null },
                  })
                }
              >
                {copy.skip}
              </button>
            )}
            {step === "cookies" && (
              <button
                type="button"
                className="button button--outline"
                onClick={() =>
                  advance({
                    declared: {
                      ...values.declared,
                      cookieExperience: null,
                      favoriteCookie: null,
                    },
                  })
                }
              >
                {copy.skip}
              </button>
            )}
          </div>
        </form>
      </div>
    </section>
  );
}
