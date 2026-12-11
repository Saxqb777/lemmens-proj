"use client";

import { useEffect, useState } from "react";
import { IconTheme } from "./icons";

export type ThemeMode = "system" | "light" | "dark";

function apply(mode: ThemeMode) {
  try {
    if (mode === "system") {
      localStorage.removeItem("cdx-theme");
      delete document.documentElement.dataset.theme;
    } else {
      localStorage.setItem("cdx-theme", mode);
      document.documentElement.dataset.theme = mode;
    }
  } catch {}
}

function current(): ThemeMode {
  const t = typeof document !== "undefined" ? document.documentElement.dataset.theme : undefined;
  return t === "light" || t === "dark" ? t : "system";
}

function isLightNow() {
  const mode = current();
  if (mode !== "system") return mode === "light";
  return window.matchMedia("(prefers-color-scheme: light)").matches;
}

export function ThemeToggle() {
  const [label, setLabel] = useState("Switch light or dark");
  // The saved theme lives in the browser, so it is read after the page loads.
  useEffect(() => {
    const id = requestAnimationFrame(() => setLabel(isLightNow() ? "Switch to dark mode" : "Switch to light mode"));
    return () => cancelAnimationFrame(id);
  }, []);
  return (
    <button
      aria-label={label}
      onClick={() => {
        const next = isLightNow() ? "dark" : "light";
        apply(next);
        setLabel(next === "light" ? "Switch to dark mode" : "Switch to light mode");
      }}
      className="flex h-11 w-11 items-center justify-center rounded-full border border-line text-text"
    >
      <IconTheme />
    </button>
  );
}

const OPTIONS: { id: ThemeMode; label: string; desc: string; left: string; right: string }[] = [
  { id: "system", label: "System", desc: "Matches your phone, day and night", left: "#F5EFE2", right: "#110F1E" },
  { id: "light", label: "Light", desc: "A lit, paper-white table", left: "#F5EFE2", right: "#FFFFFF" },
  { id: "dark", label: "Dark", desc: "A dark table under a lamp", left: "#110F1E", right: "#1C1932" },
];

export function ThemePicker() {
  const [mode, setMode] = useState<ThemeMode>("system");
  useEffect(() => {
    const id = requestAnimationFrame(() => setMode(current()));
    return () => cancelAnimationFrame(id);
  }, []);
  return (
    <div role="radiogroup" aria-label="Appearance" className="flex flex-col border-t border-divider">
      {OPTIONS.map((o) => {
        const on = mode === o.id;
        return (
          <button
            key={o.id}
            role="radio"
            aria-checked={on}
            onClick={() => {
              apply(o.id);
              setMode(o.id);
            }}
            className="flex items-center gap-3.5 border-b border-divider py-4 text-left"
          >
            <span className="flex h-10 w-14 shrink-0 overflow-hidden rounded-lg border border-line">
              <span className="flex-1" style={{ background: o.left }} />
              <span className="flex-1" style={{ background: o.right }} />
            </span>
            <span className="flex flex-1 flex-col gap-0.5">
              <span className="text-base font-semibold">{o.label}</span>
              <span className="text-[13px] text-muted">{o.desc}</span>
            </span>
            <span className={`flex h-[22px] w-[22px] items-center justify-center rounded-full border-2 ${on ? "border-accent" : "border-line"}`}>
              {on && <span className="h-2.5 w-2.5 rounded-full bg-accent" />}
            </span>
          </button>
        );
      })}
    </div>
  );
}
