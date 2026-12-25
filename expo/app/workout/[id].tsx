import { useQuery, useQueryClient } from "@tanstack/react-query";
import { router, Stack, useLocalSearchParams } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { Pressable, View } from "react-native";

import { BigButton, Chips, Confirm, Display, Group, Icon, IconButton, Problem, Row, Screen, Sheet, SkeletonRows, TextAction } from "@/components/gym/kit";
import { SetLabelMark } from "@/components/gym/PlanEditor";
import { SessionNotesSheet, SetLogSheet } from "@/components/gym/SetLogSheet";
import { Countdown, HeaderActions, LiveTime } from "@/components/native";
import { Input } from "@/components/ui/Input";
import { Text } from "@/components/ui/Text";
import { useToast } from "@/components/ui/Toast";
import { explain } from "@/lib/api/client";
import * as gym from "@/lib/api/endpoints";
import { type Difficulty, itemLogs, itemName, itemPlan, type PlannedSet, previousSets, type SessionItem, sessionTitle, type SetLog, type WorkoutSession } from "@/lib/api/types";
import { useAuth } from "@/lib/auth";
import { describeSet } from "@/lib/format";
import { success, tick } from "@/lib/haptics";
import { type Stamped, stamp, startedOnPhone, usePrefs, useSession } from "@/lib/hooks";
import { askForExercises } from "@/lib/picker";
import { fonts, useThemeColors } from "@/lib/theme";
import { displayToKg, formatClock, kgToDisplay, parseDecimal, parseDuration, trim, type UnitSystem, weightUnit } from "@/lib/units";
import { cn } from "@/lib/utils";

type Entry = { weight: string; reps: string; time: string };
const planRow = (p: PlannedSet, position: number) => ({
  id: p.id,
  position,
  label: p.label,
  weight: p.weight ?? null,
  reps: p.reps ?? null,
  duration_seconds: p.duration_seconds ?? null,
  distance: p.distance ?? null,
});

