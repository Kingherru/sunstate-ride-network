import { useState } from "react";
import { ScheduleCalendarPanel } from "@/components/dashboard/ScheduleCalendarPanel";
import { ScheduleRangeView } from "./ScheduleRangeView";
import { SegTabs } from "./SegTabs";
/** Day board plus week/month leg views; shared by the provider Schedule page and the Master-Admin preview. */
export function ScheduleViews() {
  const [view, setView] = useState<"day" | "week" | "month">("day");
  return <>
    <SegTabs label="Schedule view" value={view} onChange={setView} options={[{ value: "day", label: "Day" }, { value: "week", label: "Week" }, { value: "month", label: "Month" }]} />
    {view === "day" ? <ScheduleCalendarPanel /> : <ScheduleRangeView key={view} view={view} />}
  </>;
}
