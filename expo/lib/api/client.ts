// The one door to the GymG service: address, tokens, single-flight refresh, write keys and the error envelope.
import AsyncStorage from "@react-native-async-storage/async-storage";

import { newKey, readSecret, writeSecret } from "./storage";
import type { AuthResponse } from "./types";

export const DEFAULT_SERVER = "https://lab.tail047146.ts.net:28443";
const SERVER_KEY = "gymg.server";
const REFRESH_KEY = "gymg.refresh";

export class ApiError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
    public details: unknown[] = [],
    public retryAfter?: number,
  ) {
    super(message);
  }
}

let server = DEFAULT_SERVER;
let accessToken: string | null = null;
let refreshToken: string | null = null;
let refreshing: Promise<AuthResponse> | null = null;
const signedOutListeners = new Set<() => void>();

export const getServer = () => server;

export function normalizeServer(input: string): string {
  let s = input.trim().replace(/\/+$/, "");
  if (s && !/^https?:\/\//i.test(s)) s = `https://${s}`;
  return s;
}

export async function setServer(input: string) {
  server = normalizeServer(input) || DEFAULT_SERVER;
  await AsyncStorage.setItem(SERVER_KEY, server);
}

export async function loadStored() {
  const [s, r] = await Promise.all([AsyncStorage.getItem(SERVER_KEY), readSecret(REFRESH_KEY)]);
  if (s) server = s;
  refreshToken = r;
  return { hasSession: !!r };
}

export function onSignedOut(listener: () => void) {
  signedOutListeners.add(listener);
  return () => {
    signedOutListeners.delete(listener);
  };
}

export async function adoptSession(auth: AuthResponse) {
  accessToken = auth.tokens.access_token;
  refreshToken = auth.tokens.refresh_token;
  await writeSecret(REFRESH_KEY, refreshToken);
}

export async function dropSession(notify = true) {
  accessToken = null;
  refreshToken = null;
  await writeSecret(REFRESH_KEY, null);
  if (notify) signedOutListeners.forEach((l) => l());
}

export const currentRefreshToken = () => refreshToken;

type Query = Record<string, string | number | boolean | null | undefined>;

function url(path: string, query?: Query) {
  const q = Object.entries(query ?? {})
    .filter(([, v]) => v !== undefined && v !== null && v !== "")
    .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(String(v))}`)
    .join("&");
  return `${server}${path}${q ? `?${q}` : ""}`;
}

async function send(method: string, path: string, init: { query?: Query; body?: unknown; headers?: Record<string, string> }) {
  let res: Response;
  try {
    res = await fetch(url(path, init.query), {
      method,
      headers: { Accept: "application/json", ...(init.body !== undefined ? { "Content-Type": "application/json" } : {}), ...init.headers },
      body: init.body !== undefined ? JSON.stringify(init.body) : undefined,
    });
  } catch {
    throw new ApiError(0, "NETWORK", "Can't reach the GymG server.");
  }
  if (res.status === 204) return undefined;
  let data: unknown = undefined;
  try {
    data = await res.json();
  } catch {
    // An empty or non-JSON body; handled by status below.
  }
  if (!res.ok) {
    const e = (data as { error?: { code?: string; message?: string; details?: unknown[] } } | undefined)?.error;
    const retry = Number(res.headers.get("Retry-After"));
    throw new ApiError(res.status, e?.code ?? `HTTP_${res.status}`, e?.message ?? "Something went wrong.", e?.details ?? [], Number.isFinite(retry) && retry > 0 ? retry : undefined);
  }
  return data;
}

/** One refresh at a time: refresh tokens are single-use, so parallel refreshes would invalidate each other. */
export function refreshSession(): Promise<AuthResponse> {
  if (refreshing) return refreshing;
  const token = refreshToken;
  refreshing = (async () => {
    if (!token) throw new ApiError(401, "INVALID_REFRESH_TOKEN", "Signed out.");
    try {
      const auth = (await send("POST", "/api/v1/auth/refresh", { body: { refresh_token: token } })) as AuthResponse;
      await adoptSession(auth);
      return auth;
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) await dropSession();
      throw e;
    }
  })().finally(() => {
    refreshing = null;
  });
  return refreshing;
}

export interface RequestOptions {
  query?: Query;
  body?: unknown;
  /** false for the public sign-in calls. */
  auth?: boolean;
  /** Writes carry a key so a retry is applied once; pass a key to reuse it across your own retries. */
  idempotencyKey?: string | false;
}

export async function api<T>(method: "GET" | "POST" | "PUT" | "PATCH" | "DELETE", path: string, options: RequestOptions = {}): Promise<T> {
  const needsAuth = options.auth !== false;
  const headers: Record<string, string> = {};
  if (method !== "GET" && needsAuth && options.idempotencyKey !== false) headers["Idempotency-Key"] = options.idempotencyKey || newKey();
  const run = async () => {
    if (needsAuth) {
      if (!accessToken) await refreshSession();
      headers.Authorization = `Bearer ${accessToken}`;
    }
    return send(method, path, { query: options.query, body: options.body, headers });
  };
  try {
    return (await run()) as T;
  } catch (e) {
    const expired = e instanceof ApiError && e.status === 401 && (e.code === "UNAUTHORIZED" || e.code === "INVALID_ACCESS_TOKEN");
    if (!needsAuth || !expired) throw e;
    accessToken = null;
    // The same Idempotency-Key is reused, so a write that did land is replayed, not repeated.
    return (await run()) as T;
  }
}

/** What to tell the person, in their words. */
export function explain(e: unknown, fallback = "That didn't work. Try again."): string {
  if (!(e instanceof ApiError)) return fallback;
  switch (e.code) {
    case "NETWORK":
      return "Can't reach the GymG server. Check your connection.";
    case "INVALID_CREDENTIALS":
      return "Wrong email or password.";
    case "EMAIL_ALREADY_REGISTERED":
      return "That email already has an account.";
    case "RATE_LIMITED":
      return e.retryAfter ? `Too many tries. Wait ${e.retryAfter} seconds.` : "Too many tries. Wait a minute.";
    case "EXERCISE_ALREADY_EXISTS":
      return "You already have an exercise with that name.";
    case "BUILT_IN_READ_ONLY":
      return "Built-in exercises can't be changed.";
    case "SESSION_PAUSED":
      return "The workout is paused. Resume to log sets.";
    case "SESSION_EMPTY":
      return "Log at least one set first.";
    case "SESSION_INCOMPLETE":
      return "Some planned sets are still open.";
    case "PLANNED_SET_ALREADY_LOGGED":
      return "That set is already logged.";
    case "LOGGED_PLAN_IMMUTABLE":
    case "CANNOT_DELETE_LOGGED_PLAN":
      return "Undo the logged set before changing it.";
    case "CANNOT_DELETE_PERFORMED_EXERCISE":
      return "Undo its logged sets before removing this exercise.";
    case "SUGGESTION_NOT_PENDING":
    case "SUGGESTION_NOT_ACCEPTED":
      return "That suggestion was already handled.";
    case "INVALID_DATE_RANGE":
      return "The start date is after the end date.";
    case "VALIDATION_ERROR":
      return "Some of that wasn't accepted. Check the values.";
    default:
      if (e.status === 409 && /VERSION_CONFLICT|CONCURRENT_MODIFICATION/.test(e.code)) return "This changed on another device. Showing the latest.";
      if (e.status === 404) return "That's no longer there.";
      return fallback;
  }
}

export const isConflict = (e: unknown) => e instanceof ApiError && e.status === 409 && /VERSION_CONFLICT|CONCURRENT_MODIFICATION/.test(e.code);
