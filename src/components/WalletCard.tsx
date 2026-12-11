import { expiryText, KIND_LABEL, maskNumber, type Kind } from "@/lib/kinds";

export type WalletFace = {
  kind: string;
  name: string;
  company: string;
  docLabel: string;
  docNumber: string;
  expiresOn: string;
  imageUrl?: string | null;
};

// Each personal kind gets its own look. Landscape, like the real card in your wallet.
const STYLE: Record<Exclude<Kind, "business">, { bg: string; ink: string; sub: string; edge: string }> = {
  id: { bg: "linear-gradient(135deg, #1D2733 0%, #26364A 60%, #1B2430 100%)", ink: "#E8EEF5", sub: "#9FB0C4", edge: "#5E7A9C" },
  membership: { bg: "linear-gradient(135deg, #11302C 0%, #17433D 55%, #0F2926 100%)", ink: "#E6F2EF", sub: "#93BDB4", edge: "#3E8C7E" },
  other: { bg: "linear-gradient(135deg, #24221F 0%, #302D29 60%, #201E1B 100%)", ink: "#EDEBE6", sub: "#A9A59C", edge: "#6B665D" },
};

// Fine engraved lines, like the security pattern on official cards. Very faint.
const GUILLOCHE =
  "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='120' height='60' viewBox='0 0 120 60'%3E%3Cpath d='M0 30 Q30 0 60 30 T120 30 M0 40 Q30 10 60 40 T120 40 M0 20 Q30 -10 60 20 T120 20' fill='none' stroke='white' stroke-opacity='0.06' stroke-width='0.8'/%3E%3C/svg%3E\")";

export function WalletCard({ card, reveal = false, shine = 0, shineX = 40 }: { card: WalletFace; reveal?: boolean; shine?: number; shineX?: number }) {
  const kind = (card.kind in STYLE ? card.kind : "other") as Exclude<Kind, "business">;
  const st = STYLE[kind];
  const expiry = expiryText(card.expiresOn);
  const number = card.docNumber ? (reveal ? card.docNumber : maskNumber(card.docNumber)) : "";
  const hideImage = kind === "id" && !reveal;

  return (
    <div style={{ width: "100%", containerType: "inline-size" }} className="select-none font-sans">
      <div
        style={{
          position: "relative",
          aspectRatio: "1.586 / 1",
          borderRadius: "4.2cqw",
          overflow: "hidden",
          background: st.bg,
          color: st.ink,
          boxShadow: `0 0 0 1px ${st.edge}55 inset, 0 8px 22px rgba(0,0,0,0.3)`,
        }}
      >
        {card.imageUrl ? (
          // The cut-out of the real card. IDs stay blurred until you tap "Show".
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={card.imageUrl}
            alt=""
            draggable={false}
            style={{
              position: "absolute",
              inset: 0,
              width: "100%",
              height: "100%",
              objectFit: "cover",
              filter: hideImage ? "blur(14px) saturate(0.6)" : "none",
              transform: hideImage ? "scale(1.15)" : "none",
              transition: "filter .35s, transform .35s",
            }}
          />
        ) : (
          <div style={{ position: "absolute", inset: 0, backgroundImage: GUILLOCHE, backgroundSize: "30cqw 15cqw" }} />
        )}

        {(!card.imageUrl || hideImage) && (
          <div style={{ position: "absolute", inset: 0, padding: "6cqw 6.5cqw", display: "flex", flexDirection: "column", justifyContent: "space-between", background: card.imageUrl ? "rgba(10,12,16,0.45)" : "none" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: "3cqw" }}>
              <span style={{ fontSize: "4.2cqw", fontWeight: 600, letterSpacing: "0.02em", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                {card.docLabel || card.company || KIND_LABEL[kind]}
              </span>
              <span className="font-mono" style={{ fontSize: "3cqw", letterSpacing: "0.14em", padding: "1cqw 2.2cqw", borderRadius: "1.4cqw", border: `1px solid ${st.edge}`, color: st.sub, textTransform: "uppercase" }}>
                {KIND_LABEL[kind]}
              </span>
            </div>
            {kind === "membership" && number ? (
              <span className="font-mono" style={{ fontSize: "7.5cqw", fontWeight: 500, letterSpacing: "0.08em" }}>{number}</span>
            ) : (
              <span style={{ fontSize: "6.2cqw", fontWeight: 600, lineHeight: 1.1, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{card.name}</span>
            )}
            <div className="font-mono" style={{ display: "flex", justifyContent: "space-between", fontSize: "3.4cqw", color: st.sub, letterSpacing: "0.06em" }}>
              <span>{kind === "membership" ? card.name : number}</span>
              {expiry && <span style={{ color: expiry.urgent ? "#FF9A7A" : st.sub }}>{expiry.text}</span>}
            </div>
          </div>
        )}

        <div
          aria-hidden="true"
          style={{
            position: "absolute",
            inset: 0,
            pointerEvents: "none",
            mixBlendMode: "overlay",
            opacity: Math.min(1, shine * 1.2),
            background: `radial-gradient(circle at ${shineX}% 20%, rgba(255,255,255,0.45), transparent 55%)`,
            transition: "opacity .2s",
          }}
        />
      </div>
    </div>
  );
}
