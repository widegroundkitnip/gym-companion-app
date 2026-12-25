// The rows of a workout plan: exercises, their sets, rest and grouping. Used for saved plans.
import { router } from "expo-router";
import { useState } from "react";
import { Pressable, View } from "react-native";

import { Input } from "@/components/ui/Input";
import { Text } from "@/components/ui/Text";
import { SET_LABELS, type SetLabel } from "@/lib/api/types";
import { type DraftItem, type DraftSet, draftSet, newDraftItem, newKey } from "@/lib/draft";
import { titleCase } from "@/lib/format";
import { askForExercises } from "@/lib/picker";
import { useThemeColors } from "@/lib/theme";
import { type UnitSystem, weightUnit } from "@/lib/units";
import { cn } from "@/lib/utils";

import { BigButton, Chips, Display, Field, IconButton, Sheet, TextAction } from "./kit";

const SHORT: Record<SetLabel, string> = { normal: "", warmup: "W", timed: "T", drop: "D", failure: "F" };

export function SetLabelMark({ label, index, onPress }: { label: SetLabel; index: number; onPress?: () => void }) {
  const mark = (
    <View className={cn("h-[32px] w-[32px] items-center justify-center rounded-full", label === "normal" ? "bg-secondary" : "bg-primary/20")}>
      <Display size={17} className={label === "normal" ? "text-foreground" : "text-primary"}>
        {SHORT[label] || String(index + 1)}
      </Display>
    </View>
  );
  return onPress ? (
    <Pressable accessibilityRole="button" accessibilityLabel={`Set ${index + 1}, ${label}. Change kind`} onPress={onPress} className="h-[44px] w-[44px] items-center justify-center active:opacity-60">
      {mark}
    </Pressable>
  ) : (
    <View className="h-[44px] w-[44px] items-center justify-center">{mark}</View>
  );
}

