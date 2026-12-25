import { useQueryClient } from "@tanstack/react-query";
import { Stack } from "expo-router";
import { useState } from "react";
import { View } from "react-native";

import { BigButton, Confirm, Display, Field, IconButton, Nothing, Problem, Screen, Sheet, SkeletonRows } from "@/components/gym/kit";
import { Text } from "@/components/ui/Text";
import * as gym from "@/lib/api/endpoints";
import type { Folder } from "@/lib/api/types";
import { useAct, useFolders, useTemplates } from "@/lib/hooks";
import { useThemeColors } from "@/lib/theme";

export default function FoldersScreen() {
  const c = useThemeColors();
  const client = useQueryClient();
  const folders = useFolders();
  const templates = useTemplates();
  const { act, busy } = useAct();
  const [editing, setEditing] = useState<Folder | "new" | null>(null);
  const [name, setName] = useState("");
  const [removing, setRemoving] = useState<Folder | null>(null);
  const list = folders.data ?? [];

  const refresh = () => {
    client.invalidateQueries({ queryKey: ["folders"] });
    client.invalidateQueries({ queryKey: ["templates"] });
  };
  const open = (f: Folder | "new") => {
    setName(f === "new" ? "" : f.name);
    setEditing(f);
  };
  const save = async () => {
    if (!editing || !name.trim()) return;
    const target = editing;
    const ok = await act(
      () => (target === "new" ? gym.folders.create({ name: name.trim(), position: list.length }) : gym.folders.update(target.id, { name: name.trim(), position: target.position, expected_version: target.version })),
      "Couldn't save the folder.",
    );
    refresh();
    if (ok) setEditing(null);
  };
  const move = async (index: number, by: number) => {
    const next = [...list];
    const [f] = next.splice(index, 1);
    next.splice(index + by, 0, f);
    client.setQueryData(["folders"], next);
    // The service wants every folder in a reorder, each at its own position.
    await act(() => gym.folders.reorder(next.map((x, position) => ({ id: x.id, position, expected_version: x.version }))), "Couldn't reorder the folders.");
    refresh();
  };

  return (
    <Screen footer={<BigButton label="New folder" icon="plus" onPress={() => open("new")} />}>
      <Stack.Screen options={{ title: "Folders" }} />
      {folders.isLoading ? <SkeletonRows /> : null}
      {folders.isError ? <Problem message="Couldn't load your folders." onRetry={() => folders.refetch()} /> : null}
      {folders.data && !list.length ? <Nothing line="Folders group your workouts, like a programme or a training block." action="Create a folder" onPress={() => open("new")} /> : null}
      <View>
        {list.map((f, index) => {
          const count = (templates.data ?? []).filter((t) => t.folder_id === f.id).length;
          return (
            <View key={f.id} className="min-h-[64px] flex-row items-center">
              <View className="flex-1">
                <Display size={22}>{f.name}</Display>
                <Text className="text-[13px] text-muted-foreground">{count === 1 ? "1 workout" : `${count} workouts`}</Text>
              </View>
              {index > 0 ? <IconButton icon="arrow.up" label={`Move ${f.name} up`} onPress={() => move(index, -1)} /> : null}
              {index < list.length - 1 ? <IconButton icon="arrow.down" label={`Move ${f.name} down`} onPress={() => move(index, 1)} /> : null}
              <IconButton icon="pencil" label={`Rename ${f.name}`} onPress={() => open(f)} />
              <IconButton icon="trash" label={`Delete ${f.name}`} color={c.destructive} onPress={() => setRemoving(f)} />
            </View>
          );
        })}
      </View>
      <Sheet open={!!editing} onClose={() => setEditing(null)} title={editing === "new" ? "New folder" : "Rename folder"}>
        <Field label="Name" value={name} onChangeText={setName} autoFocus maxLength={160} onSubmitEditing={save} returnKeyType="done" />
        <BigButton label="Save" onPress={save} busy={busy} disabled={!name.trim()} />
      </Sheet>
      <Confirm
        open={!!removing}
        title="Delete folder?"
        message="The workouts inside are kept and become unfiled."
        confirmLabel="Delete folder"
        busy={busy}
        onClose={() => setRemoving(null)}
        onConfirm={async () => {
          const f = removing;
          if (!f) return;
          await act(() => gym.folders.remove(f.id, f.version), "Couldn't delete the folder.");
          setRemoving(null);
          refresh();
        }}
      />
    </Screen>
  );
}
