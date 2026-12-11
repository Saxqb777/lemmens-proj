"use client";

import { AnimatePresence, motion } from "motion/react";
import Link from "next/link";
import { useMemo, useState, ViewTransition } from "react";
import { CardFace, type FaceCard } from "@/components/CardFace";
import { IconPlus, IconSearch, IconWallet } from "@/components/icons";
import { SPRING, useLook } from "@/components/Look";
import { ThemeToggle } from "@/components/Theme";

type BCard = FaceCard & { id: string; metAt: string; note: string };
type Ind = { slug: string; label: string; short: string; color: string };

export function BinderView({ cards, industries }: { cards: BCard[]; industries: Ind[] }) {
  const [sel, setSel] = useState("all");
  const [q, setQ] = useState("");
  const look = useLook();

  const used = useMemo(() => industries.filter((i) => cards.some((c) => c.industry === i.slug)), [cards, industries]);
  const byId = useMemo(() => new Map(industries.map((i) => [i.slug, i])), [industries]);

  const shown = cards.filter((c) => {
    if (sel !== "all" && c.industry !== sel) return false;
    if (!q.trim()) return true;
    const hay = `${c.name} ${c.company} ${c.title} ${c.metAt} ${c.note} ${byId.get(c.industry)?.label ?? ""}`.toLowerCase();
    return hay.includes(q.trim().toLowerCase());
  });
  const title = sel === "all" ? "All cards" : (byId.get(sel)?.label ?? "Cards");

  return (
    <div>
      <div className="flex flex-col gap-[18px] px-5 pt-6">
        <div className="flex items-center justify-between">
          <div className="flex items-end gap-3">
            <h1 className="display text-[40px]">Binder</h1>
            <motion.span
              key={cards.length}
              initial={{ scale: 1.6, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              transition={SPRING[look]}
              className="mb-1.5 rounded-full bg-accent px-2.5 py-0.5 font-mono text-xs font-semibold text-on-accent"
            >
              {cards.length} · {used.length} {used.length === 1 ? "ind." : "inds."}
            </motion.span>
          </div>
          <div className="flex gap-2">
            <ThemeToggle />
            <Link href="/wallet" aria-label="My cards" className="flex h-11 w-11 items-center justify-center rounded-full border border-line">
              <IconWallet size={19} />
            </Link>
          </div>
        </div>
        <label className="flex h-[46px] items-center gap-2.5 rounded-xl border border-line bg-surface px-3.5 text-muted">
          <IconSearch size={18} />
          <span className="sr-only">Search cards</span>
          <input
            type="search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Name, company or where you met"
            className="flex-1 bg-transparent text-base text-text outline-none placeholder:text-muted"
          />
        </label>
      </div>

      {used.length > 0 && (
        <div className="no-scrollbar flex gap-1.5 overflow-x-auto px-5 pb-0.5 pt-3.5">
          {[{ slug: "all", short: "All", color: "var(--text)" }, ...used].map((i) => {
            const on = sel === i.slug;
            const n = i.slug === "all" ? cards.length : cards.filter((c) => c.industry === i.slug).length;
            return (
              <button
                key={i.slug}
                onClick={() => setSel(i.slug)}
                aria-pressed={on}
                className={`flex h-9 shrink-0 items-center gap-[7px] rounded-full border px-[13px] text-[13px] font-medium transition-[background,color,transform] active:scale-95 ${on ? "border-transparent text-bg" : "border-line text-text"}`}
                style={on ? { background: i.slug === "all" ? "var(--text)" : i.color, color: i.slug === "all" ? "var(--bg)" : "#fff" } : undefined}
              >
                <span className="h-[7px] w-[7px] rounded-full" style={{ background: on ? (i.slug === "all" ? "var(--bg)" : "#fff") : i.color }} />
                {i.short}
                <span className="font-mono text-[11px] opacity-70">{n}</span>
              </button>
            );
          })}
        </div>
      )}

      <div className="flex items-baseline justify-between px-5 pb-2.5 pt-[18px]">
        <h2 className="display text-[22px]">{title}</h2>
        <span className="font-mono text-xs text-muted">{String(shown.length).padStart(2, "0")} cards</span>
      </div>

      <div className="grid grid-cols-2 gap-3.5 px-5">
        <AnimatePresence mode="popLayout">
          {shown.map((c, i) => (
            <motion.div
              key={c.id}
              layout
              initial={{ opacity: 0, y: 70, rotate: i % 2 ? 8 : -8, scale: 0.85 }}
              animate={{ opacity: 1, y: 0, rotate: 0, scale: 1, transition: { ...SPRING[look], delay: 0.08 + Math.min(i, 10) * 0.07 } }}
              exit={{ opacity: 0, scale: 0.85, transition: { duration: 0.15 } }}
              whileHover={{ y: -4 }}
              whileTap={{ scale: 0.95, y: -6, rotate: i % 2 ? 1.5 : -1.5 }}
              className="sleeve"
            >
              <Link href={`/card/${c.id}`} className="tap-wiggle relative block">
                <ViewTransition name={`card-${c.id}`} share="morph" default="none">
                  <div className="relative overflow-hidden rounded-[8px]">
                    <CardFace card={c} industry={byId.get(c.industry)} shine={c.tier === "foil" ? 0.25 : 0} />
                    {(c.tier === "foil" || c.tier === "embossed") && <span className="glint" style={{ ["--glint-delay" as string]: `${0.5 + Math.min(i, 10) * 0.07}s` }} />}
                  </div>
                </ViewTransition>
              </Link>
            </motion.div>
          ))}
        </AnimatePresence>
        <motion.div layout className="sleeve flex" initial={{ opacity: 0 }} animate={{ opacity: 1, transition: { delay: 0.1 + Math.min(shown.length, 10) * 0.07 } }}>
          <Link href="/scan" className="flex aspect-[5/7] w-full flex-col items-center justify-center gap-2 rounded-[8px] border-2 border-dashed border-line-strong text-[13px] font-medium text-muted transition-colors active:text-accent">
            <motion.span whileTap={{ rotate: 90 }} className="flex h-11 w-11 items-center justify-center rounded-full bg-accent text-on-accent">
              <IconPlus size={22} />
            </motion.span>
            Scan a card
          </Link>
        </motion.div>
        {/* Empty sleeves so the page looks like a real binder page. */}
        {Array.from({ length: Math.max(0, 3 - shown.length) }).map((_, k) => (
          <div key={`empty-${k}`} aria-hidden="true" className="sleeve opacity-60">
            <div className="aspect-[5/7] rounded-[8px] bg-[repeating-linear-gradient(135deg,transparent_0_10px,color-mix(in_srgb,var(--line)_45%,transparent)_10px_11px)]" />
          </div>
        ))}
      </div>

      {cards.length === 0 && (
        <p className="px-5 pt-6 text-center text-sm text-muted">Your binder is empty. Scan your first business card to start the collection.</p>
      )}
    </div>
  );
}
