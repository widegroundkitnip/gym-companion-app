import { useInfiniteQuery, useQuery, useQueryClient } from "@tanstack/react-query";
import { router } from "expo-router";
import { useState } from "react";
import { View } from "react-native";

import { BigButton, Chips, Display, GroundRow, ListScreen, Nothing, Problem, SectionTitle, SkeletonRows, Stat, TabTitle } from "@/components/gym/kit";
import { TrendLine } from "@/components/gym/TrendLine";
import { SegmentedControl } from "@/components/native";
import { Text } from "@/components/ui/Text";
import { useToast } from "@/components/ui/Toast";
import * as gym from "@/lib/api/endpoints";
import type { BodyMetric, Cardio, GymVisit } from "@/lib/api/types";
import { useAuth } from "@/lib/auth";
import { formatDay, thousands, titleCase } from "@/lib/format";
import { useAct } from "@/lib/hooks";
import { formatDistance, formatDuration, formatWeight, kgToDisplay, toDateKey, trim, weightUnit } from "@/lib/units";

type Tab = "overview" | "body" | "cardio" | "visits";
type Span = "30" | "90" | "365" | "all";
type RowItem = { key: string; title: string; detail: string; href: string };

const spanRange = (span: Span) => {
  if (span === "all") return {};
  const d = new Date();
  d.setDate(d.getDate() - Number(span));
  return { start: toDateKey(d), end: toDateKey(new Date()) };
};

