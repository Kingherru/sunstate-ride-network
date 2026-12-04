// Shared Reservations bucket rules (client query keys + server filters).
export const RESERVATION_CANCELED_STATUSES = ["canceled", "cancelled", "declined", "denied", "no_show", "expired"] as const;
export type ReservationTab = "unconfirmed" | "booked" | "past" | "canceled";

/** Distinct cache key per tab so Past and Canceled never share cached rows. */
export function reservationQueryKey(tab: ReservationTab, scope: string, userId: string, organized: boolean) {
  return ["reservations-by-state", tab, scope, userId, organized ? "organized" : "legacy"] as const;
}

/** Server filter: Canceled spans every reservation_state; other tabs exclude canceled rows. */
export function reservationServerFilter(tab: ReservationTab | "history", organized: boolean):
  | { kind: "canceled"; statuses: string[] }
  | { kind: "state"; state: string; bookedIncludesAcceptedReferrals: boolean; excludeStatuses: string[] } {
  if (tab === "canceled") return { kind: "canceled", statuses: [...RESERVATION_CANCELED_STATUSES] };
  return {
    kind: "state",
    state: tab,
    bookedIncludesAcceptedReferrals: organized && tab === "booked",
    excludeStatuses: tab === "history" ? [] : [...RESERVATION_CANCELED_STATUSES],
  };
}
