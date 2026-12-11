"use client";

import { AnimatePresence, motion } from "motion/react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { CardFace, type FaceCard, type FaceIndustry } from "./CardFace";

type Item = { id: string; kind: "received" | "opened"; fromName: string; card: (FaceCard & { id: string }) | null };

// Watches for cards that arrive (someone sent you theirs, or saved yours) and plays the arrival.
export function InboxWatcher() {
  const router = useRouter();
  const [queue, setQueue] = useState<Item[]>([]);
  const [industries, setIndustries] = useState<FaceIndustry[]>([]);
  const shown = useRef(new Set<string>());

  const poll = useCallback(async () => {
    if (document.visibilityState !== "visible") return;
    try {
      const res = await fetch("/api/inbox", { cache: "no-store" });
      if (!res.ok) return;
      const data = (await res.json()) as { items: Item[]; industries?: FaceIndustry[] };
      if (data.industries) setIndustries(data.industries);
      const fresh = data.items.filter((i) => !shown.current.has(i.id));
      if (fresh.length) {
        fresh.forEach((i) => shown.current.add(i.id));
        setQueue((q) => [...q, ...fresh]);
        void fetch("/api/inbox/seen", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ids: fresh.map((i) => i.id) }) });
        if (fresh.some((i) => i.kind === "received")) router.refresh();
      }
    } catch {}
  }, [router]);

  useEffect(() => {
    const first = setTimeout(poll, 0);
    const t = setInterval(poll, 5000);
    const onVis = () => void poll();
    document.addEventListener("visibilitychange", onVis);
    return () => {
      clearTimeout(first);
      clearInterval(t);
      document.removeEventListener("visibilitychange", onVis);
    };
  }, [poll]);

  const current = queue[0];
  const next = () => setQueue((q) => q.slice(1));

  useEffect(() => {
    if (current?.kind === "opened") {
      const t = setTimeout(next, 3500);
      return () => clearTimeout(t);
    }
  }, [current]);

  const industry = current?.card ? industries.find((i) => i.slug === current.card!.industry) : null;

  return (
    <AnimatePresence>
      {current?.kind === "received" && current.card && (
        <motion.div
          key={current.id}
          className="fixed inset-0 z-50 flex flex-col items-center justify-center gap-6 bg-bg/95 px-6"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
        >
          <div className="flex flex-col items-center gap-1 text-center">
            <span className="label">Card received</span>
            <span className="text-2xl font-semibold tracking-tight">{current.fromName}</span>
          </div>
          <div className="relative" style={{ width: 240 }}>
            {/* A faint trail behind the card as it flies in */}
            {[0.18, 0.1].map((o, i) => (
              <motion.div
                key={i}
                aria-hidden
                className="absolute inset-0 rounded-lg bg-text"
                style={{ aspectRatio: "5 / 7", filter: "blur(10px)" }}
                initial={{ x: 320, y: -160, rotate: 12, scale: 0.7, opacity: 0 }}
                animate={{ x: 0, y: 0, rotate: 0, scale: 1, opacity: [0, o, 0] }}
                transition={{ duration: 0.9, ease: [0.5, 0, 0.2, 1], delay: 0.06 * (i + 1) }}
              />
            ))}
            <motion.div
              className="relative"
              initial={{ x: 320, y: -160, rotate: 12, scale: 0.7, opacity: 0 }}
              animate={{ x: 0, y: 0, rotate: 0, scale: 1, opacity: 1 }}
              transition={{ duration: 0.9, ease: [0.5, 0, 0.2, 1] }}
              onAnimationComplete={() => navigator.vibrate?.(18)}
            >
              <CardFace card={current.card} industry={industry} shine={0.25} />
              {/* One pass of light across the card when it lands */}
              <motion.div
                aria-hidden
                className="pointer-events-none absolute inset-0 overflow-hidden rounded-lg"
                initial={{ opacity: 0 }}
                animate={{ opacity: [0, 1, 0] }}
                transition={{ delay: 0.85, duration: 0.9 }}
              >
                <motion.div
                  className="absolute inset-y-0 w-1/2 bg-[linear-gradient(105deg,transparent,rgba(255,255,255,0.45),transparent)]"
                  initial={{ x: "-120%" }}
                  animate={{ x: "260%" }}
                  transition={{ delay: 0.85, duration: 0.9, ease: "easeOut" }}
                />
              </motion.div>
            </motion.div>
          </div>
          <motion.div className="flex w-full max-w-xs flex-col gap-2" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.9 }}>
            <span className="text-center text-sm text-muted">Added to {industry?.short ?? "your binder"}</span>
            <div className="grid grid-cols-2 gap-2.5">
              <button onClick={next} className="btn btn-ghost">Done</button>
              <Link href={`/card/${current.card.id}`} onClick={next} className="btn btn-primary">View card</Link>
            </div>
          </motion.div>
        </motion.div>
      )}
      {current?.kind === "opened" && (
        <motion.div
          key={current.id}
          role="status"
          className="fixed inset-x-4 top-4 z-50 mx-auto max-w-sm rounded-xl border border-line bg-surface px-4 py-3 text-sm"
          initial={{ y: -40, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          exit={{ y: -40, opacity: 0 }}
        >
          <b>{current.fromName}</b> saved your card.
        </motion.div>
      )}
    </AnimatePresence>
  );
}
