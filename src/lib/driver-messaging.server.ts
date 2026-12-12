import type { DriverInboxRow } from './categorized-messaging';

export async function driverInbox(context: any, workspaceId: string | null): Promise<DriverInboxRow[]> {
  const { data: rows, error } = await context.supabase.rpc('driver_messaging_inbox', { _ws: workspaceId });
  if (error) throw new Error('Driver conversations are unavailable.');
  return (rows ?? []) as DriverInboxRow[];
}
export async function openDriver(context: any, workspaceId: string, driverId: string) {
  const { data: id, error } = await context.supabase.rpc('open_driver_conversation', { _ws: workspaceId, _driver: driverId });
  if (error || !id) throw new Error('An active authorized driver connection is required.');
  return { conversationId: String(id) };
}
export async function driverThread(context: any, workspaceId: string | null, conversationId: string) {
  const [{ data: rows, error }, { data: messages, error: messageError }] = await Promise.all([
    context.supabase.rpc('driver_messaging_inbox', { _ws: workspaceId }),
    context.supabase.rpc('driver_conversation_messages', { _conversation: conversationId }),
  ]);
  const row = ((rows ?? []) as DriverInboxRow[]).find(r => r.conversation_id === conversationId);
  if (error || messageError || !row) return { ok: false as const, error: 'Conversation is unavailable.' };
  return { ok: true as const, conversation: {
    id: `driver:${row.conversation_id}`, archived: false, otherWorkspaceId: row.workspace_id, otherName: row.other_name,
    otherMfnId: null, driverId: row.driver_id, category: row.category, canSend: row.can_send,
  }, messages: (messages ?? []).map((m: any) => ({
    id: m.id, senderWorkspaceId: m.sender_kind === 'driver' ? 'driver-self' : row.workspace_id,
    recipientWorkspaceId: m.sender_kind === 'driver' ? row.workspace_id : 'driver-self', senderFirstName: m.sender_name,
    body: m.body, createdAt: m.created_at, readAt: null,
  })) };
}
export async function sendDriver(context: any, conversationId: string, body: string, clientId: string, workspaceId: string | null = null) {
  const { data: id, error } = await context.supabase.rpc('send_driver_message', { _conversation: conversationId, _body: body, _client_id: clientId, _sender_side: workspaceId ? 'provider' : 'driver' });
  if (error || !id) throw new Error(error?.message?.includes('ended') ? 'This connection has ended. History remains read-only.' : 'Could not send that message.');
  return { ok: true as const, id: String(id) };
}
export async function markDriverRead(context: any, conversationId: string) {
  const { error } = await context.supabase.rpc('mark_driver_conversation_read', { _conversation: conversationId });
  if (error) throw new Error('Could not mark conversation read.');
  return { ok: true as const };
}
