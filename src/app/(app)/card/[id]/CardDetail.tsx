"use client";

import { AnimatePresence, motion } from "motion/react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, ViewTransition } from "react";
import { CardFace } from "@/components/CardFace";
import { CropEditor } from "@/components/CropEditor";
import { IconBack, IconContact, IconMail, IconPhone, IconShare, IconTrash } from "@/components/icons";
import { ShareSheet } from "@/components/ShareSheet";
import { TiltCard } from "@/components/TiltCard";
import { WalletCard } from "@/components/WalletCard";
import { expiryText, isPersonal, KIND_LABEL, maskNumber, type Kind } from "@/lib/kinds";
import { cutOut, defaultQuad, loadImage, quadFromAI, snapQuad, type Quad } from "@/lib/warp";

type Detail = {
  id: string;
  kind: string;
  name: string;
  title: string;
  company: string;
  phone: string;
  email: string;
  website: string;
  address: string;
  industry: string;
  tier: string;
  num: number;
  docLabel: string;
  docNumber: string;
  expiresOn: string;
  imageUrl: string | null;
  backImageUrl: string | null;
  originalUrl: string | null;
  backOriginalUrl: string | null;
  metAt: string;
  metOn: string;
  note: string;
  isOwn: boolean;
  isPrimary: boolean;
};
type Ind = { slug: string; label: string; short: string; color: string };
type ShareLink = { code: string; expiresAt: string | null };

const TEXT_FIELDS = ["name", "title", "company", "phone", "email", "website", "address", "industry", "tier", "kind", "docLabel", "docNumber", "expiresOn", "metAt", "metOn", "note"] as const;

function timeLeft(iso: string | null) {
  if (!iso) return "No expiry";
  const ms = new Date(iso).getTime() - Date.now();
  const h = Math.round(ms / 3_600_000);
  if (h < 1) return "Expires in under an hour";
  if (h < 48) return `Expires in ${h} hour${h === 1 ? "" : "s"}`;
  return `Expires in ${Math.round(h / 24)} days`;
}

