export const MESSAGE_CATEGORIES = [
  { value: 'providers', label: 'Providers' },
  { value: 'contractors', label: 'Contractors' },
  { value: 'employees_w2', label: 'Employees W2' },
  { value: 'facilities', label: 'Facilities' },
  { value: 'patients', label: 'Patients' },
] as const;
export type MessageCategory = typeof MESSAGE_CATEGORIES[number]['value'];
export function businessMessageCategory(accountType?: string | null, providerSubtype?: string | null, relationshipKind?: string | null): MessageCategory {
  if (relationshipKind === 'contractor' || providerSubtype === 'independent_contractor') return 'contractors';
  if (accountType === 'provider') return 'providers';
  if (accountType === 'private_pay') return 'patients';
  return 'facilities';
}
export function messageCategoryLabel(value: string | undefined) {
  return MESSAGE_CATEGORIES.find(c => c.value === value)?.label ?? 'Connections';
}
export type MessagingRecipient = {
  key: string; kind: 'business' | 'driver'; targetWorkspaceId: string; driverId?: string;
  name: string; category: MessageCategory;
};
export type DriverInboxRow = {
  conversation_id: string | null; workspace_id: string; driver_id: string; other_name: string;
  category: MessageCategory; can_send: boolean; last_message: string | null; last_message_at: string | null; unread_count: number;
};
