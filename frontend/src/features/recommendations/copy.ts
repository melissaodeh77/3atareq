import type { Product } from "../purchases/catalog";
import { catalog } from "../purchases/catalog";
import type { Language } from "../../i18n/dictionaries";
import type { Reason, Recommendation } from "./engine";

const en = {
  label: "A pairing for your taste",
  heading: "A little something for your next stop.",
  lead: "A small selection of pairings for your time at A Tareeq.",
  details: "Pairing details",
  discover: "Explore pairings",
  why: "Why this suggestion?",
  save: "Save for next time",
  unsave: "Remove from saved",
  dismiss: "Dismiss suggestion",
  saved: "Saved pairings",
  noSaved: "Your saved pairings will appear here.",
  dismissed: "Suggestion dismissed.",
  back: "Back to pairings",
  missing: "Complete your demo profile to explore personalized pairings.",
  start: "Go to onboarding",
  disabled: "Personalized pairings are turned off.",
  none: "There’s no pairing available right now.",
  unavailable: "This pairing has expired or is unavailable.",
  settings: "Profile settings",
  invalid: "Some saved recommendation data could not be read.",
  noStorage:
    "Recommendations are available for this session. The browser could not save them.",
  offer: "Demo first-cookie offer",
  offerTerms: (percent: string, cookie: string, drink: string, date: string) =>
    `${percent} off ${cookie} with ${drink} for your first eligible cookie purchase in the demo, through ${date}.`,
  offerNote:
    "Illustrative terms for testing. No coupon or discount is applied.",
  active: "Current pairing",
  price: "Illustrative price",
  actions: "Pairing actions",
  illustration: "Illustrative food photography",
};
const ar: typeof en = {
  label: "اقتراح على ذوقك",
  heading: "إشي جديد على ذوقك.",
  lead: "كم تركيبة مختارة لمشوارك الجاي مع عَ الطريق.",
  details: "تفاصيل الاقتراح",
  discover: "اكتشف التركيبات",
  why: "ليش هالاقتراح؟",
  save: "احفظ للمرة الجاية",
  unsave: "شيل من المحفوظات",
  dismiss: "استبعد الاقتراح",
  saved: "اقتراحاتك المحفوظة",
  noSaved: "الاقتراحات اللي بتحفظها بتظهر هون.",
  dismissed: "تم استبعاد الاقتراح.",
  back: "ارجع للاقتراحات",
  missing: "كمّل إعداد ملفّك التجريبي عشان تشوف اقتراحات على ذوقك.",
  start: "روح للإعداد",
  disabled: "الاقتراحات حسب ذوقك مطفّية.",
  none: "حالياً ما في تركيبة متاحة.",
  unavailable: "الاقتراح انتهت مدّته أو صار مش متاح.",
  settings: "إعدادات الملف",
  invalid: "تعذّر قراءة جزء من بيانات الاقتراحات المحفوظة.",
  noStorage: "الاقتراحات متاحة بهالجلسة. المتصفح ما قدر يحفظها.",
  offer: "عرض أول كوكيز التجريبي",
  offerTerms: (percent, cookie, drink, date) =>
    `خصم تجريبي ${percent} على ${cookie} مع ${drink} لأول طلب كوكيز مؤهّل بالسجلّ التجريبي، لحد ${date}.`,
  offerNote: "شروط توضيحية للاختبار. التجربة ما بتطبّق خصم أو قسيمة.",
  active: "الاقتراح الحالي",
  price: "سعر توضيحي",
  actions: "خيارات الاقتراح",
  illustration: "صور توضيحية للمنتجات",
};
export const recommendationCopy = { ar, en };

