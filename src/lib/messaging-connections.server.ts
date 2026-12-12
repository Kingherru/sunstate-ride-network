/** Connection-scoped messaging helpers; callers verify can_access_workspace_messages first. */
import { connectedWorkspaceIds, matchRecipients } from "./messaging-recipients";
import { businessMessageCategory } from "./categorized-messaging";

export async function connectedCandidates(admin: any, workspaceId: string) {
  const { data: edges } = await admin.from("account_business_connections").select("workspace_a, workspace_b, active, relationship_kind").or(`workspace_a.eq.${workspaceId},workspace_b.eq.${workspaceId}`).eq("active", true);
  const ids = connectedWorkspaceIds((edges ?? []) as any, workspaceId);
  if (!ids.length) return [];
  const relationship = new Map((edges ?? []).map((e: any) => [e.workspace_a === workspaceId ? e.workspace_b : e.workspace_a, e.relationship_kind]));
  const { data: ws } = await admin.from("workspaces").select("id, display_name, legal_business_name, business_phone, dispatch_phone, mfn_id, status, account_type, provider_subtype").in("id", ids).eq("status", "active");
  const { data: members } = await admin.from("workspace_members").select("workspace_id, user_id, role, removed_at").in("workspace_id", ids).in("role", ["owner", "admin"]).is("removed_at", null);
  const userIds = [...new Set((members ?? []).map((m: any) => m.user_id))] as string[];
  const { data: profiles } = userIds.length ? await admin.from("user_profiles").select("user_id, display_name, first_name, last_name, phone").in("user_id", userIds) : { data: [] };
  const pmap = new Map((profiles ?? []).map((p: any) => [p.user_id, p]));
  const emails = new Map<string, string>();
  for (const id of userIds) { const { data } = await admin.auth.admin.getUserById(id); if (data?.user?.email) emails.set(id, data.user.email); }
  return (ws ?? []).map((w: any) => {
    const ms = (members ?? []).filter((m: any) => m.workspace_id === w.id);
    return {
      workspaceId: w.id as string, businessName: [w.display_name, w.legal_business_name].filter(Boolean).join(" "), mfnId: w.mfn_id as string | null, displayName: w.display_name as string,
      category: businessMessageCategory(w.account_type, w.provider_subtype, relationship.get(w.id) as string | undefined),
      personNames: ms.flatMap((m: any) => { const p: any = pmap.get(m.user_id); return p ? [p.display_name, [p.first_name, p.last_name].filter(Boolean).join(" ")].filter(Boolean) : []; }),
      emails: ms.map((m: any) => emails.get(m.user_id)).filter(Boolean) as string[],
      phones: [w.business_phone, w.dispatch_phone, ...ms.map((m: any) => (pmap.get(m.user_id) as any)?.phone)].filter(Boolean) as string[],
    };
  });
}

export async function findRecipients(admin: any, workspaceId: string, query: string) {
  return matchRecipients(await connectedCandidates(admin, workspaceId), query).slice(0, 10).map((m: any) => ({ workspaceId: m.workspaceId as string, name: m.displayName as string, mfnId: m.mfnId as string | null }));
}

/** Finds the open thread or creates one, only for an active connection. */
export async function startConnected(admin: any, sender: string, target: string, userId: string) {
  if (sender === target) throw new Error("A workspace cannot message itself.");
  if (!(await connectedCandidates(admin, sender)).some((c: { workspaceId: string }) => c.workspaceId === target)) throw new Error("That account isn't an active connection.");
  const { data: id, error } = await admin.rpc("find_or_create_workspace_conversation", { _sender_ws: sender, _target_ws: target, _created_by: userId, _source: "network_profile" });
  if (error || !id) throw new Error("Could not start that conversation.");
  return { ok: true as const, conversationId: id as string };
}

export async function sendInConversation(admin: any, workspaceId: string, conversationId: string, userId: string, body: string) {
  const { data: convo } = await admin.from("workspace_conversations").select("id, workspace_a_id, workspace_b_id, archived_at").eq("id", conversationId).maybeSingle();
  if (!convo || (convo.workspace_a_id !== workspaceId && convo.workspace_b_id !== workspaceId)) throw new Error("Conversation isn't available.");
  if (convo.archived_at) throw new Error("This conversation is archived.");
  const recipientId = convo.workspace_a_id === workspaceId ? convo.workspace_b_id : convo.workspace_a_id;
  const { data: edges } = await admin.from('account_business_connections').select('workspace_a,workspace_b,active').or(`workspace_a.eq.${workspaceId},workspace_b.eq.${workspaceId}`);
  const relationships = (edges ?? []).filter((r: any) => r.workspace_a === recipientId || r.workspace_b === recipientId);
  if (relationships.length && !relationships.some((r: any) => r.active)) throw new Error('This connection has ended. History remains read-only.');
  const { data: parties } = await admin.from('workspaces').select('id,status').in('id', [workspaceId, recipientId]);
  if (parties?.length !== 2 || parties.some((w: any) => w.status !== 'active')) throw new Error('This account is no longer active. History remains read-only.');
  const { error } = await admin.from("workspace_messages").insert({ conversation_id: conversationId, sender_workspace_id: workspaceId, recipient_workspace_id: recipientId, sent_by_user_id: userId, body });
  if (error) throw new Error("Could not send that message.");
  return { ok: true };
}
