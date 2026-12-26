import * as Crypto from "expo-crypto";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { FlatList, KeyboardAvoidingView, Platform, Pressable, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Failed } from "@/components/driver-ui";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Text } from "@/components/ui/Text";
import { getDriverConversation, sendDriverMessage, type GetDriverConversationOutput } from "@/lib/api.gen";

export default function ChatScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [thread, setThread] = useState<GetDriverConversationOutput | null>(null);
  const [failed, setFailed] = useState(false);
  const [body, setBody] = useState("");
  const [sending, setSending] = useState(false);
  const [problem, setProblem] = useState("");
  const load = useCallback(async () => {
    setFailed(false);
    try { setThread(await getDriverConversation({ id })); } catch { setFailed(true); }
  }, [id]);
  useEffect(() => { void load(); }, [load]);

  const send = async () => {
    const text = body.trim();
    if (!text || sending) return;
    setSending(true); setProblem("");
    try { await sendDriverMessage({ id, body: text, clientId: Crypto.randomUUID() }); setBody(""); await load(); }
    catch { setProblem("That message didn’t send. Try again."); }
    finally { setSending(false); }
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : "height"}>
      <View className="flex-1 bg-background" style={{ paddingTop: insets.top }}>
        <View className="flex-row items-center px-5">
          <Pressable accessibilityRole="button" onPress={() => router.back()} className="min-h-[44px] min-w-[44px] justify-center active:opacity-60">
            <Text className="text-base font-semibold text-primary">‹ Back</Text>
          </Pressable>
          <Text className="flex-1 text-center text-lg font-bold">Dispatch</Text>
          <View className="w-[44px]" />
        </View>
        <FlatList
          className="flex-1"
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{ padding: 20, gap: 8 }}
          data={thread?.messages ?? []}
          keyExtractor={(m) => m.id}
          renderItem={({ item }) => (
            <View className={`max-w-[82%] rounded-card px-4 py-3 ${item.mine ? "self-end bg-[#133457]" : "self-start bg-card"}`}>
              <Text className={`text-base ${item.mine ? "text-white" : ""}`}>{item.body}</Text>
            </View>
          )}
          ListEmptyComponent={failed ? <Failed what="this conversation" onRetry={() => void load()} /> : thread ? <Text variant="caption">No messages yet.</Text> : undefined}
        />
        {thread?.canSend ? (
          <View className="gap-2 px-5 pt-2" style={{ paddingBottom: insets.bottom + 8 }}>
            {problem ? <Text className="text-sm text-destructive">{problem}</Text> : null}
            <View className="flex-row items-end gap-2">
              <Input value={body} onChangeText={setBody} placeholder="Message dispatch" multiline accessibilityLabel="Message" className="min-h-[48px] flex-1" />
              <Button className="min-h-[48px]" disabled={sending || !body.trim()} onPress={send}>Send</Button>
            </View>
          </View>
        ) : thread ? (
          <Text variant="caption" className="px-5" style={{ paddingBottom: insets.bottom + 12 }}>This connection has ended. History is read-only.</Text>
        ) : null}
      </View>
    </KeyboardAvoidingView>
  );
}
