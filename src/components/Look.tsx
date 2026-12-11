"use client";

import { useEffect, useState, useSyncExternalStore } from "react";

export type Look = "collector" | "premium" | "bright";

function read(): Look {
  const s = document.documentElement.dataset.style;
  return s === "premium" || s === "bright" ? s : "collector";
}

function subscribe(cb: () => void) {
  const mo = new MutationObserver(cb);
  mo.observe(document.documentElement, { attributes: true, attributeFilter: ["data-style"] });
  return () => mo.disconnect();
}

/** The chosen style, kept in step with the page. */
export function useLook(): Look {
  return useSyncExternalStore(subscribe, read, () => "collector");
}

export function setLook(look: Look) {
  try {
    localStorage.setItem("cdx-style", look);
  } catch {}
  document.documentElement.dataset.style = look;
}

/** How things move in each style: snappy game feel, smooth and heavy, or bouncy. */
export const SPRING = {
  collector: { type: "spring", stiffness: 380, damping: 20, mass: 0.8 },
  premium: { type: "spring", stiffness: 140, damping: 24, mass: 1.1 },
  bright: { type: "spring", stiffness: 420, damping: 11, mass: 0.7 },
} as const;

const OPTIONS: { id: Look; label: string; desc: string; swatch: string; font: string }[] = [
  { id: "collector", label: "Collector", desc: "Trading cards: gold, rarity frames, pack openings", swatch: "linear-gradient(135deg,#1c1932,#3b2f7a 55%,#ffc83d)", font: "var(--font-bricolage)" },
  { id: "premium", label: "Premium", desc: "Dark glass, a spotlight and metal edges", swatch: "linear-gradient(135deg,#060608,#2a2a30 60%,#dcc28c)", font: "var(--font-serif)" },
  { id: "bright", label: "Bright", desc: "Pastel colours and bouncy cards", swatch: "linear-gradient(135deg,#ffb8a0,#c8b4ff 55%,#9fe6d2)", font: "var(--font-fredoka)" },
];

export function StylePicker() {
  const look = useLook();
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const id = requestAnimationFrame(() => setReady(true));
    return () => cancelAnimationFrame(id);
  }, []);
  return (
    <div role="radiogroup" aria-label="Style" className="grid grid-cols-3 gap-2.5">
      {OPTIONS.map((o) => {
        const on = ready && look === o.id;
        return (
          <button
            key={o.id}
            role="radio"
            aria-checked={on}
            onClick={() => setLook(o.id)}
            className={`flex flex-col gap-2 rounded-[var(--radius)] border p-2 text-left transition-transform active:scale-95 ${on ? "border-accent" : "border-line"}`}
          >
            <span className="flex aspect-[5/4] items-end rounded-[calc(var(--radius)-6px)] p-2 text-[22px] leading-none text-white" style={{ background: o.swatch, fontFamily: o.font }}>
              Aa
            </span>
            <span className="text-sm font-semibold">{o.label}</span>
            <span className="text-[11px] leading-snug text-muted">{o.desc}</span>
          </button>
        );
      })}
    </div>
  );
}
