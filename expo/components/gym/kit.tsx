// GymG's own parts: one construction per kind of thing, used on every screen.
import { type SFSymbol, SymbolView } from "expo-symbols";
import type { ReactNode } from "react";
import { ActivityIndicator, FlatList, type FlatListProps, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, type ScrollViewProps, StyleSheet, Text as RNText, type TextProps, View, type ViewProps } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useTabBarClearance } from "@/components/floating-tab-bar";
import { Input } from "@/components/ui/Input";
import { Text } from "@/components/ui/Text";
import { readable } from "@/lib/layout";
import { symbolProps } from "@/lib/symbols";
import { fonts, hairline, space, useThemeColors } from "@/lib/theme";
import { cn } from "@/lib/utils";

/** The scoreboard face: headings, figures and the wordmark. */
export function Display({ size = 28, className, style, ...props }: TextProps & { size?: number }) {
  return (
    <RNText
      {...props}
      className={cn("text-foreground", className)}
      style={[{ fontFamily: fonts.display, fontSize: size, lineHeight: Math.round(size * 1.15), letterSpacing: size >= 28 ? 0.3 : 0.6, fontVariant: ["tabular-nums"] }, style]}
    />
  );
}

export function Icon({ name, size = 20, color }: { name: SFSymbol; size?: number; color?: string }) {
  const c = useThemeColors();
  return <SymbolView {...symbolProps(name)} size={size} tintColor={color ?? c.foreground} />;
}

/** Edge padding for a scrolling screen: tab roots clear the status bar and tab bar the way each platform wants. */
function useEdges({ tab, header, footer }: { tab?: boolean; header?: boolean; footer?: boolean }) {
  const insets = useSafeAreaInsets();
  const clearance = useTabBarClearance();
  const ios = Platform.OS === "ios";
  const top = tab ? (ios ? 0 : insets.top) : header ? 0 : insets.top;
  const bottom = tab ? (Platform.OS === "web" ? clearance : 0) : footer ? 0 : insets.bottom;
  return {
    behavior: (tab && !ios ? "never" : "automatic") as "never" | "automatic",
    style: [readable, { paddingHorizontal: space.margin, paddingTop: top + space.inset, paddingBottom: bottom + space.pause }],
  };
}

/** A scrolling screen: keyboard-safe, padded for the edges it reaches, one readable column. */
export function Screen({
  children,
  footer,
  tab,
  header = true,
  ...props
}: ScrollViewProps & { children: ReactNode; footer?: ReactNode; tab?: boolean; header?: boolean }) {
  const edges = useEdges({ tab, header, footer: !!footer });
  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : "height"} className="bg-background">
      <ScrollView keyboardShouldPersistTaps="handled" contentInsetAdjustmentBehavior={edges.behavior} {...props} contentContainerStyle={edges.style}>
        {children}
      </ScrollView>
      {footer ? <Footer>{footer}</Footer> : null}
    </KeyboardAvoidingView>
  );
}

/** A screen that is one growing list; its top matter rides in the list's header. */
export function ListScreen<T>({ tab, header = true, footer, ...props }: FlatListProps<T> & { tab?: boolean; header?: boolean; footer?: ReactNode }) {
  const edges = useEdges({ tab, header, footer: !!footer });
  const c = useThemeColors();
  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : "height"} className="bg-background">
      <FlatList
        keyboardShouldPersistTaps="handled"
        contentInsetAdjustmentBehavior={edges.behavior}
        ItemSeparatorComponent={() => <View style={{ height: hairline, backgroundColor: c.border }} />}
        onEndReachedThreshold={0.4}
        {...props}
        contentContainerStyle={edges.style}
      />
      {footer ? <Footer>{footer}</Footer> : null}
    </KeyboardAvoidingView>
  );
}

/** A row that lies straight on the ground: the thing, its facts beneath, one trailing mark. */
export function GroundRow({ title, detail, trailing, onPress, lead }: { title: string; detail?: string | null; trailing?: ReactNode; onPress?: () => void; lead?: ReactNode }) {
  const body = (
    <>
      {lead}
      <View className="flex-1">
        <Display size={22}>{title}</Display>
        {detail ? <Text className="text-[13px] leading-[18px] text-muted-foreground">{detail}</Text> : null}
      </View>
      {trailing}
    </>
  );
  const cls = "min-h-[64px] flex-row items-center gap-item py-stack";
  return onPress ? (
    <Pressable accessibilityRole="button" onPress={onPress} className={cn(cls, "active:opacity-60")}>
      {body}
    </Pressable>
  ) : (
    <View className={cls}>{body}</View>
  );
}

/** The top of a tab: its name in the scoreboard face, its actions beside it. */
export function TabTitle({ children, actions }: { children: string; actions?: ReactNode }) {
  return (
    <View className="mb-item min-h-[52px] flex-row items-center justify-between">
      <Display size={44} accessibilityRole="header" className="flex-1 uppercase">
        {children}
      </Display>
      <View className="flex-row">{actions}</View>
    </View>
  );
}

