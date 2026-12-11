"use client";

import { AnimatePresence, motion } from "motion/react";
import QRCode from "qrcode";
import { useEffect, useState } from "react";
import { PinInput } from "./PinInput";

type Link = { url: string; qr: string; askBack: boolean; expiresAt: string | null; code: string };
const EXPIRY = [
  { id: "1h", label: "1 hour" },
  { id: "24h", label: "24 hours" },
  { id: "7d", label: "7 days" },
] as const;

async function makeQr(url: string) {
  return QRCode.toDataURL(url, { margin: 1, width: 360, color: { dark: "#111110", light: "#ffffff" } });
}

// Creates a link for a card and shows it as a QR code. Opens in any browser; no app needed.
// Personal cards (IDs, memberships) first ask for the PIN, and their links expire.
export function ShareSheet({
  cardId,
  open,
  onClose,
  title,
  defaultAskBack = false,
  personal = false,
  onCreated,
}: {
  cardId: string;
  open: boolean;
  onClose: () => void;
  title: string;
  defaultAskBack?: boolean;
  personal?: boolean;
  onCreated?: () => void;
}) {
  const [askBack, setAskBack] = useState(defaultAskBack);
  const [link, setLink] = useState<Link | null>(null);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Personal cards: choose how long the link lasts, then enter (or create) the PIN.
  const [expiresIn, setExpiresIn] = useState<(typeof EXPIRY)[number]["id"]>("24h");
  const [pinMode, setPinMode] = useState<"enter" | "create" | "confirm">("enter");
  const [firstPin, setFirstPin] = useState("");
  const [busy, setBusy] = useState(false);

  // Business cards: make the link as soon as the sheet opens.
  useEffect(() => {
    if (!open || personal) return;
    if (link && link.askBack === askBack) return;
    let cancelled = false;
    (async () => {
      setError(null);
      const res = await fetch("/api/shares", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ cardId, askBack }) });
      const data = await res.json();
      if (cancelled) return;
      if (!res.ok) return setError(data.error ?? "Could not make a link.");
      const qr = await makeQr(data.url);
      if (!cancelled) setLink({ url: data.url, qr, askBack, expiresAt: null, code: data.code });
    })();
    return () => {
      cancelled = true;
    };
  }, [open, askBack, cardId, link, personal]);

  async function shareWithPin(pin: string) {
    setBusy(true);
    setError(null);
    const res = await fetch("/api/shares", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ cardId, pin, expiresIn }) });
    const data = await res.json();
    setBusy(false);
    if (!res.ok) {
      if (data.noPin) setPinMode("create");
      return setError(data.error ?? "Could not make a link.");
    }
    setLink({ url: data.url, qr: await makeQr(data.url), askBack: false, expiresAt: data.expiresAt, code: data.code });
    onCreated?.();
  }

  async function onPin(pin: string) {
    if (pinMode === "enter") return shareWithPin(pin);
    if (pinMode === "create") {
      setFirstPin(pin);
      setPinMode("confirm");
      setError(null);
      return;
    }
    if (pin !== firstPin) {
      setPinMode("create");
      setFirstPin("");
      return setError("Those didn't match. Try again.");
    }
    setBusy(true);
    const res = await fetch("/api/pin", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ pin }) });
    const data = await res.json();
    setBusy(false);
    if (!res.ok) return setError(data.error ?? "Could not save your PIN.");
    setPinMode("enter");
    await shareWithPin(pin);
  }

  function close() {
    onClose();
    if (personal) {
      // A personal link is shown once; next time starts again at the PIN.
      setTimeout(() => {
        setLink(null);
        setError(null);
        setPinMode("enter");
      }, 300);
    }
  }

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

  const needPin = personal && !link;
  const pinTitle = pinMode === "create" ? "Create a sharing PIN" : pinMode === "confirm" ? "Type it again" : "Enter your PIN";

  return (
    <AnimatePresence>
      {open && (
        <>
          <motion.button aria-label="Close share sheet" className="fixed inset-0 z-40 bg-black/60" onClick={close} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} />
          <motion.div
            role="dialog"
            aria-label={title}
            className="fixed inset-x-0 bottom-0 z-50 mx-auto flex max-w-md flex-col items-center gap-4 rounded-t-[20px] border-t border-line bg-surface px-6 pt-3"
            style={{ paddingBottom: "max(env(safe-area-inset-bottom), 28px)" }}
            initial={{ y: "100%" }}
            animate={{ y: 0 }}
            exit={{ y: "100%" }}
            transition={{ type: "spring", stiffness: 260, damping: 30 }}
          >
            <span className="h-1 w-9 rounded-full bg-line-strong" />
            <span className="text-lg font-semibold">{needPin ? pinTitle : title}</span>

            {needPin ? (
              <div className="flex w-full flex-col items-center gap-4 pb-2">
                <span className="text-center text-sm text-muted">
                  {pinMode === "enter"
                    ? "This is a personal card. Your PIN keeps it from being shared by accident."
                    : pinMode === "create"
                      ? "4 to 6 digits. You'll use it whenever you share an ID or membership card."
                      : "Confirm your new PIN."}
                </span>
                {pinMode === "enter" && (
                  <div className="flex w-full flex-col gap-1.5">
                    <span className="label text-center">Link works for</span>
                    <div className="grid grid-cols-3 gap-1.5">
                      {EXPIRY.map((e) => (
                        <button
                          key={e.id}
                          type="button"
                          aria-pressed={expiresIn === e.id}
                          onClick={() => setExpiresIn(e.id)}
                          className={`h-10 rounded-lg border text-[13px] font-medium ${expiresIn === e.id ? "border-text bg-text text-bg" : "border-line"}`}
                        >
                          {e.label}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
                <PinInput key={pinMode} onComplete={onPin} disabled={busy} error={error} />
              </div>
            ) : (
              <>
                <motion.div
                  className="flex h-[192px] w-[192px] items-center justify-center rounded-xl bg-white p-3"
                  initial={{ scale: 0.9, opacity: 0 }}
                  animate={{ scale: 1, opacity: 1 }}
                  transition={{ type: "spring", stiffness: 260, damping: 20 }}
                >
                  {link ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={link.qr} alt="QR code for this card" className="h-full w-full" />
                  ) : (
                    <span className="text-sm text-[#67645e]">{error ?? "Making link…"}</span>
                  )}
                </motion.div>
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
                {personal ? (
                  <span className="text-center text-[13px] text-muted">
                    Works for {EXPIRY.find((e) => e.id === expiresIn)?.label}. They can view it, not save it. You can cancel it from the card.
                  </span>
                ) : (
                  <>
                    <label className="flex w-full cursor-pointer items-center gap-3 border-t border-line py-3 text-sm">
                      <input type="checkbox" checked={askBack} onChange={(e) => setAskBack(e.target.checked)} className="h-5 w-5 accent-[var(--accent)]" />
                      <span className="flex flex-col gap-0.5">
                        <span>Ask for their card back</span>
                        <span className="text-xs text-muted">Optional. Off means they only receive.</span>
                      </span>
                    </label>
                    <span className="text-center text-[13px] text-muted">Opens in any browser. They don&apos;t need the app.</span>
                  </>
                )}
              </>
            )}
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
}
