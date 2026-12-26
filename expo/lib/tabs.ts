import type { AndroidSymbol, SFSymbol } from "expo-symbols";

export const accent = "#136aaa";
export const accentTint = "#d6e8f6";
export const orange = "#b45f0a";

export const tabs: { name: string; title: string; sf: { default: SFSymbol; selected: SFSymbol }; md: AndroidSymbol }[] = [
  { name: "overview", title: "Overview", sf: { default: "house", selected: "house.fill" }, md: "home" },
  { name: "messages", title: "Messages", sf: { default: "message", selected: "message.fill" }, md: "chat" },
  { name: "settings", title: "Settings", sf: { default: "gearshape", selected: "gearshape.fill" }, md: "settings" },
  { name: "earnings", title: "Earnings", sf: { default: "dollarsign.circle", selected: "dollarsign.circle.fill" }, md: "payments" },
];
