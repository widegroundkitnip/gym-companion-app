import { router } from "expo-router";
import { useState } from "react";

import { ExerciseList } from "@/components/gym/ExerciseList";
import { BigButton } from "@/components/gym/kit";
import type { Exercise } from "@/lib/api/types";
import { deliverExercises } from "@/lib/picker";

export default function ExercisePicker() {
  const [picked, setPicked] = useState<Exercise[]>([]);
  return (
    <ExerciseList
      selected={picked.map((e) => e.id)}
      onPress={(e) => setPicked((p) => (p.some((x) => x.id === e.id) ? p.filter((x) => x.id !== e.id) : [...p, e]))}
      footer={
        <BigButton
          label={picked.length ? `Add ${picked.length}` : "Choose exercises"}
          disabled={!picked.length}
          onPress={() => {
            deliverExercises(picked);
            router.back();
          }}
        />
      }
    />
  );
}
