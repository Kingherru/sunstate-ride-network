import { useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import { FlatList, RefreshControl, View } from "react-native";

import { Failed, Panel, Skeleton } from "@/components/driver-ui";
import { Text } from "@/components/ui/Text";
import { getDriverAccount, type GetDriverAccountOutput } from "@/lib/api.gen";
import { dayLabel, money, useTabPadding } from "@/lib/driver";

export default function EarningsScreen() {
  const pad = useTabPadding();
  const [data, setData] = useState<GetDriverAccountOutput | null>(null);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);
  const load = useCallback(async () => {
    setLoading(true); setFailed(false);
    try { setData(await getDriverAccount()); } catch { setFailed(true); } finally { setLoading(false); }
  }, []);
  useFocusEffect(useCallback(() => { void load(); }, [load]));

  const total = (data?.earnings ?? []).reduce((sum, e) => sum + e.cents, 0);
  return (
    <FlatList
      className="flex-1 bg-background"
      contentInsetAdjustmentBehavior="automatic"
      contentContainerStyle={{ paddingTop: pad.paddingTop + 16, paddingBottom: pad.paddingBottom, paddingHorizontal: 20 }}
      data={data?.earnings ?? []}
      keyExtractor={(e) => e.id}
      refreshControl={<RefreshControl refreshing={loading && !!data} onRefresh={() => void load()} />}
      ListHeaderComponent={
        <View className="gap-3 pb-4">
          <Text className="text-3xl font-bold">Earnings</Text>
          {data?.payroll ? (
            <Panel>
              <Text className="font-semibold">Hourly or salaried driver</Text>
              <Text variant="caption" className="mt-1">Your provider handles pay through payroll. Contact them for hours, pay statements or salary details.</Text>
            </Panel>
          ) : undefined}
          {data && data.earnings.length ? (
            <View>
              <Text className="text-sm text-muted-foreground">Recorded for completed trips</Text>
              <Text className="text-4xl font-bold" style={{ fontVariant: ["tabular-nums"], lineHeight: 46 }}>{money(total)}</Text>
              <Text variant="caption">Your {data.earnings.length} most recent completed legs. View only.</Text>
            </View>
          ) : undefined}
        </View>
      }
      ItemSeparatorComponent={() => <View className="h-hairline bg-border" />}
      renderItem={({ item }) => (
        <View className="min-h-[52px] flex-row items-center">
          <Text className="flex-1 text-base">{dayLabel(item.date)}</Text>
          <Text className="text-base font-semibold" style={{ fontVariant: ["tabular-nums"] }}>{money(item.cents)}</Text>
        </View>
      )}
      ListEmptyComponent={
        !data && failed ? <Failed what="your earnings" onRetry={() => void load()} />
          : !data ? <Skeleton rows={2} />
          : data.payroll ? undefined
          : <Panel><Text className="font-semibold">No recorded earnings yet.</Text><Text variant="caption" className="mt-1">Completed trips appear here once your provider records the payout.</Text></Panel>
      }
    />
  );
}
