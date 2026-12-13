import type { Language } from "../../i18n/dictionaries";
import { businessZone } from "../purchases/businessTime";
import type { Certificate } from "./certificate";

export const certificateWidth = 1080;
export const certificateHeight = 1350;
export const certificateCopy = {
  ar: {
    title: "شهادة عَ الطريق معك",
    for: "تقديرًا لـ",
    fallback: "رفيق عَ الطريق",
    chapter: "١٥ مشوار جمعونا معك.",
    thanks: "شكرًا لأنك خليتنا جزء من مشاويرك وحكاياتك.",
    end: "كل قهوة إلها ذكرى، وكل مشوار معك إله معنى.",
    demo: "شهادة تقدير تجريبية",
    preview: "معاينة الشهادة",
    milestone: "تاريخ المحطة",
    issued: "شهادتك جاهزة",
    revoked: "الشهادة موقوفة",
    suspend:
      "صار عندك أقل من ١٥ طلب مؤهّل. رح ترجع الشهادة إذا اكتملت الزيارات من جديد.",
    locked: "بتتوفر شهادتك عند ١٥ طلب مؤهّل.",
    png: "احفظ صورة",
    pdf: "احفظ PDF",
    share: "شارك الشهادة",
    caption: "١٥ مشوار مع عَ الطريق، وصارت قهوتي جزء من الحكاية ☕",
    copy: "انسخ عبارة المشاركة",
    copied: "تم نسخ العبارة.",
    failed: "تعذّر تجهيز الملف أو تنفيذ الإجراء. جرّب مرة ثانية.",
    shareFallback: "فيك تحفظ الصورة وتشاركها بالطريقة اللي بتناسبك.",
    artwork: "صورة الشهادة",
    busy: "عم نجهّز الملف...",
    journey: "تم إصدار شهادة عَ الطريق معك.",
    congratulations: "صار إلك ١٥ مشوار معنا.",
    recognize: "شهادتك بتحتفل بالمشاوير اللي جمعتنا.",
  },
  en: {
    title: "A Tareeq With You",
    for: "Presented in appreciation to",
    fallback: "A friend of A Tareeq",
    chapter: "Fifteen stops brought us together.",
    thanks: "Thanks for making us part of your daily stories.",
    end: "Every coffee holds a memory. Every stop has a story.",
    demo: "Demonstration certificate of appreciation",
    preview: "Certificate preview",
    milestone: "Milestone date",
    issued: "Your certificate is ready",
    revoked: "Certificate suspended",
    suspend:
      "Your eligible purchases fell below 15. The certificate returns when you reach the milestone again.",
    locked: "Your certificate will be available after 15 eligible purchases.",
    png: "Save image",
    pdf: "Save PDF",
    share: "Share certificate",
    caption:
      "Fifteen stops with A Tareeq, and my coffee is part of the story ☕",
    copy: "Copy share caption",
    copied: "Caption copied.",
    failed: "The file or action could not be completed. Please try again.",
    shareFallback: "You can download the image to share it your way.",
    artwork: "Certificate artwork",
    busy: "Preparing your file…",
    journey: "A Tareeq With You certificate issued.",
    congratulations: "Fifteen stops together.",
    recognize:
      "Your certificate celebrates the visits that brought us together.",
  },
};

export function certificateDate(at: string, language: Language) {
  return new Intl.DateTimeFormat(language, {
    dateStyle: "long",
    timeZone: businessZone,
  }).format(new Date(at));
}

function loadLogo() {
  const logo = new Image();
  logo.src = "/brand/wordmark.webp";
  return logo.decode().then(() => logo);
}

export async function paintCertificate(
  canvas: HTMLCanvasElement,
  language: Language,
  record?: Certificate,
) {
  const ar = language === "ar";
  const family = ar ? '"IBM Plex Sans Arabic"' : '"Inter Variable"';
  const copy = certificateCopy[language];
  const [logo] = await Promise.all([
    loadLogo(),
    document.fonts.load(`700 66px ${family}`, copy.title),
    document.fonts.load(`400 27px ${family}`, copy.thanks),
  ]);
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas unavailable");
  canvas.width = certificateWidth;
  canvas.height = certificateHeight;
  ctx.fillStyle = "#164b4e";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.strokeStyle = "#c5bf91";
  ctx.lineWidth = 2;
  ctx.strokeRect(32, 32, 1016, 1286);
  ctx.strokeStyle = "#969b74";
  ctx.lineWidth = 1;
  ctx.strokeRect(50, 50, 980, 1250);

  for (const x of [74, 1006]) {
    for (const y of [74, 1276]) {
      ctx.beginPath();
      ctx.moveTo(x, y - 13);
      ctx.lineTo(x + 9, y);
      ctx.lineTo(x, y + 13);
      ctx.lineTo(x - 9, y);
      ctx.closePath();
      ctx.stroke();
    }
  }
  ctx.fillStyle = "#123b3d";
  ctx.fillRect(96, 875, 888, 177);
  ctx.drawImage(logo, 434, 112, 212, 144);
  const line = (
    text: string,
    y: number,
    size: number,
    weight = 400,
    color = "#f7f6f0",
    dir = language,
  ) => {
    ctx.fillStyle = color;
    ctx.direction = dir === "ar" ? "rtl" : "ltr";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = `${weight} ${size}px ${dir === language ? family : '"Inter Variable"'}`;
    const width = ctx.measureText(text).width;
    if (width > 860)
      ctx.font = `${weight} ${Math.floor((size * 860) / width)}px ${dir === language ? family : '"Inter Variable"'}`;
    ctx.fillText(text, 540, y);
  };
  line(copy.demo, 306, 27, 400, "#ded7ad");
  line(copy.title, 410, 64, 700);
  ctx.fillStyle = "#c5bf91";
  ctx.fillRect(460, 476, 160, 2);
  line(copy.for, 552, 33);
  line(
    record?.customerDisplayNameSnapshot ??
      (record ? copy.fallback : copy.preview),
    663,
    72,
    700,
    "#e8dfab",
  );
  line(copy.chapter, 770, 40, 700);
  line(copy.thanks, 925, 29);
  line(copy.end, 991, 27, 400, "#ded7ad");
  if (record) {
    line(
      copy.milestone +
        " · " +
        certificateDate(record.milestoneReachedAt, language),
      1117,
      28,
      400,
      "#ded7ad",
    );
    line(record.certificateId, 1171, 20, 400, "#ded7ad", "en");
  }
  line(
    "You’re officially part of the journey.",
    1243,
    26,
    700,
    "#f7f6f0",
    "en",
  );
}

export function certificateImage(canvas: HTMLCanvasElement) {
  return new Promise<Blob>((resolve, reject) =>
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error("PNG unavailable"));
    }, "image/png"),
  );
}

export function downloadFile(file: Blob, filename: string) {
  const href = URL.createObjectURL(file);
  const link = document.createElement("a");
  link.href = href;
  link.download = filename;
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(href), 30_000);
}
