import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';

const inboxInput = z.object({ workspaceId: z.string().uuid().nullable().default(null) }).strict();
export const listDriverMessaging = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => inboxInput.parse(i))
  .handler(async ({ data, context }) => (await import('./driver-messaging.server')).driverInbox(context, data.workspaceId));

const openInput = z.object({ workspaceId: z.string().uuid(), driverId: z.string().uuid() }).strict();
export const openDriverConversation = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => openInput.parse(i))
  .handler(async ({ data, context }) => (await import('./driver-messaging.server')).openDriver(context, data.workspaceId, data.driverId));

const threadInput = z.object({ workspaceId: z.string().uuid().nullable().default(null), conversationId: z.string().uuid() }).strict();
export const getDriverConversation = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => threadInput.parse(i))
  .handler(async ({ data, context }) => (await import('./driver-messaging.server')).driverThread(context, data.workspaceId, data.conversationId));

const sendInput = threadInput.extend({ body: z.string().trim().min(1).max(2000), clientId: z.string().uuid() });
export const sendDriverMessage = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => sendInput.parse(i))
  .handler(async ({ data, context }) => (await import('./driver-messaging.server')).sendDriver(context, data.conversationId, data.body, data.clientId, data.workspaceId));

export const markDriverConversationRead = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => z.object({ conversationId: z.string().uuid() }).strict().parse(i))
  .handler(async ({ data, context }) => (await import('./driver-messaging.server')).markDriverRead(context, data.conversationId));
