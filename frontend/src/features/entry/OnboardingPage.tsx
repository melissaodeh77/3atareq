import { Award, Cookie, Route, Sparkles } from "lucide-react";
import { useLocation } from "react-router";
import { PageMetadata } from "../../app/PageMetadata";
import { ActionLink, IconTile } from "../../components/ui";
import { useLanguage } from "../../i18n/context";
import { readEntryContext } from "../../services/entryContext";

const benefitIcons = [Sparkles, Route, Cookie, Award];

export function OnboardingPage() {
  const { t } = useLanguage();
  const context = readEntryContext(useLocation().search);

  return (
    <section className="frame entry-grid onboarding">
      <PageMetadata
        title={t.start}
        description={t.entry.onboardBody}
        index={false}
      />
      <div className="entry-copy">
        <p className="eyebrow">{context ? t.entry.fromCup : t.brand}</p>
        <h1>{t.entry.onboardTitle}</h1>
        <p className="entry-description">{t.entry.onboardBody}</p>
        <div className="phase-note">
          <strong>{t.entry.phaseTwo}</strong>
          <p>{t.entry.phaseDetail}</p>
        </div>
        <div className="entry-actions">
          <ActionLink to="/app">{t.entry.previewCta}</ActionLink>
          <ActionLink to="/" variant="secondary" icon="none">
            {t.backHome}
          </ActionLink>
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
