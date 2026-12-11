"use client";

import { useRef } from "react";
import type { Quad } from "@/lib/warp";

const LABELS = ["Top left corner", "Top right corner", "Bottom right corner", "Bottom left corner"];

// The original photo with 4 corner dots on the card's edges. Drag a dot to fix the cut.
export function CropEditor({ src, aspect, quad, onChange }: { src: string; aspect: number; quad: Quad; onChange: (q: Quad) => void }) {
  const box = useRef<HTMLDivElement>(null);
  const dragging = useRef<number | null>(null);

  function move(e: React.PointerEvent) {
    if (dragging.current === null || !box.current) return;
    const r = box.current.getBoundingClientRect();
    const x = Math.min(1, Math.max(0, (e.clientX - r.left) / r.width));
    const y = Math.min(1, Math.max(0, (e.clientY - r.top) / r.height));
    const next = quad.map((p, i) => (i === dragging.current ? { x, y } : p)) as Quad;
    onChange(next);
  }

  function nudge(i: number, dx: number, dy: number) {
    const next = quad.map((p, k) => (k === i ? { x: Math.min(1, Math.max(0, p.x + dx)), y: Math.min(1, Math.max(0, p.y + dy)) } : p)) as Quad;
    onChange(next);
  }

  const pts = quad.map((p) => `${p.x * 100},${p.y * 100}`).join(" ");

  return (
    <div
      ref={box}
      className="relative w-full touch-none select-none overflow-hidden rounded-xl bg-black"
      style={{ aspectRatio: aspect }}
      onPointerMove={move}
      onPointerUp={() => (dragging.current = null)}
      onPointerCancel={() => (dragging.current = null)}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={src} alt="Original photo" draggable={false} className="absolute inset-0 h-full w-full" />
      <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 h-full w-full">
        <path d={`M0,0 H100 V100 H0 Z M${pts.split(" ").join(" L")} Z`} fill="rgba(0,0,0,0.55)" fillRule="evenodd" />
        <polygon points={pts} fill="none" stroke="var(--accent)" strokeWidth="0.6" vectorEffect="non-scaling-stroke" style={{ strokeWidth: 2 }} />
      </svg>
      {quad.map((p, i) => (
        <button
          key={i}
          type="button"
          aria-label={`${LABELS[i]}. Drag, or use arrow keys.`}
          onPointerDown={(e) => {
            dragging.current = i;
            (e.currentTarget.parentElement as HTMLElement).setPointerCapture?.(e.pointerId);
          }}
          onKeyDown={(e) => {
            const step = 0.005;
            if (e.key === "ArrowLeft") nudge(i, -step, 0);
            else if (e.key === "ArrowRight") nudge(i, step, 0);
            else if (e.key === "ArrowUp") nudge(i, 0, -step);
            else if (e.key === "ArrowDown") nudge(i, 0, step);
            else return;
            e.preventDefault();
          }}
          className="absolute flex h-11 w-11 -translate-x-1/2 -translate-y-1/2 items-center justify-center"
          style={{ left: `${p.x * 100}%`, top: `${p.y * 100}%` }}
        >
          <span className="h-5 w-5 rounded-full border-[3px] border-white bg-accent shadow-[0_1px_6px_rgba(0,0,0,0.6)]" />
        </button>
      ))}
    </div>
  );
}
