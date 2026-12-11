"use client";

import { motion } from "motion/react";
import { CardFace, type FaceCard, type FaceIndustry } from "./CardFace";

type Sample = { card: FaceCard; industry: FaceIndustry; rot: number; x: number; y: number };

// Cards dealt onto the table one by one, then a slow float. A soft spotlight sits behind them.
export function LandingFan({ samples }: { samples: Sample[] }) {
  return (
    <div className="relative my-8 flex h-[320px] items-center justify-center">
      <div aria-hidden className="pointer-events-none absolute inset-x-[-20%] inset-y-[-10%] bg-[radial-gradient(closest-side,rgba(255,106,61,0.16),transparent)]" />
      {samples.map((s, i) => (
        <motion.div
          key={s.card.num}
          className="absolute"
          style={{ width: 170, zIndex: i }}
          initial={{ x: 0, y: 260, rotate: 0, opacity: 0 }}
          animate={{ x: s.x, y: s.y, rotate: s.rot, opacity: 1 }}
          transition={{ type: "spring", stiffness: 120, damping: 16, delay: 0.15 + i * 0.12 }}
        >
          <motion.div
            animate={{ y: [0, -6, 0] }}
            transition={{ duration: 5 + i, repeat: Infinity, ease: "easeInOut", delay: 1.2 + i * 0.4 }}
            className="drop-shadow-[0_18px_24px_rgba(0,0,0,0.28)]"
          >
            <CardFace card={s.card} industry={s.industry} shine={s.card.tier === "foil" ? 0.35 : s.card.tier === "embossed" ? 0.15 : 0} />
          </motion.div>
        </motion.div>
      ))}
    </div>
  );
}
