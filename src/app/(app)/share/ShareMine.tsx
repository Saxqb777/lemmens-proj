"use client";

import { useState } from "react";
import { ShareSheet } from "@/components/ShareSheet";

export function ShareMine({ cardId }: { cardId: string }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button onClick={() => setOpen(true)} className="btn btn-accent w-full max-w-xs">Show my QR</button>
      <ShareSheet cardId={cardId} open={open} onClose={() => setOpen(false)} title="Share your card" defaultAskBack />
    </>
  );
}
