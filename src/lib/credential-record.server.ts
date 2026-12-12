/** Shared authoritative Settings credential save; Dropbox uses the same ownership and evidence fields. */
export async function saveCredentialRecord(context:any,data:any){
    if (!data.kind?.trim() || !data.label?.trim()) throw new Error("Kind and label are required");
    const { data: memberships, error: memberError } = await context.supabase.from('workspace_members').select('workspace_id,workspaces!inner(account_type,status,is_test_account)').eq('user_id', context.userId).eq('role', 'owner').eq('is_contractor', false).is('removed_at', null);
    if (memberError) throw new Error('Document business ownership unavailable.');
    const owners = (memberships ?? []).filter((m:any) => m.workspaces.account_type === 'provider' && m.workspaces.status === 'active' && !m.workspaces.is_test_account);
    if (data.accuracy_attested && owners.length !== 1) throw new Error('One active provider business is required to link document evidence.');
    if (data.doc_path && !data.doc_path.startsWith(`credentials/${context.userId}/`)) throw new Error('Upload a document owned by your account.');
    const payload = {
      provider_user_id: context.userId,
      kind: data.kind.trim(),
      label: data.label.trim(),
      expires_at: data.expires_at || null,
      doc_path: data.doc_path ?? null,
      ...(data.document_name ? { document_name: data.document_name.slice(0,200) } : {}),
      required: data.required ?? true,
      notes: data.notes ?? null,
      workspace_id: owners.length === 1 ? owners[0]?.workspace_id : null,
      business_name: data.business_name ?? null,
      effective_at: data.effective_at || null,
      accuracy_attested_at: data.accuracy_attested ? new Date().toISOString() : null,
      ...(data.insurance_carrier?.trim() && { insurance_carrier: data.insurance_carrier.trim() }),
      ...(data.policy_reference?.trim() && { policy_reference: data.policy_reference.trim() }),
      ...(data.coverage_cents != null && { coverage_cents: data.coverage_cents }),
    };
    if (data.id) {
      const { error } = await context.supabase
        .from("provider_credentials").update(payload).eq("id", data.id).eq("provider_user_id", context.userId).select("id").single();
      if (error) throw error;
      return { id: data.id };
    }
    const { data: row, error } = await context.supabase
      .from("provider_credentials").insert(payload).select("id").single();
    if (error) throw error;
    return { id: row.id as string };
}
