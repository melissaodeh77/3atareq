import { ChartNoAxesCombined, ClipboardCheck } from "lucide-react";
import { PageMetadata } from "../../app/PageMetadata";
import { SkipLink } from "../../app/layouts";
import { BrandLink } from "../../components/Brand";
import { LanguageSwitch } from "../../components/PublicChrome";
import { ActionLink, PreviewState } from "../../components/ui";
import { useLanguage } from "../../i18n/context";

export function StaffPreview() {
  const { t } = useLanguage();

  return (
    <div className="staff-shell">
      <PageMetadata title={t.preview.staffTitle} index={false} />
      <SkipLink />
      <header className="work-header frame">
        <BrandLink />
        <p>{t.preview.staffLabel}</p>
        <LanguageSwitch />
      </header>
      <main className="frame staff-main" id="main-content" tabIndex={-1}>
        <section className="staff-panel">
          <p className="eyebrow">{t.preview.development}</p>
          <PreviewState
            icon={ClipboardCheck}
            title={t.preview.staffTitle}
            body={t.preview.staffBody}
          />
          <div className="work-notice">
            <strong>{t.preview.staffArea}</strong>
            <p>{t.preview.devNotice}</p>
          </div>
          <ActionLink to="/" variant="outline" icon="back">
            {t.backHome}
          </ActionLink>
        </section>
      </main>
    </div>
  );
}

export function AdminPreview() {
  const { t } = useLanguage();

  return (
    <div className="admin-shell">
      <PageMetadata title={t.preview.adminTitle} index={false} />
      <SkipLink />
      <aside className="admin-sidebar">
        <BrandLink />
        <p>{t.preview.adminLabel}</p>
        <div>
          <ChartNoAxesCombined size={20} aria-hidden="true" />
          {t.preview.adminArea}
        </div>
      </aside>
      <div className="admin-content">
        <header className="admin-header">
          <p>{t.preview.development}</p>
          <LanguageSwitch />
        </header>
        <main id="main-content" tabIndex={-1}>
          <PreviewState
            icon={ChartNoAxesCombined}
            title={t.preview.adminTitle}
            body={t.preview.adminBody}
          />
          <div className="work-notice">
            <p>{t.preview.devNotice}</p>
          </div>
          <ActionLink to="/" variant="outline" icon="back">
            {t.backHome}
          </ActionLink>
        </main>
      </div>
    </div>
  );
}
