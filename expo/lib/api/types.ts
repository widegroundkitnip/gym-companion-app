// Shapes of the GymG service. Response-only fields the guide does not spell out are optional and read defensively.
import type { UnitSystem } from "../units";

export interface User {
  id: string;
  email: string;
  display_name: string;
  unit_system: UnitSystem;
}
export interface AuthResponse {
  user: User;
  tokens: { access_token: string; refresh_token: string; token_type: string };
}

export interface Preferences {
  id: string;
  version: number;
  theme: "system" | "light" | "dark";
  default_rest_seconds: number;
  previous_value_mode: "previous" | "none";
  muscle_colors: Record<string, string>;
  pinned_statistics: string[];
  timezone: string;
  unit_system: UnitSystem;
  updated_at: string | null;
}

export type TrainingType = "strength" | "cardio" | "mobility" | "bodyweight" | "other";
export const TRAINING_TYPES: TrainingType[] = ["strength", "cardio", "mobility", "bodyweight", "other"];

export interface Exercise {
  id: string;
  name: string;
  training_type: TrainingType;
  source_type: "built_in" | "custom";
  aliases: string[];
  equipment: string[];
  primary_muscles: string[];
  secondary_muscles: string[];
  instructions?: string | null;
  media_reference?: string | null;
  version: number;
}

export interface OffsetPage<T> {
  items: T[];
  limit: number;
  has_more: boolean;
  next_offset: number | null;
}
export interface CursorPage<T> {
  items: T[];
  limit: number;
  has_more: boolean;
  next_cursor: string | null;
}

export interface Folder {
  id: string;
  name: string;
  position: number;
  version: number;
}

export type SetLabel = "normal" | "warmup" | "timed" | "drop" | "failure";
export const SET_LABELS: SetLabel[] = ["normal", "warmup", "timed", "drop", "failure"];
export type GroupType = "none" | "superset" | "circuit";

export interface SetPrescription {
  id?: string;
  position: number;
  label: SetLabel;
  weight?: number | null;
  reps?: number | null;
  duration_seconds?: number | null;
  distance?: number | null;
  rest_seconds?: number | null;
  to_failure?: boolean;
}
export interface TemplateItem {
  id?: string;
  exercise_id: string;
  exercise_name?: string;
  position: number;
  group_key?: string | null;
  group_type: GroupType;
  rest_seconds?: number | null;
  notes?: string | null;
  sets: SetPrescription[];
}
export interface Template {
  id: string;
  name: string;
  description?: string | null;
  folder_id?: string | null;
  position: number;
  version: number;
  items: TemplateItem[];
  updated_at?: string;
}

export type SessionStatus = "active" | "completed" | "saved_incomplete" | "discarded";
export type Difficulty = "easy" | "normal" | "hard";

export interface SetLog {
  id: string;
  planned_set_id?: string | null;
  weight?: number | null;
  reps?: number | null;
  duration_seconds?: number | null;
  distance?: number | null;
  difficulty?: Difficulty | null;
  notes?: string | null;
  effort_rpe?: number | null;
  version: number;
  session_version?: number;
  completed_at?: string;
}
export interface PlannedSet extends SetPrescription {
  id: string;
}
export interface SessionItem {
  id: string;
  exercise_id?: string | null;
  exercise_name?: string;
  exercise_name_snapshot?: string;
  name?: string;
  position: number;
  notes?: string | null;
  group_key?: string | null;
  group_type?: GroupType;
  rest_seconds?: number | null;
  planned?: { sets?: PlannedSet[] } | null;
  planned_snapshot?: { sets?: PlannedSet[] } | null;
  skipped_set_ids?: string[];
  sets?: SetLog[];
}
export interface WorkoutSession {
  id: string;
  status: SessionStatus;
  version: number;
  name?: string | null;
  template_id?: string | null;
  template_name_snapshot?: string | null;
  started_at: string;
  completed_at?: string | null;
  paused_at?: string | null;
  is_paused?: boolean;
  paused_seconds?: number;
  duration_seconds?: number | null;
  rest_ends_at?: string | null;
  notes?: string | null;
  effort_rpe?: number | null;
  items: SessionItem[];
}

export const itemName = (i: SessionItem) => i.exercise_name ?? i.exercise_name_snapshot ?? i.name ?? "Exercise";
export const itemPlan = (i: SessionItem): PlannedSet[] => [...(i.planned?.sets ?? i.planned_snapshot?.sets ?? [])].sort((a, b) => a.position - b.position);
export const itemLogs = (i: SessionItem): SetLog[] => i.sets ?? [];
export const sessionTitle = (s: WorkoutSession) => s.name ?? s.template_name_snapshot ?? "Quick Workout";

