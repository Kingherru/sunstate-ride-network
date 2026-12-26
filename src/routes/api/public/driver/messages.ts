import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { apiGet, apiHandlers } from "@/lib/api-route";
import { driverInbox } from "@/lib/driver-messaging.server";

/* Driver phone app: the signed-in driver's own dispatch conversations. The other party is shown as Dispatch. */
export const Route = createFileRoute("/api/public/driver/messages")({
  server: {
    handlers: apiHandlers(
      apiGet({
        name: "listDriverConversations",
        output: z.object({ conversations: z.array(z.object({
          id: z.string(), lastMessage: z.string().nullable(), lastAt: z.string().nullable(), unread: z.number(), canSend: z.boolean(),
        })) }),
        handler: async ({ supabase }) => {
          const rows = await driverInbox({ supabase }, null);
          return { conversations: rows.filter((r) => r.conversation_id).map((r) => ({
            id: r.conversation_id!, lastMessage: r.last_message, lastAt: r.last_message_at, unread: r.unread_count ?? 0, canSend: !!r.can_send,
          })) };
        },
      }),
    ),
  },
});
