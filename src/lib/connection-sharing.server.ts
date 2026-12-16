export type ConnectionSharing = {
  defaultEmail: boolean; defaultPhone: boolean;
  connections: { connectionId: string; otherWorkspaceId: string; shareEmail: boolean; sharePhone: boolean; theirEmail: string | null; theirPhone: string | null }[];
};
const EMPTY: ConnectionSharing = { defaultEmail: false, defaultPhone: false, connections: [] };

/** Runs as the signed-in user; the database decides what the other side has chosen to share. */
export async function readConnectionSharing(context: any, workspaceId: string): Promise<ConnectionSharing> {
  const { data, error } = await context.supabase.rpc('connection_sharing_view', { _ws: workspaceId });
  if (error) throw new Error('Contact sharing settings are unavailable.');
  return { ...EMPTY, ...((data ?? {}) as Partial<ConnectionSharing>) };
}
export async function saveSharingDefaults(context: any, workspaceId: string, email: boolean, phone: boolean) {
  const { error } = await context.supabase.rpc('set_connection_sharing_defaults', { _ws: workspaceId, _email: email, _phone: phone });
  if (error) throw new Error('Sharing defaults could not be saved.');
  return { ok: true as const };
}
export async function saveConnectionSharing(context: any, workspaceId: string, connectionId: string, email: boolean, phone: boolean) {
  const { error } = await context.supabase.rpc('set_connection_contact_sharing', { _ws: workspaceId, _connection: connectionId, _email: email, _phone: phone });
  if (error) throw new Error('Sharing for this connection could not be saved.');
  return { ok: true as const };
}
