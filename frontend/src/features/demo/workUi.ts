import { useLanguage } from "../../i18n/context";
import { businessZone } from "../purchases/businessTime";

export function useWorkLocale() {
  const { language, t } = useLanguage();
  const tr = (ar: string, en: string) => (language === "ar" ? ar : en);
  const number = (value: number) =>
    new Intl.NumberFormat(language, { maximumFractionDigits: 2 }).format(value);
  const amount = (minor: number) =>
    new Intl.NumberFormat(language, {
      style: "currency",
      currency: "ILS",
    }).format(minor / 100);
  const date = (at: string) =>
    new Intl.DateTimeFormat(language, {
      dateStyle: "medium",
      timeStyle: "short",
      timeZone: businessZone,
    }).format(new Date(at));
  return { tr, language, t, number, amount, date };
}
