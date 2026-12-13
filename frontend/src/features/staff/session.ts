import { createDemoStore } from "../demo/store";
import { isIdentifier, isObject, isTimestamp } from "../purchases/purchase";

export const staffActors = [
  { id: "cashier-a", ar: "كاشير تجريبي أ", en: "Demo cashier A" },
  { id: "cashier-b", ar: "كاشير تجريبي ب", en: "Demo cashier B" },
] as const;

export type StaffSession = {
  staffId: string;
  branchId: string;
  startedAt: string;
};
type StaffState = { session: StaffSession | null; code: string };
function decode(value: unknown): StaffState | null {
  if (
    !isObject(value) ||
    typeof value.code !== "string" ||
    value.code.length > 64
  )
    return null;
  if (value.session === null) return { session: null, code: "" };
  if (!isObject(value.session)) return null;
  const { staffId, branchId, startedAt } = value.session;
  if (
    !isIdentifier(staffId) ||
    !staffActors.some((actor) => actor.id === staffId) ||
    !isIdentifier(branchId) ||
    !isTimestamp(startedAt)
  )
    return null;
  return { session: { staffId, branchId, startedAt }, code: value.code };
}
export function createStaffSession() {
  const store = createDemoStore<StaffState>(
    "atareeq.staff-session.v1",
    { session: null, code: "" },
    decode,
    () => window.sessionStorage,
  );
  return {
    ...store,
    start(value: StaffSession) {
      const next = decode({ session: value, code: "" });
      if (next) store.change(next);
    },
    select(code: string) {
      const { value } = store.getSnapshot();
      const next = decode({ ...value, code });
      if (next) store.change(next);
    },
    end() {
      store.change({ session: null, code: "" });
    },
  };
}
export type StaffSessionStore = ReturnType<typeof createStaffSession>;
