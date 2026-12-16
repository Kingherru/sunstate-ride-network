import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';
import type { MessagingRecipient } from './categorized-messaging';

export const listMessagingRecipients = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => z.object({ workspaceId: z.string().uuid() }).strict().parse(i))
  .handler(async ({ data, context }): Promise<MessagingRecipient[]> => {
    const { data: allowed } = await context.supabase.rpc('can_access_workspace_messages', { ws: data.workspaceId });
    if (!allowed) throw new Error('Workspace messaging permission required.');
    const { supabaseAdmin } = await import('@/integrations/supabase/client.server');
    const { connectedCandidates } = await import('./messaging-connections.server');
    const businesses = await connectedCandidates(supabaseAdmin, data.workspaceId);
    const { data: drivers, error } = await (context.supabase as any).rpc('driver_messaging_inbox', { _ws: data.workspaceId });
    // A failed driver source must not hide healthy business recipients; the driver inbox reports its own error.
    if (error) console.error('driver_messaging_inbox failed for recipients', error.message);
    return [
      ...businesses.map((b: any) => ({ key: `business:${b.workspaceId}`, kind: 'business' as const, targetWorkspaceId: b.workspaceId, name: b.displayName, category: b.category })),
      ...(error ? [] : drivers ?? []).filter((d: any) => d.can_send).map((d: any) => ({ key: `driver:${d.workspace_id}:${d.driver_id}`, kind: 'driver' as const, targetWorkspaceId: d.workspace_id, driverId: d.driver_id, name: d.other_name, category: d.category })),
    ];
  });
