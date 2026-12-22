// Internal public contact details (formerly exposed via the get_contact_info MCP tool).
// PHONE: no public dispatch number is configured yet, so it stays empty and every public phone link, label and metadata entry is hidden.
// Put the real public number here when it is supplied; the dial link is derived from it.
export const CONTACT_INFO: { name: string; phone: string; email: string; areaServed: string } = {
  name: "MY FLORIDA NEMT",
  phone: "",
  email: "myfloridanemt@gmail.com",
  areaServed: "Florida, US",
};
/** True only for a real configured number: a placeholder (any 555 number) or an empty value never counts. */
export const PUBLIC_PHONE_CONFIGURED = /^\+?\d[\d\s().-]{8,}$/.test(CONTACT_INFO.phone) && !/555/.test(CONTACT_INFO.phone);
