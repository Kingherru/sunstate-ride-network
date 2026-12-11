/** "City, ST", plus "Out of state" only when both operating states are known and differ. */
export function placeLabel(city: string | null | undefined, state: string | null | undefined, homeState: string | null | undefined) {
  const st = state ? String(state).toUpperCase() : null, home = homeState ? String(homeState).toUpperCase() : null;
  const place = city ? (st ? `${city}, ${st}` : city) : st ?? "Location not on file";
  const out = !!st && !!home && st !== home;
  return { place, out, tip: out ? `Operates in ${st}; your drivers operate in ${home}` : st && home ? `Same state as your drivers (${home})` : "Operating state not known" };
}