/** The action pinned in thumb reach, on ground of its own. */
export function Footer({ children }: { children: ReactNode }) {
  const insets = useSafeAreaInsets();
  return (
    <View className="border-t-hairline border-border bg-background px-margin pt-item" style={{ paddingBottom: insets.bottom + space.item }}>
      <View style={readable} className="gap-stack">
        {children}
      </View>
    </View>
  );
}

export function SectionTitle({ children, action, className }: { children: string; action?: ReactNode; className?: string }) {
  return (
    <View className={cn("mb-item mt-group min-h-[28px] flex-row items-end justify-between", className)}>
      <Display size={20} accessibilityRole="header" className="flex-1 uppercase text-muted-foreground">
        {children}
      </Display>
      {action}
    </View>
  );
}

export function TextAction({ label, onPress, destructive }: { label: string; onPress: () => void; destructive?: boolean }) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress} hitSlop={10} className="min-h-[28px] justify-end active:opacity-60">
      <Text className={cn("text-[15px] font-semibold", destructive ? "text-destructive" : "text-primary")}>{label}</Text>
    </Pressable>
  );
}

/** Rows that touch: one surface, hairlines between them. */
export function Group({ children, className, ...props }: ViewProps) {
  const rows = (Array.isArray(children) ? children.flat() : [children]).filter(Boolean) as ReactNode[];
  const c = useThemeColors();
  return (
    <View {...props} className={cn("overflow-hidden rounded-card bg-card", className)}>
      {rows.map((row, i) => (
        <View key={i}>
          {i > 0 ? <View style={{ height: hairline, backgroundColor: c.border, marginLeft: space.inset }} /> : null}
          {row}
        </View>
      ))}
    </View>
  );
}

export function Row({
  title,
  detail,
  value,
  icon,
  onPress,
  chevron,
  destructive,
  trailing,
  accent,
}: {
  title: string;
  detail?: string | null;
  value?: string | null;
  icon?: SFSymbol;
  onPress?: () => void;
  chevron?: boolean;
  destructive?: boolean;
  trailing?: ReactNode;
  accent?: boolean;
}) {
  const c = useThemeColors();
  const body = (
    <>
      {icon ? <Icon name={icon} size={20} color={destructive ? c.destructive : accent ? c.primary : c.mutedForeground} /> : null}
      <View className="flex-1 justify-center">
        <Text className={cn("text-[17px] leading-[22px]", destructive && "text-destructive", accent && "font-semibold text-primary")}>{title}</Text>
        {detail ? <Text className="mt-0.5 text-[13px] leading-[18px] text-muted-foreground">{detail}</Text> : null}
      </View>
      {value ? <Text className="max-w-[55%] text-right text-[17px] text-muted-foreground">{value}</Text> : null}
      {trailing}
      {chevron ? <Icon name="chevron.right" size={13} color={c.mutedForeground} /> : null}
    </>
  );
  const cls = "min-h-[52px] flex-row items-center gap-item px-inset py-stack";
  return onPress ? (
    <Pressable accessibilityRole="button" onPress={onPress} className={cn(cls, "active:bg-secondary")}>
      {body}
    </Pressable>
  ) : (
    <View className={cls}>{body}</View>
  );
}

export function Field({
  label,
  hint,
  error,
  className,
  suffix,
  ...props
}: React.ComponentProps<typeof Input> & { label: string; hint?: string; error?: string | null; suffix?: string }) {
  return (
    <View className={cn("gap-inline", className)}>
      <Text className="text-[13px] font-semibold text-muted-foreground">{label}</Text>
      <View className="flex-row items-center gap-stack">
        <Input accessibilityLabel={label} className="flex-1 text-[17px]" {...props} />
        {suffix ? <Text className="w-[28px] text-[15px] text-muted-foreground">{suffix}</Text> : null}
      </View>
      {error ? <Text className="text-[13px] text-destructive">{error}</Text> : hint ? <Text className="text-[13px] text-muted-foreground">{hint}</Text> : null}
    </View>
  );
}

export function Chips<T extends string>({
  options,
  value,
  onChange,
  label,
}: {
  options: { value: T; label: string }[];
  value: T | T[] | null;
  onChange: (v: T) => void;
  label?: string;
}) {
  const on = (v: T) => (Array.isArray(value) ? value.includes(v) : value === v);
  return (
    <View className="gap-inline">
      {label ? <Text className="text-[13px] font-semibold text-muted-foreground">{label}</Text> : null}
      <View className="flex-row flex-wrap gap-stack">
        {options.map((o) => (
          <Pressable
            key={o.value}
            accessibilityRole="button"
            accessibilityState={{ selected: on(o.value) }}
            onPress={() => onChange(o.value)}
            className={cn("min-h-[44px] items-center justify-center rounded-control px-4 active:opacity-80", on(o.value) ? "bg-primary" : "bg-secondary")}
          >
            <Text className={cn("text-[15px] font-semibold", on(o.value) ? "text-primary-foreground" : "text-foreground")}>{o.label}</Text>
          </Pressable>
        ))}
      </View>
    </View>
  );
}

