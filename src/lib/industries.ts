export type IndustrySeed = { slug: string; label: string; short: string; color: string };

export const SEED_INDUSTRIES: IndustrySeed[] = [
  { slug: "shipping", label: "Shipping & Logistics", short: "Shipping", color: "#4A7BD0" },
  { slug: "tech", label: "Technology", short: "Tech", color: "#8B6FD6" },
  { slug: "construction", label: "Construction", short: "Build", color: "#D9922E" },
  { slug: "real-estate", label: "Real Estate", short: "Property", color: "#2FA192" },
  { slug: "finance", label: "Finance", short: "Finance", color: "#4FA35E" },
  { slug: "food", label: "Food & Hospitality", short: "Food", color: "#D2553F" },
  { slug: "health", label: "Health", short: "Health", color: "#C95C8E" },
  { slug: "legal", label: "Legal", short: "Legal", color: "#8A94A3" },
];

// Colours handed out, in turn, to industries the AI creates.
const EXTRA_COLORS = ["#B0864A", "#5B8FA8", "#9C6B9E", "#6E9A4F", "#C2734D", "#4F7C8C", "#A35D6A", "#7D7FC2"];

export function slugify(label: string) {
  return label
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40) || "other";
}

export function colorFor(slug: string) {
  let h = 0;
  for (const ch of slug) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return EXTRA_COLORS[h % EXTRA_COLORS.length];
}

export function shortFor(label: string) {
  const first = label.split(/[\s&,/]+/).filter(Boolean)[0] ?? label;
  return first.length > 10 ? first.slice(0, 10) : first;
}

// Paper look for the drawn card art when there is no photo, by industry.
export const PAPER: Record<string, { paper: string; ink: string; serif: boolean }> = {
  shipping: { paper: "#F2EEE6", ink: "#1E2F55", serif: true },
  tech: { paper: "#1B1D22", ink: "#E8E8EA", serif: false },
  construction: { paper: "#F2C94C", ink: "#1A1A1A", serif: false },
  "real-estate": { paper: "#FFFFFF", ink: "#0F4C45", serif: true },
  finance: { paper: "#E9ECEF", ink: "#1C2B22", serif: true },
  food: { paper: "#7A1F1A", ink: "#F6E7D7", serif: true },
  health: { paper: "#FFFFFF", ink: "#7A2E52", serif: false },
  legal: { paper: "#F5F1E8", ink: "#2B2B2B", serif: true },
};
export const DEFAULT_PAPER = { paper: "#F2EEE6", ink: "#222222", serif: true };
