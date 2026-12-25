// Pure unit and formatting rules. The service always stores kg, cm, km and seconds; these only convert for display.
export type UnitSystem = "metric" | "imperial";

export const KG_PER_LB = 0.45359237;
export const CM_PER_IN = 2.54;
export const KM_PER_MI = 1.609344;

const round = (n: number, places: number) => {
  const f = 10 ** places;
  return Math.round(n * f) / f;
};

/** Accepts "82,5", " 82.5 kg", "1 234.5"; returns null when there is no number in it. */
export function parseDecimal(text: string): number | null {
  const cleaned = text.replace(/\s/g, "").replace(",", ".").match(/^-?\d*\.?\d+/);
  if (!cleaned) return null;
  const n = Number(cleaned[0]);
  return Number.isFinite(n) ? n : null;
}

export const weightUnit = (s: UnitSystem) => (s === "imperial" ? "lb" : "kg");
export const lengthUnit = (s: UnitSystem) => (s === "imperial" ? "in" : "cm");
export const distanceUnit = (s: UnitSystem) => (s === "imperial" ? "mi" : "km");

export const kgToDisplay = (kg: number, s: UnitSystem) => round(s === "imperial" ? kg / KG_PER_LB : kg, s === "imperial" ? 1 : 2);
export const displayToKg = (v: number, s: UnitSystem) => round(s === "imperial" ? v * KG_PER_LB : v, 3);
export const cmToDisplay = (cm: number, s: UnitSystem) => round(s === "imperial" ? cm / CM_PER_IN : cm, 1);
export const kmToDisplay = (km: number, s: UnitSystem) => round(s === "imperial" ? km / KM_PER_MI : km, 2);

/** A number without trailing zeros: 82.50 → "82.5", 80 → "80". */
export function trim(n: number, places = 2): string {
  return String(round(n, places));
}

export function formatWeight(kg: number | null | undefined, s: UnitSystem): string {
  if (kg == null) return "–";
  return `${trim(kgToDisplay(kg, s))} ${weightUnit(s)}`;
}

export function formatDistance(km: number | null | undefined, s: UnitSystem): string {
  if (km == null) return "–";
  return `${trim(kmToDisplay(km, s))} ${distanceUnit(s)}`;
}

/** 3725 → "1:02:05", 185 → "3:05". */
export function formatClock(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const ss = String(s % 60).padStart(2, "0");
  return h > 0 ? `${h}:${String(m).padStart(2, "0")}:${ss}` : `${m}:${ss}`;
}

/** 3725 → "1 h 2 min", 185 → "3 min", 40 → "40 s". */
export function formatDuration(seconds: number | null | undefined): string {
  if (seconds == null) return "–";
  const s = Math.max(0, Math.round(seconds));
  if (s < 60) return `${s} s`;
  const h = Math.floor(s / 3600);
  const m = Math.round((s % 3600) / 60);
  if (h === 0) return `${m} min`;
  return m === 0 ? `${h} h` : `${h} h ${m} min`;
}

/** "5:30" or "90" (seconds) or "1:02:03" → seconds; null when unreadable. */
export function parseDuration(text: string): number | null {
  const t = text.trim();
  if (!t) return null;
  const parts = t.split(":").map((p) => Number(p));
  if (parts.some((p) => !Number.isFinite(p) || p < 0)) return null;
  if (parts.length === 1) return Math.round(parts[0]);
  if (parts.length === 2) return Math.round(parts[0] * 60 + parts[1]);
  if (parts.length === 3) return Math.round(parts[0] * 3600 + parts[1] * 60 + parts[2]);
  return null;
}

/** Local calendar date as the service expects it. */
export function toDateKey(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export function fromDateKey(key: string): Date {
  const [y, m, d] = key.split("-").map(Number);
  return new Date(y, (m ?? 1) - 1, d ?? 1);
}

/** Effort is 1.0–10.0 in half steps. */
export function isValidRpe(n: number): boolean {
  return n >= 1 && n <= 10 && Math.round(n * 2) === n * 2;
}
