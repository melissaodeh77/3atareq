import { useCallback, useEffect, useRef, useState } from "react";
import {
  advanceProximity,
  type LocationFix,
  type ProximityBranch,
  type ProximityState,
} from "../../../../packages/shared-domain/src/location/proximity";

export type LocationStatus =
  | "idle"
  | "locating"
  | "watching"
  | "ready"
  | "unsupported"
  | "denied"
  | "timeout"
  | "unavailable"
  | "imprecise"
  | "hidden";

const positionOptions: PositionOptions = {
  enableHighAccuracy: true,
  maximumAge: 0,
  timeout: 15_000,
};

export function useForegroundLocation({
  enabled,
  branches,
  onNearby,
}: {
  enabled: boolean;
  branches: readonly ProximityBranch[];
  onNearby: (id: string, signal: AbortSignal) => void;
}) {
  const ref = useRef<{
    run?: AbortController;
    watch?: number;
    proximity: ProximityState;
    expiry?: number;
  }>({ proximity: {} });
  const [status, setStatus] = useState<LocationStatus>("idle");
  const [watching, setWatching] = useState(false);
  const [nearest, setNearest] = useState<{ id: string; meters: number }>();
  const [permission, setPermission] = useState<PermissionState | "unknown">(
    "unknown",
  );

  const release = useCallback(() => {
    const current = ref.current;
    current.run?.abort();
    if (current.watch !== undefined)
      navigator.geolocation?.clearWatch(current.watch);
    window.clearTimeout(current.expiry);
    ref.current = { proximity: {} };
  }, []);
  const stop = useCallback(
    (reason: LocationStatus = "idle") => {
      release();
      setNearest(undefined);
      setWatching(false);
      setStatus(reason);
    },
    [release],
  );

  useEffect(() => {
    let active = true;
    let permissionStatus: PermissionStatus | undefined;
    const changed = () => {
      if (!active || !permissionStatus) return;
      setPermission(permissionStatus.state);
      if (permissionStatus.state !== "granted" && ref.current.run)
        stop(permissionStatus.state === "denied" ? "denied" : "idle");
    };
    void navigator.permissions
      ?.query({ name: "geolocation" })
      .then((result) => {
        if (!active) return;
        permissionStatus = result;
        setPermission(result.state);
        if (result.state === "denied" && ref.current.run) stop("denied");
        result.addEventListener("change", changed);
      })
      .catch(() => {});
    const visibility = () => {
      if (document.visibilityState !== "visible") stop("hidden");
    };
    const pageHidden = () => stop("hidden");
    document.addEventListener("visibilitychange", visibility);
    window.addEventListener("pagehide", pageHidden);
    return () => {
      active = false;
      permissionStatus?.removeEventListener("change", changed);
      document.removeEventListener("visibilitychange", visibility);
      window.removeEventListener("pagehide", pageHidden);
      release();
    };
  }, [release, stop]);

  useEffect(() => {
    if (!enabled) stop();
  }, [enabled, stop]);

  const begin = (monitor: boolean) => {
    stop();
    if (!enabled) return;
    const geo = navigator.geolocation;
    if (!geo || !window.isSecureContext) return stop("unsupported");
    if (document.visibilityState !== "visible") return stop("hidden");
    if (permission === "denied") return stop("denied");
    const run = new AbortController();
    const current = ref.current;
    current.run = run;
    setWatching(monitor);
    setStatus("locating");

    const received: PositionCallback = ({ coords, timestamp }) => {
      if (run.signal.aborted || document.visibilityState !== "visible") return;
      const fix: LocationFix = {
        latitude: coords.latitude,
        longitude: coords.longitude,
        accuracy: coords.accuracy,
        timestamp,
      };
      const result = advanceProximity(
        current.proximity,
        fix,
        branches,
        Date.now(),
      );
      current.proximity = result.state;
      setNearest(result.nearest);
      setStatus(
        result.nearest ? (monitor ? "watching" : "ready") : "imprecise",
      );
      window.clearTimeout(current.expiry);
      current.expiry = window.setTimeout(() => setNearest(undefined), 30_000);
      if (monitor && result.entered) onNearby(result.entered, run.signal);
    };
    const failed: PositionErrorCallback = (error) => {
      if (run.signal.aborted) return;
      const next =
        error.code === 1
          ? "denied"
          : error.code === 3
            ? "timeout"
            : "unavailable";
      if (next === "denied") setPermission("denied");
      stop(next);
    };
    if (monitor)
      current.watch = geo.watchPosition(received, failed, positionOptions);
    else geo.getCurrentPosition(received, failed, positionOptions);
  };

  return { status, watching, nearest, permission, begin, stop };
}
