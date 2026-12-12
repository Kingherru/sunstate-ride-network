import type { ConversationRow, MessageRow } from '@/lib/workspace-messages.functions';

/** Master-Admin preview only. Synthetic, in-memory, never written to live tables. */
export const PREVIEW_CONVERSATIONS_ENABLED = true;
export const PREVIEW_SELF_WORKSPACE = 'preview-self';
const now = Date.now();
const at = (h: number) => new Date(now - h * 3600_000).toISOString();
type Demo = { convo: ConversationRow; messages: MessageRow[] }[];

const PROVIDER: Demo = [
  { convo: { id: 'demo-p1', otherWorkspaceId: 'demo-ws-a', otherName: 'Gulfside Rides (Demo)', otherMfnId: 'MFN-A-DEMO01', lastSenderName: 'Dana', lastMessage: 'Thanks — we cover Pinellas weekdays.', lastMessageAt: at(2), unreadCount: 1, archived: false, isTest: true, category: 'providers', canSend: true }, messages: [
    { id: 'dm1', senderWorkspaceId: PREVIEW_SELF_WORKSPACE, recipientWorkspaceId: 'demo-ws-a', senderFirstName: 'You (Demo)', body: 'Hello! Which counties does your team cover?', createdAt: at(5), readAt: at(4) },
    { id: 'dm2', senderWorkspaceId: 'demo-ws-a', recipientWorkspaceId: PREVIEW_SELF_WORKSPACE, senderFirstName: 'Dana', body: 'Thanks — we cover Pinellas weekdays.', createdAt: at(2), readAt: null },
  ] },
  { convo: { id: 'demo-p2', otherWorkspaceId: 'demo-ws-b', otherName: 'Sunrise Care Center (Demo)', otherMfnId: 'MFN-A-DEMO02', lastSenderName: 'You', lastMessage: 'We can share our availability next week.', lastMessageAt: at(30), unreadCount: 0, archived: false, isTest: true, category: 'facilities', canSend: true }, messages: [{ id: 'dm3', senderWorkspaceId: PREVIEW_SELF_WORKSPACE, recipientWorkspaceId: 'demo-ws-b', senderFirstName: 'You (Demo)', body: 'We can share our availability next week.', createdAt: at(30), readAt: at(29) }] },
];
const CUSTOMER: Demo = [
  { convo: { id: 'demo-c1', otherWorkspaceId: 'demo-ws-c', otherName: 'Coastal Transport (Demo)', otherMfnId: 'MFN-A-DEMO03', lastSenderName: 'Sam', lastMessage: 'Our office is open 8–5 for questions.', lastMessageAt: at(3), unreadCount: 1, archived: false, isTest: true, category: 'providers', canSend: true }, messages: [
    { id: 'dm4', senderWorkspaceId: PREVIEW_SELF_WORKSPACE, recipientWorkspaceId: 'demo-ws-c', senderFirstName: 'You (Demo)', body: 'What are your office hours?', createdAt: at(6), readAt: at(5) },
    { id: 'dm5', senderWorkspaceId: 'demo-ws-c', recipientWorkspaceId: PREVIEW_SELF_WORKSPACE, senderFirstName: 'Sam', body: 'Our office is open 8–5 for questions.', createdAt: at(3), readAt: null },
  ] },
];
const DRIVER: Demo = [
  { convo: { id: 'driver:demo-driver-thread', otherWorkspaceId: 'demo-provider-w2', otherName: 'Gulf Coast Transport (Demo)', otherMfnId: null, lastSenderName: 'Provider Demo', lastMessage: 'Your assigned leg is confirmed.', lastMessageAt: at(2), unreadCount: 1, archived: false, isTest: true, category: 'providers', canSend: true, driverId: 'demo-driver-w2' }, messages: [{ id: 'driver-demo-1', senderWorkspaceId: 'demo-provider-w2', recipientWorkspaceId: 'driver-self', senderFirstName: 'Provider Demo', body: 'Your assigned leg is confirmed.', createdAt: at(2), readAt: null }] },
  { convo: { id: 'driver:demo-ended-thread', otherWorkspaceId: 'demo-provider-old', otherName: 'Former Provider (Demo)', otherMfnId: null, lastSenderName: 'You (Demo)', lastMessage: 'Historical message', lastMessageAt: at(80), unreadCount: 0, archived: false, isTest: true, category: 'contractors', canSend: false, driverId: 'demo-driver-old' }, messages: [{ id: 'driver-demo-2', senderWorkspaceId: 'driver-self', recipientWorkspaceId: 'demo-provider-old', senderFirstName: 'You (Demo)', body: 'Historical message', createdAt: at(80), readAt: at(79) }] },
];
export function previewConversations(kind: 'provider' | 'customer') {
  if (!PREVIEW_CONVERSATIONS_ENABLED) return [];
  return kind === 'provider' ? PROVIDER : CUSTOMER;
}
export function previewDriverConversations() { return PREVIEW_CONVERSATIONS_ENABLED ? DRIVER : []; }
