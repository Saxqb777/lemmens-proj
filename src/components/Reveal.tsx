"use client";

import { motion } from "motion/react";
import type { ReactNode } from "react";
import type { Look } from "./Look";

const buzz = (p: number | number[]) => {
  if (typeof navigator !== "undefined" && "vibrate" in navigator) navigator.vibrate?.(p);
};

// The back of a CardDex card, shown face-down before the pack opens.
function CardBack({ aspect }: { aspect: string }) {
  return (
    <div
      className="flex h-full w-full items-center justify-center rounded-[4.5%]"
      style={{
        aspectRatio: aspect,
        background: "radial-gradient(circle at 50% 40%, #3b2f7a, #1c1932 60%, #110f1e)",
        boxShadow: "inset 0 0 0 6px #ffc83d, inset 0 0 0 9px #1c1932, inset 0 0 0 10px #ffc83d55",
      }}
    >
      <span className="font-[family-name:var(--font-bricolage)] text-[28px] font-extrabold tracking-tight text-[#ffc83d]">CardDex</span>
    </div>
  );
}

/**
 * The moment a new card lands, in the chosen style:
 * Collector opens it like a pack (face-down, shake, burst, flip, "NEW!"),
 * Premium raises it slowly into a spotlight,
 * Bright pops it in with a bounce and a few sparkles.
 */
export function Reveal({ look, aspect, rare, children }: { look: Look; aspect: string; rare: boolean; children: ReactNode }) {
  if (look === "premium") {
    return (
      <div className="relative" style={{ perspective: 1200 }}>
        <motion.div
          aria-hidden="true"
          className="pointer-events-none absolute -top-[60%] left-1/2 h-[200%] w-[160%] -translate-x-1/2"
          style={{ background: "conic-gradient(from 180deg at 50% 0%, transparent 160deg, rgba(255,255,255,0.18) 180deg, transparent 200deg)", filter: "blur(8px)" }}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 1.2 }}
        />
        <motion.div
          className="relative overflow-hidden rounded-[4.5%]"
          initial={{ y: 140, opacity: 0, rotateX: -30, scale: 0.92 }}
          animate={{ y: 0, opacity: 1, rotateX: 0, scale: 1 }}
          transition={{ type: "spring", stiffness: 70, damping: 18, mass: 1.2 }}
          onAnimationComplete={() => buzz(15)}
          style={{ boxShadow: "0 40px 80px rgba(0,0,0,0.6)" }}
        >
          {children}
          <span className="glint" style={{ ["--glint-delay" as string]: "1.1s" }} />
        </motion.div>
      </div>
    );
  }

  if (look === "bright") {
    return (
      <div className="relative">
        {Array.from({ length: 10 }).map((_, i) => {
          const a = (i / 10) * Math.PI * 2;
          const colors = ["#ff7ba1", "#ffd36e", "#8fe3d0", "#b9a4ff"];
          return (
            <motion.span
              key={i}
              aria-hidden="true"
              className="absolute left-1/2 top-1/2 h-3 w-3 rounded-full"
              style={{ background: colors[i % 4] }}
              initial={{ x: 0, y: 0, scale: 0, opacity: 0 }}
              animate={{ x: Math.cos(a) * 170, y: Math.sin(a) * 200, scale: [0, 1.2, 0], opacity: [0, 1, 0] }}
              transition={{ delay: 0.35, duration: 0.9, ease: "easeOut" }}
            />
          );
        })}
        <motion.div
          className="relative overflow-hidden rounded-[4.5%]"
          initial={{ scale: 0, rotate: -20 }}
          animate={{ scale: 1, rotate: [-20, 6, -3, 0] }}
          transition={{ scale: { type: "spring", stiffness: 380, damping: 11 }, rotate: { duration: 0.8 } }}
          onAnimationComplete={() => buzz([10, 40, 10])}
          style={{ boxShadow: "0 24px 50px rgba(255,79,123,0.3)" }}
        >
          {children}
          <span className="glint" style={{ ["--glint-delay" as string]: "0.6s" }} />
        </motion.div>
      </div>
    );
  }

  // Collector: the pack opening.
  return (
    <div className="relative" style={{ perspective: 1100 }}>
      {/* Light rays bursting out from behind the card. */}
      <motion.div
        aria-hidden="true"
        className="pointer-events-none absolute left-1/2 top-1/2 h-[520px] w-[520px] -translate-x-1/2 -translate-y-1/2 rounded-full"
        style={{
          background: `repeating-conic-gradient(${rare ? "rgba(255,200,61,0.35)" : "rgba(180,160,255,0.28)"} 0deg 8deg, transparent 8deg 22deg)`,
          maskImage: "radial-gradient(circle, black 15%, transparent 65%)",
          WebkitMaskImage: "radial-gradient(circle, black 15%, transparent 65%)",
        }}
        initial={{ scale: 0, opacity: 0, rotate: 0 }}
        animate={{ scale: 1, opacity: [0, 1, 0.55], rotate: 40 }}
        transition={{ delay: 0.75, duration: 1.6, ease: "easeOut" }}
      />
      <motion.div
        aria-hidden="true"
        className="pointer-events-none absolute left-1/2 top-1/2 h-40 w-40 -translate-x-1/2 -translate-y-1/2 rounded-full bg-white blur-2xl"
        initial={{ scale: 0, opacity: 0 }}
        animate={{ scale: [0, 2.2, 1.4], opacity: [0, 0.9, 0] }}
        transition={{ delay: 0.75, duration: 0.7 }}
      />
      <motion.div
        className="relative"
        style={{ transformStyle: "preserve-3d" }}
        initial={{ rotateY: 180, scale: 0.7, y: 40, rotateZ: 0 }}
        animate={{ rotateY: [180, 180, 0], scale: [0.7, 0.8, 1.08, 1], y: [40, 0, 0, 0], rotateZ: [0, -3, 3, -2, 0] }}
        transition={{
          rotateY: { times: [0, 0.45, 1], duration: 1.3, ease: [0.6, 0, 0.2, 1] },
          scale: { times: [0, 0.35, 0.75, 1], duration: 1.4 },
          y: { times: [0, 0.3, 0.6, 1], duration: 1.4 },
          rotateZ: { times: [0, 0.15, 0.3, 0.45, 0.55], duration: 1.3 },
        }}
        onAnimationComplete={() => buzz([15, 40, 25])}
      >
        <div className="relative overflow-hidden rounded-[4.5%]" style={{ backfaceVisibility: "hidden", WebkitBackfaceVisibility: "hidden", boxShadow: "0 30px 60px rgba(0,0,0,0.5)" }}>
          {children}
          <span className="glint" style={{ ["--glint-delay" as string]: "1.3s" }} />
        </div>
        <div className="absolute inset-0" style={{ transform: "rotateY(180deg)", backfaceVisibility: "hidden", WebkitBackfaceVisibility: "hidden" }}>
          <CardBack aspect={aspect} />
        </div>
      </motion.div>
      {/* The stamp. */}
      <motion.span
        className="absolute -right-4 -top-4 rounded-lg bg-[#ff4f4f] px-3 py-1 font-[family-name:var(--font-bricolage)] text-lg font-extrabold text-white shadow-lg"
        initial={{ scale: 3, opacity: 0, rotate: -30 }}
        animate={{ scale: 1, opacity: 1, rotate: 12 }}
        transition={{ delay: 1.45, type: "spring", stiffness: 500, damping: 16 }}
      >
        NEW!
      </motion.span>
    </div>
  );
}
