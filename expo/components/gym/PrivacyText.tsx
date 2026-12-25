import { View } from "react-native";

import { Text } from "@/components/ui/Text";
import { getServer } from "@/lib/api/client";

const points = [
  ["What GymG keeps", "Your account (name, email, password in hashed form) and what you log: workouts, sets, body measurements, cardio, gym visits, reminders and settings."],
  ["Where it lives", "On the GymG server this app is connected to. Nothing is sent to advertisers or analytics services."],
  ["On this phone", "Your sign-in is kept in the phone's secure storage. Reminders are scheduled on the phone itself."],
  ["Your copy", "Settings → Export my data gives you everything GymG holds about you."],
  ["Deleting", "Settings → Delete account removes your account and all of its data from the server, permanently."],
] as const;

export function PrivacyText() {
  return (
    <View className="gap-inset">
      {points.map(([title, body]) => (
        <View key={title} className="gap-inline">
          <Text className="text-[17px] font-semibold">{title}</Text>
          <Text className="text-[15px] leading-[21px] text-muted-foreground">{body}</Text>
        </View>
      ))}
      <Text className="text-[13px] text-muted-foreground">Server: {getServer()}</Text>
    </View>
  );
}
