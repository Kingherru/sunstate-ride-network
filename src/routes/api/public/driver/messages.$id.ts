import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { apiError, apiGet, apiHandlers, apiPost } from "@/lib/api-route";
import { driverThread, markDriverRead, sendDriver } from "@/lib/driver-messaging.server";

/* Driver phone app: one of the signed-in driver's own conversations. Sending rechecks the active connection in the database. */
export const Route = createFileRoute("/api/public/driver/messages/$id")({
  server: {
    handlers: apiHandlers(
      apiGet({
        name: "getDriverConversation",
        input: z.object({ id: z.uuid() }),
        output: z.object({ canSend: z.boolean(), messages: z.array(z.object({ id: z.string(), mine: z.boolean(), body: z.string(), createdAt: z.string() })) }),
        handler: async ({ input, supabase }) => {
          const thread = await driverThread({ supabase }, null, input.id);
          if (!thread.ok) throw apiError(404, "Conversation not found");
          await markDriverRead({ supabase }, input.id).catch(() => undefined);
          return { canSend: !!thread.conversation.canSend, messages: thread.messages.map((m: { id: string; senderWorkspaceId: string; body: string; createdAt: string }) => ({
            id: String(m.id), mine: m.senderWorkspaceId === "driver-self", body: m.body, createdAt: m.createdAt,
          })) };
        },
      }),
      apiPost({
        name: "sendDriverMessage",
        input: z.object({ id: z.uuid(), body: z.string().trim().min(1).max(2000), clientId: z.uuid() }),
        output: z.object({ id: z.string() }),
        handler: async ({ input, supabase }) => {
          try { const sent = await sendDriver({ supabase }, input.id, input.body, input.clientId, null); return { id: sent.id }; }
          catch (e) { throw apiError(409, e instanceof Error ? e.message : "Could not send that message."); }
        },
      }),
    ),
  },
});
