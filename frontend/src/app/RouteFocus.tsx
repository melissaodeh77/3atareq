import { useLayoutEffect, useRef } from "react";
import { useLocation, useNavigationType } from "react-router";

export function RouteFocus() {
  const location = useLocation();
  const navigation = useNavigationType();
  const previousKey = useRef(location.key);

  useLayoutEffect(() => {
    if (location.hash) {
      const candidate = document.getElementById(location.hash.slice(1));
      if (candidate) {
        candidate.focus({ preventScroll: true });
        candidate.scrollIntoView();
      }
    } else if (previousKey.current !== location.key && navigation !== "POP") {
      document.getElementById("main-content")?.focus({ preventScroll: true });
    }
    previousKey.current = location.key;
  }, [location, navigation]);

  return null;
}
