export type ConnectionName = { id: string; display_name: string | null; mfn_id: string | null; account_type: string | null };
export type ConnectionRecord = { id: string; workspace_a: string; workspace_b: string; active: boolean; created_at: string };
export type ConnectionInvitation = { id: string; inviter_workspace_id: string; recipient_workspace_id: string | null; mfn_id: string; intended_type: string; status: string; delivery_status: string; expires_at: string; created_at: string };
export type ConnectionsData = {
  preferences: { preferred_provider_id: string | null } | null;
  connections: ConnectionRecord[]; sent: ConnectionInvitation[]; incoming: ConnectionInvitation[];
  names: ConnectionName[]; accountType: string;
};

/** Display classification only; account and relationship permissions are unchanged. */
export function connectionCategory(accountType: string | null | undefined): string {
  if (accountType === 'provider' || accountType === 'transportation_provider') return 'Provider';
  if (accountType === 'private_pay' || accountType === 'private_pay_patient' || accountType === 'patient') return 'Patient';
  if (accountType === 'hospital') return 'Hospital';
  if (['general_facility', 'medical_facility', 'facility', 'group_home', 'nursing_home'].includes(accountType ?? '')) return 'Facility';
  if (accountType === 'broker') return 'Broker';
  if (accountType === 'insurance_company') return 'Insurance Company';
  if (accountType === 'medical_courier') return 'Medical Courier';
  return 'Business';
}
