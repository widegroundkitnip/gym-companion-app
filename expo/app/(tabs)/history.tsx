import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { router } from "expo-router";
import { useMemo, useState } from "react";
import { View } from "react-native";

import { GroundRow, ListScreen, Nothing, Problem, SectionTitle, SkeletonRows, TabTitle, TextAction } from "@/components/gym/kit";
import { type DayMark, dayKey, MonthGrid, type YearMonth } from "@/components/ui/MonthGrid";
import { Text } from "@/components/ui/Text";
import * as gym from "@/lib/api/endpoints";
import { itemLogs, sessionTitle } from "@/lib/api/types";
import { formatDay, formatTime } from "@/lib/format";
import { useThemeColors } from "@/lib/theme";
import { formatDuration, toDateKey } from "@/lib/units";

export default function HistoryScreen() {
  const c = useThemeColors();
  const today = new Date();
  const [month, setMonth] = useState<YearMonth>({ year: today.getFullYear(), month: today.getMonth() });
  const [day, setDay] = useState<string | null>(null);

  const monthRange = { start: toDateKey(new Date(month.year, month.month, 1)), end: toDateKey(new Date(month.year, month.month + 1, 0)) };
  const inMonth = useQuery({ queryKey: ["sessions", "month", monthRange.start], queryFn: () => gym.sessions.list({ ...monthRange, limit: 100 }) });
  const marks = useMemo(() => {
    const out: Record<string, DayMark> = {};
    for (const s of inMonth.data?.items ?? []) out[dayKey(new Date(s.started_at))] = { level: s.status === "completed" ? 3 : 2, label: sessionTitle(s) };
    return out;
  }, [inMonth.data]);

  const list = useInfiniteQuery({
    queryKey: ["sessions", "history", day],
    initialPageParam: undefined as string | undefined,
    queryFn: ({ pageParam }) => gym.sessions.list({ limit: 25, cursor: pageParam, ...(day ? { start: day, end: day } : {}) }),
    getNextPageParam: (last) => (last.has_more ? (last.next_cursor ?? undefined) : undefined),
  });
  const items = list.data?.pages.flatMap((p) => p.items) ?? [];

  return (
    <ListScreen
      tab
      header={false}
      data={items}
      keyExtractor={(s) => s.id}
      refreshing={list.isRefetching && !list.isFetchingNextPage}
      onRefresh={() => {
        list.refetch();
        inMonth.refetch();
      }}
      onEndReached={() => list.hasNextPage && !list.isFetchingNextPage && list.fetchNextPage()}
      ListHeaderComponent={
        <View>
          <TabTitle>History</TabTitle>
          <MonthGrid marks={marks} selected={day} onSelect={(k) => setDay(k === day ? null : k)} onMonthChange={setMonth} tint={c.primary} onTint={c.primaryForeground} />
          <SectionTitle action={day ? <TextAction label="Show all" onPress={() => setDay(null)} /> : undefined}>{day ? formatDay(day) : "Workouts"}</SectionTitle>
          {list.isLoading ? <SkeletonRows /> : null}
          {list.isError ? <Problem message="Couldn't load your history." onRetry={() => list.refetch()} /> : null}
          {list.data && !items.length ? <Nothing line={day ? "No workout on this day." : "Finished workouts will be listed here."} /> : null}
        </View>
      }
      renderItem={({ item }) => {
        const sets = item.items.reduce((n, i) => n + itemLogs(i).length, 0);
        return (
          <GroundRow
            title={sessionTitle(item)}
            detail={`${formatDay(item.started_at)} ${formatTime(item.started_at)} · ${formatDuration(item.duration_seconds)} · ${sets} sets`}
            onPress={() => router.push(`/session/${item.id}`)}
            trailing={item.status === "saved_incomplete" ? <Text className="text-[13px] font-semibold text-muted-foreground">Incomplete</Text> : undefined}
          />
        );
      }}
    />
  );
}