export function BigButton({
  label,
  onPress,
  busy,
  disabled,
  variant = "primary",
  icon,
}: {
  label: string;
  onPress: () => void;
  busy?: boolean;
  disabled?: boolean;
  variant?: "primary" | "quiet" | "danger";
  icon?: SFSymbol;
}) {
  const c = useThemeColors();
  const off = disabled || busy;
  const ink = variant === "primary" ? c.primaryForeground : variant === "danger" ? c.destructive : c.foreground;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: !!off, busy: !!busy }}
      disabled={off}
      onPress={onPress}
      className={cn(
        "min-h-[52px] flex-row items-center justify-center gap-stack rounded-control px-4",
        variant === "primary" ? "bg-primary active:bg-primary/85" : "bg-secondary active:bg-secondary/70",
        off && "opacity-50",
      )}
    >
      {busy ? <ActivityIndicator color={ink} /> : icon ? <Icon name={icon} size={18} color={ink} /> : null}
      <Display size={20} style={{ color: ink }} className="uppercase">
        {label}
      </Display>
    </Pressable>
  );
}

export function IconButton({ icon, label, onPress, color, filled }: { icon: SFSymbol; label: string; onPress: () => void; color?: string; filled?: boolean }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} className="h-[44px] w-[44px] items-center justify-center active:opacity-60">
      <View className={cn("h-[36px] w-[36px] items-center justify-center rounded-full", filled && "bg-secondary")}>
        <Icon name={icon} size={18} color={color} />
      </View>
    </Pressable>
  );
}

/** The shape of rows that are on their way. */
export function SkeletonRows({ count = 4 }: { count?: number }) {
  return (
    <View className="gap-item" accessibilityLabel="Loading">
      {Array.from({ length: count }, (_, i) => (
        <View key={i} className="h-[64px] rounded-card bg-muted" style={{ opacity: 1 - i * 0.18 }} />
      ))}
    </View>
  );
}

export function Problem({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <View className="items-start gap-item rounded-card bg-card p-inset">
      <Text className="text-[17px]">{message}</Text>
      {onRetry ? <TextAction label="Retry" onPress={onRetry} /> : null}
    </View>
  );
}

export function Nothing({ line, action, onPress }: { line: string; action?: string; onPress?: () => void }) {
  return (
    <View className="items-start gap-item rounded-card bg-card p-inset">
      <Text className="text-[17px] text-muted-foreground">{line}</Text>
      {action && onPress ? <TextAction label={action} onPress={onPress} /> : null}
    </View>
  );
}

/** A sheet from the bottom edge, at its content's height. */
export function Sheet({ open, onClose, title, children }: { open: boolean; onClose: () => void; title?: string; children: ReactNode }) {
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={open} transparent animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : "height"}>
        <Pressable style={styles.scrim} onPress={onClose} accessibilityLabel="Close" />
        <View className="rounded-t-hero bg-card px-margin pt-margin" style={{ paddingBottom: insets.bottom + space.margin, maxHeight: "88%" }}>
          <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={[readable, { gap: space.item }]}>
            {title ? (
              <Display size={28} accessibilityRole="header" className="mb-stack uppercase">
                {title}
              </Display>
            ) : null}
            {children}
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

/** Asked only before something rare that can't be undone. */
export function Confirm({
  open,
  title,
  message,
  confirmLabel,
  onConfirm,
  onClose,
  busy,
}: {
  open: boolean;
  title: string;
  message?: string;
  confirmLabel: string;
  onConfirm: () => void;
  onClose: () => void;
  busy?: boolean;
}) {
  return (
    <Sheet open={open} onClose={onClose} title={title}>
      {message ? <Text className="mb-stack text-[17px] leading-[22px] text-muted-foreground">{message}</Text> : null}
      <BigButton label={confirmLabel} variant="danger" onPress={onConfirm} busy={busy} />
      <BigButton label="Cancel" variant="quiet" onPress={onClose} />
    </Sheet>
  );
}

/** A small figure with its name beneath: the scoreboard's cell. */
export function Stat({ value, unit, label, accent }: { value: string; unit?: string; label: string; accent?: boolean }) {
  return (
    <View className="flex-1">
      <View className="flex-row items-baseline gap-inline">
        <Display size={34} className={accent ? "text-primary" : undefined}>
          {value}
        </Display>
        {unit ? <Text className="text-[13px] font-semibold text-muted-foreground">{unit}</Text> : null}
      </View>
      <Text className="text-[13px] text-muted-foreground">{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({ scrim: { flex: 1, backgroundColor: "rgba(0,0,0,0.55)" } });
