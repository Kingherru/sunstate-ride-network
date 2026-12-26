import AsyncStorage from "@react-native-async-storage/async-storage";
import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import { Alert, Linking, Platform } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useTabBarClearance } from "@/components/floating-tab-bar";

import { listDriverSchedule, type ListDriverScheduleOutput } from "./api.gen";

export type Schedule = ListDriverScheduleOutput;
export type Leg = Schedule["legs"][number];
export type Stop = Leg["pickup"];

const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export function dayLabel(day: string): string {
  const d = new Date(`${day}T12:00:00Z`);
  return `${DAYS[d.getUTCDay()]}, ${MONTHS[d.getUTCMonth()]} ${d.getUTCDate()}`;
}
export function clockTime(time: string | null, clock: string): string {
  if (!time) return "Time to be set";
  const [h, m] = time.split(":");
  const hour = Number(h);
  return clock === "24" ? `${h}:${m}` : `${hour % 12 || 12}:${m} ${hour >= 12 ? "PM" : "AM"}`;
}
export const money = (cents: number) => `$${(cents / 100).toFixed(2)}`;
export function stopLines(s: Stop): { first: string; second: string } {
  return {
    first: [s.street, s.unit ? `Unit ${s.unit}` : null].filter(Boolean).join(", ") || "Address not shared yet",
    second: [s.city, [s.state, s.zip].filter(Boolean).join(" ")].filter(Boolean).join(", "),
  };
}
export function legState(l: Leg): { label: string; tone: "ok" | "wait" | "bad" } {
  if (l.status === "completed") return { label: "Completed", tone: "ok" };
  if (l.status === "canceled") return { label: "Canceled", tone: "bad" };
  if (l.responseStatus === "declined") return { label: "Declined", tone: "bad" };
  if (l.responseRequired && l.responseStatus === "pending") return { label: "New offer", tone: "wait" };
  if (l.responseStatus === "accepted") return { label: "Accepted", tone: "ok" };
  return { label: "Assigned", tone: "ok" };
}

/* One shared copy of the week's legs, so the list and the trip screen always agree. */
type State = { data: Schedule | null; loading: boolean; failed: boolean };
let state: State = { data: null, loading: false, failed: false };
const listeners = new Set<() => void>();
const set = (next: Partial<State>) => { state = { ...state, ...next }; listeners.forEach((l) => l()); };
export async function refreshSchedule(): Promise<void> {
  if (state.loading) return;
  set({ loading: true, failed: false });
  try { set({ data: await listDriverSchedule(), loading: false }); }
  catch { set({ loading: false, failed: true }); }
}
export function clearSchedule() { set({ data: null, failed: false }); }
export function useSchedule(): State {
  const s = useSyncExternalStore((l) => { listeners.add(l); return () => listeners.delete(l); }, () => state, () => state);
  useEffect(() => { if (!state.data && !state.loading && !state.failed) void refreshSchedule(); }, []);
  return s;
}

/* Directions: the driver's saved choice of maps app. */
export type MapChoice = "ask" | "apple" | "google";
const MAP_KEY = "driver.mapChoice";
export function useMapChoice(): [MapChoice, (v: MapChoice) => void] {
  const [choice, setChoice] = useState<MapChoice>("ask");
  useEffect(() => { AsyncStorage.getItem(MAP_KEY).then((v) => { if (v === "apple" || v === "google" || v === "ask") setChoice(v); }).catch(() => undefined); }, []);
  const save = useCallback((v: MapChoice) => { setChoice(v); AsyncStorage.setItem(MAP_KEY, v).catch(() => undefined); }, []);
  return [choice, save];
}
export function openDirections(s: Stop, choice: MapChoice) {
  const dest = encodeURIComponent([s.street, s.city, s.state, s.zip].filter(Boolean).join(", "));
  if (!dest) return;
  const apple = `https://maps.apple.com/?daddr=${dest}&dirflg=d`;
  const google = `https://www.google.com/maps/dir/?api=1&destination=${dest}&travelmode=driving`;
  const open = (url: string) => { Linking.openURL(url).catch(() => undefined); };
  if (choice === "apple") return open(apple);
  if (choice === "google" || Platform.OS === "web") return open(google);
  Alert.alert("Get directions", undefined, [
    { text: "Apple Maps", onPress: () => open(apple) },
    { text: "Google Maps", onPress: () => open(google) },
    { text: "Cancel", style: "cancel" },
  ]);
}

/** Padding for the first scroll view of a tab screen, per platform. */
export function useTabPadding(): { paddingTop: number; paddingBottom: number } {
  const insets = useSafeAreaInsets();
  const clearance = useTabBarClearance();
  if (Platform.OS === "ios") return { paddingTop: 0, paddingBottom: 16 };
  if (Platform.OS === "android") return { paddingTop: insets.top, paddingBottom: 16 };
  return { paddingTop: insets.top, paddingBottom: clearance + 16 };
}
