import { useQuery, useQueryClient } from "@tanstack/react-query";
import { router, Stack, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { View } from "react-native";

import { BigButton, Confirm, Display, Group, Problem, Row, Screen, Sheet, SkeletonRows } from "@/components/gym/kit";
import { SetLabelMark } from "@/components/gym/PlanEditor";
import { HeaderActions } from "@/components/native";
import { Text } from "@/components/ui/Text";
import { useToast } from "@/components/ui/Toast";
import * as gym from "@/lib/api/endpoints";
import { useAuth } from "@/lib/auth";
import { describeSet, titleCase } from "@/lib/format";
import { useAct, useFolders, useStartWorkout } from "@/lib/hooks";
import { formatDuration } from "@/lib/units";

export default function TemplateDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { units } = useAuth();
  const client = useQueryClient();
  const toast = useToast();
  const folders = useFolders();
  const { start, starting } = useStartWorkout();
  const { act, busy } = useAct();
  const q = useQuery({ queryKey: ["template", id], queryFn: () => gym.templates.get(id) });
  const [confirm, setConfirm] = useState(false);
  const [moving, setMoving] = useState(false);
  const t = q.data;
  const changed = () => client.invalidateQueries({ queryKey: ["templates"] });

  const moveTo = async (folderId: string | null) => {
    if (!t) return;
    const moved = await act(
      () => (folderId ? gym.folders.moveTemplate(folderId, { template_id: t.id, expected_version: t.version }) : gym.templates.update(t.id, { ...t, folder_id: null }, t.version)),
      "Couldn't move the workout.",
    );
    if (moved) client.setQueryData(["template", id], moved);
    else q.refetch();
    changed();
    setMoving(false);
  };

  return (
    <Screen footer={t ? <BigButton label="Start workout" icon="play.fill" busy={!!starting} onPress={() => start(t.id)} /> : undefined}>
      <Stack.Screen options={{ title: "" }} />
      {t ? (
        <HeaderActions
          actions={[
            { icon: "pencil", label: "Edit", onPress: () => router.push(`/template/edit?id=${t.id}`) },
            {
              icon: "ellipsis.circle",
              label: "More",
              menu: [
                {
                  label: "Duplicate",
                  icon: "doc.on.doc",
                  onPress: async () => {
                    const copy = await act(() => gym.templates.duplicate(t.id), "Couldn't duplicate the workout.");
                    if (!copy) return;
                    changed();
                    toast.show({ message: `Made "${copy.name}"` });
                    router.replace(`/template/${copy.id}`);
                  },
                },
                { label: "Move to folder", icon: "folder", onPress: () => setMoving(true) },
                { label: "Delete", icon: "trash", destructive: true, onPress: () => setConfirm(true) },
              ],
            },
          ]}
        />
      ) : null}
      {q.isLoading ? <SkeletonRows /> : null}
      {q.isError ? <Problem message="Couldn't load this workout." onRetry={() => q.refetch()} /> : null}
      {t ? (
        <View>
          <Display size={44} accessibilityRole="header" className="uppercase">
            {t.name}
          </Display>
          {t.description ? <Text className="mt-stack text-[17px] leading-[22px] text-muted-foreground">{t.description}</Text> : null}
          <View className="mt-group gap-group">
            {[...t.items]
              .sort((a, b) => a.position - b.position)
              .map((item) => (
                <View key={item.id ?? item.position}>
                  <Display size={28}>{item.exercise_name ?? "Exercise"}</Display>
                  <Text className="mb-stack text-[13px] text-muted-foreground">
                    {[item.group_key ? titleCase(item.group_type) : null, item.rest_seconds != null ? `Rest ${formatDuration(item.rest_seconds)}` : null, item.notes].filter(Boolean).join(" · ") || `${item.sets.length} sets`}
                  </Text>
                  {[...item.sets]
                    .sort((a, b) => a.position - b.position)
                    .map((s, n) => (
                      <View key={s.id ?? n} className="flex-row items-center gap-stack">
                        <SetLabelMark label={s.label} index={n} />
                        <Text className="flex-1 text-[17px]">{describeSet(s, units)}</Text>
                        {s.label !== "normal" ? <Text className="text-[13px] text-muted-foreground">{titleCase(s.label)}</Text> : null}
                      </View>
                    ))}
                </View>
              ))}
          </View>
        </View>
      ) : null}
      <Sheet open={moving} onClose={() => setMoving(false)} title="Move to">
        <Group>
          <Row title="Unfiled" icon="tray" accent={!t?.folder_id} onPress={() => moveTo(null)} />
          {(folders.data ?? []).map((f) => (
            <Row key={f.id} title={f.name} icon="folder" accent={t?.folder_id === f.id} onPress={() => moveTo(f.id)} />
          ))}
        </Group>
        <BigButton label="Manage folders" variant="quiet" onPress={() => { setMoving(false); router.push("/folders"); }} />
      </Sheet>
      <Confirm
        open={confirm}
        title="Delete workout?"
        message="Past workouts you did with it stay in your history."
        confirmLabel="Delete workout"
        busy={busy}
        onClose={() => setConfirm(false)}
        onConfirm={async () => {
          if (!t) return;
          const ok = await act(async () => (await gym.templates.remove(t.id, t.version), true), "Couldn't delete the workout.");
          setConfirm(false);
          if (!ok) return q.refetch();
          changed();
          router.back();
        }}
      />
    </Screen>
  );
}
