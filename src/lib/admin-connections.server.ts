import { requireAdminCan, adminCanAccount } from './admin-guard.server';
import type { ConnectionsData } from './connections-view';

export type AdminConnectionAction = { workspaceId: string; action: 'request' | 'accept' | 'decline' | 'cancel' | 'disconnect'; invitationId?: string; targetId?: string; confirmed: true };

async function requireAccount(context: any, workspaceId: string) {
  if (!(await adminCanAccount(context, workspaceId))) throw new Error("You don't have permission for this account.");
}
export async function adminConnections(context: any, workspaceId: string) {
  await requireAdminCan(context, 'people', 'read'); await requireAccount(context, workspaceId);
  const { data, error } = await context.supabase.rpc('admin_account_connections', { _ws: workspaceId });
  if (error) throw new Error('Connections are unavailable.');
  return data as ConnectionsData;
}
export async function adminConnectionSearch(context: any, workspaceId: string, mode: 'name', value: string) {
  await requireAdminCan(context, 'people', 'read'); await requireAccount(context, workspaceId);
  const { data, error } = await context.supabase.rpc('admin_search_connection_businesses', { _ws: workspaceId, _mode: mode, _value: value.trim() });
  if (error) throw new Error('Business search unavailable.');
  return data ?? [];
}
export async function adminConnectionChange(context: any, data: AdminConnectionAction) {
  await requireAdminCan(context, 'people', 'manage'); await requireAccount(context, data.workspaceId);
  const { data: id, error } = await context.supabase.rpc('admin_connection_action', { _ws: data.workspaceId, _action: data.action, _id: data.invitationId ?? null, _target: data.targetId ?? null, _confirmed: data.confirmed });
  if (error || !id) throw new Error('Connection update unavailable. Check its current status and try again.');
  return { ok: true, id };
}
