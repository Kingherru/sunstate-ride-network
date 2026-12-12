export type ConnectionName = { id: string; display_name: string | null; mfn_id: string | null; account_type: string | null };
export type ConnectionRecord = { id: string; workspace_a: string; workspace_b: string; active: boolean; created_at: string };
export type ConnectionInvitation = { id: string; inviter_workspace_id: string; recipient_workspace_id: string | null; mfn_id: string; intended_type: string; status: string; delivery_status: string; expires_at: string; created_at: string };
export type ConnectionsData = {
  preferences: { preferred_provider_id: string | null } | null;
  connections: ConnectionRecord[]; sent: ConnectionInvitation[]; incoming: ConnectionInvitation[];
  names: ConnectionName[]; accountType: string;
};
