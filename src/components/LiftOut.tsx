"use client";

import { motion } from "motion/react";
import { useEffect } from "react";
import type { Quad } from "@/lib/warp";

// The cut-out moment: the photo dims and blurs, and the card lifts out of it, straightens and floats to the centre.
export function LiftOut({
  photo,
  photoAspect,
  quad,
  cut,
  cutAspect,
  onDone,
}: {
  photo: string;
  photoAspect: number;
  quad: Quad;
  cut: string;
  cutAspect: number;
  onDone: () => void;
}) {
  useEffect(() => {
    const t = setTimeout(onDone, 2300);
    return () => clearTimeout(t);
  }, [onDone]);

  // Where the card sits in the photo: centre, width (as a share of the photo width) and tilt.
  const cx = quad.reduce((s, p) => s + p.x, 0) / 4;
  const cy = quad.reduce((s, p) => s + p.y, 0) / 4;
  const dx = quad[1].x - quad[0].x;
  const dy = quad[1].y - quad[0].y;
  const startW = Math.hypot(dx, dy / photoAspect);
  const angle = (Math.atan2(dy, dx * photoAspect) * 180) / Math.PI;

  // Heights as a share of the photo height, so the card keeps its shape on any screen.
  const startH = (startW * photoAspect) / cutAspect;
  const endW = 0.8;
  const endH = (endW * photoAspect) / cutAspect;
  const pts = quad.map((p) => `${p.x * 100},${p.y * 100}`).join(" ");

  return (
    <div className="relative w-full overflow-hidden rounded-2xl" style={{ aspectRatio: photoAspect }}>
      <motion.img
        src={photo}
        alt=""
        className="absolute inset-0 h-full w-full"
        initial={{ filter: "blur(0px) brightness(1)", scale: 1 }}
        animate={{ filter: "blur(10px) brightness(0.3)", scale: 1.06 }}
        transition={{ delay: 0.55, duration: 0.8 }}
      />
      {/* The edge being traced before the lift. */}
      <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 h-full w-full">
        <motion.polygon
          points={pts}
          fill="none"
          stroke="#ff6a3d"
          vectorEffect="non-scaling-stroke"
          strokeWidth={3}
          style={{ filter: "drop-shadow(0 0 6px var(--accent))", stroke: "var(--accent)" }}
          initial={{ pathLength: 0, opacity: 1 }}
          animate={{ pathLength: 1, opacity: 0 }}
          transition={{ pathLength: { duration: 0.55, ease: "easeInOut" }, opacity: { delay: 0.7, duration: 0.3 } }}
        />
      </svg>
      <motion.img
        src={cut}
        alt="Your card, cut out"
        className="absolute rounded-[6px]"
        style={{ translateX: "-50%", translateY: "-50%" }}
        initial={{ left: `${cx * 100}%`, top: `${cy * 100}%`, width: `${startW * 100}%`, height: `${startH * 100}%`, rotate: angle, opacity: 0, scale: 1, boxShadow: "0 0 0 rgba(0,0,0,0)" }}
        animate={{ left: "50%", top: "50%", width: `${endW * 100}%`, height: `${endH * 100}%`, rotate: 0, opacity: 1, scale: [1, 1.18, 1], boxShadow: "0 40px 70px rgba(0,0,0,0.7)" }}
        transition={{
          opacity: { delay: 0.5, duration: 0.15 },
          scale: { delay: 0.65, duration: 1.1, times: [0, 0.45, 1], ease: "easeInOut" },
          default: { delay: 0.65, type: "spring", stiffness: 70, damping: 12 },
        }}
      />
      {/* A ring of light when the card settles. */}
      <motion.div
        aria-hidden="true"
        className="pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 rounded-[10px] border-2"
        style={{ width: `${endW * 100}%`, height: `${endH * 100}%`, borderColor: "var(--accent)" }}
        initial={{ opacity: 0, scale: 1 }}
        animate={{ opacity: [0, 0.9, 0], scale: [1, 1.15, 1.3] }}
        transition={{ delay: 1.55, duration: 0.6, ease: "easeOut" }}
      />
    </div>
  );
}
