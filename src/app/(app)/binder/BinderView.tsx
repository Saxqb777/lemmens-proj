"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { CardFace, type FaceCard } from "@/components/CardFace";
import { IconPlus, IconSearch } from "@/components/icons";
import { ThemeToggle } from "@/components/Theme";

type BCard = FaceCard & { id: string; metAt: string; note: string };
type Ind = { slug: string; label: string; short: string; color: string };

export function BinderView({ cards, industries }: { cards: BCard[]; industries: Ind[] }) {
  const [sel, setSel] = useState("all");
  const [q, setQ] = useState("");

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
          <div className="flex flex-col gap-0.5">
            <h1 className="text-2xl font-semibold tracking-tight">Binder</h1>
            <span className="font-mono text-xs text-muted">
              {cards.length} {cards.length === 1 ? "card" : "cards"} · {used.length} {used.length === 1 ? "industry" : "industries"}
            </span>
          </div>
          <div className="flex gap-2">
            <ThemeToggle />
            <Link href="/me" aria-label="Your card and settings" className="flex h-11 w-11 items-center justify-center rounded-full border border-line text-[15px] font-semibold">
              Me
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
                className={`flex h-9 shrink-0 items-center gap-[7px] rounded-lg border px-[13px] text-[13px] font-medium ${on ? "border-text bg-text text-bg" : "border-line text-text"}`}
              >
                <span className="h-[7px] w-[7px]" style={{ background: on && i.slug === "all" ? "var(--bg)" : i.color }} />
                {i.short}
                <span className="font-mono text-[11px] opacity-70">{n}</span>
              </button>
            );
          })}
        </div>
      )}

      <div className="flex items-baseline justify-between px-5 pb-2.5 pt-[18px]">
        <h2 className="text-[17px] font-semibold">{title}</h2>
        <span className="font-mono text-xs text-muted">{String(shown.length).padStart(2, "0")} cards</span>
      </div>

      <div className="grid grid-cols-2 gap-3.5 px-5">
        {shown.map((c) => (
          <Link key={c.id} href={`/card/${c.id}`} className="block">
            <CardFace card={c} industry={byId.get(c.industry)} />
          </Link>
        ))}
        <Link href="/scan" className="flex aspect-[5/7] flex-col items-center justify-center gap-2 rounded-lg border border-dashed border-line-strong text-[13px] text-muted">
          <IconPlus size={22} />
          Scan a card
        </Link>
      </div>

      {cards.length === 0 && (
        <p className="px-5 pt-6 text-center text-sm text-muted">Your binder is empty. Scan your first business card to start the collection.</p>
      )}
    </div>
  );
}
