import { useLayoutEffect, useState } from "react";
import type { PropsWithChildren } from "react";
import { dictionaries } from "./dictionaries";
import type { Language } from "./dictionaries";
import { LanguageContext, languageKey } from "./context";

function getPreferredLanguage(): Language {
  try {
    return window.localStorage.getItem(languageKey) === "en" ? "en" : "ar";
  } catch {
    return "ar";
  }
}

export function LanguageProvider({ children }: PropsWithChildren) {
  const [language, setLanguage] = useState(getPreferredLanguage);

  useLayoutEffect(() => {
    document.documentElement.lang = language;
    document.documentElement.dir = language === "ar" ? "rtl" : "ltr";
    try {
      window.localStorage.setItem(languageKey, language);
    } catch {
      // Switching still works when storage is unavailable.
    }
  }, [language]);

  return (
    <LanguageContext.Provider
      value={{
        language,
        setLanguage,
        t: dictionaries[language],
        toggleLanguage: () =>
          setLanguage((current) => (current === "ar" ? "en" : "ar")),
      }}
    >
      {children}
    </LanguageContext.Provider>
  );
}