export default function WorkoutScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const c = useThemeColors();
  const { units } = useAuth();
  const client = useQueryClient();
  const toast = useToast();
  const prefs = usePrefs();
  const q = useSession(id);
  const session = q.data;
  const key = ["session", id];

  const [entries, setEntries] = useState<Record<string, Entry>>({});
  const [pending, setPending] = useState<Record<string, boolean>>({});
  const [working, setWorking] = useState(false);
  const [editing, setEditing] = useState<{ item: SessionItem; log: SetLog } | null>(null);
  const [setMenu, setSetMenu] = useState<{ item: SessionItem; planned: PlannedSet } | null>(null);
  const [itemMenu, setItemMenu] = useState<SessionItem | null>(null);
  const [notesOpen, setNotesOpen] = useState(false);
  const [finishOpen, setFinishOpen] = useState(false);
  const [discardOpen, setDiscardOpen] = useState(false);
  const [lastLogged, setLastLogged] = useState<{ itemId: string; log: SetLog } | null>(null);

  // Every write needs the version the last one produced, so writes run one after another.
  const chain = useRef<Promise<unknown>>(Promise.resolve());
  const run = (fn: (s: Stamped) => Promise<WorkoutSession | void>, fallback?: string) => {
    const next = chain.current.then(async () => {
      const cur = client.getQueryData<Stamped>(key);
      if (!cur) return false;
      setWorking(true);
      try {
        const out = await fn(cur);
        if (out) client.setQueryData(key, stamp(out));
        return true;
      } catch (e) {
        toast.show({ message: explain(e, fallback) });
        await q.refetch();
        return false;
      } finally {
        setWorking(false);
      }
    });
    chain.current = next;
    return next;
  };

  useEffect(() => {
    if (session && session.status !== "active") router.replace(`/session/${session.id}`);
  }, [session]);

  if (!session || session.status !== "active")
    return (
      <Screen>
        <Stack.Screen options={{ title: "Workout" }} />
        {q.isError ? <Problem message="Couldn't load this workout." onRetry={() => q.refetch()} /> : <SkeletonRows />}
      </Screen>
    );

  const paused = !!session.is_paused;
  const items = [...session.items].sort((a, b) => a.position - b.position);
  const restEnd = session.rest_ends_at ? new Date(session.rest_ends_at) : null;
  const resting = !!restEnd && restEnd.getTime() > Date.now() && !paused;
  const loggedCount = items.reduce((n, i) => n + itemLogs(i).length, 0);
  const openCount = items.reduce((n, i) => n + itemPlan(i).filter((p) => !(i.skipped_set_ids ?? []).includes(p.id) && !itemLogs(i).some((l) => l.planned_set_id === p.id)).length, 0);

  const logSet = (item: SessionItem, planned: PlannedSet, entry: Entry) => {
    const w = entry.weight.trim() ? parseDecimal(entry.weight) : null;
    const r = entry.reps.trim() ? parseDecimal(entry.reps) : null;
    const t = entry.time.trim() ? parseDuration(entry.time) : null;
    if (r != null && (!Number.isInteger(r) || r < 1 || r > 1000)) return toast.show({ message: "Reps must be a whole number from 1 to 1000." });
    if (w == null && r == null && t == null && planned.distance == null) return toast.show({ message: "Enter a weight, reps or a time first." });
    if (paused) return toast.show({ message: "The workout is paused. Resume to log sets." });
    tick();
    setPending((p) => ({ ...p, [planned.id]: true }));
    const rest = item.rest_seconds ?? planned.rest_seconds ?? prefs.data?.default_rest_seconds ?? 90;
    run(async (s) => {
      const log = await gym.sessions.logSet(s.id, item.id, {
        expected_version: s.version,
        planned_set_id: planned.id,
        ...(w != null ? { weight: displayToKg(w, units) } : {}),
        ...(r != null ? { reps: r } : {}),
        ...(t != null ? { duration_seconds: t } : {}),
        ...(planned.distance != null ? { distance: planned.distance } : {}),
      });
      setLastLogged({ itemId: item.id, log });
      const version = log.session_version ?? s.version + 1;
      return rest > 0 ? gym.sessions.rest(s.id, { expected_version: version, remaining_seconds: rest }) : gym.sessions.get(s.id);
    }, "Couldn't log that set.").finally(() => setPending(({ [planned.id]: _, ...p }) => p));
  };

  const rate = (difficulty: Difficulty) => {
    const last = lastLogged;
    if (!last) return;
    tick();
    setLastLogged(null);
    run(async (s) => {
      const cur = s.items.find((i) => i.id === last.itemId);
      const log = cur ? itemLogs(cur).find((l) => l.id === last.log.id) : undefined;
      if (!log) return;
      await gym.sessions.editSet(s.id, last.itemId, log.id, {
        expected_version: log.version,
        expected_session_version: s.version,
        difficulty,
        ...(log.weight != null ? { weight: log.weight } : {}),
        ...(log.reps != null ? { reps: log.reps } : {}),
        ...(log.duration_seconds != null ? { duration_seconds: log.duration_seconds } : {}),
        ...(log.distance != null ? { distance: log.distance } : {}),
      });
      return gym.sessions.get(s.id);
    }, "Couldn't save how it felt.");
  };

  const putItems = (next: (SessionItem | { exercise_id: string; sets: object[] })[], fallback: string) =>
    run(
      (s) =>
        gym.sessions.putItems(s.id, {
          expected_version: s.version,
          items: next.map((i, position) => ("id" in i ? { id: i.id, position } : { exercise_id: i.exercise_id, position, sets: i.sets })),
        }),
      fallback,
    );

  const addExercises = () => {
    askForExercises((picked) =>
      putItems(
        [
          ...items,
          ...picked.map((e) => ({
            exercise_id: e.id,
            sets: e.training_type === "cardio" ? [{ position: 0, label: "timed", duration_seconds: 600 }] : [0, 1, 2].map((position) => ({ position, label: "normal", reps: 10 })),
          })),
        ],
        "Couldn't add the exercises.",
      ),
    );
    router.push("/exercise-picker");
  };

  const finish = (mode: "complete" | "save", v: { notes: string | null; effort_rpe: number | null }) =>
    run(async (s) => {
      let version = s.version;
      if (v.notes !== (s.notes ?? null) || v.effort_rpe !== (s.effort_rpe ?? null)) {
        const body: { expected_version: number; notes?: string | null; effort_rpe?: number } = { expected_version: version };
        if (v.notes !== (s.notes ?? null)) body.notes = v.notes;
        if (v.effort_rpe != null) body.effort_rpe = v.effort_rpe;
        version = (await gym.sessions.patch(s.id, body)).version;
      }
      const done = mode === "complete" ? await gym.sessions.complete(s.id, version) : await gym.sessions.saveIncomplete(s.id, version);
      success();
      setFinishOpen(false);
      client.invalidateQueries({ queryKey: ["sessions"] });
      client.invalidateQueries({ queryKey: ["summary"] });
      client.invalidateQueries({ queryKey: ["stats"] });
      client.invalidateQueries({ queryKey: ["previous"] });
      client.setQueryData(key, stamp(done));
      router.replace(`/session/${s.id}?done=1`);
    }, "Couldn't finish the workout.");

  return (
    <Screen
      footer={
        <>
          {lastLogged && !paused ? (
            <View className="flex-row items-center gap-stack">
              <Text className="flex-1 text-[15px] text-muted-foreground">How was that set?</Text>
              {(["easy", "normal", "hard"] as const).map((d) => (
                <Pressable key={d} accessibilityRole="button" onPress={() => rate(d)} className="min-h-[44px] items-center justify-center rounded-control bg-secondary px-4 active:opacity-70">
                  <Text className="text-[15px] font-semibold">{d === "easy" ? "Easy" : d === "normal" ? "OK" : "Hard"}</Text>
                </Pressable>
              ))}
            </View>
          ) : null}
          {paused ? (
            <BigButton label="Resume workout" icon="play.fill" busy={working} onPress={() => run((s) => gym.sessions.resume(s.id, s.version), "Couldn't resume.")} />
          ) : resting && restEnd ? (
            <View className="flex-row items-center gap-stack">
              <View className="flex-1">
                <Text className="text-[13px] font-semibold text-muted-foreground">Rest</Text>
                <Countdown to={restEnd} size={34} weight="heavy" color={c.primary} onEnd={() => { success(); q.refetch(); }} />
              </View>
              <Pressable accessibilityRole="button" accessibilityLabel="15 seconds less rest" onPress={() => run((s) => gym.sessions.rest(s.id, { expected_version: s.version, adjustment_seconds: -15 }))} className="min-h-[44px] min-w-[52px] items-center justify-center rounded-control bg-secondary active:opacity-70">
                <Text className="font-semibold">−15</Text>
              </Pressable>
              <Pressable accessibilityRole="button" accessibilityLabel="15 seconds more rest" onPress={() => run((s) => gym.sessions.rest(s.id, { expected_version: s.version, adjustment_seconds: 15 }))} className="min-h-[44px] min-w-[52px] items-center justify-center rounded-control bg-secondary active:opacity-70">
                <Text className="font-semibold">+15</Text>
              </Pressable>
              <Pressable accessibilityRole="button" onPress={() => run((s) => gym.sessions.skipRest(s.id, s.version))} className="min-h-[44px] items-center justify-center rounded-control bg-primary px-4 active:opacity-80">
                <Text className="font-semibold text-primary-foreground">Skip</Text>
              </Pressable>
            </View>
          ) : (
            <BigButton label="Finish" icon="checkmark" variant={openCount === 0 && loggedCount > 0 ? "primary" : "quiet"} onPress={() => setFinishOpen(true)} />
          )}
        </>
      }
    >
      <Stack.Screen options={{ title: sessionTitle(session) }} />
      <HeaderActions
        actions={[
          paused
            ? { icon: "play.fill", label: "Resume", onPress: () => run((s) => gym.sessions.resume(s.id, s.version), "Couldn't resume.") }
            : { icon: "pause.fill", label: "Pause", onPress: () => run((s) => gym.sessions.pause(s.id, s.version), "Couldn't pause.") },
          {
            icon: "ellipsis.circle",
            label: "More",
            menu: [
              { label: "Add exercises", icon: "plus", onPress: addExercises },
              { label: "Notes", icon: "note.text", onPress: () => setNotesOpen(true) },
              { label: "Discard workout", icon: "trash", destructive: true, onPress: () => setDiscardOpen(true) },
            ],
          },
        ]}
      />

      <View className="flex-row items-end justify-between">
        <View>
          <Text className={cn("text-[13px] font-semibold", paused ? "text-destructive" : "text-muted-foreground")}>{paused ? "Paused" : "Elapsed"}</Text>
          {paused ? (
            <Display size={64}>{formatClock(session.duration_seconds ?? 0)}</Display>
          ) : (
            <View style={{ minHeight: 74, justifyContent: "center" }}>
              <LiveTime date={startedOnPhone(session)} format="timer" size={64} weight="heavy" />
            </View>
          )}
        </View>
        <View className="items-end pb-stack">
          <Display size={34} className="text-primary">
            {loggedCount}
          </Display>
          <Text className="text-[13px] text-muted-foreground">{openCount ? `sets · ${openCount} to go` : "sets done"}</Text>
        </View>
      </View>

      {!items.length ? (
        <View className="mt-group gap-item">
          <Text className="text-[17px] text-muted-foreground">Add what you're training today.</Text>
          <BigButton label="Add exercises" icon="plus" onPress={addExercises} />
        </View>
      ) : null}

      {items.map((item) => (
        <ItemBlock
          key={item.id}
          item={item}
          units={units}
          showPrevious={prefs.data?.previous_value_mode !== "none"}
          entries={entries}
          pending={pending}
          disabled={paused}
          onEntry={(pid, e) => setEntries((all) => ({ ...all, [pid]: e }))}
          onLog={(p, e) => logSet(item, p, e)}
          onSetMenu={(planned) => setSetMenu({ item, planned })}
          onEdit={(log) => setEditing({ item, log })}
          onMenu={() => setItemMenu(item)}
          onUnskip={(p) => run((s) => gym.sessions.skip(s.id, item.id, p.id, { expected_version: s.version, skipped: false }), "Couldn't bring the set back.")}
          onAddSet={() => {
            const plan = itemPlan(item);
            const last = plan[plan.length - 1];
            run(
              (s) =>
                gym.sessions.putPlan(s.id, item.id, {
                  expected_version: s.version,
                  sets: [...plan.map(planRow), { position: plan.length, label: last?.label === "warmup" || !last ? "normal" : last.label, weight: last?.weight ?? null, reps: last?.reps ?? (last?.duration_seconds ? null : 10), duration_seconds: last?.duration_seconds ?? null, distance: last?.distance ?? null }],
                }),
              "Couldn't add a set.",
            );
          }}
        />
      ))}
      {items.length ? (
        <View className="mt-group">
          <BigButton label="Add exercises" icon="plus" variant="quiet" onPress={addExercises} />
        </View>
      ) : null}

      <Sheet open={!!setMenu} onClose={() => setSetMenu(null)} title="This set">
        <Group>
          <Row
            title="Skip this set"
            detail="Counts as dealt with, so you can still finish."
            icon="forward"
            onPress={() => {
              const m = setMenu;
              setSetMenu(null);
              if (m) run((s) => gym.sessions.skip(s.id, m.item.id, m.planned.id, { expected_version: s.version, skipped: true }), "Couldn't skip the set.");
            }}
          />
          {setMenu && itemPlan(setMenu.item).length > 1 ? (
            <Row
              title="Remove from today's plan"
              icon="trash"
              destructive
              onPress={() => {
                const m = setMenu;
                setSetMenu(null);
                if (m) run((s) => gym.sessions.putPlan(s.id, m.item.id, { expected_version: s.version, sets: itemPlan(m.item).filter((p) => p.id !== m.planned.id).map(planRow) }), "Couldn't remove the set.");
              }}
            />
          ) : null}
        </Group>
      </Sheet>

      <Sheet open={!!itemMenu} onClose={() => setItemMenu(null)} title={itemMenu ? itemName(itemMenu) : undefined}>
        {itemMenu ? (
          <Group>
            {itemMenu.exercise_id ? <Row title="Exercise details" icon="info.circle" onPress={() => { const e = itemMenu.exercise_id; setItemMenu(null); router.push(`/exercise/${e}`); }} /> : null}
            {items[0]?.id !== itemMenu.id ? (
              <Row title="Move up" icon="arrow.up" onPress={() => { const n = items.findIndex((i) => i.id === itemMenu.id); const next = [...items]; next.splice(n - 1, 0, ...next.splice(n, 1)); setItemMenu(null); putItems(next, "Couldn't reorder."); }} />
            ) : null}
            {items[items.length - 1]?.id !== itemMenu.id ? (
              <Row title="Move down" icon="arrow.down" onPress={() => { const n = items.findIndex((i) => i.id === itemMenu.id); const next = [...items]; next.splice(n + 1, 0, ...next.splice(n, 1)); setItemMenu(null); putItems(next, "Couldn't reorder."); }} />
            ) : null}
            <Row title="Remove from this workout" icon="trash" destructive onPress={() => { const gone = itemMenu.id; setItemMenu(null); putItems(items.filter((i) => i.id !== gone), "Couldn't remove the exercise."); }} />
          </Group>
        ) : null}
      </Sheet>

      <SetLogSheet
        log={editing?.log ?? null}
        units={units}
        busy={working}
        onClose={() => setEditing(null)}
        onSave={(patch) => {
          const e = editing;
          setEditing(null);
          if (e) run(async (s) => (await gym.sessions.editSet(s.id, e.item.id, e.log.id, { expected_version: e.log.version, expected_session_version: s.version, ...patch }), gym.sessions.get(s.id)), "Couldn't change the set.");
        }}
        onUndo={() => {
          const e = editing;
          setEditing(null);
          if (lastLogged?.log.id === e?.log.id) setLastLogged(null);
          if (e) run(async (s) => (await gym.sessions.undoSet(s.id, e.item.id, e.log.id, e.log.version, s.version), gym.sessions.get(s.id)), "Couldn't undo the set.");
        }}
      />

      <SessionNotesSheet
        open={notesOpen}
        notes={session.notes}
        rpe={session.effort_rpe}
        busy={working}
        onClose={() => setNotesOpen(false)}
        onSave={(v) => {
          setNotesOpen(false);
          run((s) => gym.sessions.patch(s.id, { expected_version: s.version, notes: v.notes, ...(v.effort_rpe != null ? { effort_rpe: v.effort_rpe } : {}) }), "Couldn't save the notes.");
        }}
      />

      <SessionNotesSheet
        open={finishOpen}
        title={loggedCount === 0 ? "Nothing logged yet" : openCount ? "Sets still open" : "Finish workout"}
        notes={session.notes}
        rpe={session.effort_rpe}
        busy={working}
        saveLabel={openCount ? "Save as incomplete" : "Finish workout"}
        onClose={() => setFinishOpen(false)}
        onSave={(v) => {
          if (loggedCount === 0) return toast.show({ message: "Log at least one set first." });
          finish(openCount ? "save" : "complete", v);
        }}
      >
        <Text className="text-[17px] leading-[22px] text-muted-foreground">
          {loggedCount === 0
            ? "Log at least one set to save this workout, or discard it from the menu."
            : openCount
              ? `${openCount} planned ${openCount === 1 ? "set is" : "sets are"} not logged. Skip them to finish it as complete, or save it as it is.`
              : `${loggedCount} sets in ${formatClock(session.duration_seconds ?? 0)}.`}
        </Text>
      </SessionNotesSheet>

      <Confirm
        open={discardOpen}
        title="Discard workout?"
        message="Everything logged in this workout is erased."
        confirmLabel="Discard workout"
        busy={working}
        onClose={() => setDiscardOpen(false)}
        onConfirm={() =>
          run(async (s) => {
            await gym.sessions.discard(s.id, s.version);
            setDiscardOpen(false);
            client.invalidateQueries({ queryKey: ["sessions"] });
            client.removeQueries({ queryKey: key });
            router.back();
          }, "Couldn't discard the workout.")
        }
      />
    </Screen>
  );
}

