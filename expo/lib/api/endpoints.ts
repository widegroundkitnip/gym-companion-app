// Every call the app makes, named for what it does. Bodies carry only the fields the service documents.
import { api, currentRefreshToken } from "./client";
import type * as T from "./types";

const v1 = "/api/v1";
type Body = Record<string, unknown>;
const del = (path: string, version?: number, extra?: Record<string, number | undefined>) =>
  api<void>("DELETE", path, { query: { expected_version: version, ...extra } });

export const auth = {
  register: (body: { email: string; password: string; display_name: string; unit_system: T.User["unit_system"] }) =>
    api<T.AuthResponse>("POST", `${v1}/auth/register`, { body, auth: false }),
  login: (body: { email: string; password: string }) => api<T.AuthResponse>("POST", `${v1}/auth/login`, { body, auth: false }),
  logout: () => {
    const refresh_token = currentRefreshToken();
    return api<void>("POST", `${v1}/auth/logout`, { body: refresh_token ? { refresh_token } : {}, auth: false });
  },
  logoutAll: () => api<void>("POST", `${v1}/auth/logout-all`, { idempotencyKey: false }),
  changePassword: (body: { current_password: string; new_password: string }) =>
    api<T.AuthResponse>("POST", `${v1}/auth/change-password`, { body, idempotencyKey: false }),
};

export const account = {
  me: () => api<T.User>("GET", `${v1}/me`),
  update: (body: { display_name?: string; email?: string }) => api<T.User>("PATCH", `${v1}/me`, { body, idempotencyKey: false }),
  exportData: () => api<unknown>("GET", `${v1}/account/export`),
  remove: () => api<void>("DELETE", `${v1}/account`, { body: { confirmation: "DELETE MY ACCOUNT" }, idempotencyKey: false }),
  preferences: () => api<T.Preferences>("GET", `${v1}/preferences`),
  savePreferences: (body: Body & { expected_version: number }) => api<T.Preferences>("PUT", `${v1}/preferences`, { body }),
};

export const exercises = {
  list: (query: { q?: string; training_type?: string; equipment?: string; muscle?: string; limit?: number; offset?: number }) =>
    api<T.OffsetPage<T.Exercise>>("GET", `${v1}/exercises`, { query }),
  get: (id: string) => api<T.Exercise>("GET", `${v1}/exercises/${id}`),
  create: (body: Body) => api<T.Exercise>("POST", `${v1}/exercises`, { body }),
  update: (id: string, body: Body & { expected_version: number }) => api<T.Exercise>("PATCH", `${v1}/exercises/${id}`, { body }),
  remove: (id: string, version?: number) => del(`${v1}/exercises/${id}`, version),
  previous: (id: string) => api<T.PreviousPerformance>("GET", `${v1}/exercises/${id}/previous`),
};

export const folders = {
  list: () => api<{ items: T.Folder[] }>("GET", `${v1}/folders`),
  create: (body: { name: string; position: number }) => api<T.Folder>("POST", `${v1}/folders`, { body }),
  update: (id: string, body: { name: string; position: number; expected_version: number }) => api<T.Folder>("PUT", `${v1}/folders/${id}`, { body }),
  remove: (id: string, version?: number) => del(`${v1}/folders/${id}`, version),
  reorder: (list: { id: string; position: number; expected_version: number }[]) =>
    api<{ items: T.Folder[] }>("POST", `${v1}/folders/reorder`, { body: { folders: list } }),
  moveTemplate: (folderId: string, body: { template_id: string; expected_version: number }) =>
    api<T.Template>("POST", `${v1}/folders/${folderId}/move-template`, { body }),
};