export interface PreviousPerformance {
  session_id: string | null;
  started_at: string | null;
  completed_at: string | null;
  status: string | null;
  items: unknown[];
}
/** The guide leaves `items` open: accept logged sets directly or nested under each item. */
export function previousSets(p: PreviousPerformance | undefined): SetLog[] {
  if (!p) return [];
  return p.items.flatMap((it) => {
    const o = it as { sets?: SetLog[] } & SetLog;
    return Array.isArray(o.sets) ? o.sets : o.reps != null || o.weight != null || o.duration_seconds != null ? [o] : [];
  });
}

export interface BodyMetric {
  id: string;
  recorded_on: string;
  weight?: number | null;
  weight_unit?: "kg";
  height_cm?: number | null;
  body_fat_percent?: number | null;
  notes?: string | null;
  version: number;
  [measurement: string]: unknown;
}
export const CIRCUMFERENCES = ["neck", "shoulders", "chest", "left_bicep", "right_bicep", "left_forearm", "right_forearm", "waist", "hips", "left_thigh", "right_thigh", "left_calf", "right_calf"] as const;

export interface Cardio {
  id: string;
  recorded_on: string;
  activity_type: string;
  duration_seconds: number;
  distance_km?: number | null;
  notes?: string | null;
  version: number;
}
export interface GymVisit {
  id: string;
  visited_on: string;
  notes?: string | null;
  version: number;
}
export interface Reminder {
  id: string;
  name: string;
  kind: "scheduled" | "missed_workout";
  weekday?: number | null;
  time_local?: string | null;
  missed_days?: number | null;
  enabled: boolean;
  timezone: string;
  template_id?: string | null;
  next_due_at?: string | null;
  version: number;
}

export interface ProgressSummary {
  start: string;
  end: string;
  completed_workouts: number;
  cardio_sessions: number;
  cardio_duration_seconds: number;
  cardio_distance_km: number;
  gym_visits: number;
  body_metric_entries: number;
}
export interface Overview {
  completed_workouts: number;
  saved_incomplete_workouts: number;
  total_workouts: number;
  total_duration_seconds: number;
  total_paused_seconds: number;
  total_working_sets: number;
  unclassified_sets: number;
  total_reps: number;
  total_volume_kg: number;
}
export interface MuscleStats {
  total_working_sets: number;
  unknown_legacy_working_sets: number;
  unclassified_sets: number;
  by_primary_muscle: Record<string, { working_sets: number; total_reps: number; total_volume_kg: number; percentage_of_total_working_sets: number }>;
}
export interface ExerciseStats {
  exercise_id: string;
  exercise_name: string;
  workout_count: number;
  total_working_sets: number;
  unclassified_sets: number;
  personal_records: { max_weight_kg?: number | null; max_reps?: number | null; max_volume_kg?: number | null; max_duration_seconds?: number | null; max_distance_km?: number | null };
  history: Record<string, unknown>[];
  history_has_more?: boolean;
  history_next_cursor?: string | null;
}
/** A trend point's date and best weight, whichever of the likely field names the service uses. */
export function trendPoint(p: Record<string, unknown>): { date: string | null; weight: number | null; oneRm: number | null; volume: number | null } {
  const num = (...keys: string[]) => {
    for (const k of keys) if (typeof p[k] === "number") return p[k] as number;
    return null;
  };
  const str = (...keys: string[]) => {
    for (const k of keys) if (typeof p[k] === "string") return p[k] as string;
    return null;
  };
  return {
    date: str("date", "started_at", "session_date", "recorded_on"),
    weight: num("max_weight_kg", "top_weight_kg", "max_weight", "weight"),
    oneRm: num("estimated_1rm_optional", "estimated_1rm"),
    volume: num("total_volume_kg", "volume_kg", "volume"),
  };
}

export interface ProgressionPreference {
  id: string | null;
  enabled: boolean;
  increment_kg: number | null;
  increment_percent: number | null;
  version: number;
}
export interface Suggestion {
  id: string;
  exercise_id?: string;
  state: "increase" | "decrease" | "maintain" | "not_enough_evidence";
  status: "pending" | "accepted" | "rejected" | "disabled" | "overridden" | string;
  proposed_weight?: number | null;
  proposed_reps?: number | null;
  reason_code: string;
  version: number;
}
