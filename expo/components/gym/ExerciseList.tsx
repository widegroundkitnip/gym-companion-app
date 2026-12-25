// The catalogue: searched and filtered by the service, paged as it scrolls. Used by the tab and by the picker.
import { useInfiniteQuery } from "@tanstack/react-query";
import { type ReactNode, useEffect, useState } from "react";
import { ActivityIndicator, View } from "react-native";

import { Input } from "@/components/ui/Input";
import { Text } from "@/components/ui/Text";
import * as gym from "@/lib/api/endpoints";
import { type Exercise, TRAINING_TYPES, type TrainingType } from "@/lib/api/types";
import { titleCase } from "@/lib/format";
import { useThemeColors } from "@/lib/theme";

import { Chips, GroundRow, Icon, ListScreen, Nothing, Problem, SkeletonRows } from "./kit";

export function ExerciseList({
  tab,
  title,
  onPress,
  selected,
  footer,
}: {
  tab?: boolean;
  title?: ReactNode;
  onPress: (e: Exercise) => void;
  selected?: string[];
  footer?: ReactNode;
}) {
  const c = useThemeColors();
  const [text, setText] = useState("");
  const [q, setQ] = useState("");
  const [type, setType] = useState<TrainingType | "all">("all");
  useEffect(() => {
    const t = setTimeout(() => setQ(text.trim()), 250);
    return () => clearTimeout(t);
  }, [text]);

  const list = useInfiniteQuery({
    queryKey: ["exercises", q, type],
    initialPageParam: 0,
    queryFn: ({ pageParam }) => gym.exercises.list({ q: q || undefined, training_type: type === "all" ? undefined : type, limit: 50, offset: pageParam }),
    getNextPageParam: (last) => (last.has_more ? (last.next_offset ?? undefined) : undefined),
  });
  const items = list.data?.pages.flatMap((p) => p.items) ?? [];

  return (
    <ListScreen
      tab={tab}
      header={!tab}
      footer={footer}
      data={items}
      keyExtractor={(e) => e.id}
      onEndReached={() => list.hasNextPage && !list.isFetchingNextPage && list.fetchNextPage()}
      ListHeaderComponent={
        <View className="gap-item pb-stack">
          {title}
          <Input value={text} onChangeText={setText} placeholder="Search exercises" autoCorrect={false} clearButtonMode="while-editing" accessibilityLabel="Search exercises" returnKeyType="search" />
          <Chips
            value={type}
            onChange={setType}
            options={[{ value: "all" as const, label: "All" }, ...TRAINING_TYPES.map((t) => ({ value: t, label: titleCase(t) }))]}
          />
          {list.isLoading ? <SkeletonRows /> : null}
          {list.isError ? <Problem message="Couldn't load exercises." onRetry={() => list.refetch()} /> : null}
          {list.data && !items.length ? <Nothing line={q ? `Nothing matches "${q}".` : "No exercises of this kind yet."} /> : null}
        </View>
      }
      renderItem={({ item }) => {
        const on = selected?.includes(item.id);
        return (
          <GroundRow
            title={item.name}
            detail={[item.primary_muscles.map(titleCase).join(", "), item.source_type === "custom" ? "Yours" : null].filter(Boolean).join(" · ") || titleCase(item.training_type)}
            onPress={() => onPress(item)}
            trailing={
              selected ? (
                <Icon name={on ? "checkmark.circle.fill" : "circle"} size={24} color={on ? c.primary : c.mutedForeground} />
              ) : (
                <Icon name="chevron.right" size={13} color={c.mutedForeground} />
              )
            }
          />
        );
      }}
      ListFooterComponent={list.isFetchingNextPage ? <ActivityIndicator color={c.primary} style={{ marginTop: 16 }} /> : undefined}
    />
  );
}
