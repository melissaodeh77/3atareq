import { useState } from "react";
import { ArrowUpRight, Search, X, Check } from "lucide-react";
import { Link, useParams, useSearchParams } from "react-router";
import { PageMetadata } from "../../app/PageMetadata";
import { BrandLink } from "../../components/Brand";
import { LanguageSwitch } from "../../components/PublicChrome";
import { useLanguage } from "../../i18n/context";
import { notes, photos } from "./menuCopy";
import { productNames, type ProductId } from "../purchases/catalog";
import { useLaptop } from "./useLaptopHome";
import "./menu.css";

const groups = {
  all: ["الكل", "All"],
  hot: ["ساخنة", "Hot drinks"],
  cold: ["باردة", "Cold drinks"],
  sweet: ["حلويات", "Sweets"],
} as const;
const sizes = {
  small: ["صغير", "Small"],
  medium: ["وسط", "Medium"],
  large: ["كبير", "Large"],
  piece: ["قطعة", "Piece"],
  pack: ["عبوة", "Pack"],
} as const;
type Prices = Partial<Record<keyof typeof sizes, number>>;
type Item = {
  id: string;
  image: ProductId;
  group: Exclude<keyof typeof groups, "all">;
  prices: Prices;
  name: [string, string];
  description: [string, string];
};
function classic(id: ProductId, group: Item["group"], prices: Prices): Item {
  return {
    id,
    image: id,
    group,
    prices,
    name: [productNames[id].ar, productNames[id].en],
    description: notes[id] ?? ["", ""],
  };
}
// Academy branch display prices, in shekels. Never used for checkout.
// https://yumv2.yummy-app.com/3a-taree2-academy/?language=ar
const items: Item[] = [
  classic("cappuccino", "hot", { small: 6, medium: 8, large: 10 }),
  classic("iced-latte", "cold", { medium: 10, large: 12 }),
  {
    id: "cookies",
    group: "sweet",
    image: "chocolate-chunk",
    name: ["كوكيز", "Cookies"],
    description: [
      "قطعة كوكيز جنب قهوتك، أو خذها معك عَ الطريق.",
      "A single cookie with your coffee or to take on the road.",
    ],
    prices: { piece: 6 },
  },
  classic("mocha", "hot", { medium: 9, large: 11 }),
  classic("latte", "hot", { small: 6, medium: 8, large: 10 }),
  classic("espresso", "hot", { medium: 5, large: 8 }),
  classic("americano", "hot", { small: 6, large: 9 }),
  {
    id: "iced-spanish",
    image: "iced-latte",
    group: "cold",
    name: ["آيس سبانش لاتيه", "Iced Spanish latte"],
    description: [
      "لاتيه بارد بطعم حليب حلو وقوام كريمي.",
      "A creamy iced latte with a sweeter milk finish.",
    ],
    prices: { medium: 12, large: 15 },
  },
  {
    id: "mini-cookies",
    image: "oat-cookie",
    group: "sweet",
    name: ["ميني كوكيز", "Mini cookies"],
    description: [
      "لقمات صغيرة للمشاركة مع أصحابك.",
      "Little bites to share with friends.",
    ],
    prices: { pack: 10 },
  },
  {
    id: "hot-chocolate",
    image: "mocha",
    group: "hot",
    name: ["هوت شوكلت", "Hot chocolate"],
    description: [
      "مشروب شوكولاتة دافئ بطعم غني.",
      "A rich chocolate drink served warm.",
    ],
    prices: { small: 7, medium: 8, large: 10 },
  },
  {
    id: "iced-vanilla",
    image: "iced-latte",
    group: "cold",
    name: ["آيس فانيلا", "Iced vanilla"],
    description: ["مشروب بارد بنكهة الفانيلا.", "A chilled vanilla drink."],
    prices: { small: 7, medium: 9, large: 11 },
  },
  {
    id: "spanish",
    image: "latte",
    group: "hot",
    name: ["سبانش لاتيه", "Spanish latte"],
    description: [
      "قهوة دافئة بلمسة حليب محلى.",
      "Warm coffee with a touch of sweetened milk.",
    ],
    prices: { medium: 9, large: 11 },
  },
  ...(["chocolate-chunk", "double-chocolate", "oat-cookie"] as const).map(
    (id) => classic(id, "sweet", {}),
  ),
];
const normalize = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\p{M}\sـ-]/gu, "");
function useMenuText() {
  const { language } = useLanguage();
  return (ar: string, en: string) => (language === "ar" ? ar : en);
}
function Product({ item, back }: { item: Item; back: string }) {
  const say = useMenuText();
  const variants = Object.entries(item.prices) as [
    keyof typeof sizes,
    number,
  ][];
  const [size, choose] = useState(variants[0]?.[0]);
  const partner = items.find(
    (row) => row.id === (item.group === "sweet" ? "cappuccino" : "cookies"),
  );
  return (
    <article className="roast-detail frame">
      <img src={photos + item.image + ".webp"} alt="" />
      <div>
        <Link to={back}>‹ {say("رجوع للمنيو", "Back to menu")}</Link>
        <p className="roast-kicker">
          {say(groups[item.group][0], groups[item.group][1])}
        </p>
        <h1>{say(...item.name)}</h1>
        <p>{say(...item.description)}</p>
        {size ? (
          <fieldset>
            <legend>{say("الحجم والسعر", "Size and price")}</legend>
            <div>
              {variants.map(([key]) => (
                <button
                  key={key}
                  aria-pressed={size === key}
                  onClick={() => choose(key)}
                >
                  {size === key && <Check size={16} />}
                  {say(sizes[key][0], sizes[key][1])}
                </button>
              ))}
            </div>
            <strong aria-live="polite" dir="ltr">
              ₪{item.prices[size]}
            </strong>
          </fieldset>
        ) : (
          <p>
            {say(
              "من اقتراحات التذوّق. اسأل الفرع عن التوفّر والسعر.",
              "A tasting suggestion. Ask the branch for availability and price.",
            )}
          </p>
        )}
        {partner && (
          <Link
            className="roast-match"
            to={"/menu/" + partner.id + back.slice(5)}
          >
            <img src={photos + partner.image + ".webp"} alt="" />
            <span>
              {say("جرّب معها", "Pair with")}
              <b>{say(...partner.name)}</b>
            </span>
            <ArrowUpRight />
          </Link>
        )}
      </div>
    </article>
  );
}
export function Menu() {
  const { id } = useParams();
  const [params, setParams] = useSearchParams();
  const say = useMenuText();
  const wide = useLaptop();
  const item = items.find((row) => row.id === id);
  const query = params.get("q") ?? "";
  const group =
    (Object.keys(groups) as (keyof typeof groups)[]).find(
      (k) => k === params.get("category"),
    ) ?? "all";
  function change(key: string, value: string) {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value);
    else next.delete(key);
    setParams(next, { replace: true, preventScrollReset: true });
  }
  const filtered = items.filter(
    (row) =>
      (group === "all" || row.group === group) &&
      row.name.some((name) => normalize(name).includes(normalize(query))),
  );
  const suffix = params.size ? "?" + params.toString() : "";
  const title = say("منيو عَ الطريق", "Atareeq menu");
  if (!wide)
    return (
      <Link className="button" to="/#experience">
        {title}
      </Link>
    );
  return (
    <div className="roast">
      <PageMetadata title={item ? say(...item.name) : title} />
      <header>
        <div className="frame">
          <BrandLink />
          <Link to="/">{say("الرئيسية", "Home")}</Link>
          <Link to="/#pairing">{say("الثنائيات", "Pairings")}</Link>
          <LanguageSwitch />
        </div>
      </header>
      <main id="main-content" tabIndex={-1}>
        {id ? (
          item ? (
            <Product key={id} item={item} back={"/menu" + suffix} />
          ) : (
            <div className="frame roast-empty">
              <h1>{say("الصنف مش موجود", "Item not found")}</h1>
              <Link to="/menu">{title}</Link>
            </div>
          )
        ) : (
          <>
            <section className="roast-intro">
              <div className="frame">
                <p>
                  {say("نابلس • فرع الأكاديمية", "Nablus • Academy branch")}
                </p>
                <h1>{title}</h1>
              </div>
            </section>
            <section className="frame">
              <div className="roast-tools">
                {(Object.keys(groups) as (keyof typeof groups)[]).map((k) => (
                  <button
                    key={k}
                    aria-pressed={group === k}
                    onClick={() => change("category", k)}
                  >
                    {say(groups[k][0], groups[k][1])}
                  </button>
                ))}
                <div>
                  <Search size={19} />
                  <input
                    aria-label={say("البحث بالمنيو", "Search menu")}
                    placeholder={say(
                      "دوّر على مشروب أو كوكيز",
                      "Find a drink or cookie",
                    )}
                    value={query}
                    onChange={(e) => change("q", e.target.value)}
                  />
                  {query && (
                    <button
                      aria-label={say("مسح", "Clear")}
                      onClick={() => change("q", "")}
                    >
                      <X size={18} />
                    </button>
                  )}
                </div>
              </div>
              <p className="roast-count" role="status">
                {say("عدد النتائج", "Results")} · {filtered.length}
              </p>
              <div className="roast-grid">
                {filtered.map((row) => {
                  const prices = Object.values(row.prices);
                  return (
                    <Link to={"/menu/" + row.id + suffix} key={row.id}>
                      <div>
                        <img
                          src={photos + row.image + ".webp"}
                          loading="lazy"
                          alt=""
                        />
                        <ArrowUpRight />
                      </div>
                      <h2>{say(...row.name)}</h2>
                      <span>
                        {prices.length ? (
                          <>
                            {prices.length > 1
                              ? say("ابتداءً من ", "From ")
                              : ""}
                            <bdi dir="ltr">₪{Math.min(...prices)}</bdi>
                          </>
                        ) : (
                          say("اقتراح تذوّق", "Tasting suggestion")
                        )}
                      </span>
                    </Link>
                  );
                })}
              </div>
              {!filtered.length && (
                <div className="roast-empty">
                  <h2>{say("ما لقينا صنف بهالاسم", "No matches found")}</h2>
                  <button onClick={() => setParams({})}>
                    {say("عرض الكل", "Show all")}
                  </button>
                </div>
              )}
            </section>
          </>
        )}
        <p className="frame roast-source">
          {say(
            "الصور توضيحية. الأسعار المعروضة من منيو الأكاديمية وقد تختلف بالفرع.",
            "Illustrative photos. Academy menu prices may vary in store.",
          )}{" "}
          <a
            href="https://yumv2.yummy-app.com/3a-taree2-academy/?language=ar"
            target="_blank"
            rel="noreferrer"
          >
            {say("منيو يمّي", "Yummy menu")}
          </a>
        </p>
      </main>
    </div>
  );
}
