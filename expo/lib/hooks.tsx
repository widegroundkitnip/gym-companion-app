import { useQuery, useQueryClient } from "@tanstack/react-query";
import { router } from "expo-router";
import { useCallback, useState } from "react";

import { useToast } from "@/components/ui/Toast";

import { explain } from "./api/client";
import * as gym from "./api/endpoints";
import type { WorkoutSession } from "./api/types";

/** A session with the moment this phone received it, so a running clock can be drawn from its duration. */
export type Stamped = WorkoutSession & { clientAt: number };
export const stamp = (s: WorkoutSession): Stamped => ({ ...s, clientAt: Date.now() });
export const startedOnPhone = (s: Stamped) => new Date(s.clientAt - (s.duration_seconds ?? 0) * 1000);

export const useActiveSession = () =>
  useQuery({
    queryKey: ["sessions", "active"],
    queryFn: async () => {
      const s = (await gym.sessions.list({ status: "active", limit: 1 })).items[0];
      return s ? stamp(s) : null;
    },
  });
export const useSession = (id: string) => useQuery({ queryKey: ["session", id], queryFn: async () => stamp(await gym.sessions.get(id)) });
export const useTemplates = () => useQuery({ queryKey: ["templates"], queryFn: gym.templates.all });
export const useFolders = () => useQuery({ queryKey: ["folders"], queryFn: async () => (await gym.folders.list()).items });
export const usePrefs = () => useQuery({ queryKey: ["preferences"], queryFn: gym.account.preferences });

/** Starts a workout, or takes the person to the one already in progress. */
export function useStartWorkout() {
  const client = useQueryClient();
  const toast = useToast();
  const [starting, setStarting] = useState<string | null>(null);
  const start = useCallback(
    async (templateId: string | null, name?: string) => {
      if (starting) return;
      setStarting(templateId ?? "quick");
      try {
        const existing = (await gym.sessions.list({ status: "active", limit: 1 })).items[0];
        if (existing) {
          toast.show({ message: "You have a workout in progress" });
          router.push(`/workout/${existing.id}`);
          return;
        }
        const session = await gym.sessions.start(templateId ? { template_id: templateId } : { template_id: null, ...(name ? { name } : {}) });
        client.setQueryData(["session", session.id], stamp(session));
        client.invalidateQueries({ queryKey: ["sessions"] });
        router.push(`/workout/${session.id}`);
      } catch (e) {
        toast.show({ message: explain(e, "Couldn't start the workout.") });
      } finally {
        setStarting(null);
      }
    },
    [client, starting, toast],
  );
  return { start, starting };
}

/** Runs a write, says what went wrong in plain words, and reports whether it worked. */
export function useAct() {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const act = useCallback(
    async <R,>(run: () => Promise<R>, fallback?: string): Promise<R | undefined> => {
      setBusy(true);
      try {
        return await run();
      } catch (e) {
        toast.show({ message: explain(e, fallback) });
        return undefined;
      } finally {
        setBusy(false);
      }
    },
    [toast],
  );
  return { act, busy };
}
