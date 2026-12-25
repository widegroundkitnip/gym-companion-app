// Change or undo one logged set. Works during a workout and in history.
import { useEffect, useState } from "react";

import { Text } from "@/components/ui/Text";
import type { Difficulty, SetLog } from "@/lib/api/types";
import { displayToKg, formatClock, isValidRpe, kgToDisplay, parseDecimal, parseDuration, trim, type UnitSystem, weightUnit } from "@/lib/units";

import { BigButton, Chips, Field, Sheet } from "./kit";

export type SetLogPatch = { weight?: number; reps?: number; duration_seconds?: number; distance?: number; difficulty?: Difficulty; effort_rpe?: number; notes?: string | null };

export function SetLogSheet({
  log,
  units,
  onClose,
  onSave,
  onUndo,
  busy,
}: {
  log: SetLog | null;
  units: UnitSystem;
  onClose: () => void;
  onSave: (patch: SetLogPatch) => void;
  onUndo: () => void;
  busy?: boolean;
}) {
  const [weight, setWeight] = useState("");
  const [reps, setReps] = useState("");
  const [time, setTime] = useState("");
  const [rpe, setRpe] = useState("");
  const [notes, setNotes] = useState("");
  const [difficulty, setDifficulty] = useState<Difficulty | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!log) return;
    setWeight(log.weight == null ? "" : trim(kgToDisplay(log.weight, units)));
    setReps(log.reps == null ? "" : String(log.reps));
    setTime(log.duration_seconds == null ? "" : formatClock(log.duration_seconds));
    setRpe(log.effort_rpe == null ? "" : trim(log.effort_rpe, 1));
    setNotes(log.notes ?? "");
    setDifficulty(log.difficulty ?? null);
    setError(null);
  }, [log, units]);

  const save = () => {
    const w = weight.trim() ? parseDecimal(weight) : null;
    const r = reps.trim() ? parseDecimal(reps) : null;
    const t = time.trim() ? parseDuration(time) : null;
    const e = rpe.trim() ? parseDecimal(rpe) : null;
    if (weight.trim() && (w == null || w < 0)) return setError("Weight isn't a number.");
    if (reps.trim() && (r == null || !Number.isInteger(r) || r < 1 || r > 1000)) return setError("Reps must be a whole number from 1 to 1000.");
    if (time.trim() && (t == null || t < 1 || t > 86400)) return setError("Write time as minutes:seconds, like 1:30.");
    if (e != null && !isValidRpe(e)) return setError("Effort is 1 to 10, in half steps.");
    if (w == null && r == null && t == null && log?.distance == null) return setError("A set needs a weight, reps or a time.");
    const patch: SetLogPatch = {};
    if (w != null) patch.weight = displayToKg(w, units);
    if (r != null) patch.reps = r;
    if (t != null) patch.duration_seconds = t;
    if (log?.distance != null) patch.distance = log.distance;
    if (difficulty) patch.difficulty = difficulty;
    if (e != null) patch.effort_rpe = e;
    if (notes.trim() || log?.notes) patch.notes = notes.trim() || null;
    onSave(patch);
  };

  return (
    <Sheet open={!!log} onClose={onClose} title="Logged set">
      <Field label={`Weight (${weightUnit(units)})`} value={weight} onChangeText={setWeight} keyboardType="decimal-pad" />
      <Field label="Reps" value={reps} onChangeText={setReps} keyboardType="number-pad" />
      <Field label="Time" value={time} onChangeText={setTime} keyboardType="numbers-and-punctuation" placeholder="m:ss" />
      <Chips
        label="How it felt"
        value={difficulty}
        onChange={setDifficulty}
        options={[
          { value: "easy", label: "Easy" },
          { value: "normal", label: "OK" },
          { value: "hard", label: "Hard" },
        ]}
      />
      <Field label="Effort (1–10)" value={rpe} onChangeText={setRpe} keyboardType="decimal-pad" placeholder="Optional" />
      <Field label="Notes" value={notes} onChangeText={setNotes} multiline maxLength={5000} />
      {error ? <Text className="text-[15px] text-destructive">{error}</Text> : null}
      <BigButton label="Save" onPress={save} busy={busy} />
      <BigButton label="Undo this set" variant="danger" onPress={onUndo} disabled={busy} />
    </Sheet>
  );
}

/** Notes and overall effort for a whole workout. */
export function SessionNotesSheet({
  open,
  notes: initialNotes,
  rpe: initialRpe,
  title = "Notes",
  saveLabel = "Save",
  onClose,
  onSave,
  busy,
  children,
}: {
  open: boolean;
  notes: string | null | undefined;
  rpe: number | null | undefined;
  title?: string;
  saveLabel?: string;
  onClose: () => void;
  onSave: (v: { notes: string | null; effort_rpe: number | null }) => void;
  busy?: boolean;
  children?: React.ReactNode;
}) {
  const [notes, setNotes] = useState("");
  const [rpe, setRpe] = useState("");
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (!open) return;
    setNotes(initialNotes ?? "");
    setRpe(initialRpe == null ? "" : trim(initialRpe, 1));
    setError(null);
  }, [open, initialNotes, initialRpe]);
  return (
    <Sheet open={open} onClose={onClose} title={title}>
      {children}
      <Field label="Overall effort (1–10)" value={rpe} onChangeText={setRpe} keyboardType="decimal-pad" placeholder="Optional" />
      <Field label="Notes" value={notes} onChangeText={setNotes} multiline maxLength={5000} placeholder="Optional" />
      {error ? <Text className="text-[15px] text-destructive">{error}</Text> : null}
      <BigButton
        label={saveLabel}
        busy={busy}
        onPress={() => {
          const e = rpe.trim() ? parseDecimal(rpe) : null;
          if (rpe.trim() && (e == null || !isValidRpe(e))) return setError("Effort is 1 to 10, in half steps.");
          onSave({ notes: notes.trim() || null, effort_rpe: e });
        }}
      />
    </Sheet>
  );
}
