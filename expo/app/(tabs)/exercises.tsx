import { router } from "expo-router";

import { ExerciseList } from "@/components/gym/ExerciseList";
import { IconButton, TabTitle } from "@/components/gym/kit";

export default function ExercisesScreen() {
  return (
    <ExerciseList
      tab
      title={<TabTitle actions={<IconButton icon="plus" label="New exercise" filled onPress={() => router.push("/exercise/edit")} />}>Exercises</TabTitle>}
      onPress={(e) => router.push(`/exercise/${e.id}`)}
    />
  );
}
