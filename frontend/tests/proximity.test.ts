import { describe, expect, it } from "vitest";
import {
  advanceProximity,
  distanceMeters,
  type LocationFix,
} from "../../packages/shared-domain/src/location/proximity";

const start = 1_760_000_000_000;
const point = { latitude: 0, longitude: 0 };
const branches = [
  { id: "z", ...point },
  { id: "a", ...point },
];
const fix = (offset: number, changes: Partial<LocationFix> = {}) => ({
  ...point,
  accuracy: 10,
  timestamp: start + offset,
  ...changes,
});

describe("on-device branch proximity", () => {
  it("uses straight-line distance and deterministic branch ordering", () => {
    expect(distanceMeters(point, { latitude: 0, longitude: 1 })).toBeCloseTo(
      111194.927,
      2,
    );
    const candidate = advanceProximity({}, fix(0), branches, start);
    expect(candidate.nearest).toEqual({ id: "a", meters: 0 });
    expect(candidate.entered).toBeUndefined();
  });

  it("requires independent fresh readings spanning a dwell period", () => {
    const first = advanceProximity({}, fix(0), branches, start);
    expect(
      advanceProximity(first.state, fix(0), branches, start + 12_000).entered,
    ).toBeUndefined();
    expect(
      advanceProximity(first.state, fix(9_999), branches, start + 9_999)
        .entered,
    ).toBeUndefined();
    expect(
      advanceProximity(first.state, fix(10_000), branches, start + 10_000)
        .entered,
    ).toBe("a");
    expect(
      advanceProximity(first.state, fix(35_000), branches, start + 35_000)
        .entered,
    ).toBeUndefined();
  });

  it("applies accuracy bounds and does not oscillate around the entry radius", () => {
    const ambiguous = fix(0, { longitude: 0.0035, accuracy: 25 });
    expect(advanceProximity({}, ambiguous, branches, start).state).toEqual({});
    const nearEdge = fix(10_000, { longitude: 0.0049, accuracy: 20 });
    expect(
      advanceProximity({ inside: "a" }, nearEdge, branches, start + 10_000)
        .state.inside,
    ).toBe("a");
    const outside = fix(12_000, { longitude: 0.0054, accuracy: 10 });
    expect(
      advanceProximity({ inside: "a" }, outside, branches, start + 12_000).state
        .inside,
    ).toBeUndefined();
  });

  it.each([
    { accuracy: 101 },
    { accuracy: 0 },
    { latitude: Number.NaN },
    { latitude: 91 },
    { longitude: -181 },
    { timestamp: start - 31_000 },
    { timestamp: start + 1 },
  ])("drops invalid readings %j", (changes) => {
    const state = { candidate: { id: "a", first: start, last: start } };
    const result = advanceProximity(state, fix(0, changes), branches, start);
    expect(result.state.candidate).toBeUndefined();
    expect(result.nearest).toBeUndefined();
  });
});
