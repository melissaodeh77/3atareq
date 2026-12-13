import { Coffee } from "lucide-react";
import { useLocation } from "react-router";
import { PageMetadata } from "../../app/PageMetadata";
import { ActionLink } from "../../components/ui";
import { useLanguage } from "../../i18n/context";
import {
  onboardingDestination,
  readEntryContext,
} from "../../services/entryContext";

export function WelcomePage() {
  const { t } = useLanguage();
  const context = readEntryContext(useLocation().search);

  return (
    <section className="frame entry-grid welcome">
      <PageMetadata title={t.welcome} description={t.entry.welcomeLead} />
      <div className="entry-copy">
        <p className="eyebrow">
          <Coffee size={17} aria-hidden="true" />
          {context ? t.entry.fromCup : t.welcome}
        </p>
        <h1>{t.entry.welcomeTitle}</h1>
        <p className="entry-lead">{t.entry.welcomeLead}</p>
        <p className="entry-description">{t.entry.welcomeBody}</p>
        <div className="entry-actions">
          <ActionLink
            to={onboardingDestination(context)}
            state={{ fromWelcome: true }}
          >
            {t.start}
          </ActionLink>
          <ActionLink to="/#experience" variant="secondary" icon="none">
            {t.entry.welcomeMore}
          </ActionLink>
        </div>
        <p className="entry-note">{t.entry.welcomeNote}</p>
      </div>
      <picture className="welcome-photo">
        <source
          media="(min-width: 52rem)"
          srcSet="/images/coffee-cookies-1200.webp"
        />
        <img
          src="/images/coffee-cookies-640.webp"
          alt=""
          width="640"
          height="427"
          fetchPriority="high"
        />
      </picture>
    </section>
  );
}
