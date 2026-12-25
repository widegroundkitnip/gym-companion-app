import type { PlannedSet, SetLog, SetPrescription } from "./api/types";
import { formatClock, kgToDisplay, trim, type UnitSystem, weightUnit } from "./units";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
export const WEEKDAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

/** "Today", "Yesterday", "Tue 3 Dec", or with the year when it isn't this one. */
export function formatDay(input: string | Date): string {
  const d = typeof input === "string" ? (input.length === 10 ? new Date(`${input}T00:00:00`) : new Date(input)) : input;
  const now = new Date();
  const start = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const diff = Math.round((start(now) - start(d)) / 86_400_000);
  if (diff === 0) return "Today";
  if (diff === 1) return "Yesterday";
  const base = `${DAYS[d.getDay()]} ${d.getDate()} ${MONTHS[d.getMonth()]}`;
  return d.getFullYear() === now.getFullYear() ? base : `${base} ${d.getFullYear()}`;
}

export function formatTime(iso: string): string {
  const d = new Date(iso);
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
}

/** "80 kg × 8", "8 reps", "1:30", "2 km". */
export function describeSet(s: Pick<SetLog | SetPrescription | PlannedSet, "weight" | "reps" | "duration_seconds" | "distance">, units: UnitSystem): string {
  const parts: string[] = [];
  if (s.weight != null && s.reps != null) parts.push(`${trim(kgToDisplay(s.weight, units))} ${weightUnit(units)} × ${s.reps}`);
  else if (s.reps != null) parts.push(`${s.reps} reps`);
  else if (s.weight != null) parts.push(`${trim(kgToDisplay(s.weight, units))} ${weightUnit(units)}`);
  if (s.duration_seconds != null) parts.push(formatClock(s.duration_seconds));
  if (s.distance != null) parts.push(`${trim(s.distance)} km`);
  return parts.join(" · ") || "–";
}

export const titleCase = (s: string) => s.replace(/_/g, " ").replace(/\b\w/g, (m) => m.toUpperCase());

export function thousands(n: number): string {
  return String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, " ");
}
