import { useLayoutEffect, useRef } from "react";
import { useLocation, useNavigationType } from "react-router";

export function RouteFocus() {
  const location = useLocation();
  const navigation = useNavigationType();
  const previousKey = useRef(location.key);
  const previousPath = useRef(location.pathname);

  useLayoutEffect(() => {
    if (location.hash) {
      const candidate = document.getElementById(location.hash.slice(1));
      if (candidate) {
        candidate.focus({ preventScroll: true });
        candidate.scrollIntoView();
      }
    } else if (
      location.pathname === "/menu" &&
      previousPath.current === location.pathname &&
      navigation === "REPLACE"
    ) {
      // Keep focus in the search field while its URL updates.
    } else if (previousKey.current !== location.key && navigation !== "POP") {
      document.getElementById("main-content")?.focus({ preventScroll: true });
    }
    if (
      navigation === "PUSH" &&
      !location.hash &&
      (location.pathname.startsWith("/menu") ||
        previousPath.current.startsWith("/menu"))
    )
      window.scrollTo(0, 0);
    previousPath.current = location.pathname;
    previousKey.current = location.key;
  }, [location, navigation]);

  return null;
}
