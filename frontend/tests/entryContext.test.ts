import { describe, expect, it } from "vitest";
import {
  onboardingDestination,
  readEntryContext,
} from "../src/services/entryContext";

describe("cup entry context", () => {
  it("carries only the allowlisted source, even if other parameters are present", () => {
    const context = readEntryContext(
      "?source=cup-qr&purchase=123&email=someone%40example.test",
    );
    expect(context).toStrictEqual({ source: "cup-qr" });
    expect(onboardingDestination(context)).toBe("/onboarding?source=cup-qr");
  });

  it.each([
    "",
    "?source=unknown",
    "?source=cup-qr&source=unknown",
    "?source=cup-qr&source=cup-qr",
  ])("drops missing, unknown, or ambiguous sources (%s)", (search) =>
    expect(onboardingDestination(readEntryContext(search))).toBe("/onboarding"),
  );
});
