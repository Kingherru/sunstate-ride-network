import { useFocusEffect, useRouter } from "expo-router";
import { useCallback, useState } from "react";
import { FlatList, Pressable, RefreshControl, View } from "react-native";

import { Failed, Panel, Skeleton } from "@/components/driver-ui";
import { Text } from "@/components/ui/Text";
import { listDriverConversations, type ListDriverConversationsOutput } from "@/lib/api.gen";
import { useTabPadding } from "@/lib/driver";

export default function MessagesScreen() {
  const router = useRouter();
  const pad = useTabPadding();
  const [rows, setRows] = useState<ListDriverConversationsOutput["conversations"] | null>(null);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);
  const load = useCallback(async () => {
    setLoading(true); setFailed(false);
    try { setRows((await listDriverConversations()).conversations); } catch { setFailed(true); } finally { setLoading(false); }
  }, []);
  useFocusEffect(useCallback(() => { void load(); }, [load]));

  return (
    <FlatList
      className="flex-1 bg-background"
      contentInsetAdjustmentBehavior="automatic"
      contentContainerStyle={{ paddingTop: pad.paddingTop + 16, paddingBottom: pad.paddingBottom, paddingHorizontal: 20 }}
      data={rows ?? []}
      keyExtractor={(r) => r.id}
      refreshControl={<RefreshControl refreshing={loading && !!rows} onRefresh={() => void load()} />}
      ListHeaderComponent={<Text className="pb-4 text-3xl font-bold">Messages</Text>}
      ItemSeparatorComponent={() => <View className="h-hairline bg-border" />}
      renderItem={({ item, index }) => (
        <Pressable accessibilityRole="button" onPress={() => router.push({ pathname: "/chat/[id]", params: { id: item.id } })} className="min-h-[64px] flex-row items-center gap-3 py-2 active:opacity-70">
          <View className="flex-1">
            <Text className="text-base font-semibold">{(rows?.length ?? 0) > 1 ? `Dispatch ${index + 1}` : "Dispatch"}</Text>
            <Text className="text-sm text-muted-foreground" numberOfLines={1}>{item.lastMessage ?? "No messages yet"}</Text>
          </View>
          {item.unread > 0 ? (
            <View className="min-w-[24px] items-center rounded-full bg-[#bf4605] px-2 py-1"><Text className="text-xs font-bold text-white">{item.unread}</Text></View>
          ) : null}
        </Pressable>
      )}
      ListEmptyComponent={
        !rows && failed ? <Failed what="your messages" onRetry={() => void load()} />
          : !rows ? <Skeleton rows={2} />
          : <Panel><Text className="font-semibold">No conversations yet.</Text><Text variant="caption" className="mt-1">Messages from dispatch appear here.</Text></Panel>
      }
    />
  );
}
