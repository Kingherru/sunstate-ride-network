import { getPortalPreferences } from '@/lib/portal-preferences.functions';
import type { LegClock } from '@/lib/leg-columns';
import { usePortalQuery } from './preview-data';

/** The viewer's saved 12/24-hour preference (12-hour until one is saved), shared by every leg table. */
export function useLegClock(): LegClock {
  return usePortalQuery({ queryKey: ['portal-preferences'], queryFn: () => getPortalPreferences() }).data?.schedule_clock === '24' ? '24' : '12';
}