export function CardDetail({ card, industry, links }: { card: Detail; industry: Ind | null; links: ShareLink[] }) {
  const router = useRouter();
  const personal = isPersonal(card.kind);
  const [sharing, setSharing] = useState(false);
  const [editing, setEditing] = useState(false);
  const [reveal, setReveal] = useState(false);
  const [draft, setDraft] = useState(() => Object.fromEntries(TEXT_FIELDS.map((k) => [k, card[k]])) as Record<(typeof TEXT_FIELDS)[number], string>);
  const [error, setError] = useState<string | null>(null);
  const [crop, setCrop] = useState<{ src: string; aspect: number; quad: Quad; preview: string | null; blob: Blob | null } | null>(null);
  const [cropBusy, setCropBusy] = useState<"finding" | "saving" | null>(null);
  const backTo = card.isOwn ? "/wallet" : "/binder";

  async function save() {
    setError(null);
    const res = await fetch(`/api/cards/${card.id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(draft) });
    if (!res.ok) return setError((await res.json().catch(() => ({}))).error ?? "Could not save.");
    setEditing(false);
    router.refresh();
  }

  async function remove() {
    if (!confirm(card.isOwn ? `Delete this ${personal ? (card.docLabel || "card") : "card"}?` : `Remove ${card.name} from your binder?`)) return;
    await fetch(`/api/cards/${card.id}`, { method: "DELETE" });
    router.push(backTo);
    router.refresh();
  }

  async function makePrimary() {
    await fetch(`/api/cards/${card.id}/primary`, { method: "POST" });
    router.refresh();
  }

  async function cancelLink(code: string) {
    await fetch(`/api/shares/${code}`, { method: "DELETE" });
    router.refresh();
  }

  // Re-crop: the AI finds the edges on the original photo, then you can adjust them.
  async function startCrop() {
    if (!card.originalUrl) return;
    setCropBusy("finding");
    setError(null);
    try {
      const img = await loadImage(card.originalUrl);
      const aspect = img.naturalWidth / img.naturalHeight;
      const res = await fetch(`/api/cards/${card.id}/corners`, { method: "POST" });
      const data = res.ok ? await res.json() : { front: [] };
      const ai = quadFromAI(data.front);
      const quad = ai ? await snapQuad(card.originalUrl, ai) : defaultQuad(aspect);
      const cut = await cutOut(card.originalUrl, quad);
      setCrop({ src: card.originalUrl, aspect, quad, preview: cut.url, blob: cut.blob });
    } catch {
      setError("Could not open the original photo.");
    }
    setCropBusy(null);
  }

  async function updateCrop(quad: Quad) {
    if (!crop) return;
    setCrop({ ...crop, quad });
    const cut = await cutOut(crop.src, quad).catch(() => null);
    if (cut) setCrop((c) => (c ? { ...c, quad, preview: cut.url, blob: cut.blob } : c));
  }

  async function saveCrop() {
    if (!crop?.blob) return;
    setCropBusy("saving");
    const fd = new FormData();
    fd.append("front", crop.blob, "front.jpg");
    const res = await fetch(`/api/cards/${card.id}/images`, { method: "POST", body: fd });
    setCropBusy(null);
    if (!res.ok) return setError("Could not save the new crop.");
    setCrop(null);
    router.refresh();
  }

  const expiry = expiryText(card.expiresOn);
  const backImage = card.backImageUrl;
  const rows: [string, string, string?][] = personal
    ? [
        ["What it is", card.docLabel || KIND_LABEL[card.kind as Kind] || "Card"],
        ["Name", card.name],
        ["Issued by", card.company],
        [card.kind === "membership" ? "Member number" : "Number", card.docNumber ? (reveal ? card.docNumber : maskNumber(card.docNumber)) : ""],
        ["Expires", card.expiresOn ? `${card.expiresOn}${expiry?.urgent ? ` · ${expiry.text}` : ""}` : ""],
        ["Note", card.note],
      ]
    : [
        ["Phone", card.phone, card.phone ? `tel:${card.phone.replace(/[^\d+]/g, "")}` : undefined],
        ["Email", card.email, card.email ? `mailto:${card.email}` : undefined],
        ["Website", card.website, card.website ? (card.website.startsWith("http") ? card.website : `https://${card.website}`) : undefined],
        ["Address", card.address],
        ["Industry", industry?.label ?? "Other"],
        ...(!card.isOwn ? ([["Where you met", [card.metAt, card.metOn].filter(Boolean).join(" · ")]] as [string, string][]) : []),
        ["Note", card.note],
      ];

  const editFields: [keyof typeof draft, string, string][] = personal
    ? [["docLabel", "What it is", "text"], ["name", "Name on card", "text"], ["company", "Issued by", "text"], ["docNumber", "Number", "text"], ["expiresOn", "Expires", "date"], ["note", "Note", "text"]]
    : card.isOwn
      ? [["name", "Name", "text"], ["title", "Role", "text"], ["company", "Company", "text"], ["phone", "Phone", "tel"], ["email", "Email", "email"], ["website", "Website", "url"], ["address", "Address", "text"], ["note", "Note", "text"]]
      : [["name", "Name", "text"], ["title", "Role", "text"], ["company", "Company", "text"], ["phone", "Phone", "tel"], ["email", "Email", "email"], ["website", "Website", "url"], ["metAt", "Where you met", "text"], ["metOn", "Date", "date"], ["note", "Note", "text"]];

  return (
    <div className="flex flex-col gap-[18px] px-5 pt-5">
      <div className="flex items-center justify-between">
        <Link href={backTo} aria-label="Back" className="flex h-11 w-11 items-center justify-center rounded-full border border-line">
          <IconBack size={18} />
        </Link>
        <span className="font-mono text-xs text-muted">
          {personal ? (card.docLabel || KIND_LABEL[card.kind as Kind]).toUpperCase() : `#${String(card.num).padStart(3, "0")}${card.isPrimary ? " · MAIN CARD" : ""}`}
        </span>
        <button onClick={remove} aria-label="Delete card" className="flex h-11 w-11 items-center justify-center rounded-full border border-line text-muted">
          <IconTrash size={18} />
        </button>
      </div>

      <div className="relative flex min-h-[360px] items-center justify-center">
        {/* The card's own colour, lighting the table behind it. */}
        <motion.div
          aria-hidden="true"
          className="pointer-events-none absolute h-[380px] w-[380px] rounded-full blur-3xl"
          style={{ background: `radial-gradient(circle, ${personal ? "var(--accent)" : (industry?.color ?? "var(--accent)")}aa, transparent 62%)` }}
          initial={{ opacity: 0, scale: 0.6 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 0.9, ease: "easeOut" }}
        />
        <ViewTransition name={`card-${card.id}`} share="morph" default="none">
          <div>
            {personal ? (
              <TiltCard
                width={310}
                front={(l) => <WalletCard card={{ ...card, imageUrl: card.imageUrl }} reveal={reveal} shine={l.shine} shineX={l.x} />}
                back={backImage ? <WalletCard card={{ ...card, imageUrl: backImage }} reveal={reveal} /> : undefined}
              />
            ) : (
              <TiltCard
                width={236}
                hint={card.tier === "foil" ? "Tilt to see the foil" : undefined}
                front={(l) => <CardFace card={card} industry={industry} shine={l.shine} shineX={l.x} />}
                back={
                  backImage ? (
                    <div className="flex aspect-[5/7] w-full items-center justify-center rounded-[4.5%] bg-[#161614] p-3">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={backImage} alt="Back of the card" className="max-h-full w-full rounded-md object-contain shadow-xl" />
                    </div>
                  ) : undefined
                }
              />
            )}
          </div>
        </ViewTransition>
      </div>

      {personal && (
        <button onClick={() => setReveal((r) => !r)} className="btn btn-ghost">
          {reveal ? "Hide details" : "Show details"}
        </button>
      )}

      {!personal && !card.isOwn && (
        <a href={`/api/cards/${card.id}/vcard`} className="btn btn-primary">
          <IconContact size={20} />
          Save to contacts
        </a>
      )}

      {!personal && !card.isOwn ? (
        <div className="grid grid-cols-3 gap-2.5">
          {[
            { href: card.phone ? `tel:${card.phone.replace(/[^\d+]/g, "")}` : null, label: "Call", Icon: IconPhone },
            { href: card.email ? `mailto:${card.email}` : null, label: "Email", Icon: IconMail },
          ].map(({ href, label, Icon }) =>
            href ? (
              <a key={label} href={href} className="flex h-[60px] flex-col items-center justify-center gap-1 rounded-[var(--radius)] border border-line bg-surface/60 text-xs font-semibold backdrop-blur transition-transform active:scale-90">
                <Icon size={18} />
                {label}
              </a>
            ) : (
              <span key={label} className="flex h-[60px] flex-col items-center justify-center gap-1 rounded-[var(--radius)] border border-line text-xs font-semibold opacity-40">
                <Icon size={18} />
                {label}
              </span>
            ),
          )}
          <button onClick={() => setSharing(true)} className="flex h-[60px] flex-col items-center justify-center gap-1 rounded-[var(--radius)] border border-line bg-surface/60 text-xs font-semibold backdrop-blur transition-transform active:scale-90">
            <IconShare size={18} />
            Share
          </button>
        </div>
      ) : (
        <button onClick={() => setSharing(true)} className="btn btn-accent">
          <IconShare size={18} />
          {personal ? "Share with PIN" : "Share my card"}
        </button>
      )}

      {card.isOwn && !personal && !card.isPrimary && (
        <button onClick={makePrimary} className="btn btn-ghost">Make this my main card</button>
      )}

      {personal && links.length > 0 && (
        <div className="flex flex-col gap-2 rounded-xl border border-line p-4">
          <span className="label">Active links</span>
          {links.map((l) => (
            <div key={l.code} className="flex items-center justify-between gap-3 text-sm">
              <span className="font-mono text-[13px] text-text2">…/c/{l.code.slice(0, 4)}… · {timeLeft(l.expiresAt)}</span>
              <button onClick={() => cancelLink(l.code)} className="shrink-0 text-accent underline underline-offset-4">Cancel</button>
            </div>
          ))}
        </div>
      )}

      <dl className="flex flex-col border-t border-divider">
        {rows
          .filter(([, v]) => v)
          .map(([k, v, href]) => (
            <div key={k} className="flex flex-col gap-1 border-b border-divider py-[13px]">
              <dt className="label">{k}</dt>
              <dd className="text-[15px] leading-snug">{href ? <a href={href} className="underline-offset-4 hover:underline">{v}</a> : v}</dd>
            </div>
          ))}
      </dl>

      {card.originalUrl && !crop && (
        <button onClick={startCrop} disabled={cropBusy !== null} className="btn btn-ghost">
          {cropBusy === "finding" ? "Finding the edges…" : "Fix the crop"}
        </button>
      )}
      <AnimatePresence>
        {crop && (
          <motion.div className="flex flex-col gap-3" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>
            <CropEditor src={crop.src} aspect={crop.aspect} quad={crop.quad} onChange={updateCrop} />
            <p className="text-center text-xs text-muted">Drag the dots onto the card&apos;s corners.</p>
            {crop.preview && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={crop.preview} alt="New crop preview" className="mx-auto w-3/4 rounded-md shadow-xl" />
            )}
            <div className="grid grid-cols-2 gap-2.5">
              <button onClick={() => setCrop(null)} className="btn btn-ghost">Cancel</button>
              <button onClick={saveCrop} disabled={cropBusy === "saving"} className="btn btn-primary">{cropBusy === "saving" ? "Saving…" : "Use this crop"}</button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {error && <p role="alert" className="text-sm text-accent">{error}</p>}

      {editing ? (
        <div className="flex flex-col gap-3">
          {editFields.map(([k, label, type]) => (
            <label key={k} className="flex flex-col gap-1.5">
              <span className="label">{label}</span>
              {k === "note" ? (
                <textarea className="field" value={draft[k]} onChange={(e) => setDraft({ ...draft, [k]: e.target.value })} />
              ) : (
                <input className="field" type={type} value={draft[k]} onChange={(e) => setDraft({ ...draft, [k]: e.target.value })} />
              )}
            </label>
          ))}
          <div className="grid grid-cols-2 gap-2.5">
            <button onClick={() => setEditing(false)} className="btn btn-ghost">Cancel</button>
            <button onClick={save} className="btn btn-primary">Save</button>
          </div>
        </div>
      ) : (
        <button onClick={() => setEditing(true)} className="self-start py-2 text-sm text-muted underline underline-offset-4">
          Edit details
        </button>
      )}

      <ShareSheet
        cardId={card.id}
        open={sharing}
        onClose={() => setSharing(false)}
        title={personal ? `Share ${card.docLabel || "this card"}` : card.isOwn ? "Share your card" : "Share this card"}
        defaultAskBack={card.isOwn && !personal}
        personal={personal}
        onCreated={() => router.refresh()}
      />
    </div>
  );
}
