"use client";

import { useEffect, useRef, useState } from "react";
import { CardFace, type FaceCard, type FaceIndustry } from "./CardFace";

type Orientation = { beta: number | null; gamma: number | null };
type PermissionedEvent = typeof DeviceOrientationEvent & { requestPermission?: () => Promise<"granted" | "denied"> };

type Tilt = { rx: number; ry: number; shine: number; x: number };

function listenOrientation(base: { current: Orientation | null }, setT: (t: Tilt) => void) {
  const onOrient = (e: DeviceOrientationEvent) => {
    if (e.beta == null || e.gamma == null) return;
    if (!base.current) base.current = { beta: e.beta, gamma: e.gamma };
    const dy = Math.max(-25, Math.min(25, e.beta - (base.current.beta ?? 0)));
    const dx = Math.max(-25, Math.min(25, e.gamma - (base.current.gamma ?? 0)));
    const px = dx / 50;
    const py = dy / 50;
    setT({ rx: -py * 18, ry: px * 22, shine: Math.min(0.75, Math.hypot(px, py) * 2), x: 20 + (px + 0.5) * 80 });
  };
  window.addEventListener("deviceorientation", onOrient);
  return () => window.removeEventListener("deviceorientation", onOrient);
}

// Tilts with the pointer on desktop and with the phone's motion sensor on mobile.
// Gold Foil cards shine while tilted.
export function TiltCard({ card, industry, width = 240 }: { card: FaceCard; industry?: FaceIndustry | null; width?: number }) {
  const [t, setT] = useState({ rx: 0, ry: 0, shine: 0, x: 40 });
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
        style={{ width, transform: `perspective(900px) rotateX(${t.rx}deg) rotateY(${t.ry}deg)`, transition: "transform .12s ease-out" }}
        onPointerMove={(e) => {
          if (e.pointerType === "touch") return;
          const r = e.currentTarget.getBoundingClientRect();
          const px = (e.clientX - r.left) / r.width - 0.5;
          const py = (e.clientY - r.top) / r.height - 0.5;
          setT({ rx: -py * 18, ry: px * 22, shine: Math.min(0.75, 0.25 + Math.hypot(px, py)), x: 20 + (px + 0.5) * 80 });
        }}
        onPointerLeave={() => setT({ rx: 0, ry: 0, shine: 0, x: 40 })}
      >
        <CardFace card={card} industry={industry} shine={t.shine} shineX={t.x} />
      </div>
      {card.tier === "foil" &&
        (needsPermission ? (
          <button onClick={enableMotion} className="label underline underline-offset-4 py-2">
            Tap to tilt with your phone
          </button>
        ) : (
          <span className="label">Tilt to see the foil</span>
        ))}
    </div>
  );
}
