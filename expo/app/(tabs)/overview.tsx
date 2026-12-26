import { useFocusEffect, useRouter } from "expo-router";
import { useCallback, useMemo, useState } from "react";
import { Pressable, RefreshControl, SectionList, View } from "react-native";

import { Failed, Pill, Skeleton } from "@/components/driver-ui";
import { SegmentedControl } from "@/components/native";
import { Text } from "@/components/ui/Text";
import { clockTime, dayLabel, legState, refreshSchedule, stopLines, useSchedule, useTabPadding, type Leg } from "@/lib/driver";

type Trip = { key: string; tripId: string; date: string; legs: Leg[] };

export default function OverviewScreen() {
  const router = useRouter();
  const pad = useTabPadding();
  const { data, loading, failed } = useSchedule();
  const [range, setRange] = useState<"today" | "week">("today");
  useFocusEffect(useCallback(() => { void refreshSchedule(); }, []));

  const sections = useMemo(() => {
    const legs = (data?.legs ?? []).filter((l) => range === "week" || l.date === data?.today);
    const byDay = new Map<string, Map<string, Trip>>();
    for (const l of legs) {
      const day = byDay.get(l.date) ?? new Map<string, Trip>();
      const trip = day.get(l.tripId) ?? { key: `${l.date}:${l.tripId}`, tripId: l.tripId, date: l.date, legs: [] };
      trip.legs.push(l);
      day.set(l.tripId, trip);
      byDay.set(l.date, day);
    }
    const first = (t: Trip) => t.legs.map((l) => l.start ?? "99").sort()[0] ?? "99";
    return [...byDay.entries()].sort((a, b) => a[0].localeCompare(b[0])).map(([day, trips]) => ({
      title: dayLabel(day),
      data: [...trips.values()].map((t) => ({ ...t, legs: [...t.legs].sort((a, b) => (a.start ?? "99").localeCompare(b.start ?? "99")) })).sort((a, b) => first(a).localeCompare(first(b))),
    }));
  }, [data, range]);

  const counts = useMemo(() => {
    const legs = (data?.legs ?? []).filter((l) => range === "week" || l.date === data?.today);
    return {
      toDo: legs.filter((l) => l.status === "scheduled" && !(l.responseRequired && l.responseStatus === "pending")).length,
      offers: legs.filter((l) => l.status === "scheduled" && l.responseRequired && l.responseStatus === "pending").length,
      done: legs.filter((l) => l.status === "completed").length,
    };
  }, [data, range]);

  return (
    <SectionList
      className="flex-1 bg-background"
      contentInsetAdjustmentBehavior="automatic"
      contentContainerStyle={{ paddingTop: pad.paddingTop + 16, paddingBottom: pad.paddingBottom, paddingHorizontal: 20 }}
      sections={sections}
      keyExtractor={(t) => t.key}
      stickySectionHeadersEnabled={false}
      refreshControl={<RefreshControl refreshing={loading && !!data} onRefresh={() => void refreshSchedule()} />}
      ListHeaderComponent={
        <View className="gap-3 pb-2">
          <Text className="text-3xl font-bold">My trips</Text>
          <SegmentedControl options={[{ label: "Today", value: "today" }, { label: "This week", value: "week" }]} value={range} onChange={setRange} />
          {data ? (
            <View className="flex-row gap-2">
              {([["To do", counts.toDo], ["New offers", counts.offers], ["Completed", counts.done]] as const).map(([label, n]) => (
                <View key={label} className="flex-1 items-center rounded-control border-hairline border-border bg-card py-3">
                  <Text className="text-xl font-bold" style={{ fontVariant: ["tabular-nums"] }}>{n}</Text>
                  <Text className="text-xs text-muted-foreground">{label}</Text>
                </View>
              ))}
            </View>
          ) : undefined}
        </View>
      }
      renderSectionHeader={({ section }) => (
        <Text className="mb-2 mt-5 text-xs font-semibold uppercase tracking-wider text-muted-foreground">{section.title}</Text>
      )}
      ItemSeparatorComponent={() => <View className="h-3" />}
      renderItem={({ item }) => {
        const next = item.legs.find((l) => l.status === "scheduled") ?? item.legs[0]!;
        const state = legState(next);
        const from = stopLines(next.pickup), to = stopLines(next.dropoff);
        const finished = item.legs.every((l) => l.status !== "scheduled");
        return (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Trip at ${clockTime(next.start, data?.clock ?? "12")}, ${state.label}`}
            onPress={() => router.push({ pathname: "/trip/[id]", params: { id: item.tripId, date: item.date } })}
            className={`min-h-[96px] rounded-card border-hairline border-border bg-card p-4 active:bg-secondary ${finished ? "opacity-60" : ""}`}
          >
            <View className="flex-row items-center gap-2">
              <Text className="flex-1 text-xl font-bold" style={{ fontVariant: ["tabular-nums"] }}>{clockTime(next.start, data?.clock ?? "12")}</Text>
              <Pill label={state.label} tone={state.tone} />
            </View>
            <Text className="mt-1 text-base font-semibold">{next.rider ?? "Rider shown after you accept"}</Text>
            <Text className="mt-1 text-sm text-muted-foreground" numberOfLines={2}>{from.first} → {to.first}</Text>
            <Text className="mt-1 text-sm text-muted-foreground">
              {item.legs.length === 1 ? "1 leg" : `${item.legs.filter((l) => l.status === "completed").length} of ${item.legs.length} legs complete`}
            </Text>
          </Pressable>
        );
      }}
      ListEmptyComponent={
        !data && failed ? <Failed what="your trips" onRetry={() => void refreshSchedule()} />
          : !data ? <Skeleton />
          : <View className="rounded-card bg-card p-4"><Text>No trips {range === "today" ? "scheduled for today" : "scheduled this week"}.</Text><Text variant="caption" className="mt-1">New assignments from dispatch appear here.</Text></View>
      }
    />
  );
}
