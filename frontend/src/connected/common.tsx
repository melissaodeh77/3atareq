import { useQuery } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { useLanguage } from "../i18n/context";
import { ApiFailure } from "../services/backendApi";
import { request, useSession } from "./session";

export function useText() {
  const { language } = useLanguage();
  return (ar: string, en: string) => (language === "ar" ? ar : en);
}

export function useRemote<T>(
  route: `/${string}`,
  enabled = true,
  poll?: number,
) {
  const { user } = useSession();
  return useQuery({
    queryKey: [user?.id, route],
    queryFn: ({ signal }) => request<T>(route, { signal }),
    enabled: enabled && Boolean(user),
    refetchInterval: poll,
  });
}

export function Failure({ error }: { error: unknown }) {
  const t = useText();
  if (!error) return null;
  const failure = error instanceof ApiFailure ? error : null;
  let message = t(
    "تعذّر إكمال الطلب. حاول مرة ثانية.",
    "The request could not be completed. Try again.",
  );
  if (failure?.status === 0 || (failure?.status ?? 0) >= 500)
    message = t(
      "تعذّر الاتصال بالخادم. افحص الاتصال وحاول مرة ثانية.",
      "The server is unavailable. Check your connection and try again.",
    );
  else if (failure?.status === 401)
    message = t(
      "تعذّر التحقق من تسجيل الدخول.",
      "The session could not be verified.",
    );
  else if (failure?.status === 403)
    message = t(
      "صلاحيات حسابك لا تسمح بهذا الإجراء.",
      "Your account does not have permission for this action.",
    );
  else if (failure?.status === 404)
    message = t("العنصر غير متاح.", "This item is unavailable.");
  else if (failure?.status === 409)
    message = t(
      "تغيّرت حالة الطلب. حدّث البيانات وراجع التفاصيل.",
      "The request state changed. Refresh and review the details.",
    );
  else if (failure?.status === 429)
    message = t(
      "طلبات كثيرة. انتظر قليلاً ثم حاول مرة ثانية.",
      "Too many requests. Wait a moment and try again.",
    );
  return (
    <p role="alert" className="live-error">
      {message}
      {failure?.requestId && <small dir="ltr"> {failure.requestId}</small>}
    </p>
  );
}

export function Panel({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  return (
    <section className="live-panel">
      <h1>{title}</h1>
      {children}
    </section>
  );
}

export type Label = { ar: string; en: string };
export type Product = {
  id: string;
  name: Label;
  category: "drink" | "cookie";
  priceMinorUnits: number;
  currency: string;
  active: boolean;
};
export type Branch = {
  id: string;
  name: Label;
  active: boolean;
  coordinateStatus: "verified" | "unverified";
  coordinates: { latitude: number; longitude: number } | null;
};
export type Preferences = {
  language: "ar" | "en";
  recommendations: boolean;
  promotions: boolean;
  locationReminders: boolean;
  locationEnabled: boolean;
};
export type Profile = {
  id: string;
  nickname: string | null;
  completedAt: string | null;
  declared: {
    favoriteDrink: string | null;
    favoriteCookie: string | null;
    favoriteCookieSource: string | null;
    cookieExperience: string | null;
  };
  preferences: Preferences;
};