/** Strips what the service adds on read, so a template can be sent back as a write. */
export function templateBody(t: Pick<T.Template, "name" | "description" | "folder_id" | "position" | "items">) {
  return {
    name: t.name,
    description: t.description ?? null,
    folder_id: t.folder_id ?? null,
    position: t.position,
    items: t.items.map((it, i) => ({
      exercise_id: it.exercise_id,
      position: i,
      group_key: it.group_key ?? null,
      group_type: it.group_key ? it.group_type : "none",
      rest_seconds: it.rest_seconds ?? null,
      notes: it.notes ?? null,
      sets: it.sets.map((s, j) => ({
        position: j,
        label: s.label,
        weight: s.weight ?? null,
        reps: s.reps ?? null,
        duration_seconds: s.duration_seconds ?? null,
        distance: s.distance ?? null,
        rest_seconds: s.rest_seconds ?? null,
        to_failure: !!s.to_failure,
      })),
    })),
  };
}

export const templates = {
  list: (query: { q?: string; folder_id?: string; limit?: number; offset?: number }) => api<T.OffsetPage<T.Template>>("GET", `${v1}/templates`, { query }),
  /** Every template, following the pages. */
  all: async () => {
    const out: T.Template[] = [];
    let offset: number | null = 0;
    while (offset !== null && out.length < 1000) {
      const page: T.OffsetPage<T.Template> = await templates.list({ limit: 100, offset });
      out.push(...page.items);
      offset = page.has_more ? (page.next_offset ?? offset + page.items.length) : null;
    }
    return out;
  },
  get: (id: string) => api<T.Template>("GET", `${v1}/templates/${id}`),
  create: (t: Parameters<typeof templateBody>[0]) => api<T.Template>("POST", `${v1}/templates`, { body: templateBody(t) }),
  update: (id: string, t: Parameters<typeof templateBody>[0], expected_version: number) =>
    api<T.Template>("PUT", `${v1}/templates/${id}`, { body: { ...templateBody(t), expected_version } }),
  duplicate: (id: string) => api<T.Template>("POST", `${v1}/templates/${id}/duplicate`),
  remove: (id: string, version?: number) => del(`${v1}/templates/${id}`, version),
};

const s = (id: string) => `${v1}/sessions/${id}`;
export const sessions = {
  start: (body: { template_id: string | null; name?: string }) => api<T.WorkoutSession>("POST", `${v1}/sessions`, { body }),
  list: (query: { status?: string; template_id?: string; start?: string; end?: string; limit?: number; cursor?: string }) =>
    api<T.CursorPage<T.WorkoutSession>>("GET", `${v1}/sessions`, { query }),
  get: (id: string) => api<T.WorkoutSession>("GET", s(id)),
  patch: (id: string, body: { expected_version: number; notes?: string | null; effort_rpe?: number | null }) => api<T.WorkoutSession>("PATCH", s(id), { body }),
  putItems: (id: string, body: { expected_version: number; items: Body[] }) => api<T.WorkoutSession>("PUT", `${s(id)}/items`, { body }),
  putPlan: (id: string, itemId: string, body: Body & { expected_version: number }) => api<T.WorkoutSession>("PUT", `${s(id)}/items/${itemId}/plan`, { body }),
  skip: (id: string, itemId: string, plannedId: string, body: { expected_version: number; skipped: boolean }) =>
    api<T.WorkoutSession>("POST", `${s(id)}/items/${itemId}/planned/${plannedId}/skip`, { body }),
  logSet: (id: string, itemId: string, body: Body & { expected_version: number }) => api<T.SetLog>("POST", `${s(id)}/items/${itemId}/sets`, { body }),
  editSet: (id: string, itemId: string, setId: string, body: Body & { expected_version: number }) =>
    api<T.SetLog>("PATCH", `${s(id)}/items/${itemId}/sets/${setId}`, { body }),
  undoSet: (id: string, itemId: string, setId: string, setVersion: number, sessionVersion?: number) =>
    del(`${s(id)}/items/${itemId}/sets/${setId}`, setVersion, { expected_session_version: sessionVersion }),
  pause: (id: string, expected_version: number) => api<T.WorkoutSession>("POST", `${s(id)}/pause`, { body: { expected_version } }),
  resume: (id: string, expected_version: number) => api<T.WorkoutSession>("POST", `${s(id)}/resume`, { body: { expected_version } }),
  rest: (id: string, body: { expected_version: number; remaining_seconds?: number; adjustment_seconds?: number }) =>
    api<T.WorkoutSession>("PUT", `${s(id)}/rest`, { body }),
  skipRest: (id: string, expected_version: number) => api<T.WorkoutSession>("POST", `${s(id)}/rest/skip`, { body: { expected_version } }),
  complete: (id: string, expected_version: number) => api<T.WorkoutSession>("POST", `${s(id)}/complete`, { body: { expected_version } }),
  saveIncomplete: (id: string, expected_version: number) => api<T.WorkoutSession>("POST", `${s(id)}/save-incomplete`, { body: { expected_version } }),
  discard: (id: string, version: number) => del(s(id), version),
  removeFromHistory: (id: string, version: number) => del(`${s(id)}/history`, version),
};

