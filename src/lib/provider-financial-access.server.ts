/** Financial actions are always owner-only, even when the UI is bypassed. */
export async function requireProviderOwner(context: any, workspaceId: string) {
  const { data: role, error } = await context.supabase.rpc('workspace_role_of', { _ws: workspaceId, _uid: context.userId });
  if (error || role !== 'owner') throw new Error('Only the business owner can manage billing and payouts.');
  const { data: ws } = await context.supabase.from('workspaces').select('id,account_type,status').eq('id', workspaceId).maybeSingle();
  if (ws?.account_type !== 'provider' || ws.status !== 'active') throw new Error('An active provider business is required.');
  return ws;
}
