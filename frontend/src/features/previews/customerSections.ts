export const customerSections = [
  "home",
  "journey",
  "purchases",
  "certificate",
  "account",
] as const;
export type CustomerSectionKey = (typeof customerSections)[number];
