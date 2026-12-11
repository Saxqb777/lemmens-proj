"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { IconBack, IconContact, IconMail, IconPhone, IconShare, IconTrash } from "@/components/icons";
import { ShareSheet } from "@/components/ShareSheet";
import { TiltCard } from "@/components/TiltCard";

type Detail = {
  id: string;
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
  imageUrl: string | null;
  backImageUrl: string | null;
  metAt: string;
  metOn: string;
  note: string;
  isOwn: boolean;
};
type Ind = { slug: string; label: string; short: string; color: string };

export function CardDetail({ card, industry }: { card: Detail; industry: Ind | null }) {
  const router = useRouter();
  const [view, setView] = useState<"card" | "photo">("card");
  const [sharing, setSharing] = useState(false);
  const [editing, setEditing] = useState(false);
  const [meta, setMeta] = useState({ metAt: card.metAt, metOn: card.metOn, note: card.note });

  const rows: [string, string, string?][] = [
    ["Phone", card.phone, card.phone ? `tel:${card.phone.replace(/[^\d+]/g, "")}` : undefined],
    ["Email", card.email, card.email ? `mailto:${card.email}` : undefined],
    ["Website", card.website, card.website ? (card.website.startsWith("http") ? card.website : `https://${card.website}`) : undefined],
    ["Address", card.address],
    ["Industry", industry?.label ?? "Other"],
    ["Where you met", [meta.metAt, meta.metOn].filter(Boolean).join(" · ")],
    ["Note", meta.note],
  ];

  async function saveMeta() {
    await fetch(`/api/cards/${card.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...card, ...meta }),
    });
    setEditing(false);
    router.refresh();
  }

  async function remove() {
    if (!confirm(`Remove ${card.name} from your binder?`)) return;
    await fetch(`/api/cards/${card.id}`, { method: "DELETE" });
    router.push("/binder");
    router.refresh();
  }

  return (
    <div className="flex flex-col gap-[18px] px-5 pt-5">
      <div className="flex items-center justify-between">
        <Link href="/binder" aria-label="Back to binder" className="flex h-11 w-11 items-center justify-center rounded-full border border-line">
          <IconBack size={18} />
        </Link>
        {card.imageUrl ? (
          <div className="flex rounded-[10px] border border-line p-[3px]">
            {(["card", "photo"] as const).map((v) => (
              <button
                key={v}
                onClick={() => setView(v)}
                aria-pressed={view === v}
                className={`h-[34px] rounded-lg px-3.5 text-[13px] font-semibold ${view === v ? "bg-text text-bg" : "text-muted"}`}
              >
                {v === "card" ? "Card" : "Original scan"}
              </button>
            ))}
          </div>
        ) : (
          <span className="font-mono text-xs text-muted">#{String(card.num).padStart(3, "0")}</span>
        )}
        <button onClick={remove} aria-label="Remove card" className="flex h-11 w-11 items-center justify-center rounded-full border border-line text-muted">
          <IconTrash size={18} />
        </button>
      </div>

      <div className="flex min-h-[360px] items-center justify-center">
        {view === "card" ? (
          <TiltCard card={card} industry={industry} width={236} />
        ) : (
          <div className="flex flex-col items-center gap-3">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={card.imageUrl!} alt={`Business card of ${card.name}`} className="max-h-[260px] w-full rounded-md object-contain shadow-xl" />
            {card.backImageUrl && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={card.backImageUrl} alt="Back of the card" className="max-h-[160px] rounded-md object-contain" />
            )}
          </div>
        )}
      </div>

      <a href={`/api/cards/${card.id}/vcard`} className="btn btn-primary">
        <IconContact size={20} />
        Save to contacts
      </a>
      <div className="grid grid-cols-3 gap-2.5">
        {card.phone ? (
          <a href={`tel:${card.phone.replace(/[^\d+]/g, "")}`} className="flex h-[60px] flex-col items-center justify-center gap-1 rounded-xl border border-line text-xs font-semibold">
            <IconPhone size={18} />Call
          </a>
        ) : (
          <span className="flex h-[60px] flex-col items-center justify-center gap-1 rounded-xl border border-line text-xs font-semibold opacity-40"><IconPhone size={18} />Call</span>
        )}
        {card.email ? (
          <a href={`mailto:${card.email}`} className="flex h-[60px] flex-col items-center justify-center gap-1 rounded-xl border border-line text-xs font-semibold">
            <IconMail size={18} />Email
          </a>
        ) : (
          <span className="flex h-[60px] flex-col items-center justify-center gap-1 rounded-xl border border-line text-xs font-semibold opacity-40"><IconMail size={18} />Email</span>
        )}
        <button onClick={() => setSharing(true)} className="flex h-[60px] flex-col items-center justify-center gap-1 rounded-xl border border-line text-xs font-semibold">
          <IconShare size={18} />Share
        </button>
      </div>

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

      {editing ? (
        <div className="flex flex-col gap-3">
          <label className="flex flex-col gap-1.5"><span className="label">Where you met</span><input className="field" value={meta.metAt} onChange={(e) => setMeta({ ...meta, metAt: e.target.value })} /></label>
          <label className="flex flex-col gap-1.5"><span className="label">Date</span><input className="field" type="date" value={meta.metOn} onChange={(e) => setMeta({ ...meta, metOn: e.target.value })} /></label>
          <label className="flex flex-col gap-1.5"><span className="label">Note</span><textarea className="field" value={meta.note} onChange={(e) => setMeta({ ...meta, note: e.target.value })} /></label>
          <button onClick={saveMeta} className="btn btn-primary">Save</button>
        </div>
      ) : (
        <button onClick={() => setEditing(true)} className="self-start py-2 text-sm text-muted underline underline-offset-4">Edit where you met and notes</button>
      )}

      <ShareSheet cardId={card.id} open={sharing} onClose={() => setSharing(false)} title="Share this card" />
    </div>
  );
}