export function PlanEditor({ items, onChange, units }: { items: DraftItem[]; onChange: (items: DraftItem[]) => void; units: UnitSystem }) {
  const c = useThemeColors();
  const [labelFor, setLabelFor] = useState<{ item: string; set: string } | null>(null);
  const [detailFor, setDetailFor] = useState<string | null>(null);

  const patchItem = (key: string, patch: Partial<DraftItem>) => onChange(items.map((i) => (i.key === key ? { ...i, ...patch } : i)));
  const patchSet = (itemKey: string, setKey: string, patch: Partial<DraftSet>) =>
    onChange(items.map((i) => (i.key === itemKey ? { ...i, sets: i.sets.map((s) => (s.key === setKey ? { ...s, ...patch } : s)) } : i)));
  const move = (index: number, by: number) => {
    const next = [...items];
    const [it] = next.splice(index, 1);
    next.splice(index + by, 0, it);
    onChange(next);
  };
  const link = (index: number) => {
    const a = items[index];
    const b = items[index + 1];
    if (a.group_key && a.group_key === b.group_key) return onChange(items.map((i, n) => (n === index + 1 ? { ...i, group_key: null, group_type: "none" } : i)));
    const key = a.group_key ?? b.group_key ?? newKey();
    const type = a.group_key ? a.group_type : b.group_key ? b.group_type : "superset";
    onChange(items.map((i, n) => (n === index || n === index + 1 ? { ...i, group_key: key, group_type: type } : i)));
  };
  const add = () => {
    askForExercises((picked) => onChange([...items, ...picked.map((e) => newDraftItem(e, units))]));
    router.push("/exercise-picker");
  };

  const detail = items.find((i) => i.key === detailFor);
  const labelled = labelFor ? items.find((i) => i.key === labelFor.item)?.sets.find((s) => s.key === labelFor.set) : undefined;

  return (
    <View className="gap-item">
      {items.map((item, index) => {
        const linkedNext = !!item.group_key && items[index + 1]?.group_key === item.group_key;
        return (
          <View key={item.key}>
            <View className="rounded-card bg-card p-inset">
              <View className="flex-row items-center">
                <View className="flex-1">
                  <Display size={22}>{item.name}</Display>
                  <Text className="text-[13px] text-muted-foreground">
                    {[item.group_key ? titleCase(item.group_type) : null, item.rest ? `Rest ${item.rest}` : null, item.notes ? "Has notes" : null].filter(Boolean).join(" · ") || "No rest set"}
                  </Text>
                </View>
                {index > 0 ? <IconButton icon="arrow.up" label={`Move ${item.name} up`} onPress={() => move(index, -1)} /> : null}
                {index < items.length - 1 ? <IconButton icon="arrow.down" label={`Move ${item.name} down`} onPress={() => move(index, 1)} /> : null}
                <IconButton icon="slider.horizontal.3" label={`${item.name} options`} onPress={() => setDetailFor(item.key)} />
              </View>
              <View className="mt-stack flex-row gap-stack pl-[44px]">
                <Text className="flex-1 text-[13px] text-muted-foreground">{weightUnit(units)}</Text>
                <Text className="flex-1 text-[13px] text-muted-foreground">Reps</Text>
                <Text className="flex-1 text-[13px] text-muted-foreground">Time</Text>
                <View className="w-[44px]" />
              </View>
              {item.sets.map((s, n) => (
                <View key={s.key} className="mt-stack flex-row items-center gap-stack">
                  <SetLabelMark label={s.label} index={n} onPress={() => setLabelFor({ item: item.key, set: s.key })} />
                  <Input className="flex-1 px-2 text-center text-[17px]" value={s.weight} onChangeText={(weight) => patchSet(item.key, s.key, { weight })} keyboardType="decimal-pad" placeholder="–" accessibilityLabel={`Set ${n + 1} weight`} />
                  <Input className="flex-1 px-2 text-center text-[17px]" value={s.reps} onChangeText={(reps) => patchSet(item.key, s.key, { reps })} keyboardType="number-pad" placeholder="–" accessibilityLabel={`Set ${n + 1} reps`} />
                  <Input className="flex-1 px-2 text-center text-[17px]" value={s.time} onChangeText={(time) => patchSet(item.key, s.key, { time })} keyboardType="numbers-and-punctuation" placeholder="m:ss" accessibilityLabel={`Set ${n + 1} time`} />
                  <IconButton icon="xmark" label={`Remove set ${n + 1}`} color={c.mutedForeground} onPress={() => patchItem(item.key, { sets: item.sets.filter((x) => x.key !== s.key) })} />
                </View>
              ))}
              <View className="mt-item flex-row items-center justify-between">
                <TextAction label="Add set" onPress={() => patchItem(item.key, { sets: [...item.sets, { ...(item.sets[item.sets.length - 1] ?? draftSet(undefined, units)), key: newKey(), id: undefined }] })} />
                <TextAction label="Remove exercise" destructive onPress={() => onChange(items.filter((i) => i.key !== item.key))} />
              </View>
            </View>
            {index < items.length - 1 ? (
              <Pressable accessibilityRole="button" onPress={() => link(index)} className="min-h-[44px] items-center justify-center active:opacity-60">
                <Text className={cn("text-[13px] font-semibold", linkedNext ? "text-primary" : "text-muted-foreground")}>
                  {linkedNext ? `${titleCase(item.group_type)} with next · Unlink` : "Link with next"}
                </Text>
              </Pressable>
            ) : null}
          </View>
        );
      })}
      <BigButton label="Add exercises" icon="plus" variant="quiet" onPress={add} />

      <Sheet open={!!labelFor} onClose={() => setLabelFor(null)} title="Kind of set">
        <Chips
          value={labelled?.label ?? "normal"}
          options={SET_LABELS.map((l) => ({ value: l, label: titleCase(l) }))}
          onChange={(label) => {
            if (labelFor) patchSet(labelFor.item, labelFor.set, { label });
            setLabelFor(null);
          }}
        />
        <Text className="text-[13px] text-muted-foreground">Warm-up sets don't count toward your statistics or records.</Text>
      </Sheet>

      <Sheet open={!!detail} onClose={() => setDetailFor(null)} title={detail?.name}>
        {detail ? (
          <>
            <Field label="Rest between sets" value={detail.rest} onChangeText={(rest) => patchItem(detail.key, { rest })} placeholder="Default" keyboardType="numbers-and-punctuation" hint="Seconds, or minutes:seconds like 2:00." />
            <Field label="Notes" value={detail.notes} onChangeText={(notes) => patchItem(detail.key, { notes })} multiline maxLength={5000} />
            {detail.group_key ? (
              <Chips
                label="Group runs as"
                value={detail.group_type}
                options={[
                  { value: "superset", label: "Superset" },
                  { value: "circuit", label: "Circuit" },
                ]}
                onChange={(group_type) => onChange(items.map((i) => (i.group_key === detail.group_key ? { ...i, group_type } : i)))}
              />
            ) : null}
            <BigButton label="Done" onPress={() => setDetailFor(null)} />
          </>
        ) : null}
      </Sheet>
    </View>
  );
}
