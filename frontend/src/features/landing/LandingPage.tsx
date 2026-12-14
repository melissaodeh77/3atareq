import { useRecommendations } from "../recommendations/context";
import { CoffeeHouse } from "./CoffeeHouse";
import { useLaptopHome } from "./useLaptopHome";
import {
  Award,
  Coffee,
  Compass,
  Cookie,
  HeartHandshake,
  Route as RouteIcon,
  Sparkles,
} from "lucide-react";
import { useAnimate } from "motion/react-mini";
import { useEffect } from "react";
import { PageMetadata } from "../../app/PageMetadata";
import { BrandMark } from "../../components/Brand";
import { ActionLink, IconTile, SectionHeading } from "../../components/ui";
import { useLanguage } from "../../i18n/context";

const pillarIcons = [Coffee, Sparkles, RouteIcon, Award];
const journeyIcons = [Coffee, Compass, Sparkles, Cookie, HeartHandshake, Award];

function Hero() {
  const { t } = useLanguage();
  const [scope, animate] = useAnimate<HTMLDivElement>();
  const copy = t.landing;

  useEffect(() => {
    if (
      window.matchMedia?.("(prefers-reduced-motion: no-preference)").matches
    ) {
      animate(
        scope.current,
        { opacity: [0.86, 1], transform: ["translateY(6px)", "none"] },
        { duration: 0.34, ease: "easeOut" },
      );
    }
  }, [animate, scope]);

  return (
    <section className="frame hero" aria-labelledby="hero-title">
      <div className="hero-copy" ref={scope}>
        <p className="eyebrow hero-eyebrow">{copy.tagline}</p>
        <h1 id="hero-title">
          {copy.headline[0]}
          <br />
          <span>{copy.headline[1]}</span>
        </h1>
        <p className="hero-description">{copy.description}</p>
        <div className="action-row">
          <ActionLink to="/onboarding">{t.start}</ActionLink>
          <ActionLink to="/#experience" variant="secondary" icon="down">
            {t.discover}
          </ActionLink>
        </div>
      </div>
      <figure className="hero-photo">
        <img
          src="/images/coffee-cookies-1200.webp"
          srcSet="/images/coffee-cookies-640.webp 640w, /images/coffee-cookies-1200.webp 1200w"
          sizes="(min-width: 90rem) 850px, (min-width: 58rem) 61vw, 96vw"
          width="1200"
          height="800"
          alt={copy.heroAlt}
          fetchPriority="high"
        />
        <figcaption>
          <Coffee size={15} strokeWidth={1.75} aria-hidden="true" />
          {copy.photoCaption}
        </figcaption>
      </figure>
    </section>
  );
}

function Introduction() {
  const {
    t: { landing: copy },
  } = useLanguage();

  return (
    <section
      className="intro section-space"
      id="experience"
      tabIndex={-1}
      aria-label={copy.introTitle}
    >
      <div className="frame">
        <SectionHeading
          label={copy.introKicker}
          title={copy.introTitle}
          body={copy.introBody}
        />
        <ul className="pillars">
          {copy.pillars.map(({ title, body }, index) => {
            const Icon = pillarIcons[index] ?? Coffee;
            return (
              <li key={title}>
                <IconTile icon={Icon} />
                <h3>{title}</h3>
                <p>{body}</p>
              </li>
            );
          })}
        </ul>
      </div>
    </section>
  );
}

function Pairing() {
  const {
    t: { landing: copy },
  } = useLanguage();

  return (
    <section className="pairing section-space">
      <div className="frame pairing-grid">
        <figure className="pairing-photo">
          <img
            src="/images/cappuccino-pairing-960.webp"
            srcSet="/images/cappuccino-pairing-560.webp 560w, /images/cappuccino-pairing-960.webp 960w"
            sizes="(min-width: 80rem) 575px, (min-width: 52rem) 50vw, 90vw"
            width="960"
            height="640"
            alt={copy.pairingAlt}
            loading="lazy"
            decoding="async"
          />
        </figure>
        <div className="pairing-copy">
          <SectionHeading
            label={copy.pairingKicker}
            title={copy.pairingTitle}
            body={copy.pairingBody}
          />
          <aside className="recommendation">
            <IconTile icon={Cookie} />
            <div>
              <h3>{copy.preview}</h3>
              <p>{copy.pairingSuggestion}</p>
            </div>
          </aside>
        </div>
      </div>
    </section>
  );
}

function Journey() {
  const {
    t: { landing: copy },
  } = useLanguage();

  return (
    <section
      className="frame journey section-space"
      id="journey"
      tabIndex={-1}
      aria-label={copy.journeyTitle}
    >
      <SectionHeading
        label={copy.journeyKicker}
        title={copy.journeyTitle}
        body={copy.journeyBody}
      />
      <ol className="journey-steps">
        {copy.steps.map((step, index) => {
          const Icon = journeyIcons[index] ?? Coffee;
          return (
            <li key={step}>
              <IconTile icon={Icon} />
              <span>{step}</span>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

function Certificate() {
  const {
    t: { landing: copy },
  } = useLanguage();

  return (
    <section
      className="certificate-section section-space"
      id="certificate"
      tabIndex={-1}
      aria-label={copy.certificateTitle}
    >
      <div className="frame certificate-grid">
        <div className="certificate-copy">
          <SectionHeading
            label={copy.certificateKicker}
            title={copy.certificateTitle}
            body={copy.certificateBody}
          />
        </div>
        <figure className="certificate-figure">
          <div className="certificate-paper">
            <BrandMark />
            <Award
              className="certificate-award"
              size={25}
              strokeWidth={1.55}
              aria-hidden="true"
            />
            <p className="certificate-name">{copy.certificateName}</p>
            <p className="certificate-recipient">{copy.certificateRecipient}</p>
            <p className="certificate-line">{copy.certificateLine}</p>
          </div>
          <figcaption>{copy.certificatePreview}</figcaption>
        </figure>
      </div>
    </section>
  );
}

function DemoHome() {
  const { profile, active, behavior } = useRecommendations();
  return (
    <CoffeeHouse
      account={profile ? "/app" : undefined}
      suggestion={active}
      progress={profile ? behavior.certificate : undefined}
    />
  );
}
export function LandingPage() {
  const { t } = useLanguage();

  if (useLaptopHome()) return <DemoHome />;
  return (
    <>
      <PageMetadata />
      <Hero />
      <Introduction />
      <Pairing />
      <Journey />
      <Certificate />
      <section className="closing section-space">
        <div className="frame">
          <p className="eyebrow">{t.brand}</p>
          <h2>{t.landing.finalTitle}</h2>
          <ActionLink to="/onboarding">{t.landing.finalCta}</ActionLink>
        </div>
      </section>
    </>
  );
}
