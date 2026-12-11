"use client";

import { motion } from "motion/react";
import Link from "next/link";
import { useState } from "react";
import { TiltCard } from "@/components/TiltCard";
import { WalletCard, type WalletFace } from "@/components/WalletCard";
import { IconLock } from "@/components/icons";
import { KIND_LABEL, isKind } from "@/lib/kinds";

function timeLeft(iso: string | null) {
  if (!iso) return "";
  const ms = new Date(iso).getTime() - Date.now();
  if (ms <= 0) return "Expired";
  const h = Math.round(ms / 3_600_000);
  return h < 1 ? "Expires in under an hour" : h < 48 ? `Expires in ${h} hours` : `Expires in ${Math.round(h / 24)} days`;
}

// A personal card someone shared with a PIN. View only: no saving, no collecting.
export function PrivateCard({ senderName, expiresAt, card, backImageUrl }: { senderName: string; expiresAt: string | null; card: WalletFace; backImageUrl: string | null }) {
  const [reveal, setReveal] = useState(false);
  const [left] = useState(() => timeLeft(expiresAt));
  const label = card.docLabel || (isKind(card.kind) ? KIND_LABEL[card.kind] : "Card");

  return (
    <div className="flex flex-col gap-5 px-5 pb-10 pt-8">
      <span className="label text-center">{senderName} shared a card with you</span>
      <motion.div initial={{ y: 40, opacity: 0, rotateX: 25 }} animate={{ y: 0, opacity: 1, rotateX: 0 }} transition={{ type: "spring", stiffness: 110, damping: 16 }}>
        <TiltCard
          width={320}
          front={(l) => <WalletCard card={card} reveal={reveal} shine={l.shine} shineX={l.x} />}
          back={
            backImageUrl ? (
              // eslint-disable-next-line @next/next/no-img-element -- private image served through an auth-checked route
              <img src={backImageUrl} alt="Back of the card" className="w-full rounded-[4.2%]" />
            ) : undefined
          }
        />
      </motion.div>
      <div className="flex flex-col items-center gap-1 text-center">
        <h1 className="text-xl font-semibold tracking-tight">{label}</h1>
        <p className="text-sm text-muted">{[card.name, card.company].filter(Boolean).join(" · ")}</p>
      </div>
      <button onClick={() => setReveal((r) => !r)} className="btn btn-ghost">{reveal ? "Hide details" : "Show details"}</button>
      <div className="flex items-start gap-3 rounded-xl border border-line p-4 text-[13px] leading-relaxed text-muted">
        <IconLock size={18} className="mt-0.5 shrink-0" />
        <span>Shared privately. View only, it can&apos;t be saved here. {left && `${left}.`}</span>
      </div>
      <p className="pt-2 text-center text-[13px] text-muted">
        Shared with <Link href="/" className="underline underline-offset-4">CardDex</Link>.
      </p>
    </div>
  );
}
