import { TasteCards } from "../features/entry/TasteCards";
import { Eye, EyeOff } from "lucide-react";
import { useLaptop } from "../features/landing/useLaptopHome";
import { useState, type FormEvent } from "react";
import { Link, Navigate, useSearchParams } from "react-router";
import { useMutation } from "@tanstack/react-query";
import { useLanguage } from "../i18n/context";
import type { ApiPage } from "../services/backendApi";
import {
  Failure,
  Panel,
  useRemote,
  useText,
  type Product,
  type Profile,
} from "./common";
import { queryClient, request, signIn, useSession } from "./session";

export const destinations = {
  customer: "/app",
  staff: "/staff",
  admin: "/admin",
};
export function AuthPage({ register = false }: { register?: boolean }) {
  const t = useText();
  const [url] = useSearchParams();
  const { user } = useSession();
  const wide = useLaptop();
  const [visible, setVisible] = useState(false);
  const submit = useMutation({
    mutationFn: (body: { email: string; password: string }) =>
      signIn(body, register),
  });
  const send = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const values = new FormData(event.currentTarget);
    submit.mutate({
      email: String(values.get("email")),
      password: String(values.get("password")),
    });
  };
  if (user)
    return (
      <Navigate
        to={
          destinations[user.role] +
          (user.role === "customer" && url.get("source") === "cup-qr"
            ? "?source=cup-qr"
            : "")
        }
        replace
      />
    );
  return (
    <Panel
      title={
        register
          ? t("أنشئ حسابك", "Create your account")
          : t("سجّل الدخول", "Sign in")
      }
    >
      {wide && (
        <p className="entry-hint">
          {register
            ? t(
                "خطوتك الأولى لحفظ مشاويرك واكتشاف ذوقك.",
                "Start saving your visits and discovering new favorites.",
              )
            : t(
                "أهلاً برجعتك، كمّل مشوارك من وين وقفت.",
                "Welcome back. Pick up where you left off.",
              )}
        </p>
      )}
      <form className="live-form entry-auth" onSubmit={send}>
        <label>
          {t("البريد الإلكتروني", "Email")}
          <input
            dir="ltr"
            type="email"
            name="email"
            autoComplete="email"
            maxLength={254}
            required
          />
        </label>
        <label>
          {t("كلمة المرور", "Password")}
          <input
            dir="ltr"
            type={visible && wide ? "text" : "password"}
            name="password"
            minLength={12}
            maxLength={128}
            autoComplete={register ? "new-password" : "current-password"}
            required
          />
        </label>
        {wide && (
          <button
            className="entry-eye"
            type="button"
            aria-pressed={visible}
            onClick={() => setVisible(!visible)}
          >
            {visible ? <EyeOff size={17} /> : <Eye size={17} />}
            {visible
              ? t("إخفاء كلمة المرور", "Hide password")
              : t("إظهار كلمة المرور", "Show password")}
          </button>
        )}
        {register && (
          <small>{t("١٢ حرفاً على الأقل.", "At least 12 characters.")}</small>
        )}
        <button disabled={submit.isPending}>
          {submit.isPending
            ? t("جاري الإرسال…", "Submitting…")
            : register
              ? t("إنشاء حساب", "Create account")
              : t("دخول", "Sign in")}
        </button>
        <Failure error={submit.error} />
      </form>
      <Link
        to={
          (register ? "/login" : "/register") +
          (url.get("source") === "cup-qr" ? "?source=cup-qr" : "")
        }
      >
        {register
          ? t("عندي حساب", "I have an account")
          : t("أنشئ حساب عميل", "Create a customer account")}
      </Link>
    </Panel>
  );
}

const experience = [
  ["regularly", "بانتظام", "Regularly"],
  ["sometimes", "أحياناً", "Sometimes"],
  ["once", "مرة واحدة", "Once"],
  ["never", "ولا مرة", "Never"],
  ["unsure", "مش متأكد", "Unsure"],
] as const;

