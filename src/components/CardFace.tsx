import { DEFAULT_PAPER, PAPER } from "@/lib/industries";
import { isTier, TIER_LABEL, type Tier } from "@/lib/tiers";

export type FaceCard = {
  name: string;
  title: string;
  company: string;
  industry: string;
  tier: string;
  num: number;
  imageUrl?: string | null;
};
export type FaceIndustry = { slug: string; short: string; color: string };

const FRAME: Record<Tier, { frame: string; bevel: string; text: string; n: number }> = {
  standard: { frame: "var(--tier-standard, #2B2A27)", bevel: "none", text: "#9C9A93", n: 1 },
  matte: { frame: "var(--tier-matte, #4A4842)", bevel: "none", text: "#C9C6BE", n: 2 },
  embossed: {
    frame: "var(--tier-embossed, #6A665E)",
    bevel: "inset 0 0.8cqw 0 rgba(255,255,255,0.22), inset 0 -0.8cqw 0 rgba(0,0,0,0.45)",
    text: "#E4E0D6",
    n: 3,
  },
  foil: {
    frame: "var(--tier-foil, linear-gradient(135deg, #A8802E, #F1D98B 35%, #C9A24A 55%, #F6E3A1 75%, #A8802E))",
    bevel: "inset 0 0.6cqw 0 rgba(255,255,255,0.35)",
    text: "#E9C96B",
    n: 4,
  },
};

// The collectible card. Same look in light and dark mode, like a real card on any table.
export function CardFace({
  card,
  industry,
  shine = 0,
  shineX = 40,
}: {
  card: FaceCard;
  industry?: FaceIndustry | null;
  shine?: number;
  shineX?: number;
}) {
  const tier: Tier = isTier(card.tier) ? card.tier : "standard";
  const f = FRAME[tier];
  const color = industry?.color ?? "#8A94A3";
  const paper = PAPER[card.industry] ?? DEFAULT_PAPER;
  const name = card.name || "Your name";
  const title = card.title || "Your role";
  const company = card.company || "Your company";

  return (
    <div style={{ width: "100%", containerType: "inline-size", color: "#EDEBE6" }} className="font-sans select-none">
      <div
        style={{
          position: "relative",
          aspectRatio: "5 / 7",
          borderRadius: "4.5cqw",
          padding: "2.2cqw",
          background: f.frame,
          boxShadow: f.bevel === "none" ? "0 6px 18px rgba(0,0,0,0.25)" : `${f.bevel}, 0 6px 18px rgba(0,0,0,0.25)`,
          overflow: "hidden",
          boxSizing: "border-box",
        }}
      >
        <div style={{ position: "relative", height: "100%", borderRadius: "3cqw", background: "#161614", display: "flex", flexDirection: "column", overflow: "hidden" }}>
          <div style={{ height: "1.6cqw", background: color }} />
          <div className="font-mono" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "3.4cqw 4.5cqw 0", fontSize: "4cqw", fontWeight: 500, letterSpacing: "0.06em", color: "#9C9A93" }}>
            <span>#{String(card.num).padStart(3, "0")}</span>
            <span style={{ display: "flex", alignItems: "center", gap: "1.6cqw", textTransform: "uppercase" }}>
              <span style={{ width: "2.6cqw", height: "2.6cqw", background: color }} />
              {industry?.short ?? "Other"}
            </span>
          </div>
          <div aria-hidden="true" style={{ position: "relative", flex: 1, margin: "3cqw 4.5cqw 0", borderRadius: "2cqw", background: "#23221F", display: "flex", alignItems: "center", justifyContent: "center", overflow: "hidden" }}>
            {card.imageUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={card.imageUrl} alt="" draggable={false} style={{ width: "92%", maxHeight: "90%", objectFit: "contain", borderRadius: "1.6cqw", boxShadow: "0 2.5cqw 6cqw rgba(0,0,0,0.55), 0 0 0 1px rgba(255,255,255,0.06)" }} />
            ) : (
              <div style={{ width: "80%", aspectRatio: "1.75 / 1", background: paper.paper, color: paper.ink, transform: "rotate(-2.5deg)", boxShadow: "0 2.5cqw 5cqw rgba(0,0,0,0.5)", padding: "4cqw 4.5cqw", boxSizing: "border-box", display: "flex", flexDirection: "column", justifyContent: "space-between", fontFamily: paper.serif ? "Georgia, 'Times New Roman', serif" : "inherit" }}>
                <span style={{ fontSize: "3.6cqw", fontWeight: 700, letterSpacing: "0.12em", textTransform: "uppercase", whiteSpace: "nowrap", overflow: "hidden" }}>{company}</span>
                <span style={{ display: "flex", flexDirection: "column", gap: "0.6cqw" }}>
                  <span style={{ fontSize: "4.6cqw", fontWeight: 700, whiteSpace: "nowrap", overflow: "hidden" }}>{name}</span>
                  <span style={{ fontSize: "2.8cqw", opacity: 0.75, whiteSpace: "nowrap", overflow: "hidden" }}>{title}</span>
                </span>
              </div>
            )}
          </div>
          <div style={{ padding: "3.6cqw 4.5cqw 0", display: "flex", flexDirection: "column", gap: "0.6cqw" }}>
            <span style={{ fontSize: "8cqw", fontWeight: 600, letterSpacing: "-0.01em", lineHeight: 1.1, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", textShadow: tier === "embossed" ? "0 1px 0 rgba(255,255,255,0.18), 0 -1px 0 rgba(0,0,0,0.6)" : "none" }}>{name}</span>
            <span style={{ fontSize: "5.2cqw", color: "#B5B2AA", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{title}</span>
            <span style={{ fontSize: "5.2cqw", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{company}</span>
          </div>
          <div className="font-mono" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "3cqw 4.5cqw 4cqw" }}>
            <span style={{ fontSize: "3.8cqw", fontWeight: 600, letterSpacing: "0.12em", textTransform: "uppercase", color: f.text }}>{TIER_LABEL[tier]}</span>
            <span style={{ display: "flex", gap: "1cqw" }}>
              {[0, 1, 2, 3].map((i) => (
                <span key={i} style={{ width: "2.4cqw", height: "2.4cqw", background: i < f.n ? f.text : "#34322E" }} />
              ))}
            </span>
          </div>
        </div>
        {/* Light catching the card as it tilts. Embossed cards also catch light on their raised frame. */}
        <div
          aria-hidden="true"
          style={{
            position: "absolute",
            inset: 0,
            borderRadius: "4.5cqw",
            pointerEvents: "none",
            mixBlendMode: "overlay",
            opacity: Math.min(1, shine * 1.2),
            background: `radial-gradient(circle at ${shineX}% 25%, rgba(255,255,255,${tier === "embossed" ? 0.55 : 0.4}), transparent 55%)`,
            transition: "opacity .2s",
          }}
        />
        {tier === "foil" && (
          <div
            aria-hidden="true"
            style={{
              position: "absolute",
              inset: 0,
              borderRadius: "4.5cqw",
              pointerEvents: "none",
              mixBlendMode: "color-dodge",
              opacity: shine,
              background: "linear-gradient(115deg, transparent 30%, rgba(255,220,150,0.7) 42%, rgba(160,220,255,0.6) 50%, rgba(255,180,220,0.5) 58%, transparent 70%)",
              backgroundSize: "250% 100%",
              backgroundPosition: `${shineX}% 50%`,
              transition: "opacity .2s, background-position .12s",
            }}
          />
        )}
      </div>
    </div>
  );
}