export default function ProgressScreen() {
  const { units } = useAuth();
  const client = useQueryClient();
  const toast = useToast();
  const { act, busy } = useAct();
  const [tab, setTab] = useState<Tab>("overview");
  const [span, setSpan] = useState<Span>("30");
  const range = spanRange(span);

  const overview = useQuery({ queryKey: ["stats", "overview", span], queryFn: () => gym.stats.overview(range), enabled: tab === "overview" });
  const muscles = useQuery({ queryKey: ["stats", "muscles", span], queryFn: () => gym.stats.muscles(range), enabled: tab === "overview" });
  const summary = useQuery({ queryKey: ["summary", span], queryFn: () => gym.stats.summary(range), enabled: tab === "overview" });

  const paged = <R,>(name: string, fn: (q: { cursor?: string; limit: number }) => Promise<{ items: R[]; has_more: boolean; next_cursor: string | null }>, on: boolean) =>
    // eslint-disable-next-line react-hooks/rules-of-hooks
    useInfiniteQuery({
      queryKey: [name],
      enabled: on,
      initialPageParam: undefined as string | undefined,
      queryFn: ({ pageParam }) => fn({ cursor: pageParam, limit: 50 }),
      getNextPageParam: (last) => (last.has_more ? (last.next_cursor ?? undefined) : undefined),
    });
  const body = paged<BodyMetric>("metrics", gym.metrics.list, tab === "body");
  const cardio = paged<Cardio>("cardio", gym.cardio.list, tab === "cardio");
  const visits = paged<GymVisit>("visits", gym.visits.list, tab === "visits");
  const current = tab === "body" ? body : tab === "cardio" ? cardio : tab === "visits" ? visits : null;

  const bodyItems = body.data?.pages.flatMap((p) => p.items) ?? [];
  const cardioItems = cardio.data?.pages.flatMap((p) => p.items) ?? [];
  const visitItems = visits.data?.pages.flatMap((p) => p.items) ?? [];
  const rows: RowItem[] =
    tab === "body"
      ? bodyItems.map((m) => ({
          key: m.id,
          title: m.weight != null ? formatWeight(m.weight, units) : formatDay(m.recorded_on),
          detail: [m.weight != null ? formatDay(m.recorded_on) : null, m.body_fat_percent != null ? `${trim(m.body_fat_percent, 1)}% body fat` : null].filter(Boolean).join(" · ") || "Measurements",
          href: `/metric/edit?id=${m.id}`,
        }))
      : tab === "cardio"
        ? cardioItems.map((x) => ({
            key: x.id,
            title: titleCase(x.activity_type),
            detail: [formatDay(x.recorded_on), formatDuration(x.duration_seconds), x.distance_km != null ? formatDistance(x.distance_km, units) : null].filter(Boolean).join(" · "),
            href: `/cardio/edit?id=${x.id}`,
          }))
        : tab === "visits"
          ? visitItems.map((v) => ({ key: v.id, title: formatDay(v.visited_on), detail: v.notes || "Gym visit", href: `/visit/edit?id=${v.id}` }))
          : [];

  const weights = bodyItems.filter((m) => m.weight != null).map((m) => kgToDisplay(m.weight as number, units)).reverse();
  const today = toDateKey(new Date());
  const checkedIn = visitItems.some((v) => v.visited_on === today);
  const ranked = Object.entries(muscles.data?.by_primary_muscle ?? {}).sort((a, b) => b[1].working_sets - a[1].working_sets);
  const top = ranked[0]?.[1].working_sets ?? 1;

  const checkIn = async () => {
    const visit = await act(() => gym.visits.create({ visited_on: today }), "Couldn't check in.");
    if (!visit) return;
    client.invalidateQueries({ queryKey: ["visits"] });
    client.invalidateQueries({ queryKey: ["summary"] });
    toast.show({
      message: "Checked in today",
      action: {
        label: "Undo",
        onPress: async () => {
          await gym.visits.remove(visit.id, visit.version).catch(() => undefined);
          client.invalidateQueries({ queryKey: ["visits"] });
          client.invalidateQueries({ queryKey: ["summary"] });
        },
      },
    });
  };

  return (
    <ListScreen
      tab
      header={false}
      data={rows}
      keyExtractor={(r) => r.key}
      refreshing={!!current?.isRefetching && !current.isFetchingNextPage}
      onRefresh={() => (current ? current.refetch() : (overview.refetch(), muscles.refetch(), summary.refetch()))}
      onEndReached={() => current?.hasNextPage && !current.isFetchingNextPage && current.fetchNextPage()}
      ListHeaderComponent={
        <View>
          <TabTitle>Progress</TabTitle>
          <SegmentedControl
            value={tab}
            onChange={setTab}
            options={[
              { label: "Overview", value: "overview" },
              { label: "Body", value: "body" },
              { label: "Cardio", value: "cardio" },
              { label: "Visits", value: "visits" },
            ]}
          />
          {tab === "overview" ? (
            <View className="mt-inset">
              <Chips
                value={span}
                onChange={setSpan}
                options={[
                  { value: "30", label: "30 days" },
                  { value: "90", label: "90 days" },
                  { value: "365", label: "Year" },
                  { value: "all", label: "All time" },
                ]}
              />
              {overview.isLoading ? (
                <View className="mt-inset">
                  <SkeletonRows count={3} />
                </View>
              ) : overview.isError || !overview.data ? (
                <View className="mt-inset">
                  <Problem message="Couldn't load your numbers." onRetry={() => overview.refetch()} />
                </View>
              ) : (
                <>
                  <View className="mt-group flex-row items-baseline gap-stack">
                    <Display size={96} className="text-primary">
                      {thousands(kgToDisplay(overview.data.total_volume_kg, units))}
                    </Display>
                    <Text className="text-[17px] font-semibold text-muted-foreground">{weightUnit(units)} lifted</Text>
                  </View>
                  <View className="mt-inset flex-row gap-item">
                    <Stat value={String(overview.data.total_workouts)} label="Workouts" />
                    <Stat value={String(overview.data.total_working_sets)} label="Working sets" />
                    <Stat value={thousands(overview.data.total_reps)} label="Reps" />
                  </View>
                  <View className="mt-inset flex-row gap-item">
                    <Stat value={formatDuration(overview.data.total_duration_seconds)} label="Time training" />
                    <Stat value={summary.data ? String(summary.data.gym_visits) : "–"} label="Gym visits" />
                    <Stat value={summary.data ? String(summary.data.cardio_sessions) : "–"} label="Cardio" />
                  </View>
                  {overview.data.saved_incomplete_workouts > 0 || overview.data.unclassified_sets > 0 ? (
                    <Text className="mt-item text-[13px] text-muted-foreground">
                      {[
                        overview.data.saved_incomplete_workouts > 0 ? `${overview.data.saved_incomplete_workouts} saved incomplete` : null,
                        overview.data.unclassified_sets > 0 ? `${overview.data.unclassified_sets} extra sets outside the plan` : null,
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </Text>
                  ) : null}
                  <SectionTitle>Muscles worked</SectionTitle>
                  {ranked.length ? (
                    <View className="gap-item">
                      {ranked.map(([name, m]) => (
                        <View key={name} accessible accessibilityLabel={`${titleCase(name)}, ${m.working_sets} sets, ${Math.round(m.percentage_of_total_working_sets)} percent`}>
                          <View className="flex-row items-baseline justify-between">
                            <Text className="text-[17px]">{titleCase(name)}</Text>
                            <Text className="text-[13px] text-muted-foreground">
                              {m.working_sets} sets · {Math.round(m.percentage_of_total_working_sets)}%
                            </Text>
                          </View>
                          <View className="mt-inline h-[8px] overflow-hidden rounded-full bg-secondary">
                            <View className="h-[8px] rounded-full bg-primary" style={{ width: `${Math.max(3, (m.working_sets / top) * 100)}%` }} />
                          </View>
                        </View>
                      ))}
                    </View>
                  ) : (
                    <Nothing line="Finish a workout in this period to see which muscles you trained." />
                  )}
                </>
              )}
            </View>
          ) : (
            <View className="mt-inset">
              {tab === "body" && weights.length ? (
                <View className="mb-inset">
                  <View className="flex-row items-baseline gap-stack">
                    <Display size={96}>{trim(weights[weights.length - 1])}</Display>
                    <Text className="text-[17px] font-semibold text-muted-foreground">{weightUnit(units)} · latest</Text>
                  </View>
                  {weights.length > 1 ? <TrendLine values={weights} label={`Body weight over ${weights.length} entries, latest ${weights[weights.length - 1]}`} /> : null}
                </View>
              ) : null}
              {tab === "body" ? <BigButton label="Log measurements" icon="plus" onPress={() => router.push("/metric/edit")} /> : null}
              {tab === "cardio" ? <BigButton label="Log cardio" icon="plus" onPress={() => router.push("/cardio/edit")} /> : null}
              {tab === "visits" ? (
                <View className="gap-item">
                  <BigButton label={checkedIn ? "Checked in today" : "Check in today"} icon="checkmark" disabled={checkedIn} busy={busy} onPress={checkIn} />
                  <BigButton label="Add another day" variant="quiet" onPress={() => router.push("/visit/edit")} />
                </View>
              ) : null}
              <View className="mt-inset">
                {current?.isLoading ? <SkeletonRows /> : null}
                {current?.isError ? <Problem message="Couldn't load this list." onRetry={() => current.refetch()} /> : null}
                {current?.data && !rows.length ? (
                  <Nothing line={tab === "body" ? "Your weigh-ins and measurements will be listed here." : tab === "cardio" ? "Your runs, rides and other cardio will be listed here." : "Days you went to the gym will be listed here."} />
                ) : null}
              </View>
            </View>
          )}
        </View>
      }
      renderItem={({ item }) => <GroundRow title={item.title} detail={item.detail} onPress={() => router.push(item.href as never)} />}
    />
  );
}
