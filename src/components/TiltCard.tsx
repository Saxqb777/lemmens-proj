"use client";

import { motion } from "motion/react";
import { useEffect, useRef, useState, type ReactNode } from "react";

type Orientation = { beta: number | null; gamma: number | null };
type PermissionedEvent = typeof DeviceOrientationEvent & { requestPermission?: () => Promise<"granted" | "denied"> };
type Tilt = { rx: number; ry: number; shine: number; x: number };
const REST: Tilt = { rx: 0, ry: 0, shine: 0.12, x: 40 };

function listenOrientation(base: { current: Orientation | null }, setT: (t: Tilt) => void) {
  const onOrient = (e: DeviceOrientationEvent) => {
    if (e.beta == null || e.gamma == null) return;
    if (!base.current) base.current = { beta: e.beta, gamma: e.gamma };
    const dy = Math.max(-25, Math.min(25, e.beta - (base.current.beta ?? 0)));
    const dx = Math.max(-25, Math.min(25, e.gamma - (base.current.gamma ?? 0)));
    const px = dx / 50;
    const py = dy / 50;
    setT({ rx: -py * 18, ry: px * 22, shine: Math.min(0.8, 0.12 + Math.hypot(px, py) * 2), x: 20 + (px + 0.5) * 80 });
  };
  window.addEventListener("deviceorientation", onOrient);
  return () => window.removeEventListener("deviceorientation", onOrient);
}

// Tilts with the pointer on desktop and with the phone's motion sensor on mobile; light follows the tilt.
// With a back side given, tapping "Flip" turns the card over.
export function TiltCard({
  width = 240,
  front,
  back,
  hint,
}: {
  width?: number;
  front: (light: { shine: number; x: number }) => ReactNode;
  back?: ReactNode;
  hint?: string;
}) {
  const [t, setT] = useState<Tilt>(REST);
  const [flipped, setFlipped] = useState(false);
  const [needsPermission, setNeedsPermission] = useState(false);
  const base = useRef<Orientation | null>(null);

  useEffect(() => {
    const Evt = typeof window !== "undefined" ? (window.DeviceOrientationEvent as PermissionedEvent | undefined) : undefined;
    if (!Evt) return;
    // iOS asks for permission first; other phones can listen straight away.
    if (typeof Evt.requestPermission === "function") {
      const id = requestAnimationFrame(() => setNeedsPermission(true));
      return () => cancelAnimationFrame(id);
    }
    return listenOrientation(base, setT);
  }, []);

  async function enableMotion() {
    const Evt = window.DeviceOrientationEvent as PermissionedEvent;
    try {
      const res = await Evt.requestPermission?.();
      if (res === "granted") {
        setNeedsPermission(false);
        listenOrientation(base, setT);
      }
    } catch {
      setNeedsPermission(false);
    }
  }

  return (
    <div className="flex flex-col items-center gap-3">
      <div
        style={{ width, perspective: 1000 }}
        onPointerMove={(e) => {
          if (e.pointerType === "touch") return;
          const r = e.currentTarget.getBoundingClientRect();
          const px = (e.clientX - r.left) / r.width - 0.5;
          const py = (e.clientY - r.top) / r.height - 0.5;
          setT({ rx: -py * 18, ry: px * 22, shine: Math.min(0.8, 0.2 + Math.hypot(px, py)), x: 20 + (px + 0.5) * 80 });
        }}
        onPointerLeave={() => setT(REST)}
      >
        <motion.div
          style={{ position: "relative", transformStyle: "preserve-3d" }}
          animate={{ rotateX: t.rx, rotateY: t.ry + (flipped ? 180 : 0) }}
          transition={{ type: "spring", stiffness: 150, damping: 18, mass: 0.6 }}
        >
          <div style={{ backfaceVisibility: "hidden", WebkitBackfaceVisibility: "hidden" }}>{front({ shine: t.shine, x: t.x })}</div>
          {back && (
            <div
              style={{ position: "absolute", inset: 0, transform: "rotateY(180deg)", backfaceVisibility: "hidden", WebkitBackfaceVisibility: "hidden", display: "flex", alignItems: "center", justifyContent: "center" }}
            >
              {back}
            </div>
          )}
        </motion.div>
      </div>
      <div className="flex items-center gap-4">
        {back && (
          <button onClick={() => setFlipped((f) => !f)} className="label py-2 underline underline-offset-4">
            {flipped ? "Flip to front" : "Flip"}
          </button>
        )}
        {needsPermission ? (
          <button onClick={enableMotion} className="label py-2 underline underline-offset-4">
            Tap to tilt with your phone
          </button>
        ) : (
          hint && <span className="label">{hint}</span>
        )}
      </div>
    </div>
  );
}
