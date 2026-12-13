export const catalogDrinks = [
  "cappuccino",
  "latte",
  "americano",
  "espresso",
  "mocha",
  "iced-latte",
] as const;
export const profileCookies = ["chocolate-chunk", "double-chocolate"] as const;
export const favoriteCookieIds = [...profileCookies, "oat-cookie"] as const;
export const categories = ["drink", "cookie", "other"] as const;
export type Category = (typeof categories)[number];
export type LocalName = { ar: string; en: string };

export const productNames = {
  cappuccino: { ar: "كابتشينو", en: "Cappuccino" },
  latte: { ar: "لاتيه", en: "Latte" },
  americano: { ar: "أمريكانو", en: "Americano" },
  espresso: { ar: "إسبريسو", en: "Espresso" },
  mocha: { ar: "موكا", en: "Mocha" },
  "iced-latte": { ar: "آيس لاتيه", en: "Iced latte" },
  "chocolate-chunk": { ar: "قطع الشوكولاتة", en: "Chocolate chunk" },
  "double-chocolate": { ar: "شوكولاتة مضاعفة", en: "Double chocolate" },
  "oat-cookie": { ar: "كوكيز الشوفان", en: "Oat cookie" },
  "still-water": { ar: "ميّ", en: "Still water" },
} satisfies Record<string, LocalName>;
export type ProductId = keyof typeof productNames;
export type Product = {
  id: string;
  category: Category;
  name: LocalName;
  price: number;
  active: boolean;
  image?: string;
};
const drinkPrices: Record<(typeof catalogDrinks)[number], number> = {
  cappuccino: 1200,
  latte: 1300,
  americano: 1000,
  espresso: 800,
  mocha: 1500,
  "iced-latte": 1500,
};
export const catalog: readonly Product[] = [
  ...catalogDrinks.map((id): Product => ({
    id,
    category: "drink",
    name: productNames[id],
    price: drinkPrices[id],
    active: true,
    image: `/images/demo-drinks/${id}.jpg`,
  })),
  {
    id: "chocolate-chunk",
    category: "cookie",
    name: productNames["chocolate-chunk"],
    image: "/images/demo-cookies/chocolate-chunk.jpg",
    price: 700,
    active: true,
  },
  {
    id: "double-chocolate",
    category: "cookie",
    name: productNames["double-chocolate"],
    image: "/images/demo-cookies/double-chocolate.jpg",
    price: 800,
    active: true,
  },
  {
    id: "oat-cookie",
    category: "cookie",
    name: productNames["oat-cookie"],
    image: "/images/demo-cookies/oat-cookie.jpg",
    price: 700,
    active: true,
  },
  {
    id: "still-water",
    category: "other",
    name: productNames["still-water"],
    price: 400,
    active: true,
  },
];

export const branches = {
  academy: { name: { ar: "الأكاديمية", en: "Academy" }, active: true },
  rafidia: { name: { ar: "رفيديا", en: "Rafidia" }, active: true },
  "city-center": { name: { ar: "وسط البلد", en: "City Center" }, active: true },
} satisfies Record<string, { name: LocalName; active: boolean }>;
export type BranchId = string;
export function isBranch(value: unknown): value is keyof typeof branches {
  return typeof value === "string" && Object.hasOwn(branches, value);
}
export function branchLabel(
  id: string,
  language: keyof LocalName,
  snapshot?: LocalName,
) {
  return (
    snapshot?.[language] ?? (isBranch(id) ? branches[id].name[language] : id)
  );
}
export function choiceNames<T extends keyof typeof productNames>(
  ids: readonly T[],
  language: keyof LocalName,
) {
  return Object.fromEntries(
    ids.map((id) => [id, productNames[id][language]]),
  ) as Record<T, string>;
}
