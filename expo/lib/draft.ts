// A workout plan while it is being edited: text as typed, turned into the service's units only on save.
import type { GroupType, SetLabel, SetPrescription, Template, TemplateItem } from "./api/types";
import { displayToKg, formatClock, kgToDisplay, parseDecimal, parseDuration, trim, type UnitSystem } from "./units";

// Row keys for lists on screen only; never sent to the service.
let seq = 0;
export const newKey = () => `row-${Date.now().toString(36)}-${(seq++).toString(36)}`;

export interface DraftSet {
  key: string;
  /** The planned set's id inside a running workout; absent for a new row. */
  id?: string;
  label: SetLabel;
  weight: string;
  reps: string;
  time: string;
  distance: string;
}
export interface DraftItem {
  key: string;
  exercise_id: string;
  name: string;
  rest: string;
  notes: string;
  group_key: string | null;
  group_type: GroupType;
  sets: DraftSet[];
}

const text = (n: number | null | undefined) => (n == null ? "" : trim(n));

export function draftSet(s: Partial<SetPrescription> | undefined, units: UnitSystem): DraftSet {
  return {
    key: newKey(),
    id: s?.id,
    label: s?.label ?? "normal",
    weight: s?.weight == null ? "" : trim(kgToDisplay(s.weight, units)),
    reps: text(s?.reps),
    time: s?.duration_seconds == null ? "" : formatClock(s.duration_seconds),
    distance: text(s?.distance),
  };
}

export function draftItem(i: Pick<TemplateItem, "exercise_id" | "sets"> & Partial<TemplateItem>, name: string, units: UnitSystem): DraftItem {
  return {
    key: newKey(),
    exercise_id: i.exercise_id,
    name,
    rest: text(i.rest_seconds),
    notes: i.notes ?? "",
    group_key: i.group_key ?? null,
    group_type: i.group_key ? (i.group_type ?? "superset") : "none",
    sets: [...i.sets].sort((a, b) => a.position - b.position).map((s) => draftSet(s, units)),
  };
}

export const newDraftItem = (exercise: { id: string; name: string; training_type?: string }, units: UnitSystem): DraftItem =>
  draftItem(
    {
      exercise_id: exercise.id,
      sets: exercise.training_type === "cardio" ? [{ position: 0, label: "timed", duration_seconds: 600 }] : [0, 1, 2].map((position) => ({ position, label: "normal" as const, reps: 10 })),
    },
    exercise.name,
    units,
  );

/** One planned set as the service takes it, or the reason it can't be saved. */
export function readSet(s: DraftSet, position: number, units: UnitSystem): { set: SetPrescription } | { error: string } {
  const weight = s.weight.trim() ? parseDecimal(s.weight) : null;
  const reps = s.reps.trim() ? parseDecimal(s.reps) : null;
  const duration = s.time.trim() ? parseDuration(s.time) : null;
  const distance = s.distance.trim() ? parseDecimal(s.distance) : null;
  if (s.weight.trim() && (weight == null || weight < 0)) return { error: "Weight isn't a number." };
  if (s.reps.trim() && (reps == null || reps < 1 || reps > 1000 || !Number.isInteger(reps))) return { error: "Reps must be a whole number from 1 to 1000." };
  if (s.time.trim() && (duration == null || duration < 1 || duration > 86400)) return { error: "Write time as minutes:seconds, like 1:30." };
  if (s.label === "timed" && duration == null) return { error: "A timed set needs a time." };
  if (reps == null && duration == null && distance == null) return { error: "Each set needs reps, a time or a distance." };
  return {
    set: {
      position,
      label: s.label,
      weight: weight == null ? null : displayToKg(weight, units),
      reps,
      duration_seconds: duration,
      distance,
      rest_seconds: null,
      to_failure: s.label === "failure",
    },
  };
}

/** Groups need two or more members with one type; anything else is ungrouped. */
export function settleGroups<T extends { group_key: string | null; group_type: GroupType }>(items: T[]): T[] {
  const count = new Map<string, number>();
  const type = new Map<string, GroupType>();
  for (const i of items)
    if (i.group_key) {
      count.set(i.group_key, (count.get(i.group_key) ?? 0) + 1);
      if (!type.has(i.group_key)) type.set(i.group_key, i.group_type === "circuit" ? "circuit" : "superset");
    }
  return items.map((i) =>
    i.group_key && (count.get(i.group_key) ?? 0) >= 2 ? { ...i, group_type: type.get(i.group_key) as GroupType } : { ...i, group_key: null, group_type: "none" as GroupType },
  );
}

export function readDraft(items: DraftItem[], units: UnitSystem): { items: Template["items"] } | { error: string } {
  if (!items.length) return { error: "Add at least one exercise." };
  const out: Template["items"] = [];
  for (const [n, item] of settleGroups(items).entries()) {
    if (!item.sets.length) return { error: `${item.name} needs at least one set.` };
    const sets: SetPrescription[] = [];
    for (const [j, s] of item.sets.entries()) {
      const r = readSet(s, j, units);
      if ("error" in r) return { error: `${item.name}, set ${j + 1}: ${r.error}` };
      sets.push(r.set);
    }
    const rest = item.rest.trim() ? parseDuration(item.rest) : null;
    if (item.rest.trim() && (rest == null || rest > 3600)) return { error: `${item.name}: rest must be up to 60 minutes.` };
    out.push({ exercise_id: item.exercise_id, position: n, group_key: item.group_key, group_type: item.group_type, rest_seconds: rest, notes: item.notes.trim() || null, sets });
  }
  return { items: out };
}
