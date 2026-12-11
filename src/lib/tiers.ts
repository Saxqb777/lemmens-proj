export const TIERS = ["standard", "matte", "embossed", "foil"] as const;
export type Tier = (typeof TIERS)[number];

export const TIER_LABEL: Record<Tier, string> = {
  standard: "Standard",
  matte: "Matte",
  embossed: "Embossed",
  foil: "Gold Foil",
};

export const TIER_RULE: Record<Tier, string> = {
  standard: "Staff, associates, specialists",
  matte: "Managers, leads, senior roles",
  embossed: "Directors, heads, VPs, partners",
  foil: "CEOs, founders, owners, C-level",
};

export function isTier(v: string): v is Tier {
  return (TIERS as readonly string[]).includes(v);
}

// Same rules the AI follows, used when someone types their own role.
export function tierForRole(role: string): Tier {
  const r = role.toLowerCase();
  if (/\b(ceo|cfo|cto|coo|cmo|cio|chief|founder|co-founder|cofounder|owner|president|chair|chairman|chairwoman|proprietor|managing director)\b/.test(r)) return "foil";
  if (/\b(director|head|vp|vice president|partner|principal|general manager)\b/.test(r)) return "embossed";
  if (/\b(manager|lead|senior|supervisor|sr\.?)\b/.test(r)) return "matte";
  return r.trim() ? "standard" : "matte";
}
