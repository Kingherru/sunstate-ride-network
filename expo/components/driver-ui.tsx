import type { ReactNode } from "react";
import { View } from "react-native";

import { Button } from "@/components/ui/Button";
import { Text } from "@/components/ui/Text";
import { cn } from "@/lib/utils";

export function Pill({ label, tone }: { label: string; tone: "ok" | "wait" | "bad" }) {
  const box = tone === "ok" ? "bg-[#e3f6ed] dark:bg-[#12402f]" : tone === "wait" ? "bg-[#fff1d9] dark:bg-[#4a3410]" : "bg-[#fde7e5] dark:bg-[#4d1c18]";
  const ink = tone === "ok" ? "text-[#126046] dark:text-[#9be3c3]" : tone === "wait" ? "text-[#88500d] dark:text-[#ffd08a]" : "text-[#9a2219] dark:text-[#ffb3ab]";
  return (
    <View className={cn("rounded-full px-3 py-1", box)}>
      <Text className={cn("text-xs font-bold", ink)}>{label}</Text>
    </View>
  );
}

export function Panel({ children, className }: { children: ReactNode; className?: string }) {
  return <View className={cn("rounded-card border-hairline border-border bg-card p-4", className)}>{children}</View>;
}

export function Skeleton({ rows = 3 }: { rows?: number }) {
  return (
    <View className="gap-3">
      {Array.from({ length: rows }, (_, i) => (
        <View key={i} className="min-h-[96px] rounded-card bg-muted" />
      ))}
    </View>
  );
}

export function Failed({ what, onRetry }: { what: string; onRetry: () => void }) {
  return (
    <Panel className="gap-3">
      <Text className="font-semibold">We couldn’t load {what}.</Text>
      <Text variant="caption">Check your connection and try again.</Text>
      <Button onPress={onRetry}>Try again</Button>
    </Panel>
  );
}