function ItemBlock({
  item,
  units,
  showPrevious,
  entries,
  pending,
  disabled,
  onEntry,
  onLog,
  onSetMenu,
  onEdit,
  onMenu,
  onUnskip,
  onAddSet,
}: {
  item: SessionItem;
  units: UnitSystem;
  showPrevious: boolean;
  entries: Record<string, Entry>;
  pending: Record<string, boolean>;
  disabled: boolean;
  onEntry: (plannedId: string, e: Entry) => void;
  onLog: (p: PlannedSet, e: Entry) => void;
  onSetMenu: (p: PlannedSet) => void;
  onEdit: (log: SetLog) => void;
  onMenu: () => void;
  onUnskip: (p: PlannedSet) => void;
  onAddSet: () => void;
}) {
  const c = useThemeColors();
  const previous = useQuery({ queryKey: ["previous", item.exercise_id], queryFn: () => gym.exercises.previous(item.exercise_id as string), enabled: showPrevious && !!item.exercise_id });
  const before = previousSets(previous.data);
  const plan = itemPlan(item);
  const logs = itemLogs(item);
  const extras = logs.filter((l) => !plan.some((p) => p.id === l.planned_set_id));
  const skipped = item.skipped_set_ids ?? [];

  return (
    <View className="mt-group">
      <View className="flex-row items-center">
        <View className="flex-1">
          <Display size={28}>{itemName(item)}</Display>
          {before.length ? <Text className="text-[13px] text-muted-foreground">Last time: {before.slice(0, 4).map((l) => describeSet(l, units)).join(", ")}</Text> : null}
          {item.notes ? <Text className="text-[13px] text-muted-foreground">{item.notes}</Text> : null}
        </View>
        <IconButton icon="ellipsis" label={`${itemName(item)} options`} onPress={onMenu} />
      </View>
      {plan.map((p, n) => {
        const log = logs.find((l) => l.planned_set_id === p.id);
        const isSkipped = skipped.includes(p.id);
        const timed = p.duration_seconds != null && p.reps == null;
        if (log)
          return (
            <Pressable key={p.id} accessibilityRole="button" accessibilityLabel={`Set ${n + 1}, logged ${describeSet(log, units)}. Change`} onPress={() => onEdit(log)} className="min-h-[52px] flex-row items-center gap-stack active:opacity-60">
              <SetLabelMark label={p.label} index={n} />
              <Display size={22} className="flex-1 text-primary">
                {describeSet(log, units)}
              </Display>
              {log.difficulty ? <Text className="text-[13px] text-muted-foreground">{log.difficulty === "normal" ? "OK" : log.difficulty === "easy" ? "Easy" : "Hard"}</Text> : null}
              <View className="h-[44px] w-[44px] items-center justify-center">
                <Icon name="checkmark.circle.fill" size={26} color={c.primary} />
              </View>
            </Pressable>
          );
        if (isSkipped)
          return (
            <View key={p.id} className="min-h-[52px] flex-row items-center gap-stack">
              <SetLabelMark label={p.label} index={n} />
              <Text className="flex-1 text-[17px] text-muted-foreground" style={{ textDecorationLine: "line-through" }}>
                {describeSet(p, units)}
              </Text>
              <TextAction label="Bring back" onPress={() => onUnskip(p)} />
            </View>
          );
        const entry = entries[p.id] ?? {
          weight: p.weight != null ? trim(kgToDisplay(p.weight, units)) : before[n]?.weight != null ? trim(kgToDisplay(before[n].weight as number, units)) : "",
          reps: p.reps != null ? String(p.reps) : "",
          time: p.duration_seconds != null ? formatClock(p.duration_seconds) : "",
        };
        const busy = !!pending[p.id];
        return (
          <View key={p.id} className="min-h-[52px] flex-row items-center gap-stack">
            <SetLabelMark label={p.label} index={n} onPress={() => onSetMenu(p)} />
            <View className="flex-1 flex-row items-center gap-inline">
              <Input className="flex-1 px-2 text-center text-[20px]" style={{ fontFamily: fonts.displayBold }} value={entry.weight} onChangeText={(weight) => onEntry(p.id, { ...entry, weight })} keyboardType="decimal-pad" placeholder="–" selectTextOnFocus accessibilityLabel={`${itemName(item)} set ${n + 1} weight in ${weightUnit(units)}`} />
              <Text className="text-[13px] text-muted-foreground">{weightUnit(units)}</Text>
            </View>
            <View className="flex-1 flex-row items-center gap-inline">
              {timed ? (
                <Input className="flex-1 px-2 text-center text-[20px]" style={{ fontFamily: fonts.displayBold }} value={entry.time} onChangeText={(time) => onEntry(p.id, { ...entry, time })} keyboardType="numbers-and-punctuation" placeholder="m:ss" selectTextOnFocus accessibilityLabel={`${itemName(item)} set ${n + 1} time`} />
              ) : (
                <Input className="flex-1 px-2 text-center text-[20px]" style={{ fontFamily: fonts.displayBold }} value={entry.reps} onChangeText={(reps) => onEntry(p.id, { ...entry, reps })} keyboardType="number-pad" placeholder="–" selectTextOnFocus accessibilityLabel={`${itemName(item)} set ${n + 1} reps`} />
              )}
              <Text className="text-[13px] text-muted-foreground">{timed ? "" : "reps"}</Text>
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Log ${itemName(item)} set ${n + 1}`}
              disabled={busy || disabled}
              onPress={() => onLog(p, entry)}
              className={cn("h-[44px] w-[44px] items-center justify-center rounded-full active:opacity-70", busy ? "bg-primary" : "bg-secondary", disabled && "opacity-40")}
            >
              <Icon name="checkmark" size={20} color={busy ? c.primaryForeground : c.foreground} />
            </Pressable>
          </View>
        );
      })}
      {extras.map((log) => (
        <Pressable key={log.id} accessibilityRole="button" onPress={() => onEdit(log)} className="min-h-[52px] flex-row items-center gap-stack active:opacity-60">
          <View className="w-[44px] items-center">
            <Icon name="plus" size={14} color={c.mutedForeground} />
          </View>
          <Display size={22} className="flex-1 text-primary">
            {describeSet(log, units)}
          </Display>
          <Text className="text-[13px] text-muted-foreground">Extra</Text>
        </Pressable>
      ))}
      <View className="mt-inline pl-[52px]">
        <TextAction label="Add set" onPress={onAddSet} />
      </View>
    </View>
  );
}
