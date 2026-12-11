"use client";

import { motion } from "motion/react";
import Link from "next/link";
import { useState } from "react";
import { CardFace, type FaceCard, type FaceIndustry } from "@/components/CardFace";
import { IconContact, IconMail, IconPhone } from "@/components/icons";
import { signInFromShare } from "./actions";

type Card = FaceCard & { phone: string; email: string; website: string };

export function SharedCard({
  code,
  senderName,
  askBack,
  signedIn,
  isSender,
  hasOwnCard,
  card,
  industry,
}: {
  code: string;
  senderName: string;
  askBack: boolean;
  signedIn: boolean;
  isSender: boolean;
  hasOwnCard: boolean;
  card: Card;
  industry: FaceIndustry | null;
}) {
  const [collected, setCollected] = useState<"idle" | "busy" | "done">("idle");
  const [sent, setSent] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState({ name: "", phone: "", email: "", company: "", title: "" });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function collect() {
    setCollected("busy");
    const res = await fetch(`/api/s/${code}/collect`, { method: "POST" });
    setCollected(res.ok ? "done" : "idle");
    if (!res.ok) setError("Could not add it. Try again.");
  }

  async function reply(body: object) {
    setBusy(true);
    setError(null);
    const res = await fetch(`/api/s/${code}/reply`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    const data = await res.json().catch(() => ({}));
    setBusy(false);
    if (!res.ok) return setError(data.error ?? "Could not send.");
    setSent(true);
    setShowForm(false);
  }

  const first = card.name.split(" ")[0] || "them";

  return (
    <div className="flex flex-col gap-5 px-5 pb-10 pt-8">
      <span className="label text-center">{isSender ? "Your shared link" : `${senderName} sent you a card`}</span>

      <motion.div
        className="mx-auto w-[230px]"
        initial={{ x: 260, y: -140, rotate: 14, opacity: 0 }}
        animate={{ x: 0, y: 0, rotate: 0, opacity: 1 }}
        transition={{ type: "spring", stiffness: 90, damping: 14, delay: 0.15 }}
      >
        <CardFace card={card} industry={industry} shine={card.tier === "foil" ? 0.3 : 0} />
      </motion.div>

      <div className="flex flex-col items-center gap-1 text-center">
        <h1 className="text-2xl font-semibold tracking-tight">{card.name}</h1>
        <p className="text-sm text-muted">{[card.title, card.company].filter(Boolean).join(" · ")}</p>
      </div>

      <a href={`/api/s/${code}/vcard`} className="btn btn-accent">
        <IconContact size={18} /> Save to contacts
      </a>
      <div className="grid grid-cols-2 gap-2">
        {card.phone ? (
          <a href={`tel:${card.phone}`} className="btn btn-ghost"><IconPhone size={16} /> Call</a>
        ) : <span />}
        {card.email ? (
          <a href={`mailto:${card.email}`} className="btn btn-ghost"><IconMail size={16} /> Email</a>
        ) : <span />}
      </div>

      {!isSender && (
        <div className="flex flex-col gap-2 border-t border-divider pt-5">
          {signedIn ? (
            <button onClick={collect} disabled={collected !== "idle"} className="btn btn-primary">
              {collected === "done" ? "Added to your binder" : collected === "busy" ? "Adding…" : "Add to my CardDex"}
            </button>
          ) : (
            <form action={signInFromShare.bind(null, code)}>
              <button className="btn btn-primary w-full">Add to my CardDex</button>
            </form>
          )}
          {collected === "done" && <Link href="/binder" className="text-center text-sm text-muted underline underline-offset-4">Open my binder</Link>}
        </div>
      )}

      {!isSender && askBack && (
        <div className="flex flex-col gap-3 rounded-xl border border-line p-4">
          {sent ? (
            <span className="text-[15px]">Sent. {first} now has your card.</span>
          ) : (
            <>
              <div className="flex flex-col gap-1">
                <span className="text-[15px] font-semibold">Send your card back?</span>
                <span className="text-[13px] text-muted">Optional. {first} asked for yours.</span>
              </div>
              {signedIn && hasOwnCard ? (
                <button onClick={() => reply({ useOwn: true })} disabled={busy} className="btn btn-primary">{busy ? "Sending…" : "Send my card"}</button>
              ) : showForm ? (
                <div className="flex flex-col gap-2.5">
                  {(
                    [
                      ["name", "Name", "text", "name"],
                      ["phone", "Phone", "tel", "tel"],
                      ["email", "Email", "email", "email"],
                      ["company", "Company (optional)", "text", "organization"],
                      ["title", "Role (optional)", "text", "organization-title"],
                    ] as const
                  ).map(([k, label, type, ac]) => (
                    <label key={k} className="flex flex-col gap-1">
                      <span className="label">{label}</span>
                      <input className="field" type={type} autoComplete={ac} value={form[k]} onChange={(e) => setForm({ ...form, [k]: e.target.value })} />
                    </label>
                  ))}
                  <button onClick={() => reply(form)} disabled={busy} className="btn btn-primary mt-1">{busy ? "Sending…" : "Send"}</button>
                </div>
              ) : (
                <button onClick={() => setShowForm(true)} className="btn btn-ghost">No card? Add your details</button>
              )}
            </>
          )}
        </div>
      )}

      {error && <p role="alert" className="text-center text-sm text-accent">{error}</p>}

      <p className="pt-2 text-center text-[13px] text-muted">
        Shared with <Link href="/" className="underline underline-offset-4">CardDex</Link>. Collect the cards you get, free.
      </p>
    </div>
  );
}