/** The four tracked logs share one shape of calls. */
function tracked<R>(path: string) {
  return {
    list: (query: { start?: string; end?: string; cursor?: string; limit?: number }) => api<T.CursorPage<R>>("GET", `${v1}/${path}`, { query }),
    get: (id: string) => api<R>("GET", `${v1}/${path}/${id}`),
    create: (body: Body) => api<R>("POST", `${v1}/${path}`, { body }),
    update: (id: string, body: Body & { expected_version: number }) => api<R>("PATCH", `${v1}/${path}/${id}`, { body }),
    remove: (id: string, version?: number) => del(`${v1}/${path}/${id}`, version),
  };
}
export const metrics = tracked<T.BodyMetric>("metrics");
export const cardio = tracked<T.Cardio>("cardio");
export const visits = tracked<T.GymVisit>("gym-visits");
export const reminders = {
  ...tracked<T.Reminder>("reminders"),
  list: () => api<{ items: T.Reminder[] }>("GET", `${v1}/reminders`),
};

type Range = { start?: string; end?: string };
export const stats = {
  summary: (query: Range) => api<T.ProgressSummary>("GET", `${v1}/progress/summary`, { query }),
  overview: (query: Range) => api<T.Overview>("GET", `${v1}/statistics/overview`, { query }),
  muscles: (query: Range) => api<T.MuscleStats>("GET", `${v1}/statistics/muscles`, { query }),
  exercise: (id: string, query: Range & { history_limit?: number; history_cursor?: string }) =>
    api<T.ExerciseStats>("GET", `${v1}/statistics/exercises/${id}`, { query }),
};

const p = `${v1}/progression`;
export const progression = {
  preference: (exerciseId: string) => api<T.ProgressionPreference>("GET", `${p}/preferences/${exerciseId}`),
  savePreference: (exerciseId: string, body: Body & { expected_version: number }) => api<T.ProgressionPreference>("PUT", `${p}/preferences/${exerciseId}`, { body }),
  suggestion: (exerciseId: string) => api<T.Suggestion>("GET", `${p}/suggestions/${exerciseId}`),
  calculate: (exerciseId: string) => api<T.Suggestion>("POST", `${p}/suggestions/${exerciseId}/calculate`),
  act: (suggestionId: string, action: "accept" | "reject" | "disable") => api<T.Suggestion>("POST", `${p}/suggestions/${suggestionId}/${action}`),
  override: (suggestionId: string, body: { weight?: number; reps?: number }) => api<T.Suggestion>("POST", `${p}/suggestions/${suggestionId}/override`, { body }),
  apply: (suggestionId: string, body: { template_id: string; expected_template_version: number; expected_suggestion_version: number }) =>
    api<{ template?: T.Template; suggestion?: T.Suggestion }>("POST", `${p}/suggestions/${suggestionId}/apply`, { body }),
};
