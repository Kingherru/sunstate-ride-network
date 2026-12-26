import { useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import { ScrollView, View } from "react-native";

import { Failed, Panel, Skeleton } from "@/components/driver-ui";
import { SegmentedControl } from "@/components/native";
import { Button } from "@/components/ui/Button";
import { Text } from "@/components/ui/Text";
import { getDriverAccount, type GetDriverAccountOutput } from "@/lib/api.gen";
import { clearSchedule, useMapChoice, useTabPadding } from "@/lib/driver";
import { signOut } from "@/lib/driver-session";

function Row({ label, value }: { label: string; value: string }) {
  return (
    <View className="min-h-[48px] flex-row items-center gap-3">
      <Text className="text-base text-muted-foreground">{label}</Text>
      <Text className="flex-1 text-right text-base font-semibold">{value || "Not set"}</Text>
    </View>
  );
}

export default function SettingsScreen() {
  const pad = useTabPadding();
  const [mapChoice, setMapChoice] = useMapChoice();
  const [data, setData] = useState<GetDriverAccountOutput | null>(null);
  const [failed, setFailed] = useState(false);
  const load = useCallback(async () => {
    setFailed(false);
    try { setData(await getDriverAccount()); } catch { setFailed(true); }
  }, []);
  useFocusEffect(useCallback(() => { void load(); }, [load]));
  const home = data ? [data.home.street, data.home.city, [data.home.state, data.home.zip].filter(Boolean).join(" ")].filter(Boolean).join(", ") : "";

  return (
    <ScrollView className="flex-1 bg-background" contentInsetAdjustmentBehavior="automatic" contentContainerStyle={{ paddingTop: pad.paddingTop + 16, paddingBottom: pad.paddingBottom, paddingHorizontal: 20, gap: 12 }}>
      <Text className="text-3xl font-bold">Settings</Text>
      {!data && failed ? <Failed what="your details" onRetry={() => void load()} /> : !data ? <Skeleton rows={2} /> : (
        <>
          <Panel>
            <Row label="Name" value={`${data.firstName} ${data.lastName}`.trim()} />
            <View className="h-hairline bg-border" />
            <Row label="Phone" value={data.phone} />
            <View className="h-hairline bg-border" />
            <Row label="Email" value={data.email ?? ""} />
            <View className="h-hairline bg-border" />
            <Row label="Clock" value={data.clock === "24" ? "24-hour" : "12-hour"} />
          </Panel>
          <Panel>
            <Text className="text-sm text-muted-foreground">Home base</Text>
            <Text className="mt-1 text-base font-semibold">{home || "Not set"}</Text>
            <Text variant="caption" className="mt-2">Only you can see this. Change it in your driver account on the website.</Text>
          </Panel>
        </>
      )}
      <Panel className="gap-3">
        <Text className="text-base font-semibold">Directions open in</Text>
        <SegmentedControl options={[{ label: "Ask", value: "ask" }, { label: "Apple Maps", value: "apple" }, { label: "Google Maps", value: "google" }]} value={mapChoice} onChange={setMapChoice} />
      </Panel>
      <Button variant="tinted" className="mt-4 min-h-[56px]" onPress={() => { clearSchedule(); void signOut(); }}>Sign out</Button>
    </ScrollView>
  );
}
