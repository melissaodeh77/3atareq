import { useSyncExternalStore } from "react";
import { useLocation } from "react-router";

const laptop = window.matchMedia?.("(min-width: 64rem)");
function subscribe(update: () => void) {
  laptop?.addEventListener("change", update);
  return () => laptop?.removeEventListener("change", update);
}
export function useLaptop() {
  return useSyncExternalStore(subscribe, () => laptop?.matches ?? false);
}
export function useLaptopHome() {
  const wide = useLaptop();
  return useLocation().pathname === "/" && wide;
}
