import { createContext, useContext } from "react";
import type { dictionaries, Language } from "./dictionaries";

export const languageKey = "atareeq.language";

export const LanguageContext = createContext<{
  language: Language;
  setLanguage: (language: Language) => void;
  t: (typeof dictionaries)[Language];
  toggleLanguage: () => void;
} | null>(null);

export function useLanguage() {
  const value = useContext(LanguageContext);
  if (!value) throw new Error("LanguageProvider is required");
  return value;
}
