import { isTimestamp } from "./purchase.js";

export const businessZone = "Asia/Hebron";
const clock = new Intl.DateTimeFormat("en-CA", {
  timeZone: businessZone,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});
export function businessDateTime(timestamp: string) {
  const parts = Object.fromEntries(
    clock
      .formatToParts(new Date(timestamp))
      .map(({ type, value }) => [type, value]),
  );
  return `${parts.year}-${parts.month}-${parts.day}T${parts.hour}:${parts.minute}`;
}
export function businessDate(timestamp: string) {
  return businessDateTime(timestamp).slice(0, 10);
}
export function businessTimePeriod(timestamp: string) {
  const hour = Number(businessDateTime(timestamp).slice(11, 13));
  if (hour < 5 || hour >= 21) return "night";
  if (hour < 12) return "morning";
  return hour < 17 ? "afternoon" : "evening";
}
export function daysBetween(earlier: string, later: string) {
  return Math.max(
    0,
    (Date.parse(businessDate(later)) - Date.parse(businessDate(earlier))) /
      86400000,
  );
}
export function fromBusinessDateTime(value: string) {
  const wallClock = `${value}:00.000Z`;
  if (!isTimestamp(wallClock)) return null;
  const naive = Date.parse(wallClock);
  // Inspect both sides of a nearby offset change. A gap has no match and an overlap uses the earlier instant.
  const candidates = [-86400000, 0, 86400000].map((shift) => {
    const probe = new Date(naive + shift);
    const zoned = Date.parse(
      `${businessDateTime(probe.toISOString())}:00.000Z`,
    );
    return new Date(naive - (zoned - probe.getTime())).toISOString();
  });
  return (
    candidates
      .sort()
      .find((candidate) => businessDateTime(candidate) === value) ?? null
  );
}
