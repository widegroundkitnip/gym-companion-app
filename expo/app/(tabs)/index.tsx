import { useQuery } from "@tanstack/react-query";
import { router } from "expo-router";
import { useMemo } from "react";
import { Pressable, View } from "react-native";

import { BigButton, Display, GroundRow, Icon, IconButton, ListScreen, Nothing, Problem, SectionTitle, SkeletonRows, Stat, TabTitle, TextAction } from "@/components/gym/kit";
import { LiveTime } from "@/components/native";
import { Text } from "@/components/ui/Text";
import * as gym from "@/lib/api/endpoints";
import { sessionTitle, type Template } from "@/lib/api/types";
import { useAuth } from "@/lib/auth";
import { useActiveSession, useFolders, useStartWorkout, useTemplates } from "@/lib/hooks";
import { useThemeColors } from "@/lib/theme";
import { formatDistance, toDateKey } from "@/lib/units";

type Entry = { kind: "folder"; id: string; name: string } | { kind: "template"; id: string; template: Template };

function weekStart() {
  const d = new Date();
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return toDateKey(d);
}

export default function TrainScreen() {
  const c = useThemeColors();
  const { user, units } = useAuth();
  const active = useActiveSession();
  const templates = useTemplates();
  const folders = useFolders();
  const { start, starting } = useStartWorkout();
  const range = { start: weekStart(), end: toDateKey(new Date()) };
  const week = useQuery({ queryKey: ["summary", range.start, range.end], queryFn: () => gym.stats.summary(range) });

  const entries = useMemo<Entry[]>(() => {
    const all = templates.data ?? [];
    const out: Entry[] = [];
    for (const f of folders.data ?? []) {
      const inside = all.filter((t) => t.folder_id === f.id);
      if (!inside.length) continue;
      out.push({ kind: "folder", id: `f-${f.id}`, name: f.name });
      inside.forEach((template) => out.push({ kind: "template", id: template.id, template }));
    }
    const known = new Set((folders.data ?? []).map((f) => f.id));
    const loose = all.filter((t) => !t.folder_id || !known.has(t.folder_id));
    if (loose.length) {
      if (out.length) out.push({ kind: "folder", id: "f-none", name: "Unfiled" });
      loose.forEach((template) => out.push({ kind: "template", id: template.id, template }));
    }
    return out;
  }, [templates.data, folders.data]);

  const session = active.data;
  const startedAt = session ? new Date(Date.now() - (session.duration_seconds ?? 0) * 1000) : null;

  return (
    <ListScreen
      tab
      header={false}
      data={entries}
      keyExtractor={(e) => e.id}
      refreshing={templates.isRefetching}
      onRefresh={() => {
        templates.refetch();
        folders.refetch();
        active.refetch();
        week.refetch();
      }}
      ListHeaderComponent={
        <View>
          <TabTitle
            actions={
              <>
                <IconButton icon="bell" label="Reminders" onPress={() => router.push("/reminders")} />
                <IconButton icon="gearshape" label="Settings" onPress={() => router.push("/settings")} />
              </>
            }
          >
            Train
          </TabTitle>
          {session ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Resume ${sessionTitle(session)}`}
              onPress={() => router.push(`/workout/${session.id}`)}
              className="mb-item flex-row items-center gap-item rounded-card bg-primary p-inset active:bg-primary/85"
            >
              <View className="flex-1">
                <Text className="text-[13px] font-semibold text-primary-foreground">{session.is_paused ? "Paused" : "In progress"}</Text>
                <Display size={34} className="text-primary-foreground">
                  {sessionTitle(session)}
                </Display>
              </View>
              {session.is_paused || !startedAt ? null : <LiveTime date={startedAt} format="timer" size={22} weight="bold" color={c.primaryForeground} />}
              <Icon name="chevron.right" size={16} color={c.primaryForeground} />
            </Pressable>
          ) : null}
          <Text className="text-[15px] text-muted-foreground">This week{user ? `, ${user.display_name}` : ""}</Text>
          <View className="mt-stack flex-row gap-item">
            <Stat value={week.data ? String(week.data.completed_workouts) : "–"} label="Workouts" accent />
            <Stat value={week.data ? String(week.data.gym_visits) : "–"} label="Gym visits" />
            <Stat value={week.data ? formatDistance(week.data.cardio_distance_km, units).split(" ")[0] : "–"} unit={units === "imperial" ? "mi" : "km"} label="Cardio" />
          </View>
          <SectionTitle action={<TextAction label="Folders" onPress={() => router.push("/folders")} />}>Workouts</SectionTitle>
          {templates.isLoading ? <SkeletonRows /> : null}
          {templates.isError ? <Problem message="Couldn't load your workouts." onRetry={() => templates.refetch()} /> : null}
          {templates.data && !templates.data.length ? (
            <Nothing line="Your saved workouts will be listed here." action="Create a workout" onPress={() => router.push("/template/edit")} />
          ) : null}
        </View>
      }
      renderItem={({ item }) =>
        item.kind === "folder" ? (
          <View className="flex-row items-center gap-stack pb-inline pt-inset">
            <Icon name="folder" size={14} color={c.mutedForeground} />
            <Text className="text-[13px] font-semibold uppercase text-muted-foreground">{item.name}</Text>
          </View>
        ) : (
          <GroundRow
            title={item.template.name}
            detail={`${item.template.items.length} ${item.template.items.length === 1 ? "exercise" : "exercises"} · ${item.template.items.reduce((n, i) => n + i.sets.length, 0)} sets`}
            onPress={() => router.push(`/template/${item.template.id}`)}
            trailing={
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Start ${item.template.name}`}
                disabled={!!starting}
                onPress={() => start(item.template.id)}
                className="h-[44px] w-[44px] items-center justify-center rounded-full bg-primary active:bg-primary/80"
              >
                <Icon name="play.fill" size={18} color={c.primaryForeground} />
              </Pressable>
            }
          />
        )
      }
      ListFooterComponent={
        <View className="mt-group gap-item">
          {session ? null : <BigButton label="Quick workout" icon="bolt.fill" variant="quiet" busy={starting === "quick"} onPress={() => start(null)} />}
          <BigButton label="New workout plan" icon="plus" variant="quiet" onPress={() => router.push("/template/edit")} />
        </View>
      }
    />
  );
}
