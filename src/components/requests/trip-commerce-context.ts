import { createContext, type ReactNode } from 'react';
import type { TripWaitTerms } from '@/lib/trip-wait-terms';
import type { RideRequestInput, DeliveryRequestInput } from '@/lib/request-schemas';
/** Arrival edit provenance is draft-only; request submission uses the canonical request form. */
export type CommerceFormData = (RideRequestInput | DeliveryRequestInput) & {dropoffTimeEdited?: boolean};
export const TripCommerceContext = createContext<{
  onChange: (form: CommerceFormData) => void;
  quote: { draftId: string; id: string } | null;
  business: boolean;
  provider?: boolean;
  submissionBlocked: boolean;
  draftId?: string | null;
  onDraftSaved?: (id: string) => void;
  invoiceSlot?: ReactNode;
  invoiceBottomSlot?: ReactNode;
  workspaceId?: string;
  draftExtras?: { showInvoiceToLinkedAccount: boolean; waitTerms?: TripWaitTerms };
  /** Provider passenger trips: the single billable wait group shown by Appointment Time. */
  waitSlot?: ReactNode;
  /** Set while the wait group cannot be saved (positive wait without a valid price). */
  waitSubmitError?: string | null;
  /** Route-derived total miles; null = routing unavailable (Review Required). */
  onRouteMiles?: (route: { status: 'idle' | 'loading' | 'ok' | 'unavailable'; miles: number | null }) => void;
} | null>(null);