// Central public-site configuration. Change values here only.
import { CONTACT_INFO, PUBLIC_PHONE_CONFIGURED } from "@/lib/contact-info";

import heroImg from "@/assets/home/hero-wheelchair-assist.jpg";
import familyImg from "@/assets/home/path-family.jpg";
import facilityImg from "@/assets/home/path-facility.jpg";
import providerImg from "@/assets/home/path-provider.jpg";
import stretcherImg from "@/assets/home/service-stretcher.jpg";
import founderImg from "@/assets/home/founder-provider.jpg";

/** Real public phone number goes in CONTACT_INFO.phone. Empty or a placeholder (any 555 number) hides every public phone link and label. */
export const PUBLIC_PHONE = CONTACT_INFO.phone;
export const PUBLIC_PHONE_VALID = PUBLIC_PHONE_CONFIGURED;
export const PUBLIC_EMAIL = CONTACT_INFO.email;
/** Dial link derived from the configured number; null while no real number is configured, so nothing can link to a placeholder. */
export const PUBLIC_PHONE_TEL: string | null = PUBLIC_PHONE_VALID ? `tel:${PUBLIC_PHONE.replace(/[^\d+]/g, "")}` : null;
/** "Call Us" action for public call-to-action rows; empty while no real number is configured. */
export function publicCallActions<I>(icon: I): { label: string; to: string; icon: I }[] {
  return PUBLIC_PHONE_TEL ? [{ label: "Call Us", to: PUBLIC_PHONE_TEL, icon }] : [];
}

/** Temporary AI-generated placeholder photos — replace with licensed/approved photos. */
export const HOME_IMAGES = {
  hero: { src: heroImg, w: 1600, h: 1008, alt: "A transportation professional helps a smiling woman in a wheelchair onto the ramp of an accessible van on a sunny Florida street" },
  family: { src: familyImg, w: 1008, h: 1200, alt: "A daughter walks arm in arm with her father, who uses a cane, toward a waiting passenger van" },
  facility: { src: facilityImg, w: 1200, h: 912, alt: "A facility coordinator arranges transportation by phone while a resident with a walker passes behind her" },
  provider: { src: providerImg, w: 1008, h: 1200, alt: "A transportation provider checks trip details on his phone beside his accessible van" },
  stretcher: { src: stretcherImg, w: 1200, h: 912, alt: "Two transportation crew members carefully load a seated passenger on a stretcher into a non-emergency van" },
  founder: { src: founderImg, w: 1008, h: 1200, alt: "A working NEMT provider reviews trip paperwork at the open door of her accessible van at sunrise" },
} as const;

/** Temporary destinations. TODO(routing phase): replace with real pages. */
export const BOOKING_ROUTE = "/book";
/** Existing training products (titles/slugs from the live course catalog). */
export const TRAINING = [
  { title: "HIPAA Training for NEMT", href: "/shop/hipaa" },
  { title: "Florida Basic NEMT Test", href: "/shop/nemt-certification" },
] as const;
export const LINKS = {
  book: BOOKING_ROUTE,
  createAccount: "/create-account",
  faq: "/frequently-asked-questions",
  join: "/join",
  training: "/shop",
  signIn: "/login",
} as const;