export function Onboarding({ profile }: { profile: Profile }) {
  const { language } = useLanguage();
  const t = useText();
  const [url] = useSearchParams();
  const [step, setStep] = useState(0);
  const [nickname, setNickname] = useState(profile.nickname ?? "");
  const [drink, setDrink] = useState(profile.declared.favoriteDrink ?? "");
  const [cookie, setCookie] = useState(profile.declared.favoriteCookie ?? "");
  const [frequency, setFrequency] = useState(
    profile.declared.cookieExperience ?? "",
  );
  const [recommendations, setRecommendations] = useState(false);
  const [promotions, setPromotions] = useState(false);
  const catalog = useRemote<ApiPage<Product>>("/products?limit=50");
  const save = useMutation({
    mutationFn: async () => {
      await request<Profile>("/customers/me", {
        method: "PATCH",
        body: { nickname: nickname.trim() || null, language },
      });
      return request<Profile>("/customers/me/onboarding", {
        method: "PATCH",
        body: {
          favoriteDrink: drink || null,
          favoriteCookie: cookie || null,
          cookieExperience: frequency || null,
          entrySource: url.get("source") === "cup-qr" ? "cup-qr" : null,
          recommendations,
          promotions,
        },
      });
    },
    onSuccess: (row) =>
      queryClient.setQueriesData(
        { predicate: ({ queryKey }) => queryKey[1] === "/customers/me" },
        row,
      ),
  });
  return (
    <Panel title={t("عرّفنا على ذوقك", "Tell us what you like")}>
      <p role="status" className="entry-count">
        {t("خطوة", "Step")} {step + 1} / 5
      </p>
      <div className="entry-meter" aria-hidden="true">
        {[0, 1, 2, 3, 4].map((i) => (
          <i key={i} data-done={i <= step} />
        ))}
      </div>
      <form
        className="live-form"
        onSubmit={(event) => {
          event.preventDefault();
          if (step < 4) setStep(step + 1);
          else save.mutate();
        }}
      >
        {step === 0 && (
          <label>
            {t("الاسم أو اللقب", "Nickname")}
            <input
              value={nickname}
              maxLength={32}
              onChange={(event) => setNickname(event.target.value)}
            />
          </label>
        )}
        {step === 1 && (
          <>
            {" "}
            <label>
              {t("مشروبك المفضّل", "Favorite drink")}
              <select
                value={drink}
                onChange={(event) => setDrink(event.target.value)}
              >
                <option value="">{t("تخطّي", "Skip")}</option>
                {catalog.data?.items
                  .filter((item) => item.category === "drink")
                  .map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.name[language]}
                    </option>
                  ))}
                <option value="other">{t("مشروب آخر", "Another drink")}</option>
                <option value="unsure">{t("مش متأكد", "Unsure")}</option>
              </select>
            </label>
            <TasteCards
              rows={(catalog.data?.items ?? [])
                .filter((row) => row.category === "drink")
                .map((row) => ({ id: row.id, name: row.name[language] }))}
              selected={drink}
              onSelect={setDrink}
            />
          </>
        )}
        {step === 2 && (
          <label>
            {t("كم مرة جرّبت الكوكي؟", "How often have you tried the cookies?")}
            <select
              value={frequency}
              onChange={(event) => setFrequency(event.target.value)}
            >
              <option value="">{t("تخطّي", "Skip")}</option>
              {experience.map(([value, ar, en]) => (
                <option key={value} value={value}>
                  {t(ar, en)}
                </option>
              ))}
            </select>
          </label>
        )}
        {step === 3 && (
          <>
            {" "}
            <label>
              {t("كوكي مفضّلة", "Favorite cookie")}
              <select
                value={cookie}
                onChange={(event) => setCookie(event.target.value)}
              >
                <option value="">{t("تخطّي", "Skip")}</option>
                {catalog.data?.items
                  .filter((item) => item.category === "cookie")
                  .map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.name[language]}
                    </option>
                  ))}
              </select>
            </label>
            <TasteCards
              rows={(catalog.data?.items ?? [])
                .filter((row) => row.category === "cookie")
                .map((row) => ({ id: row.id, name: row.name[language] }))}
              selected={cookie}
              onSelect={setCookie}
            />
          </>
        )}
        {step === 4 && (
          <>
            <label className="live-toggle">
              <input
                type="checkbox"
                checked={recommendations}
                onChange={(event) => setRecommendations(event.target.checked)}
              />
              {t(
                "السماح بالتوصيات الشخصية",
                "Allow personalized recommendations",
              )}
            </label>
            <label className="live-toggle">
              <input
                type="checkbox"
                checked={promotions}
                onChange={(event) => setPromotions(event.target.checked)}
              />
              {t(
                "السماح بالإشعارات الترويجية",
                "Allow promotional notifications",
              )}
            </label>
            <p>
              {t(
                "تقدر تغيّر الموافقات من الإعدادات بأي وقت.",
                "You can change consent in settings at any time.",
              )}
            </p>
          </>
        )}
        <Failure
          error={
            save.error ?? (step === 1 || step === 3 ? catalog.error : null)
          }
        />
        <div className="live-actions">
          {step > 0 && (
            <button
              type="button"
              onClick={() => setStep(step - 1)}
              disabled={save.isPending}
            >
              {t("رجوع", "Back")}
            </button>
          )}
          <button disabled={save.isPending}>
            {step < 4
              ? t("التالي", "Continue")
              : t("حفظ والبدء", "Save and start")}
          </button>
        </div>
      </form>
    </Panel>
  );
}

export function ProfilePage() {
  const t = useText();
  const { language } = useLanguage();
  const data = useRemote<Profile>("/customers/me");
  const save = useMutation({
    mutationFn: (nickname: string) =>
      request<Profile>("/customers/me", {
        method: "PATCH",
        body: { nickname: nickname.trim() || null, language },
      }),
    onSuccess: (row) =>
      queryClient.setQueriesData(
        { predicate: ({ queryKey }) => queryKey[1] === "/customers/me" },
        row,
      ),
  });
  return (
    <Panel title={t("ملفي", "My profile")}>
      <Failure error={data.error ?? save.error} />
      {data.data && (
        <form
          className="live-form"
          onSubmit={(event) => {
            event.preventDefault();
            save.mutate(
              String(new FormData(event.currentTarget).get("nickname")),
            );
          }}
        >
          <label>
            {t("الاسم أو اللقب", "Nickname")}
            <input
              name="nickname"
              defaultValue={data.data.nickname ?? ""}
              maxLength={32}
            />
          </label>
          <button disabled={save.isPending}>{t("حفظ", "Save")}</button>
          {save.isSuccess && <p role="status">{t("تم الحفظ.", "Saved.")}</p>}
        </form>
      )}
      <Link to="/app/settings/location">
        {t("الموافقات والموقع", "Consent and location")}
      </Link>
    </Panel>
  );
}
