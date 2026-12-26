import { Redirect } from "expo-router";
import { useState } from "react";
import { KeyboardAvoidingView, Platform, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Text } from "@/components/ui/Text";
import { signIn, signInReady, useSession } from "@/lib/driver-session";

export default function SignInScreen() {
  const insets = useSafeAreaInsets();
  const { session, loading } = useSession();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");

  if (session) return <Redirect href="/(tabs)/overview" />;

  const submit = async () => {
    if (!email.trim() || !password) return setProblem("Enter your email and password.");
    setBusy(true);
    setProblem("");
    try { await signIn(email.trim(), password); }
    catch { setProblem("That email and password didn’t match a driver account."); }
    finally { setBusy(false); }
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : "height"}>
      <ScrollView
        className="flex-1 bg-background"
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ paddingTop: insets.top + 20, paddingBottom: insets.bottom + 20, paddingHorizontal: 20 }}
      >
        <View className="rounded-hero bg-[#133457] p-6">
          <Text className="text-sm font-extrabold text-white">
            MY FLORIDA <Text className="text-sm font-extrabold text-[#ffad57]">NEMT</Text>
          </Text>
          <Text className="mt-8 text-3xl font-bold text-white">Driver sign in</Text>
          <Text className="mt-2 text-base text-[#c5dced]">View your schedule and navigate to each stop.</Text>
        </View>

        <View className="mt-8 gap-3">
          <Text className="text-sm font-semibold">Email</Text>
          <Input
            value={email}
            onChangeText={setEmail}
            autoCapitalize="none"
            autoCorrect={false}
            keyboardType="email-address"
            textContentType="username"
            autoComplete="username"
            returnKeyType="next"
            accessibilityLabel="Email"
            className="min-h-[52px]"
          />
          <Text className="mt-2 text-sm font-semibold">Password</Text>
          <Input
            value={password}
            onChangeText={setPassword}
            secureTextEntry
            textContentType="password"
            autoComplete="current-password"
            returnKeyType="go"
            onSubmitEditing={submit}
            accessibilityLabel="Password"
            className="min-h-[52px]"
          />
          {problem ? <Text className="text-sm text-destructive">{problem}</Text> : null}
          <Button className="mt-3 min-h-[56px]" disabled={busy || loading || !signInReady} onPress={submit}>
            {busy ? "Signing in…" : "Sign in"}
          </Button>
          {signInReady ? (
            <Text variant="caption">Use the same email and password as your driver account on myfloridanemt.com.</Text>
          ) : (
            <Text variant="caption">Sign-in isn’t switched on in this version yet. It uses your existing driver account once it is.</Text>
          )}
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
