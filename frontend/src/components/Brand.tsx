import { Link } from "react-router";
import { useLanguage } from "../i18n/context";

export function BrandMark({
  decorative = false,
  className = "",
}: {
  decorative?: boolean;
  className?: string;
}) {
  const { t } = useLanguage();
  return (
    <img
      className={`brand-mark ${className}`}
      src="/brand/wordmark.webp"
      alt={decorative ? "" : t.logo}
      width="408"
      height="278"
    />
  );
}

export function BrandLink() {
  const { t } = useLanguage();
  return (
    <Link className="brand-link" to="/" aria-label={`${t.logo} · ${t.home}`}>
      <BrandMark decorative />
    </Link>
  );
}
