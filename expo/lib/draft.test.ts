import { describe, expect, test } from "bun:test";

import { type DraftSet, readSet, settleGroups } from "./draft";

const set = (over: Partial<DraftSet>): DraftSet => ({ key: "k", label: "normal", weight: "", reps: "", time: "", distance: "", ...over });

describe("planned sets", () => {
  test("a set needs reps, a time or a distance", () => {
    expect(readSet(set({ weight: "80" }), 0, "metric")).toHaveProperty("error");
    expect(readSet(set({ reps: "8" }), 0, "metric")).toHaveProperty("set");
    expect(readSet(set({ distance: "2" }), 0, "metric")).toHaveProperty("set");
  });
  test("a timed set needs a time", () => {
    expect(readSet(set({ label: "timed", reps: "8" }), 0, "metric")).toHaveProperty("error");
    const ok = readSet(set({ label: "timed", time: "1:30" }), 0, "metric");
    expect("set" in ok && ok.set.duration_seconds).toBe(90);
  });
  test("weights typed in pounds are saved in kg", () => {
    const r = readSet(set({ weight: "220.5", reps: "5" }), 0, "imperial");
    expect("set" in r && r.set.weight).toBeCloseTo(100.017, 2);
  });
});

describe("supersets and circuits", () => {
  test("a group needs at least two members", () => {
    const out = settleGroups([
      { group_key: "a", group_type: "superset" as const },
      { group_key: null, group_type: "none" as const },
    ]);
    expect(out[0]).toEqual({ group_key: null, group_type: "none" });
  });
  test("members of a group share one type", () => {
    const out = settleGroups([
      { group_key: "a", group_type: "circuit" as const },
      { group_key: "a", group_type: "superset" as const },
    ]);
    expect(out.map((i) => i.group_type)).toEqual(["circuit", "circuit"]);
  });
});
