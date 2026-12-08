import { useEffect } from "react";
import { useLanguage } from "../i18n/context";

export function PageMetadata({
  title,
  description,
  index = true,
}: {
  title?: string;
  description?: string;
  index?: boolean;
}) {
  const { t, language } = useLanguage();
  const pageTitle = title
    ? `${title} | ${t.brand}`
    : `${t.brand} | Coffee House`;
  const pageDescription = description ?? t.landing.description;

  useEffect(() => {
    document.title = pageTitle;
    for (const [selector, content] of [
      ['meta[name="description"]', pageDescription],
      ['meta[property="og:title"]', pageTitle],
      ['meta[property="og:description"]', pageDescription],
      ['meta[property="og:locale"]', language === "ar" ? "ar_PS" : "en_US"],
      [
        'meta[property="og:locale:alternate"]',
        language === "ar" ? "en_US" : "ar_PS",
      ],
      ['meta[property="og:image:alt"]', t.logo],
    ] as const) {
      document.querySelector(selector)?.setAttribute("content", content);
    }
    if (!index) {
      const robots = document.createElement("meta");
      robots.name = "robots";
      robots.content = "noindex";
      document.head.append(robots);
      return () => robots.remove();
    }
  }, [index, language, pageDescription, pageTitle, t.logo]);

  return null;
}
