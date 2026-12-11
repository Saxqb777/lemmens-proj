"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { CardFace } from "@/components/CardFace";
import { IconBack, IconChevron } from "@/components/icons";
import { TIER_LABEL, tierForRole } from "@/lib/tiers";

type Ind = { slug: string; label: string; short: string; color: string };
type Form = { name: string; title: string; company: string; phone: string; email: string; website: string; industry: string; num: number };

export function MyCardForm({ initial, exists, industries }: { initial: Form; exists: boolean; industries: Ind[] }) {
  const router = useRouter();
  const [f, setF] = useState<Form>({ ...initial, industry: initial.industry || industries[0]?.slug || "" });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const tier = tierForRole(f.title);
  const ind = industries.find((i) => i.slug === f.industry) ?? null;
  const set = (k: keyof Form) => (e: React.ChangeEvent<HTMLInputElement>) => setF({ ...f, [k]: e.target.value });

  async function save() {
    setBusy(true);
    setError(null);
    const res = await fetch("/api/me", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...f, tier }) });
    const data = await res.json();
    setBusy(false);
    if (!res.ok) return setError(data.error ?? "Could not save.");
    setDone(true);
    router.refresh();
  }

  return (
    <div className="flex flex-col gap-4 px-5 pt-5">
      <div className="flex items-center gap-3">
        <Link href="/binder" aria-label="Back to binder" className="flex h-11 w-11 items-center justify-center rounded-full border border-line">
          <IconBack size={18} />
        </Link>
        <div className="flex flex-col gap-0.5">
          <h1 className="text-xl font-semibold">{exists ? "Your card" : "Make your card"}</h1>
          <span className="text-[13px] text-muted">No paper card needed. It updates as you type.</span>
        </div>
      </div>
      <div className="mx-auto w-[190px]">
        <CardFace card={{ ...f, tier }} industry={ind} shine={tier === "foil" ? 0.3 : 0} />
      </div>
      <span className="label self-center">{TIER_LABEL[tier]} · set by your role</span>

      {(
        [
          ["name", "Name", "text", "name"],
          ["title", "Role", "text", "organization-title"],
          ["company", "Company", "text", "organization"],
          ["phone", "Phone", "tel", "tel"],
          ["email", "Email", "email", "email"],
          ["website", "Website", "url", "url"],
        ] as const
      ).map(([k, label, type, ac]) => (
        <label key={k} className="flex flex-col gap-1.5">
          <span className="label">{label}</span>
          <input className="field" type={type} autoComplete={ac} value={f[k]} onChange={set(k)} />
        </label>
      ))}

      <div className="flex flex-col gap-2">
        <span className="label">Industry</span>
        <div className="flex flex-wrap gap-1.5">
          {industries.map((i) => (
            <button
              key={i.slug}
              type="button"
              aria-pressed={f.industry === i.slug}
              onClick={() => setF({ ...f, industry: i.slug })}
              className={`flex h-9 items-center gap-[7px] rounded-lg border px-3 text-[13px] font-medium ${f.industry === i.slug ? "border-text bg-text text-bg" : "border-line"}`}
            >
              <span className="h-[7px] w-[7px]" style={{ background: i.color }} />
              {i.short}
            </button>
          ))}
        </div>
      </div>

      {error && <p role="alert" className="text-sm text-accent">{error}</p>}
      <button onClick={save} disabled={busy} className="btn btn-primary mt-1">
        {busy ? "Saving…" : done ? "Saved" : exists ? "Save changes" : "Create my card"}
      </button>
      {done && (
        <Link href="/share" className="btn btn-accent">Share it now</Link>
      )}

      <Link href="/settings" className="mt-2 flex items-center justify-between border-t border-divider py-3.5 text-[15px]">
        <span>Appearance and account</span>
        <IconChevron size={16} className="text-muted" />
      </Link>
    </div>
  );
}
