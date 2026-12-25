import type { AndroidSymbol, SFSymbol } from "expo-symbols";

import { palette } from "./theme";

// The places of the app, defined once for the phones' native bar and Quick view's stand-in.
export const tabs: { name: string; title: string; sf: { default: SFSymbol; selected: SFSymbol }; md: AndroidSymbol; web: AndroidSymbol }[] = [
  { name: "index", title: "Train", sf: { default: "dumbbell", selected: "dumbbell.fill" }, md: "fitness_center", web: "fitness_center" },
  { name: "history", title: "History", sf: { default: "clock", selected: "clock.fill" }, md: "history", web: "history" },
  { name: "exercises", title: "Exercises", sf: { default: "list.bullet", selected: "list.bullet" }, md: "format_list_bulleted", web: "format_list_bulleted" },
  { name: "progress", title: "Progress", sf: { default: "chart.bar", selected: "chart.bar.fill" }, md: "bar_chart", web: "bar_chart" },
];

export const accent = palette.dark.primary;
export const accentTint = "#3a4714";
