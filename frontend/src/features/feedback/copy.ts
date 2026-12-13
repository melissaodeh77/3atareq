import { useLanguage } from "../../i18n/context";
import { businessZone } from "../purchases/businessTime";
import type { FeedbackReason, Rating } from "./domain";

const en = {
  title: "Your cookie story.",
  intro:
    "From your first recorded cookie to the one you keep coming back for, see how your taste takes shape.",
  link: "Your cookie experiences",
  opinion: "Your feedback helps us get to know your taste.",
  first: "Your first recorded cookie experience",
  repeat: "How was your cookie this time?",
  rate: "Rate your experience",
  later: "Remind me later",
  skip: "Skip this reminder",
  edit: "Edit feedback",
  remove: "Remove feedback",
  removeTitle: "Remove this feedback?",
  removeBody:
    "This rating, its reasons, and your comment will be removed from this demo.",
  cancel: "Cancel",
  submit: "Save feedback",
  update: "Save changes",
  formTitle: "How was the cookie?",
  rating: "Your rating",
  stars: (n: string) => n + " out of 5 stars",
  ratingLabels: [
    "It wasn’t for me",
    "I didn’t really enjoy it",
    "It was okay",
    "I liked it",
    "I loved it!",
  ],
  required: "Choose a rating from 1 to 5.",
  positive: "What did you like?",
  improvement: "What could we improve?",
  reasons: {
    taste: "Taste",
    texture: "Texture",
    size: "Size",
    sweetness: "Sweetness",
    "coffee-pairing": "Coffee pairing",
    freshness: "Freshness",
    other: "Something else",
  } satisfies Record<FeedbackReason["code"], string>,
  optional: "Optional",
  comment: "Anything else you’d like to tell us?",
  private:
    "Your feedback stays in this browser’s demo. Leave personal details out. It informs pairings when personalization is on.",
  invalid: "Some local feedback data could not be read.",
  failed:
    "This change couldn’t be made. Check that the purchase is still eligible and try again.",
  session:
    "The browser couldn’t save this change. It’s available for this session.",
  unavailable: "Feedback is unavailable for this purchase and cookie.",
  invalidated:
    "This purchase is currently ineligible. The feedback stays in your history while the purchase remains recorded.",
  account: "Complete your demo profile to view cookie experiences.",
  start: "Go to onboarding",
  purchase: "View purchase",
  back: "Back to purchase",
  home: "Back to home",
  completed: {
    positive: "We’re glad it was to your taste!",
    neutral: "Your opinion matters to us.",
    negative: "Thanks for being honest.",
  },
  completionBody: {
    positive:
      "Thanks for sharing your experience. With personalization on, it helps us suggest pairings you might enjoy.",
    neutral: "Every experience helps us understand your taste a little better.",
    negative:
      "Everyone’s taste is different. With personalization on, we’ll take your feedback into account in future suggestions.",
  },
  empty: "Your recorded cookie story is just getting started.",
  emptyBody:
    "Your first eligible cookie purchase will begin a new chapter here.",
  discover: "Explore pairings",
  tried: "Cookies you’ve tried",
  pending: "Ready to rate",
  history: "Your feedback",
  noFeedback: "Your feedback will appear here after you rate an experience.",
  distinct: "Cookies tried",
  purchases: "Cookie purchases",
  rated: "Cookies rated",
  submissions: "Valid ratings",
  most: "Most purchased",
  highest: "Highest rated",
  favorite: "Your selected favorite",
  choose: "Which cookie is your favorite?",
  chooseHelp:
    "Choose from cookies in your purchase history. You can change your choice any time.",
  chooseNone: "No favorite selected",
  noValue: "—",
  favoriteSave: "Save favorite",
  favoriteSaved: "Favorite updated.",
  favoriteClear: "Remove favorite",
  dates: "First and latest recorded purchases",
  latest: "Latest rating",
  average: "Average rating",
  sample: (count: string, single: boolean) =>
    count + (single ? " rating" : " ratings"),
  evidence: {
    none: "Unrated",
    emerging: "From one rating",
    developing: "From two ratings",
    established: "From several ratings",
  },
  conflict:
    "You selected this as your favorite. Your latest rating for it was low.",
  journeyReview: "You shared your first cookie rating.",
  journeyFavorite: "You picked a favorite cookie.",
  updated: "Feedback date",
  illustration: "Illustrative cookie photo",
};

