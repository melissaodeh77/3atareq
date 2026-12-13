import type { Resolution } from "./tokens";

const ar = {
  active: "الرمز صالح",
  format: "هذا ليس رمز شراء. أدخل رمز الشراء الظاهر في حساب العميل.",
  unknown:
    "الرمز غير موجود بهالمتصفح. تأكّد من الرمز وافتح الصفحتين على نفس المتصفح والعنوان.",
  expired: "انتهت صلاحية الرمز.",
  consumed: "هذا الرمز استُخدم من قبل.",
  revoked: "تم استبدال الرمز.",
  customer: "ملف العميل لم يعد متاحًا.",
  unavailable: "تخزين المتصفح غير متاح.",
};
const en: typeof ar = {
  active: "Code ready",
  format:
    "This is not a purchase code. Enter the code from the customer’s account.",
  unknown:
    "Code not found in this browser. Check the code and open both pages in the same browser and origin.",
  expired: "This code expired.",
  consumed: "This code has already been used.",
  revoked: "This code was replaced.",
  customer: "The customer profile is no longer available.",
  unavailable: "Browser storage is unavailable.",
};
export const tokenCopy: Record<
  "en" | "ar",
  Record<Resolution["status"], string>
> = { ar, en };
