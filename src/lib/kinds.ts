// The four groups in "My cards". Only business cards are shareable without a PIN.
export const KINDS = ["business", "id", "membership", "other"] as const;
export type Kind = (typeof KINDS)[number];

export const isKind = (v: unknown): v is Kind => typeof v === "string" && (KINDS as readonly string[]).includes(v);
export const isPersonal = (k: string) => k !== "business";

export const KIND_LABEL: Record<Kind, string> = {
  business: "Business",
  id: "ID",
  membership: "Membership",
  other: "Other",
};

export const KIND_PLURAL: Record<Kind, string> = {
  business: "Business cards",
  id: "IDs",
  membership: "Memberships",
  other: "Other cards",
};

// Days until a YYYY-MM-DD date. Null when there is no valid date.
export function daysUntil(date: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return null;
  const end = new Date(`${date}T00:00:00`);
  if (Number.isNaN(end.getTime())) return null;
  const now = new Date();
  now.setHours(0, 0, 0, 0);
  return Math.round((end.getTime() - now.getTime()) / 86_400_000);
}

export function expiryText(date: string) {
  const d = daysUntil(date);
  if (d === null) return null;
  if (d < 0) return { text: "Expired", urgent: true };
  if (d === 0) return { text: "Expires today", urgent: true };
  if (d <= 30) return { text: `Expires in ${d} day${d === 1 ? "" : "s"}`, urgent: true };
  return { text: `Valid until ${new Date(`${date}T00:00:00`).toLocaleDateString(undefined, { month: "short", year: "numeric" })}`, urgent: false };
}

// Shows only the last 4 characters of an ID or member number.
export function maskNumber(n: string) {
  const clean = n.trim();
  if (clean.length <= 4) return clean;
  return `•••• ${clean.slice(-4)}`;
}
