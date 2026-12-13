import { useState } from "react";
import {
  advanceProximity,
  type ProximityState,
} from "../../../../packages/shared-domain/src/location/proximity";
import { useLanguage } from "../../i18n/context";

const syntheticBranch = { id: "synthetic", latitude: 0, longitude: 0 };
const start = Date.parse("2026-01-15T10:00:00Z");

export function LocationSimulator() {
  const { language } = useLanguage();
  const t = (ar: string, en: string) => (language === "ar" ? ar : en);
  const [location, setLocation] = useState<ProximityState>({});
  const [elapsed, setElapsed] = useState(0);
  const [distance, setDistance] = useState<number>();
  const [reminders, setReminders] = useState(false);
  const [promotion, setPromotion] = useState(false);
  const [personalization, setPersonalization] = useState(false);
  const [avoid, setAvoid] = useState(false);
  const [quiet, setQuiet] = useState(false);
  const [last, setLast] = useState<number>();
  const [result, setResult] = useState("–");

  const tick = (longitude: number, accuracy: number, advance = 5_000) => {
    const next = elapsed + advance;
    setElapsed(next);
    const read = advanceProximity(
      location,
      {
        latitude: 0,
        longitude,
        accuracy,
        timestamp: start + next,
      },
      [syntheticBranch],
      start + next,
    );
    setLocation(read.state);
    setDistance(read.nearest?.meters);
    if (!read.entered) return;
    if (!reminders) setResult(t("الموافقة مطلوبة", "Consent required"));
    else if (quiet) setResult(t("ساعات الهدوء", "Quiet hours"));
    else if (last !== undefined && next - last < 86_400_000)
      setResult(t("فترة الانتظار", "Cooldown"));
    else {
      setLast(next);
      setResult(
        promotion && personalization && !avoid
          ? t("تذكير باقتراح الكوكي", "Cookie suggestion reminder")
          : t("تذكير بالفرع", "Neutral branch reminder"),
      );
    }
  };

  return (
    <section
      className="frame"
      style={{ paddingBlock: "2rem", display: "grid", gap: "1rem" }}
    >
      <h1>{t("محاكي موقع التطوير", "Development location simulator")}</h1>
      <p>
        {t(
          "قراءات وفروع افتراضية تعمل داخل هذه الصفحة.",
          "Synthetic fixes and a fictional branch run inside this page.",
        )}
      </p>
      <label>
        <input
          type="checkbox"
          checked={reminders}
          onChange={(event) => setReminders(event.target.checked)}
        />{" "}
        {t("موافقة التذكير", "Reminder consent")}
      </label>
      <label>
        <input
          type="checkbox"
          checked={promotion}
          onChange={(event) => setPromotion(event.target.checked)}
        />{" "}
        {t("موافقة الترويج", "Promotional consent")}
      </label>
      <label>
        <input
          type="checkbox"
          checked={personalization}
          onChange={(event) => setPersonalization(event.target.checked)}
        />{" "}
        {t("موافقة التخصيص", "Personalization consent")}
      </label>
      <label>
        <input
          type="checkbox"
          checked={avoid}
          onChange={(event) => setAvoid(event.target.checked)}
        />{" "}
        {t(
          "تجنّب الكوكي بسبب تقييم سلبي",
          "Avoid cookie after negative feedback",
        )}
      </label>
      <label>
        <input
          type="checkbox"
          checked={quiet}
          onChange={(event) => setQuiet(event.target.checked)}
        />{" "}
        {t("ضمن ساعات الهدوء", "During quiet hours")}
      </label>
      <div style={{ display: "flex", gap: "1rem", flexWrap: "wrap" }}>
        <button onClick={() => tick(0.0008, 12)}>
          {t("قراءة قريبة", "Near fix")} +5s
        </button>
        <button onClick={() => tick(0.0046, 20)}>
          {t("قراءة على الحد", "Boundary fix")} +5s
        </button>
        <button onClick={() => tick(0.008, 10)}>
          {t("قراءة بعيدة", "Far fix")} +5s
        </button>
        <button onClick={() => tick(0.0008, 180)}>
          {t("قراءة غير دقيقة", "Imprecise fix")} +5s
        </button>
        <button onClick={() => tick(0.008, 10, 86_400_000)}>
          {t("تقدّم ٢٤ ساعة", "Advance 24 hours")}
        </button>
        <button
          onClick={() => {
            setLocation({});
            setElapsed(0);
            setDistance(undefined);
            setLast(undefined);
            setResult("–");
          }}
        >
          {t("إعادة ضبط المحاكاة", "Reset simulation")}
        </button>
      </div>
      <p>
        {t("الوقت", "Clock")} +{elapsed / 1000}s · {t("المسافة", "Distance")}{" "}
        {distance === undefined ? "–" : Math.round(distance) + " m"}
      </p>
      <p>
        {t("الحالة", "Proximity")} ·{" "}
        {location.inside
          ? t("داخل النطاق", "Inside")
          : location.candidate
            ? t("انتظار الثبات", "Dwelling")
            : t("خارج النطاق", "Outside")}
      </p>
      <p role="status">
        {t("قرار التذكير", "Reminder decision")} · {result}
      </p>
    </section>
  );
}