export function recommendationMessage(
  rec: Recommendation,
  language: Language,
  liveReasons?: readonly Reason[],
  latest?: number,
  products: readonly Product[] = catalog,
) {
  const cookie = products.find(({ id }) => id === rec.cookie)?.name[language];
  const drink = products.find(({ id }) => id === rec.drink)?.name[language];
  if (!cookie) return null;
  const arabic = language === "ar";
  const pairing = drink ? `${drink} + ${cookie}` : cookie;
  const titles: Record<Recommendation["type"], string> = arabic
    ? {
        "cold-start-discovery": "نبلّش بإشي على ذوقك؟",
        "first-recorded-cookie-trial": "قهوتك المعتادة إلها رفيق جديد.",
        "first-to-repeat": "في تجارب بتستاهل تنعاد.",
        "favorite-cookie-repeat": "تركيبة صارت مألوفة.",
        "new-cookie-discovery": "جرّب تركيبة جديدة.",
        "cookie-reactivation": "من زمان عن الكوكيز!",
      }
    : {
        "cold-start-discovery": "Something to start with?",
        "first-recorded-cookie-trial": "Your usual coffee has a new companion.",
        "first-to-repeat": "Some stops are worth repeating.",
        "favorite-cookie-repeat": "A familiar pairing for your next stop.",
        "new-cookie-discovery": "Try a different pairing.",
        "cookie-reactivation": "It’s been a while since your last cookie.",
      };
  const reasons: Record<Recommendation["type"], string> = arabic
    ? {
        "cold-start-discovery": "اختيار لبداية المشوار.",
        "first-recorded-cookie-trial":
          "لسّه ما سجّلنا طلب كوكيز ضمن مشاويرك معنا.",
        "first-to-repeat": `${cookie} ظهرت بأول طلب كوكيز مسجّل إلك.`,
        "favorite-cookie-repeat": `${cookie} من اختيارات الكوكيز اللي سجّلناها بمشاويرك.`,
        "new-cookie-discovery": `لسّه ما ظهر ${cookie} بسجلّ طلباتك معنا.`,
        "cookie-reactivation": `${cookie} ظهرت بسجلّك قبل، ومرق وقت من آخر طلب كوكيز مسجّل.`,
      }
    : {
        "cold-start-discovery":
          "A gentle way to explore at the start of your journey.",
        "first-recorded-cookie-trial":
          "We haven’t recorded any cookie orders in your journey with us yet.",
        "first-to-repeat": `${cookie} was part of your first recorded cookie order.`,
        "favorite-cookie-repeat": `${cookie} is one of the cookies in your recorded orders.`,
        "new-cookie-discovery": `${cookie} has yet to appear in your recorded orders with us.`,
        "cookie-reactivation": `${cookie} appeared in your history, and it’s been a while since your last recorded cookie order.`,
      };
  const drinkReason = !drink
    ? ""
    : rec.source === "declared"
      ? arabic
        ? ` اخترت ${drink} بملفّك.`
        : ` You selected ${drink} in your profile.`
      : rec.source === "observed"
        ? arabic
          ? ` ${drink} من أكثر مشروباتك طلباً بالسجلّ.`
          : ` ${drink} is among the drinks you order most in your history.`
        : rec.source === "limited-observed"
          ? arabic
            ? ` ظهر ${drink} في أول كم طلب مسجّل.`
            : ` ${drink} appeared in your first few recorded orders.`
          : "";
  const title =
    rec.type === "first-recorded-cookie-trial" && rec.source !== "observed"
      ? arabic
        ? "رفيق جديد لمشوار القهوة."
        : "A companion for your next coffee."
      : titles[rec.type];
  const positive =
    liveReasons?.includes("POSITIVE_COOKIE_FEEDBACK") &&
    latest !== undefined &&
    latest >= 4;
  const alternative = liveReasons?.includes("FEEDBACK_BASED_ALTERNATIVE");
  const favorite =
    liveReasons?.includes("EXPLICIT_FAVORITE_COOKIE") &&
    !liveReasons.includes("NEGATIVE_COOKIE_FEEDBACK");
  const rating =
    latest === undefined ? "" : new Intl.NumberFormat(language).format(latest);
  let explanation = reasons[rec.type];
  let heading = title;
  if (positive) {
    heading = arabic ? "كانت على ذوقك." : "A cookie you enjoyed.";
    explanation = arabic
      ? `آخر تقييم إلك لـ${cookie} كان ${rating} من ٥ نجوم.`
      : `Your latest rating for ${cookie} was ${rating} out of 5 stars.`;
  } else if (favorite) {
    heading = arabic ? "شي من مفضّلاتك." : "A favorite for your next stop.";
    explanation = arabic
      ? `اخترت ${cookie} كمفضّلتك.`
      : `You selected ${cookie} as your favorite.`;
  } else if (alternative) {
    heading = arabic
      ? "خلّينا نجرّب إشي مختلف."
      : "Something a little different.";
    explanation = arabic
      ? "بناءً على تقييماتك، اخترنالك كوكيز ثانية تجرّبها."
      : "We picked a different cookie based on your feedback.";
  }
  return {
    title: heading,
    pairing,
    body: drink
      ? arabic
        ? `شو رأيك تجرّب ${cookie} مع ${drink} بالمشوار الجاي؟`
        : `How about ${cookie} with ${drink} on your next stop?`
      : arabic
        ? `ممكن تبدأ مع ${cookie} بمشوارك الجاي.`
        : `Start with ${cookie} on your next stop.`,
    reason: explanation + drinkReason,
  };
}
