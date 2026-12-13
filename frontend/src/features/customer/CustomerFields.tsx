import { TasteCards } from "../entry/TasteCards";
import { Check, Coffee, HelpCircle } from "lucide-react";
import { useId } from "react";
import { useLanguage } from "../../i18n/context";
import { catalog } from "../purchases/catalog";
import {
  cookieExperiences,
  cookieIds,
  drinkIds,
  hasCookieExperience,
  isChoice,
  nicknameLimit,
} from "./customer";
import type {
  CustomerSettings,
  DeclaredPreferences,
  DrinkId,
} from "./customer";
import { useCustomer } from "./customerContext";

export function CustomerNotice() {
  const { snapshot, copy } = useCustomer();
  return (
    <>
      {snapshot.invalid && (
        <p className="demo-notice" role="status">
          {copy.invalid}
        </p>
      )}
      {snapshot.storage !== "ready" && (
        <p className="demo-notice" role="status">
          {snapshot.storage === "unavailable"
            ? copy.unavailable
            : copy.writeError}
        </p>
      )}
    </>
  );
}

export function NicknameField({
  value,
  invalid,
  onChange,
}: {
  value: string;
  invalid: boolean;
  onChange: (value: string) => void;
}) {
  const id = useId();
  const { copy } = useCustomer();
  return (
    <div className="demo-field">
      <label htmlFor={id}>{copy.nickname}</label>
      <input
        id={id}
        className="demo-input"
        type="text"
        dir="auto"
        value={value}
        maxLength={nicknameLimit}
        autoComplete="off"
        spellCheck={false}
        aria-invalid={invalid || undefined}
        aria-describedby={`${id}-hint`}
        onChange={(event) => onChange(event.currentTarget.value)}
      />
      <p
        id={`${id}-hint`}
        className={invalid ? "demo-error" : "demo-help"}
        role={invalid ? "alert" : undefined}
      >
        {invalid ? copy.nicknameError : copy.nicknameHint}
      </p>
    </div>
  );
}

