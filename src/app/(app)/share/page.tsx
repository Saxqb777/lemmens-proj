import Link from "next/link";
import { Suspense } from "react";
import { CardFace } from "@/components/CardFace";
import { getOwnCard, listIndustries } from "@/lib/data";
import { userIdOrRedirect } from "@/lib/session";
import { ShareMine } from "./ShareMine";

const WAYS = [
  { k: "Send", d: "Share your card, or any card in your binder, by QR or link. They view it and save the contact. Nothing comes back." },
  { k: "Receive", d: "When someone sends you a card, it flies into your binder and is filed under its industry." },
  { k: "Swap", d: "Turn on “Ask for their card back”. They can send theirs with one tap, or a short form if they have no card." },
];

async function Share() {
  const userId = await userIdOrRedirect();
  const [own, industries] = await Promise.all([getOwnCard(userId), listIndustries()]);
  const ind = own ? industries.find((i) => i.slug === own.industry) : null;
  return (
    <div className="flex flex-col gap-6 px-5 pt-6">
      <h1 className="text-2xl font-semibold tracking-tight">Share</h1>
      {own ? (
        <div className="flex flex-col items-center gap-4">
          <div className="w-52">
            <CardFace card={own} industry={ind} shine={own.tier === "foil" ? 0.25 : 0} />
          </div>
          <ShareMine cardId={own.id} />
          <Link href="/me" className="text-sm text-muted underline underline-offset-4">Edit your card</Link>
        </div>
      ) : (
        <div className="flex flex-col gap-3 rounded-xl border border-line p-5">
          <span className="text-base font-semibold">Make your card first</span>
          <span className="text-sm text-muted">No paper card needed. It takes a minute, and then you can share it by QR or link.</span>
          <Link href="/me" className="btn btn-primary mt-1">Make your card</Link>
        </div>
      )}
      <dl className="flex flex-col border-t border-divider">
        {WAYS.map((w) => (
          <div key={w.k} className="flex flex-col gap-1 border-b border-divider py-3.5">
            <dt className="label">{w.k}</dt>
            <dd className="text-[15px] leading-snug">{w.d}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

export default function SharePage() {
  return (
    <Suspense fallback={<div className="p-5 text-muted">Loading…</div>}>
      <Share />
    </Suspense>
  );
}
