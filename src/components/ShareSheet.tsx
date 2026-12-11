"use client";

import { AnimatePresence, motion } from "motion/react";
import QRCode from "qrcode";
import { useEffect, useState } from "react";

// Creates a link for a card and shows it as a QR code. Opens in any browser; no app needed.
export function ShareSheet({ cardId, open, onClose, title, defaultAskBack = false }: { cardId: string; open: boolean; onClose: () => void; title: string; defaultAskBack?: boolean }) {
  const [askBack, setAskBack] = useState(defaultAskBack);
  const [link, setLink] = useState<{ url: string; qr: string; askBack: boolean } | null>(null);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    if (link && link.askBack === askBack) return;
    let cancelled = false;
    (async () => {
      setError(null);
      const res = await fetch("/api/shares", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ cardId, askBack }) });
      const data = await res.json();
      if (cancelled) return;
      if (!res.ok) return setError(data.error ?? "Could not make a link.");
      const qr = await QRCode.toDataURL(data.url, { margin: 1, width: 360, color: { dark: "#111110", light: "#ffffff" } });
      if (!cancelled) setLink({ url: data.url, qr, askBack });
    })();
    return () => {
      cancelled = true;
    };
  }, [open, askBack, cardId, link]);

  async function nativeShare() {
    if (!link) return;
    if (navigator.share) {
      try {
        await navigator.share({ title, text: title, url: link.url });
      } catch {}
    } else {
      await navigator.clipboard.writeText(link.url);
      setCopied(true);
    }
  }

  return (
    <AnimatePresence>
      {open && (
        <>
          <motion.button
            aria-label="Close share sheet"
            className="fixed inset-0 z-40 bg-black/60"
            onClick={onClose}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
          />
          <motion.div
            role="dialog"
            aria-label={title}
            className="fixed inset-x-0 bottom-0 z-50 mx-auto flex max-w-md flex-col items-center gap-4 rounded-t-[20px] border-t border-line bg-surface px-6 pt-3"
            style={{ paddingBottom: "max(env(safe-area-inset-bottom), 28px)" }}
            initial={{ y: "100%" }}
            animate={{ y: 0 }}
            exit={{ y: "100%" }}
            transition={{ duration: 0.3, ease: [0.2, 0.8, 0.2, 1] }}
          >
            <span className="h-1 w-9 rounded-full bg-line-strong" />
            <span className="text-lg font-semibold">{title}</span>
            <div className="flex h-[192px] w-[192px] items-center justify-center rounded-xl bg-white p-3">
              {link ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={link.qr} alt="QR code for this card" className="h-full w-full" />
              ) : (
                <span className="text-sm text-[#67645e]">{error ?? "Making link…"}</span>
              )}
            </div>
            <div className="flex w-full gap-2">
              <span className="flex h-[46px] min-w-0 flex-1 items-center overflow-hidden text-ellipsis whitespace-nowrap rounded-[10px] border border-line px-3.5 font-mono text-[13px] text-text2">
                {link ? link.url.replace(/^https?:\/\//, "") : "…"}
              </span>
              <button
                disabled={!link}
                onClick={async () => {
                  if (!link) return;
                  await navigator.clipboard.writeText(link.url);
                  setCopied(true);
                }}
                className="h-[46px] w-[88px] rounded-[10px] bg-text text-sm font-semibold text-bg disabled:opacity-50"
              >
                {copied ? "Copied" : "Copy"}
              </button>
            </div>
            <button onClick={nativeShare} disabled={!link} className="btn btn-ghost w-full">Send with…</button>
            <label className="flex w-full cursor-pointer items-center gap-3 border-t border-line py-3 text-sm">
              <input type="checkbox" checked={askBack} onChange={(e) => setAskBack(e.target.checked)} className="h-5 w-5 accent-[var(--accent)]" />
              <span className="flex flex-col gap-0.5">
                <span>Ask for their card back</span>
                <span className="text-xs text-muted">Optional. Off means they only receive.</span>
              </span>
            </label>
            <span className="text-center text-[13px] text-muted">Opens in any browser. They don&apos;t need the app.</span>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
}
