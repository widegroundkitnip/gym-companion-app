// Hands a choice made on one screen (the exercise picker) back to the screen that asked for it.
import type { Exercise } from "./api/types";

let waiting: ((exercises: Exercise[]) => void) | null = null;

export function askForExercises(onPicked: (exercises: Exercise[]) => void) {
  waiting = onPicked;
}

export function deliverExercises(exercises: Exercise[]) {
  const cb = waiting;
  waiting = null;
  cb?.(exercises);
}
