export type Point = { latitude: number; longitude: number };
export type LocationFix = Point & { accuracy: number; timestamp: number };
export type ProximityBranch = Point & { id: string };

export const proximityPolicy = {
  enterMeters: 400,
  exitMeters: 550,
  maxAccuracyMeters: 100,
  maxAgeMs: 30_000,
  maxGapMs: 30_000,
  dwellMs: 10_000,
};

export type ProximityState = {
  candidate?: { id: string; first: number; last: number };
  inside?: string;
};

export function validPoint(point: Point) {
  return (
    Number.isFinite(point.latitude) &&
    Number.isFinite(point.longitude) &&
    Math.abs(point.latitude) <= 90 &&
    Math.abs(point.longitude) <= 180
  );
}

export function distanceMeters(a: Point, b: Point) {
  const radians = (degrees: number) => (degrees * Math.PI) / 180;
  const h =
    Math.sin(radians(b.latitude - a.latitude) / 2) ** 2 +
    Math.cos(radians(a.latitude)) *
      Math.cos(radians(b.latitude)) *
      Math.sin(radians(b.longitude - a.longitude) / 2) ** 2;
  return 12_742_000 * Math.asin(Math.min(1, Math.sqrt(h)));
}

export function advanceProximity(
  state: ProximityState,
  fix: LocationFix,
  branches: readonly ProximityBranch[],
  now: number,
  policy = proximityPolicy,
): {
  state: ProximityState;
  nearest?: { id: string; meters: number };
  entered?: string;
} {
  if (
    !validPoint(fix) ||
    !Number.isFinite(fix.timestamp) ||
    fix.timestamp > now ||
    now - fix.timestamp > policy.maxAgeMs ||
    !Number.isFinite(fix.accuracy) ||
    fix.accuracy <= 0 ||
    fix.accuracy > policy.maxAccuracyMeters
  )
    return { state: { inside: state.inside } };

  const distances = branches
    .filter(validPoint)
    .map((branch) => ({ id: branch.id, meters: distanceMeters(fix, branch) }))
    .sort((a, b) => a.meters - b.meters || a.id.localeCompare(b.id, "en"));
  const nearest = distances[0];
  const inside = distances.find((branch) => branch.id === state.inside);
  if (inside && inside.meters - fix.accuracy < policy.exitMeters)
    return { state: { inside: inside.id }, nearest };

  if (!nearest || nearest.meters + fix.accuracy > policy.enterMeters)
    return { state: {}, nearest };

  const prior = state.candidate;
  if (prior?.id === nearest.id && fix.timestamp <= prior.last)
    return { state, nearest };

  const first =
    prior?.id === nearest.id && fix.timestamp - prior.last <= policy.maxGapMs
      ? prior.first
      : fix.timestamp;
  if (fix.timestamp - first >= policy.dwellMs)
    return { state: { inside: nearest.id }, nearest, entered: nearest.id };

  return {
    state: { candidate: { id: nearest.id, first, last: fix.timestamp } },
    nearest,
  };
}
