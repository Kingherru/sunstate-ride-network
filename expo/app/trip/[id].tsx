import { useLocalSearchParams, useRouter } from "expo-router";
import { useMemo, useState } from "react";
import { Pressable, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Failed, Panel, Pill, Skeleton } from "@/components/driver-ui";
import { Button } from "@/components/ui/Button";
import { Text } from "@/components/ui/Text";
import { useToast } from "@/components/ui/Toast";
import { respondToDriverLeg } from "@/lib/api.gen";
import { clockTime, dayLabel, legState, openDirections, refreshSchedule, stopLines, useMapChoice, useSchedule, type Leg, type Stop } from "@/lib/driver";

function StopRow({ label, time, stop, end, done, onPress }: { label: string; time: string; stop: Stop; end?: boolean; done: boolean; onPress: () => void }) {
  const lines = stopLines(stop);
  return (
    <Pressable accessibilityRole="link" accessibilityLabel={`${label}, ${lines.first}. Opens directions`} onPress={onPress} className={`min-h-[64px] flex-row gap-3 py-2 active:opacity-70 ${done ? "opacity-50" : ""}`}>
      <View className={`mt-1 h-3 w-3 rounded-full ${end ? "bg-[#ea8b34]" : "border-2 border-primary bg-card"}`} />
      <View className="flex-1">
        <View className="flex-row items-baseline gap-2">
          <Text className="flex-1 text-sm font-semibold">{label}</Text>
          <Text className="text-base font-bold" style={{ fontVariant: ["tabular-nums"] }}>{time}</Text>
        </View>
        <Text className="mt-1 text-base text-primary">{lines.first}</Text>
        {lines.second ? <Text className="text-sm text-muted-foreground">{lines.second}</Text> : null}
        {stop.accessCode ? <Text className="mt-1 text-sm text-muted-foreground">Entry code {stop.accessCode}</Text> : null}
      </View>
    </Pressable>
  );
}

export default function TripScreen() {
  const { id, date } = useLocalSearchParams<{ id: string; date?: string }>();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const toast = useToast();
  const { data, failed } = useSchedule();
  const [mapChoice] = useMapChoice();
  const [picked, setPicked] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const legs = useMemo(
    () => (data?.legs ?? []).filter((l) => l.tripId === id && (!date || l.date === date)).sort((a, b) => (a.start ?? "99").localeCompare(b.start ?? "99")),
    [data, id, date],
  );
  const leg: Leg | undefined = legs.find((l) => l.id === picked) ?? legs.find((l) => l.status === "scheduled") ?? legs[0];
  const clock = data?.clock ?? "12";
  const offer = leg && leg.status === "scheduled" && leg.responseRequired && leg.responseStatus === "pending" && leg.offerId ? leg.offerId : null;

  const respond = async (accept: boolean) => {
    if (!offer || busy) return;
    setBusy(true);
    try {
      await respondToDriverLeg({ offerId: offer, accept });
      await refreshSchedule();
      toast.show({ message: accept ? "Trip accepted" : "Trip declined" });
      if (!accept) router.back();
    } catch {
      toast.show({ message: "That didn’t go through. Try again." });
    } finally { setBusy(false); }
  };

  return (
    <View className="flex-1 bg-background">
      <ScrollView contentContainerStyle={{ paddingTop: insets.top + 8, paddingBottom: insets.bottom + (offer ? 120 : 24), paddingHorizontal: 20 }}>
        <Pressable accessibilityRole="button" onPress={() => router.back()} className="min-h-[44px] justify-center self-start active:opacity-60">
          <Text className="text-base font-semibold text-primary">‹ Back to trips</Text>
        </Pressable>

        {!leg ? (
          !data && failed ? <Failed what="this trip" onRetry={() => void refreshSchedule()} /> : !data ? <Skeleton rows={2} /> : (
            <Panel><Text className="font-semibold">This trip is no longer on your schedule.</Text><Text variant="caption" className="mt-1">Dispatch may have changed or reassigned it.</Text></Panel>
          )
        ) : (
          <View className="gap-3">
            <View className="flex-row items-center gap-2">
              <Text className="flex-1 text-sm text-muted-foreground">{dayLabel(leg.date)}</Text>
              <Pill {...legState(leg)} />
            </View>

            <Panel>
              <Text className="text-xs text-muted-foreground">Rider</Text>
              <Text className="mt-1 text-xl font-bold">{leg.rider ?? "Shown after you accept"}</Text>
            </Panel>

            {legs.length > 1 ? (
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
                {legs.map((l, i) => {
                  const on = l.id === leg.id;
                  return (
                    <Pressable key={l.id} accessibilityRole="tab" accessibilityState={{ selected: on }} onPress={() => setPicked(l.id)}
                      className={`min-h-[48px] min-w-[96px] items-center justify-center rounded-control px-4 ${on ? "bg-[#133457]" : l.status === "completed" ? "bg-[#fde7e5] dark:bg-[#4d1c18]" : "bg-secondary"}`}>
                      <Text className={`text-sm font-semibold ${on ? "text-white" : ""}`}>Leg {i + 1} of {legs.length}</Text>
                      <Text className={`text-xs ${on ? "text-[#c5dced]" : "text-muted-foreground"}`}>{l.status === "completed" ? "Completed" : clockTime(l.start, clock)}</Text>
                    </Pressable>
                  );
                })}
              </ScrollView>
            ) : null}

            <Panel className={leg.status === "completed" ? "bg-[#fde7e5] dark:bg-[#4d1c18]" : ""}>
              <StopRow label="Pickup" time={clockTime(leg.start, clock)} stop={leg.pickup} done={leg.status === "completed"} onPress={() => openDirections(leg.pickup, mapChoice)} />
              <View className="my-1 h-hairline bg-border" />
              <StopRow label="Drop-off" time={leg.end ? clockTime(leg.end, clock) : "—"} stop={leg.dropoff} end done={leg.status === "completed"} onPress={() => openDirections(leg.dropoff, mapChoice)} />
            </Panel>
            <Text variant="caption">Tap an address for directions.</Text>

            <Panel className="flex-row items-center">
              <Text className="flex-1 text-base">Wait time at drop-off</Text>
              <Text className="text-base font-bold text-[#b45f0a] dark:text-[#ffad57]">{leg.waitMinutes ? `${leg.waitMinutes} min` : "None"}</Text>
            </Panel>

            {leg.status === "scheduled" && !offer ? (
              <Panel>
                <Text className="font-semibold">Recording pickup and drop-off</Text>
                <Text variant="caption" className="mt-1">Recording stop times from the phone isn’t available yet. Dispatch marks this leg complete for now.</Text>
              </Panel>
            ) : null}
          </View>
        )}
      </ScrollView>

      {offer ? (
        <View className="absolute bottom-0 left-0 right-0 flex-row gap-3 border-hairline border-border bg-background px-5 pt-3" style={{ paddingBottom: insets.bottom + 12 }}>
          <Button variant="tinted" className="min-h-[56px] flex-1" disabled={busy} onPress={() => respond(false)}>Decline</Button>
          <Button className="min-h-[56px] flex-1" disabled={busy} onPress={() => respond(true)}>{busy ? "Sending…" : "Accept trip"}</Button>
        </View>
      ) : null}
    </View>
  );
}
