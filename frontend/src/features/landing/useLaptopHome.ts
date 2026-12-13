import { useSyncExternalStore } from "react";
import { useLocation } from "react-router";

const laptop = window.matchMedia?.("(min-width: 64rem)");
function subscribe(update: () => void) {
  laptop?.addEventListener("change", update);
  return () => laptop?.removeEventListener("change", update);
}
export function useLaptopHome() {
  const wide = useSyncExternalStore(subscribe, () => laptop?.matches ?? false);
  return useLocation().pathname === "/" && wide;
}
