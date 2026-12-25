// GymG is account-based: everything it shows is the signed-in person's own training, so it opens on sign-in.
import { type ReactNode, useState } from "react";
import { Pressable, View } from "react-native";

import { Text } from "@/components/ui/Text";
import { DEFAULT_SERVER, explain, getServer, setServer } from "@/lib/api/client";
import { useAuth } from "@/lib/auth";
import type { UnitSystem } from "@/lib/units";

import { BigButton, Chips, Display, Field, Screen, Sheet, TextAction } from "./kit";
import { PrivacyText } from "./PrivacyText";

export function AuthGate({ children }: { children: ReactNode }) {
  const { status, retry } = useAuth();
  const [serverOpen, setServerOpen] = useState(false);
  if (status === "signedIn") return <>{children}</>;
  if (status === "loading")
    return (
      <View className="flex-1 items-center justify-center bg-background">
        <Display size={64} className="text-primary">
          GYMG
        </Display>
      </View>
    );
  if (status === "unreachable")
    return (
      <Screen header={false}>
        <Display size={64} className="mt-pause text-primary">
          GYMG
        </Display>
        <Text className="mb-group mt-item text-[17px] leading-[22px] text-muted-foreground">
          Can't reach your GymG server at {getServer()}. Check that this phone is on the same network as the server.
        </Text>
        <View className="gap-item">
          <BigButton label="Try again" onPress={retry} />
          <BigButton label="Change server" variant="quiet" onPress={() => setServerOpen(true)} />
        </View>
        <ServerSheet open={serverOpen} onClose={() => setServerOpen(false)} onSaved={retry} />
      </Screen>
    );
  return <SignIn />;
}

function ServerSheet({ open, onClose, onSaved }: { open: boolean; onClose: () => void; onSaved?: () => void }) {
  const [value, setValue] = useState(getServer());
  return (
    <Sheet open={open} onClose={onClose} title="Server">
      <Field
        label="GymG server address"
        value={value}
        onChangeText={setValue}
        autoCapitalize="none"
        autoCorrect={false}
        keyboardType="url"
        hint="The address your GymG server answers on."
      />
      <BigButton
        label="Save"
        onPress={async () => {
          await setServer(value);
          onClose();
          onSaved?.();
        }}
      />
      <TextAction
        label="Use the default address"
        onPress={async () => {
          setValue(DEFAULT_SERVER);
          await setServer(DEFAULT_SERVER);
          onClose();
          onSaved?.();
        }}
      />
    </Sheet>
  );
}

function SignIn() {
  const { signIn, register } = useAuth();
  const [mode, setMode] = useState<"in" | "new">("in");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [units, setUnits] = useState<UnitSystem>("metric");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [serverOpen, setServerOpen] = useState(false);
  const [privacyOpen, setPrivacyOpen] = useState(false);
  const [, bump] = useState(0);

  const emailOk = /^\S+@\S+$/.test(email.trim());
  const ready = emailOk && password.length >= (mode === "new" ? 8 : 1) && (mode === "in" || name.trim().length > 0);

  const submit = async () => {
    if (!ready || busy) return;
    setBusy(true);
    setError(null);
    try {
      if (mode === "in") await signIn(email, password);
      else await register({ email, password, display_name: name, unit_system: units });
    } catch (e) {
      setError(explain(e, mode === "in" ? "Couldn't sign in. Try again." : "Couldn't create the account. Try again."));
      setBusy(false);
    }
  };

  return (
    <Screen header={false}>
      <Display size={96} className="mt-pause text-primary" accessibilityRole="header">
        GYMG
      </Display>
      <Text className="mb-group text-[17px] text-muted-foreground">{mode === "in" ? "Sign in to your training." : "Create your account."}</Text>
      <View className="gap-inset">
        {mode === "new" ? (
          <Field label="Name" value={name} onChangeText={setName} autoComplete="name" textContentType="name" autoCapitalize="words" maxLength={120} />
        ) : null}
        <Field
          label="Email"
          value={email}
          onChangeText={setEmail}
          autoCapitalize="none"
          autoCorrect={false}
          keyboardType="email-address"
          autoComplete="email"
          textContentType="emailAddress"
        />
        <Field
          label="Password"
          value={password}
          onChangeText={setPassword}
          secureTextEntry
          autoComplete={mode === "in" ? "current-password" : "new-password"}
          textContentType={mode === "in" ? "password" : "newPassword"}
          hint={mode === "new" ? "At least 8 characters." : undefined}
          onSubmitEditing={submit}
          returnKeyType="go"
        />
        {mode === "new" ? (
          <Chips
            label="Units"
            value={units}
            onChange={setUnits}
            options={[
              { value: "metric", label: "kg · cm · km" },
              { value: "imperial", label: "lb · in · mi" },
            ]}
          />
        ) : null}
        {error ? <Text className="text-[15px] text-destructive">{error}</Text> : null}
        <BigButton label={mode === "in" ? "Sign in" : "Create account"} onPress={submit} busy={busy} disabled={!ready} />
        <Pressable accessibilityRole="button" onPress={() => { setMode(mode === "in" ? "new" : "in"); setError(null); }} className="min-h-[44px] items-center justify-center active:opacity-60">
          <Text className="text-[17px] font-semibold text-primary">{mode === "in" ? "Create an account" : "I already have an account"}</Text>
        </Pressable>
      </View>
      <View className="mt-group flex-row items-center justify-between">
        <TextAction label="Privacy" onPress={() => setPrivacyOpen(true)} />
        <TextAction label={`Server: ${getServer().replace(/^https?:\/\//, "")}`} onPress={() => setServerOpen(true)} />
      </View>
      <ServerSheet open={serverOpen} onClose={() => setServerOpen(false)} onSaved={() => bump((n) => n + 1)} />
      <Sheet open={privacyOpen} onClose={() => setPrivacyOpen(false)} title="Privacy">
        <PrivacyText />
        <BigButton label="Close" variant="quiet" onPress={() => setPrivacyOpen(false)} />
      </Sheet>
    </Screen>
  );
}