export function DrinkChoices({
  value,
  onChange,
}: {
  value: DrinkId | null;
  onChange: (value: DrinkId) => void;
}) {
  const { copy } = useCustomer();
  return (
    <fieldset className="demo-fieldset" aria-describedby="demo-catalog">
      <legend className="sr-only">{copy.drink}</legend>
      <p className="demo-help" id="demo-catalog">
        {copy.catalog}
      </p>
      <div className="drink-choices">
        {drinkIds.map((drink) => {
          const image = catalog.find((product) => product.id === drink)?.image;
          const alternative = drink === "other" || drink === "unsure";
          return (
            <label
              key={drink}
              className={
                alternative
                  ? "drink-choice drink-choice--alternative"
                  : "drink-choice"
              }
            >
              <input
                className="sr-only"
                type="radio"
                name="favorite-drink"
                value={drink}
                checked={value === drink}
                onChange={() => onChange(drink)}
              />
              {image && <img src={image} width="360" height="360" alt="" />}
              <span className="drink-label">
                <span className="drink-name">
                  {drink === "other" && <Coffee size={17} aria-hidden="true" />}
                  {drink === "unsure" && (
                    <HelpCircle size={17} aria-hidden="true" />
                  )}
                  {copy.drinks[drink]}
                </span>
                <span className="drink-check" aria-hidden="true">
                  <Check size={15} />
                </span>
              </span>
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}

export function DrinkField({
  value,
  onChange,
}: {
  value: DrinkId | null;
  onChange: (value: DrinkId | null) => void;
}) {
  const { copy } = useCustomer();
  return (
    <label className="demo-field">
      {copy.drink}
      <select
        className="demo-input"
        value={value ?? ""}
        onChange={(event) => {
          const drink = event.currentTarget.value;
          onChange(isChoice(drinkIds, drink) ? drink : null);
        }}
      >
        <option value="">{copy.noChoice}</option>
        {drinkIds.map((drink) => (
          <option key={drink} value={drink}>
            {copy.drinks[drink]}
          </option>
        ))}
      </select>
    </label>
  );
}

export function CookieFields({
  declared,
  onChange,
  clearable = false,
}: {
  declared: DeclaredPreferences;
  onChange: (declared: DeclaredPreferences) => void;
  clearable?: boolean;
}) {
  const { copy } = useCustomer();
  const group = useId();
  const availableCookies =
    declared.favoriteCookieSelection &&
    !hasCookieExperience(declared.cookieExperience)
      ? [...new Set([...cookieIds, declared.favoriteCookie ?? cookieIds[0]])]
      : declared.favoriteCookie === "oat-cookie"
        ? [...cookieIds, "oat-cookie" as const]
        : cookieIds;

  function chooseExperience(
    cookieExperience: DeclaredPreferences["cookieExperience"],
  ) {
    onChange({
      ...declared,
      cookieExperience,
      favoriteCookie:
        declared.favoriteCookieSelection ||
        hasCookieExperience(cookieExperience)
          ? declared.favoriteCookie
          : null,
    });
  }

  return (
    <div className="demo-field">
      <fieldset className="demo-fieldset">
        <legend className={clearable ? undefined : "sr-only"}>
          {copy.cookieExperience}
        </legend>
        <div className="cookie-choices">
          {(clearable ? [null, ...cookieExperiences] : cookieExperiences).map(
            (option) => (
              <label className="demo-choice" key={option ?? "empty"}>
                <input
                  type="radio"
                  name={group}
                  value={option ?? ""}
                  checked={declared.cookieExperience === option}
                  onChange={() => chooseExperience(option)}
                />
                {option ? copy.experiences[option] : copy.noChoice}
              </label>
            ),
          )}
        </div>
      </fieldset>
      {(declared.favoriteCookieSelection ||
        hasCookieExperience(declared.cookieExperience)) && (
        <>
          {" "}
          <label className="demo-field">
            {copy.cookie}
            <select
              className="demo-input"
              value={declared.favoriteCookie ?? ""}
              onChange={(event) => {
                const favoriteCookie = event.currentTarget.value;
                onChange({
                  ...declared,
                  favoriteCookieSelection: favoriteCookie
                    ? declared.favoriteCookieSelection
                    : undefined,
                  favoriteCookie: isChoice(availableCookies, favoriteCookie)
                    ? favoriteCookie
                    : null,
                });
              }}
            >
              <option value="">{copy.noChoice}</option>
              {availableCookies.map((cookie) => (
                <option key={cookie} value={cookie}>
                  {copy.cookies[cookie]}
                </option>
              ))}
            </select>
            <span className="demo-help">
              {copy.optionalCookie} {copy.catalog}
            </span>
          </label>
          {!clearable && (
            <TasteCards
              rows={availableCookies.map((id) => ({
                id,
                name: copy.cookies[id],
              }))}
              selected={declared.favoriteCookie}
              onSelect={(favoriteCookie) =>
                onChange({ ...declared, favoriteCookie })
              }
            />
          )}
        </>
      )}
    </div>
  );
}

export function LanguageName({
  value,
}: {
  value: CustomerSettings["language"];
}) {
  return value === "ar" ? (
    <span lang="ar">العربية</span>
  ) : (
    <span lang="en">English</span>
  );
}

export function SettingsFields({
  settings,
  onChange,
}: {
  settings: CustomerSettings;
  onChange: (settings: CustomerSettings) => void;
}) {
  const { copy } = useCustomer();
  const fields = [
    {
      key: "recommendations",
      label: copy.recommendations,
      hint: copy.recommendationsHint,
    },
    {
      key: "locationReminders",
      label: copy.locationReminders,
      hint: copy.locationHint,
    },
    { key: "promotions", label: copy.promotions, hint: copy.promotionsHint },
  ] as const;
  const id = useId();
  return (
    <div className="demo-field">
      <label className="demo-field">
        {copy.languages}
        <select
          className="demo-input"
          value={settings.language}
          onChange={(event) => {
            const language = event.currentTarget.value;
            if (language === "ar" || language === "en")
              onChange({ ...settings, language });
          }}
        >
          <option lang="ar" value="ar">
            العربية
          </option>
          <option lang="en" value="en">
            English
          </option>
        </select>
      </label>
      <fieldset className="demo-fieldset">
        <legend className="sr-only">{copy.settings}</legend>
        {fields.map(({ key, label, hint }) => (
          <div key={key} className="preference-row">
            <label htmlFor={`${id}-${key}`}>{label}</label>
            <input
              type="checkbox"
              id={`${id}-${key}`}
              aria-describedby={`${id}-${key}-hint`}
              checked={settings[key]}
              onChange={(event) =>
                onChange({ ...settings, [key]: event.currentTarget.checked })
              }
            />
            <p className="demo-help" id={`${id}-${key}-hint`}>
              {hint}
            </p>
          </div>
        ))}
      </fieldset>
    </div>
  );
}

export function PreferenceSummary({
  hideDrink = false,
  declared,
  settings,
}: {
  declared: DeclaredPreferences;
  hideDrink?: boolean;
  settings?: CustomerSettings;
}) {
  const { copy } = useCustomer();
  const { language } = useLanguage();
  const displayFlag = (flag: boolean) => (flag ? copy.enabled : copy.disabled);
  return (
    <dl className="preference-summary">
      {!hideDrink && (
        <div>
          <dt>{copy.drink}</dt>
          <dd>
            {declared.favoriteDrink
              ? copy.drinks[declared.favoriteDrink]
              : copy.noDrink}
          </dd>
        </div>
      )}
      {declared.cookieExperience && (
        <div>
          <dt>{copy.cookieExperience}</dt>
          <dd>{copy.experiences[declared.cookieExperience]}</dd>
        </div>
      )}
      {declared.favoriteCookie && (
        <div>
          <dt>{copy.cookie}</dt>
          <dd>{copy.cookies[declared.favoriteCookie]}</dd>
        </div>
      )}
      {settings && (
        <>
          <div>
            <dt>{copy.languages}</dt>
            <dd>
              <LanguageName value={language} />
            </dd>
          </div>
          <div>
            <dt>{copy.recommendations}</dt>
            <dd>{displayFlag(settings.recommendations)}</dd>
          </div>
          <div>
            <dt>{copy.locationReminders}</dt>
            <dd>{displayFlag(settings.locationReminders)}</dd>
          </div>
          <div>
            <dt>{copy.promotions}</dt>
            <dd>{displayFlag(settings.promotions)}</dd>
          </div>
        </>
      )}
    </dl>
  );
}
