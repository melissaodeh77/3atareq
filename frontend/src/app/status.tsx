import { Compass, LockKeyhole, RotateCw } from "lucide-react";
import { BrandLink } from "../components/Brand";
import { ActionLink, PreviewState } from "../components/ui";
import { useLanguage } from "../i18n/context";
import { PageMetadata } from "./PageMetadata";

export function MissingPage() {
  const { t } = useLanguage();
  return (
    <section className="frame status-panel">
      <PageMetadata title="404" index={false} />
      <p className="eyebrow" dir="ltr">
        404
      </p>
      <PreviewState
        icon={Compass}
        title={t.info.missingTitle}
        body={t.info.missingBody}
      />
      <ActionLink to="/" icon="back">
        {t.backHome}
      </ActionLink>
    </section>
  );
}

export function PrivacyPage() {
  const { t } = useLanguage();
  return (
    <section className="frame status-panel">
      <PageMetadata title={t.privacy} description={t.info.privacyBody} />
      <PreviewState
        icon={LockKeyhole}
        title={t.info.privacyTitle}
        body={t.info.privacyBody}
      />
      <p>{t.info.privacyData}</p>
      <ActionLink to="/" variant="outline" icon="back">
        {t.backHome}
      </ActionLink>
    </section>
  );
}

export function RoutingError() {
  const { t } = useLanguage();
  return (
    <main className="frame status-panel" id="main-content">
      <PageMetadata title={t.info.errorTitle} index={false} />
      <BrandLink />
      <PreviewState title={t.info.errorTitle} body={t.info.errorBody} />
      <div className="action-row">
        <button
          type="button"
          className="button button--primary"
          onClick={() => window.location.reload()}
        >
          {t.info.reload}
          <RotateCw size={18} aria-hidden="true" />
        </button>
        <a href="/" className="button button--outline">
          {t.backHome}
        </a>
      </div>
    </main>
  );
}
