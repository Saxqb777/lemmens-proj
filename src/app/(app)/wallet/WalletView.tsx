"use client";

import { motion } from "motion/react";
import Link from "next/link";
import { useState, ViewTransition } from "react";
import { CardFace, type FaceIndustry } from "@/components/CardFace";
import { IconChevron, IconPlus, IconScan } from "@/components/icons";
import { SPRING, useLook } from "@/components/Look";
import { ShareSheet } from "@/components/ShareSheet";
import { ThemeToggle } from "@/components/Theme";
import { WalletCard } from "@/components/WalletCard";
import { daysUntil, expiryText, KIND_PLURAL, type Kind } from "@/lib/kinds";

type WCard = {
  id: string;
  kind: string;
  name: string;
  title: string;
  company: string;
  industry: string;
  tier: string;
  num: number;
  docLabel: string;
  docNumber: string;
  expiresOn: string;
  isPrimary: boolean;
  imageUrl: string | null;
};

// Faint cards stacked on the table, waiting to be filled.
function GhostStack() {
  return (
    <div aria-hidden="true" className="relative mx-auto h-[255px] w-[200px]">
      {[-14, -5, 6].map((r, i) => (
        <motion.div
          key={r}
          className="absolute inset-x-5 top-4 aspect-[5/7] w-[150px] rounded-[14px] border-2 border-dashed border-line-strong"
          style={{ background: `color-mix(in srgb, var(--surface) ${40 + i * 20}%, transparent)` }}
          initial={{ opacity: 0, y: 40, rotate: 0 }}
          animate={{ opacity: 1, y: [0, -5, 0], rotate: r, x: (i - 1) * 16 }}
          transition={{ opacity: { delay: 0.1 * i }, rotate: { type: "spring", stiffness: 160, damping: 14, delay: 0.1 * i }, x: { type: "spring", stiffness: 160, damping: 14, delay: 0.1 * i }, y: { duration: 4 + i, repeat: Infinity, ease: "easeInOut", delay: 1 + i * 0.3 } }}
        />
      ))}
    </div>
  );
}

