import { useEffect, useRef, useState, type ReactNode } from "react";
import { Link } from "react-router";
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  Award,
  Coffee,
  Cookie,
  MapPin,
  QrCode,
  Receipt,
  Sparkles,
  X,
  UserRound,
} from "lucide-react";
import { BrandLink, BrandMark } from "../../components/Brand";
import { LanguageSwitch } from "../../components/PublicChrome";
import { PageMetadata } from "../../app/PageMetadata";
import { useLanguage } from "../../i18n/context";
import {
  catalog,
  catalogDrinks,
  productNames,
  type ProductId,
} from "../purchases/catalog";
import { policy } from "../../../../packages/shared-domain/src/recommendations/engine";
import "./coffee-house.css";

const photos = "/images/coffee-house/";
const notes: Partial<Record<ProductId, [string, string]>> = {
  cappuccino: [
    "إسبريسو وحليب دافئ بطبقة رغوة كثيفة.",
    "Espresso with steamed milk and a thick cap of foam.",
  ],
  latte: ["حليب ناعم مع جرعة إسبريسو.", "Silky steamed milk with espresso."],
  americano: [
    "إسبريسو وميّ سخنة لنكهة قهوة صافية.",
    "Espresso and hot water for a clean finish.",
  ],
  espresso: ["جرعة قهوة قصيرة ومركّزة.", "A short, concentrated coffee."],
  mocha: [
    "قهوة بالحليب ولمسة شوكولاتة.",
    "Espresso, milk and a touch of chocolate.",
  ],
  "iced-latte": [
    "حليب بارد وإسبريسو على الثلج.",
    "Chilled milk and espresso over ice.",
  ],
  "chocolate-chunk": [
    "كوكيز طرية بقطع الشوكولاتة.",
    "Soft cookies dotted with chocolate chunks.",
  ],
  "double-chocolate": [
    "عجينة كاكاو وقطع شوكولاتة غنية.",
    "Cocoa dough filled with rich chocolate pieces.",
  ],
  "oat-cookie": [
    "كوكيز بطعم الشوفان المحمّص.",
    "A cookie with a toasted oat finish.",
  ],
};
const categories: ProductId[][] = [
  ["cappuccino", "iced-latte", "chocolate-chunk", "mocha"],
  ["cappuccino", "latte", "americano", "espresso", "mocha"],
  ["iced-latte"],
  ["chocolate-chunk", "double-chocolate", "oat-cookie"],
];
const stepIcons = [QrCode, UserRound, Coffee, Receipt, Cookie, Award];
type Props = {
  connected?: boolean;
  account?: string;
  customer?: boolean;
  progress?: { value: number; target: number };
  notice?: ReactNode;
  logout?: ReactNode;
  suggestion?: { drink: string | null; cookie: string } | null;
};
function useCopy() {
  const { language, t } = useLanguage();
  const ar = language === "ar";
  const say = (arabic: string, english: string) => (ar ? arabic : english);
  return { language, t, ar, say };
}
function MenuPreview() {
  const { say, language } = useCopy();
  const [filter, setFilter] = useState(0);
  const [item, setItem] = useState<ProductId>("cappuccino");
  const dialog = useRef<HTMLDialogElement>(null);
  const name = (id: ProductId) => productNames[id][language];
  const note = (id: ProductId) => notes[id]?.[language === "ar" ? 0 : 1];
  return (
    <section className="frame house-block" id="experience" tabIndex={-1}>
      <div className="house-line">
        <h2>{say("شو عبالك اليوم؟", "What are you craving?")}</h2>
        <div className="house-filters">
          {[
            say("مختاراتنا", "Our picks"),
            say("قهوة ساخنة", "Hot coffee"),
            say("قهوة باردة", "Iced coffee"),
            say("كوكيز", "Cookies"),
          ].map((label, i) => (
            <button
              key={label}
              aria-pressed={filter === i}
              onClick={() => setFilter(i)}
            >
              {label}
            </button>
          ))}
        </div>
      </div>
      <div className="house-products" key={filter}>
        {categories[filter]?.map((id) => (
          <button
            key={id}
            onClick={() => {
              setItem(id);
              dialog.current?.showModal();
            }}
          >
            <img
              src={photos + id + ".webp"}
              width="360"
              height="360"
              alt=""
              loading="lazy"
            />
            <span>
              {name(id)} <span aria-hidden="true">＋</span>
            </span>
          </button>
        ))}
      </div>
      <small>
        {say("صور الأصناف توضيحية.", "Product images are illustrative.")}
      </small>
      <dialog ref={dialog} aria-labelledby="drink-title">
        <article>
          <img src={photos + item + ".webp"} alt="" width="360" height="360" />
          <div>
            <h3 id="drink-title">{name(item)}</h3>
            <p>{note(item)}</p>
            <Link to="/#pairing" onClick={() => dialog.current?.close()}>
              {say("اكتشف الثنائيات", "Explore pairings")} ↓
            </Link>
          </div>
          <button
            aria-label={say("إغلاق", "Close")}
            onClick={() => dialog.current?.close()}
          >
            <X />
          </button>
        </article>
      </dialog>
    </section>
  );
}
function Pairing({
  suggestion,
  destination,
}: {
  suggestion: Props["suggestion"];
  destination: string;
}) {
  const { say, language } = useCopy();
  const [choice, setChoice] = useState("");
  const personal = catalogDrinks.find((id) => id === suggestion?.drink);
  const drink = choice || personal || "cappuccino";
  const suggested = catalog.find(
    (row) => row.category === "cookie" && row.id === suggestion?.cookie,
  );
  const custom = !!suggested && !choice;
  const cookie = custom
    ? suggested
    : catalog.find((row) => row.id === policy.pairings[drink]?.[0]);
  return (
    <section className="house-pair" id="pairing" tabIndex={-1}>
      <div className="frame house-block house-split">
        <div>
          <h2>{say("قهوتك وشو معها؟", "A cookie for your coffee")}</h2>
          <label>
            {say(
              "اختار قهوتك وجرّب معها اقتراحنا.",
              "Choose a drink to find a pairing.",
            )}
            <select value={drink} onChange={(e) => setChoice(e.target.value)}>
              {catalogDrinks.map((id) => (
                <option key={id} value={id}>
                  {productNames[id][language]}
                </option>
              ))}
            </select>
          </label>
          <p aria-live="polite">
            {custom
              ? say("الكوكيز المقترحة إلك", "Your suggested cookie")
              : say("جرّب معها", "Try it with")}{" "}
            · <strong>{cookie?.name[language]}</strong>
          </p>
          <Link className="house-cta" to={destination}>
            {say("اقتراحات على ذوقي", "My recommendations")}
          </Link>
        </div>
        <div className="house-duo" key={drink}>
          <img src={photos + drink + ".webp"} alt="" />
          <span aria-hidden="true">+</span>
          <img src={photos + cookie?.id + ".webp"} alt="" />
        </div>
      </div>
    </section>
  );
}
export function CoffeeHouse({
  connected = false,
  account,
  customer = !!account,
  progress,
  notice,
  logout,
  suggestion,
}: Props) {
  const { t, say, ar } = useCopy();
  const start = account ?? (connected ? "/register" : "/onboarding");
  const [scrolled, setScrolled] = useState(false);
  const [slide, setSlide] = useState(0);
  const shots = [
    ["/images/coffee-cookies-1200.webp", t.landing.heroAlt],
    ["/images/cappuccino-pairing-960.webp", t.landing.pairingAlt],
    [
      photos + "banner.webp",
      say("مشروبات عَ الطريق الباردة", "Atareeq iced drinks"),
    ],
  ] as const;
  const nav = [
    ["experience", say("المنيو", "Menu")],
    ["pairing", say("ثنائيات", "Pairings")],
    ["journey", t.journey],
    ["certificate", t.certificate],
    ["branches", say("الفروع", "Branches")],
  ];
  const Arrow = ar ? ArrowLeft : ArrowRight;
  useEffect(() => {
    const scroll = () => setScrolled(window.scrollY > 24);
    scroll();
    window.addEventListener("scroll", scroll);
    return () => window.removeEventListener("scroll", scroll);
  }, []);
  return (
    <div className="house">
      <PageMetadata />
      <a href="#main-content" className="skip-link">
        {t.skip}
      </a>
      <header className={scrolled ? "house-top solid" : "house-top"}>
        <div className="frame house-line">
          <BrandLink />
          <nav aria-label={t.mainNav}>
            {nav.map(([id, title]) => (
              <Link key={id} to={"/#" + id}>
                {title}
              </Link>
            ))}
          </nav>
          <div className="house-tools">
            <LanguageSwitch />
            {logout}
            <Link to={account ?? (connected ? "/login" : start)}>
              <UserRound size={18} />
              {account
                ? say("حسابي", "My account")
                : connected
                  ? say("تسجيل الدخول", "Sign in")
                  : t.start}
            </Link>
          </div>
        </div>
      </header>
      <main id="main-content" tabIndex={-1}>
        <div className="house-alert">{notice}</div>
        <section className="house-hero">
          <div className="house-scene">
            <img
              key={slide}
              src={shots[slide]?.[0]}
              alt={shots[slide]?.[1]}
              fetchPriority="high"
            />
            {slide === 0 && (
              <div className="house-steam" aria-hidden="true">
                <i />
                <i />
                <i />
              </div>
            )}
          </div>
          <div className="frame house-content">
            <div className="hero-copy">
              <div className="house-origin">
                <MapPin size={17} />
                {say("نابلس، فلسطين", "Nablus, Palestine")}
              </div>
              <h1>
                {t.landing.headline[0]}
                <br />
                <span>
                  {t.landing.headline[1]}
                  <svg viewBox="0 0 320 22" aria-hidden="true">
                    <path
                      d="M4 18 Q145 -3 315 10 Q215 8 152 17"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="4"
                      strokeLinecap="round"
                    />
                  </svg>
                </span>
              </h1>
              <p>
                {say(
                  "من أول رشفة لآخر مشوار، عَ الطريق معك. سجّل زياراتك واكتشف شو بيلبق لقهوتك.",
                  "From the first sip to the last stop. Track your visits and find a new favorite with your coffee.",
                )}
              </p>
              <div className="house-actions">
                <Link className="house-cta" to={start}>
                  {account ? say("ارجع لحسابك", "My account") : t.start}
                  <Arrow size={20} />
                </Link>
                <Link to="/#experience">
                  {say("استكشف المنيو", "Explore menu")}
                  <ArrowDown size={18} />
                </Link>
              </div>
            </div>
            <div className="house-slides" dir="ltr">
              <button
                aria-label={say("الصورة السابقة", "Previous photo")}
                onClick={() =>
                  setSlide((slide + shots.length - 1) % shots.length)
                }
              >
                <ArrowLeft size={19} />
              </button>
              <span aria-live="polite">0{slide + 1}</span>
              <div>
                <i
                  style={{ width: ((slide + 1) / shots.length) * 100 + "%" }}
                />
              </div>
              03
              <button
                aria-label={say("الصورة التالية", "Next photo")}
                onClick={() => setSlide((slide + 1) % shots.length)}
              >
                <ArrowRight size={19} />
              </button>
            </div>
          </div>
        </section>
        <MenuPreview />
        <Pairing
          suggestion={suggestion}
          destination={customer ? "/app/recommendations" : start}
        />
        <section
          className="frame house-block house-road"
          id="journey"
          tabIndex={-1}
        >
          <h2>{say("مشوارك معنا", "Your journey with us")}</h2>
          <ol>
            {[
              say("امسح رمز الكاسة", "Scan the cup"),
              say("أنشئ حسابك", "Join us"),
              say("اختار قهوتك", "Pick a drink"),
              say("وثّق مشترياتك", "Verify a purchase"),
              say("جرّب اقتراحنا", "Try a pairing"),
              say("استلم شهادتك", "Get your certificate"),
            ].map((label, i) => {
              const Icon = stepIcons[i] ?? Coffee;
              return (
                <li key={label}>
                  <span>
                    <Icon size={30} strokeWidth={1.6} />
                  </span>
                  {label}
                </li>
              );
            })}
          </ol>
        </section>
        <section id="certificate" tabIndex={-1} className="house-award">
          <div className="frame house-split house-block">
            <div>
              <Sparkles size={32} />
              <h2>{t.landing.certificateTitle}</h2>
              <p>{t.landing.certificateBody}</p>
              {customer && progress && (
                <label className="house-progress">
                  {say("مشتريات مؤهلة", "Eligible purchases")} ·{" "}
                  {progress.value} / {progress.target}
                  <progress value={progress.value} max={progress.target} />
                </label>
              )}
              <Link
                className="house-cta"
                to={
                  customer
                    ? connected
                      ? "/app/certificates"
                      : "/app/certificate"
                    : start
                }
              >
                {say("شوف تقدّمك", "See your progress")}
                <Arrow size={18} />
              </Link>
            </div>
            <figure>
              <div>
                <BrandMark decorative />
                <h3>{t.landing.certificateName}</h3>
                <p>{t.landing.certificateRecipient}</p>
                <span>{t.landing.certificateLine}</span>
                <Award size={42} />
              </div>
              <figcaption>{t.landing.certificatePreview}</figcaption>
            </figure>
          </div>
        </section>
        <section
          id="branches"
          className="frame house-block house-split house-branches"
          tabIndex={-1}
        >
          <img src={photos + "banner.webp"} loading="lazy" alt={shots[2][1]} />
          <div>
            <h2>{say("وين نلتقي؟", "Where to find us")}</h2>
            {["academy", "rafidia"].map((slug, i) => (
              <a
                key={slug}
                href={
                  "https://yummy-app.com/3a-taree2-" +
                  slug +
                  (ar ? "?language=ar" : "")
                }
                target="_blank"
                rel="noreferrer"
              >
                <MapPin />
                {i ? say("رفيديا", "Rafidia") : say("الأكاديمية", "Academy")}
                <small>{say("تفاصيل الفرع على يمّي", "View on Yummy")}</small>
                <Arrow />
              </a>
            ))}
            {connected && (
              <Link
                className="house-cta"
                to={customer ? "/app/settings/location" : (account ?? "/login")}
              >
                {customer
                  ? say("اعثر على أقرب فرع", "Find the nearest branch")
                  : account
                    ? say("حسابي", "My account")
                    : say(
                        "سجّل دخولك لمعرفة أقرب فرع",
                        "Sign in to find a branch",
                      )}
              </Link>
            )}
          </div>
        </section>
      </main>
      <footer>
        <div className="frame house-line">
          <BrandLink />
          <p>{t.footerNote}</p>
          <Link to="/#experience">{say("المنيو", "Menu")}</Link>
          <Link to="/welcome">{t.welcome}</Link>
          <Link to="/privacy">{t.privacy}</Link>
          <a href="tel:1700777000" dir="ltr">
            1700 777 000
          </a>
        </div>
      </footer>
    </div>
  );
}