const ar: typeof en = {
  title: "حكايتك مع الكوكيز.",
  intro:
    "من أول تجربة مسجّلة لآخر كوكيز رجعت طلبتها، هون بتشوف كيف ذوقك بيتشكّل مع كل مشوار.",
  link: "تجاربك مع الكوكيز",
  opinion: "رأيك بخلّينا نعرف ذوقك أكثر.",
  first: "أول تجربة كوكيز مسجّلة إلك",
  repeat: "كيف كانت الكوكيز هالمرة؟",
  rate: "قيّم تجربتك",
  later: "ذكّرني لاحقًا",
  skip: "تخطّى التذكير",
  edit: "عدّل التقييم",
  remove: "احذف التقييم",
  removeTitle: "تحذف هالتقييم؟",
  removeBody: "رح ينحذف التقييم والأسباب والتعليق من هالتجربة.",
  cancel: "إلغاء",
  submit: "احفظ التقييم",
  update: "احفظ التعديلات",
  formTitle: "كيف كانت الكوكيز؟",
  rating: "تقييمك",
  stars: (n) => n + " من ٥ نجوم",
  ratingLabels: [
    "ما كانت على ذوقي",
    "مش كتير عجبتني",
    "كانت عادية",
    "عجبتني",
    "كانت ممتازة!",
  ],
  required: "اختار تقييم من نجمة لخمس نجوم.",
  positive: "شو أكتر إشي عجبك؟",
  improvement: "شو الإشي اللي ممكن نحسّنه؟",
  reasons: {
    taste: "الطعم",
    texture: "القوام",
    size: "الحجم",
    sweetness: "الحلاوة",
    "coffee-pairing": "مناسبتها مع القهوة",
    freshness: "الطزاجة",
    other: "إشي ثاني",
  },
  optional: "اختياري",
  comment: "في إشي ثاني بتحب تحكيلنا إياه؟",
  private:
    "تقييمك بيضل بالنسخة التجريبية على هالمتصفح. خلّي التفاصيل الشخصية برا التعليق. إذا التخصيص شغّال، رأيك بيساعدنا بالاقتراحات.",
  invalid: "تعذّر قراءة جزء من التقييمات المحفوظة.",
  failed: "ما قدرنا نحفظ التغيير. تأكّد إن الطلب لسه مؤهّل وجرّب مرة ثانية.",
  session: "المتصفح ما قدر يحفظ التغيير. رح يضل موجود بهالجلسة.",
  unavailable: "التقييم مش متاح لهاي الكوكيز بهالطلب.",
  invalidated: "هالطلب حالياً غير مؤهّل. تقييمك بيضل بالسجلّ طول ما الطلب موجود.",
  account: "كمّل ملفّك التجريبي عشان تشوف تجاربك مع الكوكيز.",
  start: "روح للإعداد",
  purchase: "شوف الطلب",
  back: "ارجع للطلب",
  home: "ارجع للرئيسية",
  completed: {
    positive: "يسعدنا إنها كانت على ذوقك!",
    neutral: "رأيك بيفرق معنا.",
    negative: "شكرًا على صراحتك.",
  },
  completionBody: {
    positive:
      "شكرًا إنك حكيتلنا عن تجربتك. إذا التخصيص شغّال، رأيك بيساعدنا نقترح عليك تجارب بتشبهك.",
    neutral: "كل تجربة بتساعدنا نفهم ذوقك بشكل أحسن.",
    negative:
      "كل حدا إله ذوقه. إذا التخصيص شغّال، رح ناخد رأيك بعين الاعتبار بالاقتراحات الجاية.",
  },
  empty: "لسه ما بلّشت حكايتك المسجّلة مع الكوكيز.",
  emptyBody: "أول تجربة مؤهّلة ومسجّلة رح تفتح فصل جديد هون.",
  discover: "اكتشف الاقتراحات",
  tried: "كوكيز جرّبتها",
  pending: "تجارب بتقدر تقيّمها",
  history: "تقييماتك",
  noFeedback: "تقييماتك بتظهر هون بس تقيّم تجربة.",
  distinct: "أنواع جرّبتها",
  purchases: "طلبات فيها كوكيز",
  rated: "أنواع قيّمتها",
  submissions: "تقييمات مؤهّلة",
  most: "الأكثر طلبًا",
  highest: "الأعلى تقييمًا",
  favorite: "المفضلة اللي اخترتها",
  choose: "أي كوكيز صارت المفضلة عندك؟",
  chooseHelp: "اختار من الكوكيز بسجل طلباتك. بتقدر تغيّر اختيارك بأي وقت.",
  chooseNone: "بدون مفضلة",
  noValue: "—",
  favoriteSave: "احفظ المفضلة",
  favoriteSaved: "تم تحديث اختيارك.",
  favoriteClear: "شيل المفضلة",
  dates: "أول وآخر طلب مسجّل",
  latest: "آخر تقييم",
  average: "متوسط التقييم",
  sample: (count) => count + " تقييم",
  evidence: {
    none: "بدون تقييم",
    emerging: "من تقييم واحد",
    developing: "من تقييمين",
    established: "من عدة تقييمات",
  },
  conflict: "اخترت هاي الكوكيز كمفضلة، وآخر تقييم إلها كان منخفض.",
  journeyReview: "حكيتلنا عن أول تجربة كوكيز قيّمتها.",
  journeyFavorite: "اخترت الكوكيز المفضلة عندك.",
  updated: "تاريخ التقييم",
  illustration: "صورة توضيحية للكوكيز",
};

export function useFeedbackCopy() {
  const { language } = useLanguage();
  const copy = language === "ar" ? ar : en;
  const number = (value: number) =>
    new Intl.NumberFormat(language, { maximumFractionDigits: 2 }).format(value);
  const date = (at: string) =>
    new Intl.DateTimeFormat(language, {
      timeZone: businessZone,
      dateStyle: "medium",
    }).format(new Date(at));
  const starText = (value: Rating) => copy.stars(number(value));
  return { copy, language, date, number, starText };
}