export function WalletView({ cards, industries }: { cards: WCard[]; industries: FaceIndustry[] }) {
  const [sharing, setSharing] = useState(false);
  const look = useLook();
  const deal = {
    hidden: { opacity: 0, y: 60, rotate: -6, scale: 0.9 },
    show: (i: number) => ({ opacity: 1, y: 0, rotate: 0, scale: 1, transition: { ...SPRING[look], delay: 0.08 * i } }),
  };
  const byId = new Map(industries.map((i) => [i.slug, i]));
  const business = cards.filter((c) => c.kind === "business");
  const main = business.find((c) => c.isPrimary) ?? business[0] ?? null;
  const otherBusiness = business.filter((c) => c.id !== main?.id);
  const personalGroups = (["id", "membership", "other"] as Kind[])
    .map((k) => ({ kind: k, cards: cards.filter((c) => c.kind === k) }))
    .filter((g) => g.cards.length > 0);
  const soon = cards.filter((c) => {
    const d = daysUntil(c.expiresOn);
    return d !== null && d <= 30;
  });
  let n = 0;

  return (
    <div className="flex flex-col gap-6 px-5 pt-6">
      <div className="flex items-center justify-between">
        <div className="flex items-end gap-3">
          <h1 className="display text-[40px]">My cards</h1>
          {cards.length > 0 && <span className="mb-1.5 rounded-full bg-accent px-2.5 py-0.5 font-mono text-xs font-semibold text-on-accent">{cards.length}</span>}
        </div>
        <div className="flex gap-2">
          <ThemeToggle />
          <Link href="/settings" aria-label="Settings" className="flex h-11 items-center justify-center rounded-full border border-line px-4 text-[13px] font-semibold">
            Settings
          </Link>
        </div>
      </div>

      {soon.length > 0 && (
        <motion.div initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} className="flex flex-col gap-1 rounded-[var(--radius)] border px-4 py-3 text-sm" style={{ borderColor: "color-mix(in srgb, var(--accent) 45%, transparent)", background: "color-mix(in srgb, var(--accent) 10%, transparent)" }}>
          {soon.map((c) => (
            <Link key={c.id} href={`/card/${c.id}`} className="flex justify-between gap-3">
              <span>{c.docLabel || c.company || c.name}</span>
              <span className="text-accent">{expiryText(c.expiresOn)?.text}</span>
            </Link>
          ))}
        </motion.div>
      )}

      {main ? (
        <section className="relative flex flex-col items-center gap-4">
          {/* Coloured light behind the main card, from its industry. */}
          <div aria-hidden="true" className="pointer-events-none absolute -top-6 h-[320px] w-[320px] rounded-full blur-3xl" style={{ background: `radial-gradient(circle, ${byId.get(main.industry)?.color ?? "var(--accent)"}66, transparent 65%)` }} />
          <motion.div custom={n++} variants={deal} initial="hidden" animate="show" className="relative w-[230px]">
            <Link href={`/card/${main.id}`} className="block transition-transform active:scale-[0.97]">
              <ViewTransition name={`card-${main.id}`} share="morph" default="none">
                <div className="relative overflow-hidden rounded-[4.5%]">
                  <CardFace card={main} industry={byId.get(main.industry)} shine={main.tier === "foil" ? 0.3 : 0.12} />
                  <span className="glint" style={{ ["--glint-delay" as string]: "0.6s" }} />
                </div>
              </ViewTransition>
            </Link>
          </motion.div>
          <span className="label">Main card</span>
          <button onClick={() => setSharing(true)} className="btn btn-accent w-full max-w-xs">Show my QR</button>
          <ShareSheet cardId={main.id} open={sharing} onClose={() => setSharing(false)} title="Share your card" defaultAskBack />
        </section>
      ) : (
        <section className="flex flex-col items-center gap-2 pt-2 text-center">
          <GhostStack />
          <span className="display text-[24px]">Your card goes here</span>
          <span className="max-w-[280px] text-sm text-muted">Scan the one you have, or make one if you don&apos;t have a paper card. Then share it by QR or link.</span>
        </section>
      )}

      <div className="grid grid-cols-2 gap-2.5">
        <Link href="/scan?mine=1" className="btn btn-primary">
          <IconScan size={18} />
          Scan my card
        </Link>
        <Link href="/me" className="btn btn-ghost">
          <IconPlus size={18} />
          Make a card
        </Link>
      </div>

      {otherBusiness.length > 0 && (
        <section className="flex flex-col gap-3">
          <h2 className="display text-[22px]">Other business cards</h2>
          <div className="grid grid-cols-2 gap-3.5">
            {otherBusiness.map((c) => (
              <motion.div key={c.id} custom={n++} variants={deal} initial="hidden" animate="show" whileTap={{ scale: 0.97 }}>
                <Link href={`/card/${c.id}`} className="block">
                  <ViewTransition name={`card-${c.id}`} share="morph" default="none">
                    <div>
                      <CardFace card={c} industry={byId.get(c.industry)} />
                    </div>
                  </ViewTransition>
                </Link>
              </motion.div>
            ))}
          </div>
        </section>
      )}

      {personalGroups.map((g) => (
        <section key={g.kind} className="flex flex-col gap-3">
          <div className="flex items-baseline justify-between">
            <h2 className="display text-[22px]">{KIND_PLURAL[g.kind]}</h2>
            <span className="label">Private</span>
          </div>
          <div className="flex flex-col gap-3">
            {g.cards.map((c) => {
              const exp = expiryText(c.expiresOn);
              return (
                <motion.div key={c.id} custom={n++} variants={deal} initial="hidden" animate="show" whileTap={{ scale: 0.98 }}>
                  <Link href={`/card/${c.id}`} className="flex items-center gap-3.5">
                    <div className="w-[132px] shrink-0">
                      <ViewTransition name={`card-${c.id}`} share="morph" default="none">
                        <div>
                          <WalletCard card={c} />
                        </div>
                      </ViewTransition>
                    </div>
                    <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                      <span className="truncate text-[15px] font-semibold">{c.docLabel || c.company || c.name}</span>
                      <span className="truncate text-[13px] text-muted">{c.company && c.docLabel ? c.company : c.name}</span>
                      {exp && <span className={`font-mono text-[11px] ${exp.urgent ? "text-accent" : "text-muted"}`}>{exp.text}</span>}
                    </div>
                    <IconChevron size={16} className="shrink-0 text-muted" />
                  </Link>
                </motion.div>
              );
            })}
          </div>
        </section>
      ))}

      {cards.length > 0 && personalGroups.length === 0 && (
        <p className="text-center text-[13px] text-muted">Scan an ID or membership card too. CardDex files it on its own and keeps it private.</p>
      )}
    </div>
  );
}
