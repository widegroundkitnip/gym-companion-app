import { describe, expect, test } from "bun:test";

import { displayToKg, formatClock, formatDuration, formatWeight, isValidRpe, kgToDisplay, kmToDisplay, parseDecimal, parseDuration, toDateKey } from "./units";

describe("units", () => {
  test("weights are stored in kg and shown in the chosen unit", () => {
    expect(kgToDisplay(100, "metric")).toBe(100);
    expect(kgToDisplay(100, "imperial")).toBe(220.5);
    expect(displayToKg(220.5, "imperial")).toBeCloseTo(100.017, 2);
    expect(displayToKg(82.5, "metric")).toBe(82.5);
    expect(formatWeight(82.5, "metric")).toBe("82.5 kg");
    expect(formatWeight(null, "metric")).toBe("–");
  });
  test("distance is stored in km", () => {
    expect(kmToDisplay(1.609344, "imperial")).toBe(1);
  });
  test("typed numbers are taken the way people type them", () => {
    expect(parseDecimal("82,5")).toBe(82.5);
    expect(parseDecimal(" 82.5 kg")).toBe(82.5);
    expect(parseDecimal("abc")).toBeNull();
  });
  test("durations are whole seconds", () => {
    expect(parseDuration("5:30")).toBe(330);
    expect(parseDuration("90")).toBe(90);
    expect(parseDuration("1:02:03")).toBe(3723);
    expect(parseDuration("x")).toBeNull();
    expect(formatClock(3725)).toBe("1:02:05");
    expect(formatDuration(3725)).toBe("1 h 2 min");
  });
  test("effort is 1 to 10 in half steps", () => {
    expect(isValidRpe(7.5)).toBe(true);
    expect(isValidRpe(7.3)).toBe(false);
    expect(isValidRpe(0.5)).toBe(false);
    expect(isValidRpe(10.5)).toBe(false);
  });
  test("calendar dates are YYYY-MM-DD", () => {
    expect(toDateKey(new Date(2026, 11, 5))).toBe("2026-12-05");
  });
});
