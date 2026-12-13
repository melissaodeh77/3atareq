import { useEffect, useRef } from "react";
import { policy } from "./engine";

export function useImpression(key: string, onVisible: () => void) {
  const target = useRef<HTMLElement>(null);
  const callback = useRef(onVisible);
  useEffect(() => {
    callback.current = onVisible;
  }, [onVisible]);
  useEffect(() => {
    const element = target.current;
    if (!key || !element || typeof IntersectionObserver === "undefined") return;
    let timer: number | undefined;
    let intersecting = false;
    let recorded = false;
    function update() {
      if (!intersecting || document.visibilityState !== "visible") {
        window.clearTimeout(timer);
        timer = undefined;
      } else if (!recorded && timer === undefined) {
        timer = window.setTimeout(() => {
          timer = undefined;
          if (intersecting && document.visibilityState === "visible") {
            recorded = true;
            callback.current();
          }
        }, policy.impressionMs);
      }
    }
    const observer = new IntersectionObserver(
      ([entry]) => {
        intersecting = Boolean(
          entry?.isIntersecting &&
          entry.intersectionRatio >= policy.impressionRatio,
        );
        update();
      },
      { threshold: policy.impressionRatio },
    );
    observer.observe(element);
    document.addEventListener("visibilitychange", update);
    return () => {
      window.clearTimeout(timer);
      observer.disconnect();
      document.removeEventListener("visibilitychange", update);
    };
  }, [key]);
  return target;
}
