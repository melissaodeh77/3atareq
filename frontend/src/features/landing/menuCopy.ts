import type { ProductId } from "../purchases/catalog";
export const photos = "/images/coffee-house/";
export const notes: Partial<Record<ProductId, [string, string]>> = {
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
