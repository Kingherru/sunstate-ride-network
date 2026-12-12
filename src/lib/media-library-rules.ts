import { z } from 'zod';
export const MEDIA_BUCKET = 'provider-docs';
export const MEDIA_CATEGORIES = ['General', 'Driver Identification', 'Fleet', 'Insurance', 'Business'] as const;
export const mediaInput = z.object({ workspaceId: z.string().uuid(), driverId: z.string().uuid().nullable().default(null), category: z.enum(MEDIA_CATEGORIES), expiresOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().default(null) }).strict();
export type VehicleSlot = 'insurance' | 'photo1' | 'photo2' | 'photo3';
export type MediaRow = { id: string; name: string; type: string; category: string; uploadedAt: string; expiresOn: string | null; source: 'library' | 'driver' | 'credential' | 'vehicle'; driverId?: string | null; vehicleId?: string | null; slot?: VehicleSlot | null; previewUrl?: string };
export function mediaStatus(expires: string | null, today: string): 'Good' | 'Expired' | 'No expiration' { return !expires ? 'No expiration' : expires < today ? 'Expired' : 'Good'; }
export function filterMedia(rows: MediaRow[], mode: string, category: string, search: string) { return rows.filter(r => (mode === 'all' || (mode === 'images' ? r.type.startsWith('image/') : !r.type.startsWith('image/'))) && (category === 'all' || r.category === category) && `${r.name} ${r.category}`.toLowerCase().includes(search.trim().toLowerCase())); }
