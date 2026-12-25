import { useState } from "react";
import { View } from "react-native";
import Svg, { Circle, Path } from "react-native-svg";

import { useThemeColors } from "@/lib/theme";

/** A plain line through a handful of readings, oldest first; the last one is marked. */
export function TrendLine({ values, height = 96, label }: { values: number[]; height?: number; label: string }) {
  const c = useThemeColors();
  const [width, setWidth] = useState(0);
  const pad = 6;
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min || 1;
  const x = (i: number) => pad + (values.length === 1 ? 0.5 : i / (values.length - 1)) * (width - pad * 2);
  const y = (v: number) => pad + (1 - (v - min) / span) * (height - pad * 2);
  const d = values.map((v, i) => `${i ? "L" : "M"}${x(i).toFixed(1)} ${y(v).toFixed(1)}`).join(" ");
  return (
    <View accessible accessibilityRole="image" accessibilityLabel={label} style={{ height }} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
      {width > 0 && values.length > 0 ? (
        <Svg width={width} height={height}>
          {values.length > 1 ? <Path d={d} stroke={c.primary} strokeWidth={2.5} fill="none" strokeLinejoin="round" strokeLinecap="round" /> : null}
          <Circle cx={x(values.length - 1)} cy={y(values[values.length - 1])} r={5} fill={c.primary} />
        </Svg>
      ) : null}
    </View>
  );
}
