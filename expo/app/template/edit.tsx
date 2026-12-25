import { useQuery, useQueryClient } from "@tanstack/react-query";
import { router, Stack, useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import { View } from "react-native";

import { BigButton, Chips, Field, Problem, Screen, SectionTitle, SkeletonRows } from "@/components/gym/kit";
import { PlanEditor } from "@/components/gym/PlanEditor";
import { Text } from "@/components/ui/Text";
import { explain, isConflict } from "@/lib/api/client";
import * as gym from "@/lib/api/endpoints";
import { useAuth } from "@/lib/auth";
import { type DraftItem, draftItem, readDraft } from "@/lib/draft";
import { useFolders } from "@/lib/hooks";

export default function TemplateEdit() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { units } = useAuth();
  const client = useQueryClient();
  const folders = useFolders();
  const existing = useQuery({ queryKey: ["template", id], queryFn: () => gym.templates.get(id as string), enabled: !!id });
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [folder, setFolder] = useState<string>("none");
  const [items, setItems] = useState<DraftItem[]>([]);
  const [loaded, setLoaded] = useState(!id);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const t = existing.data;
    if (!t || loaded) return;
    setName(t.name);
    setDescription(t.description ?? "");
    setFolder(t.folder_id ?? "none");
    setItems([...t.items].sort((a, b) => a.position - b.position).map((i) => draftItem(i, i.exercise_name ?? "Exercise", units)));
    setLoaded(true);
  }, [existing.data, loaded, units]);

  const save = async () => {
    if (!name.trim()) return setError("Give the workout a name.");
    const read = readDraft(items, units);
    if ("error" in read) return setError(read.error);
    setBusy(true);
    setError(null);
    const body = { name: name.trim(), description: description.trim() || null, folder_id: folder === "none" ? null : folder, position: existing.data?.position ?? 0, items: read.items };
    try {
      const saved = id && existing.data ? await gym.templates.update(id, body, existing.data.version) : await gym.templates.create(body);
      client.setQueryData(["template", saved.id], saved);
      client.invalidateQueries({ queryKey: ["templates"] });
      router.back();
    } catch (e) {
      if (isConflict(e)) existing.refetch();
      setError(explain(e, "Couldn't save the workout."));
      setBusy(false);
    }
  };

  return (
    <Screen
      footer={
        <>
          {error ? <Text className="text-[15px] text-destructive">{error}</Text> : null}
          <BigButton label="Save workout" onPress={save} busy={busy} disabled={!loaded} />
        </>
      }
    >
      <Stack.Screen options={{ title: id ? "Edit workout" : "New workout" }} />
      {!loaded ? (
        existing.isError ? (
          <Problem message="Couldn't load this workout." onRetry={() => existing.refetch()} />
        ) : (
          <SkeletonRows />
        )
      ) : (
        <View>
          <View className="gap-inset">
            <Field label="Name" value={name} onChangeText={setName} maxLength={160} placeholder="Push day" />
            <Field label="Description" value={description} onChangeText={setDescription} multiline maxLength={5000} />
            {folders.data?.length ? (
              <Chips label="Folder" value={folder} onChange={setFolder} options={[{ value: "none", label: "Unfiled" }, ...folders.data.map((f) => ({ value: f.id, label: f.name }))]} />
            ) : null}
          </View>
          <SectionTitle>Exercises</SectionTitle>
          <PlanEditor items={items} onChange={setItems} units={units} />
        </View>
      )}
    </Screen>
  );
}
