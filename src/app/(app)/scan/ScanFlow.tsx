"use client";

import { motion } from "motion/react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { CardFace } from "@/components/CardFace";
import { IconClose, IconPhoto } from "@/components/icons";
import { shrinkImage } from "@/lib/image";
import { TIER_LABEL, TIERS, type Tier } from "@/lib/tiers";

type Ind = { slug: string; label: string; short: string; color: string };
type Fields = {
  name: string;
  title: string;
  company: string;
  phone: string;
  email: string;
  website: string;
  address: string;
  industry: string;
  tier: Tier;
  metAt: string;
  metOn: string;
  note: string;
};
type Saved = { id: string; num: number; industry: string };
type Step = "capture" | "reading" | "review" | "saving" | "reveal";

const today = () => new Date().toISOString().slice(0, 10);

export function ScanFlow({ industries }: { industries: Ind[] }) {
  const [step, setStep] = useState<Step>("capture");
  const [photos, setPhotos] = useState<Blob[]>([]);
  const [previews, setPreviews] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [fields, setFields] = useState<Fields | null>(null);
  const [urls, setUrls] = useState<{ imageUrl: string | null; backImageUrl: string | null }>({ imageUrl: null, backImageUrl: null });
  const [allInd, setAllInd] = useState<Ind[]>(industries);
  const [saved, setSaved] = useState<Saved | null>(null);
  const [camOn, setCamOn] = useState(false);

  const video = useRef<HTMLVideoElement>(null);
  const stream = useRef<MediaStream | null>(null);
  const fileCam = useRef<HTMLInputElement>(null);
  const fileLib = useRef<HTMLInputElement>(null);

  // Live camera when the browser allows it; otherwise the phone's own camera via a file input.
  useEffect(() => {
    if (step !== "capture") return;
    let cancelled = false;
    (async () => {
      try {
        const s = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: "environment" }, width: { ideal: 1920 } }, audio: false });
        if (cancelled) return s.getTracks().forEach((t) => t.stop());
        stream.current = s;
        if (video.current) {
          video.current.srcObject = s;
          await video.current.play().catch(() => {});
        }
        setCamOn(true);
      } catch {
        setCamOn(false);
      }
    })();
    return () => {
      cancelled = true;
      stream.current?.getTracks().forEach((t) => t.stop());
      stream.current = null;
      setCamOn(false);
    };
  }, [step]);

  async function addPhoto(blob: Blob) {
    const small = await shrinkImage(blob);
    setPhotos((p) => [...p, small].slice(0, 2));
    setPreviews((p) => [...p, URL.createObjectURL(small)].slice(0, 2));
    if ("vibrate" in navigator) navigator.vibrate?.(20);
  }

  async function shoot() {
    const v = video.current;
    if (camOn && v && v.videoWidth) {
      const c = document.createElement("canvas");
      c.width = v.videoWidth;
      c.height = v.videoHeight;
      c.getContext("2d")!.drawImage(v, 0, 0);
      await addPhoto(await shrinkImage(c));
    } else {
      fileCam.current?.click();
    }
  }

  async function read() {
    if (!photos.length) return;
    setError(null);
    setStep("reading");
    const fd = new FormData();
    fd.append("front", photos[0], "front.jpg");
    if (photos[1]) fd.append("back", photos[1], "back.jpg");
    try {
      const res = await fetch("/api/scan", { method: "POST", body: fd });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Could not read the card.");
      const f = data.fields;
      if (!f.is_business_card) setError("That doesn't look like a business card, but you can still fill it in.");
      const label: string = f.industry || "Other";
      const known = allInd.find((i) => i.label.toLowerCase() === label.toLowerCase());
      if (!known) setAllInd((a) => [...a, { slug: `new:${label}`, label, short: label.split(" ")[0], color: "#8A94A3" }]);
      setFields({
        name: f.name,
        title: f.title,
        company: f.company,
        phone: f.phone,
        email: f.email,
        website: f.website,
        address: f.address,
        industry: known?.slug ?? `new:${label}`,
        tier: f.tier,
        metAt: "",
        metOn: today(),
        note: "",
      });
      setUrls({ imageUrl: data.imageUrl, backImageUrl: data.backImageUrl });
      setStep("review");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not read the card.");
      setStep("capture");
    }
  }

  async function save() {
    if (!fields?.name.trim()) {
      setError("Add a name first.");
      return;
    }
    setError(null);
    setStep("saving");
    const industry = fields.industry.startsWith("new:") ? fields.industry.slice(4) : fields.industry;
    const res = await fetch("/api/cards", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...fields, industry, ...urls }),
    });
    const data = await res.json();
    if (!res.ok) {
      setError(data.error ?? "Could not save.");
      setStep("review");
      return;
    }
    if (data.industry && !allInd.some((i) => i.slug === data.industry.slug)) setAllInd((a) => [...a, data.industry]);
    setSaved({ id: data.card.id, num: data.card.num, industry: data.card.industry });
    if ("vibrate" in navigator) navigator.vibrate?.([15, 40, 25]);
    setStep("reveal");
  }

  function reset() {
    previews.forEach((p) => URL.revokeObjectURL(p));
    setPhotos([]);
    setPreviews([]);
    setFields(null);
    setSaved(null);
    setError(null);
    setStep("capture");
  }

  const set = (k: keyof Fields) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) =>
    setFields((f) => (f ? { ...f, [k]: e.target.value } : f));

  // ----- Capture (always dark: it is a camera) -----
  if (step === "capture" || step === "reading") {
    return (
      <div className="fixed inset-0 z-40 flex flex-col bg-[#0f0f0e] text-[#edebe6]" data-theme="dark">
        <div className="relative flex-1 overflow-hidden bg-[#2a2620]">
          <video ref={video} playsInline muted className={`absolute inset-0 h-full w-full object-cover ${camOn ? "" : "hidden"}`} />
          {!camOn && previews.length === 0 && (
            <div className="absolute inset-0 flex items-center justify-center p-10 text-center text-sm text-[#c9c6be]">
              Tap the shutter to open your camera, or pick a photo.
            </div>
          )}
          {previews.length > 0 && (
            <div className="absolute inset-x-0 bottom-4 flex justify-center gap-3">
              {previews.map((p, i) => (
                // eslint-disable-next-line @next/next/no-img-element
                <img key={p} src={p} alt={i === 0 ? "Front of card" : "Back of card"} className="h-20 rounded-md border-2 border-[#edebe6] object-cover shadow-lg" />
              ))}
            </div>
          )}
          <div className="pointer-events-none absolute left-[8%] right-[8%] top-1/2 aspect-[1.75/1] -translate-y-1/2 rounded-md border-2 border-[#ff6a3d]" />
          <div className="absolute inset-x-0 top-0 flex items-center justify-between p-4" style={{ paddingTop: "max(env(safe-area-inset-top), 16px)" }}>
            <Link href="/binder" aria-label="Close scanner" className="flex h-11 w-11 items-center justify-center rounded-full bg-black/60">
              <IconClose size={18} />
            </Link>
            <span className="rounded-lg bg-black/60 px-3 py-2 font-mono text-xs tracking-wider">
              {photos.length === 0 ? "FRONT" : photos.length === 1 ? "BACK (OPTIONAL)" : "READY"}
            </span>
            <span className="w-11" />
          </div>
          {step === "reading" && (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-black/70">
              <motion.span
                className="h-10 w-10 rounded-full border-2 border-[#edebe6] border-t-transparent"
                animate={{ rotate: 360 }}
                transition={{ repeat: Infinity, duration: 0.9, ease: "linear" }}
              />
              <span className="text-sm">Reading the card…</span>
            </div>
          )}
        </div>
        <div className="flex flex-col gap-4 px-5 pt-4" style={{ paddingBottom: "max(env(safe-area-inset-bottom), 24px)" }}>
          {error && <p role="alert" className="text-center text-sm text-[#ffb59c]">{error}</p>}
          <div className="flex items-center justify-between">
            <button onClick={() => fileLib.current?.click()} aria-label="Pick a photo" className="flex h-12 w-12 items-center justify-center rounded-xl border border-[#2e2d2a]">
              <IconPhoto size={22} />
            </button>
            <button
              onClick={shoot}
              disabled={photos.length >= 2 || step === "reading"}
              aria-label={photos.length === 0 ? "Take photo of the front" : "Take photo of the back"}
              className="h-[76px] w-[76px] rounded-full border-[3px] border-[#edebe6] p-[5px] disabled:opacity-40"
            >
              <span className="block h-full w-full rounded-full bg-[#edebe6]" />
            </button>
            <button
              onClick={read}
              disabled={!photos.length || step === "reading"}
              className="h-12 rounded-xl bg-[#edebe6] px-4 text-sm font-semibold text-[#0f0f0e] disabled:opacity-30"
            >
              Read
            </button>
          </div>
          <span className="text-center text-xs text-[#9c9a93]">
            {photos.length === 0 ? "Fit the card inside the frame." : "Add the back side, or tap Read."}
          </span>
        </div>
        <input ref={fileCam} type="file" accept="image/*" capture="environment" className="hidden" onChange={(e) => e.target.files?.[0] && addPhoto(e.target.files[0])} />
        <input ref={fileLib} type="file" accept="image/*" className="hidden" onChange={(e) => e.target.files?.[0] && addPhoto(e.target.files[0])} />
      </div>
    );
  }

  const ind = (slug: string) => allInd.find((i) => i.slug === slug) ?? null;

  // ----- Reveal -----
  if (step === "reveal" && fields && saved) {
    const i = ind(saved.industry);
    return (
      <div className="flex min-h-dvh flex-col items-center px-6 pb-10 pt-12">
        <span className="label" style={{ color: fields.tier === "foil" ? "#C9A24A" : undefined }}>{TIER_LABEL[fields.tier]}</span>
        <h1 className="mt-1.5 text-[26px] font-semibold tracking-tight">Added to your binder</h1>
        <motion.div
          className="relative mt-8 overflow-hidden rounded-xl"
          style={{ width: 250 }}
          initial={{ rotateY: 180, y: 40, opacity: 0 }}
          animate={{ rotateY: 0, y: 0, opacity: 1 }}
          transition={{ duration: 0.8, ease: [0.2, 0.8, 0.2, 1] }}
        >
          <CardFace card={{ ...fields, num: saved.num, imageUrl: urls.imageUrl }} industry={i} shine={0.25} />
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-0 left-0 w-[45%]"
            style={{ background: "linear-gradient(100deg, transparent, rgba(255,255,255,0.35), transparent)", animation: "cdx-sweep .9s .75s ease-in-out both" }}
          />
        </motion.div>
        <motion.dl className="mt-8 w-full max-w-sm border-t border-divider" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.9 }}>
          {[
            ["Industry", i?.label ?? "Other"],
            ["Card", `#${String(saved.num).padStart(3, "0")}`],
            ...(fields.metAt ? [["Met", fields.metAt]] : []),
          ].map(([k, v]) => (
            <div key={k} className="flex justify-between border-b border-divider py-3 text-sm">
              <dt className="font-mono text-xs text-muted">{k.toUpperCase()}</dt>
              <dd>{v}</dd>
            </div>
          ))}
        </motion.dl>
        <div className="mt-auto grid w-full max-w-sm grid-cols-2 gap-2.5 pt-8">
          <button onClick={reset} className="btn btn-ghost">Scan another</button>
          <Link href={`/card/${saved.id}`} className="btn btn-primary">View card</Link>
        </div>
      </div>
    );
  }

  // ----- Review -----
  if (!fields) return null;
  return (
    <div className="flex flex-col gap-4 px-5 pb-10 pt-6">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-semibold">Check the details</h1>
        <button onClick={reset} className="text-sm text-muted underline underline-offset-4">Retake</button>
      </div>
      <div className="mx-auto w-44">
        <CardFace card={{ ...fields, num: 0, imageUrl: urls.imageUrl ?? previews[0] }} industry={ind(fields.industry)} />
      </div>
      {error && <p role="alert" className="text-sm text-accent">{error}</p>}
      {(
        [
          ["name", "Name", "text"],
          ["title", "Role", "text"],
          ["company", "Company", "text"],
          ["phone", "Phone", "tel"],
          ["email", "Email", "email"],
          ["website", "Website", "url"],
          ["address", "Address", "text"],
        ] as const
      ).map(([k, label, type]) => (
        <label key={k} className="flex flex-col gap-1.5">
          <span className="label">{label}</span>
          <input className="field" type={type} value={fields[k]} onChange={set(k)} />
        </label>
      ))}
      <label className="flex flex-col gap-1.5">
        <span className="label">Industry</span>
        <select className="field" value={fields.industry} onChange={set("industry")}>
          {allInd.map((i) => (
            <option key={i.slug} value={i.slug}>
              {i.label}
              {i.slug.startsWith("new:") ? " (new)" : ""}
            </option>
          ))}
        </select>
      </label>
      <fieldset className="flex flex-col gap-1.5">
        <legend className="label mb-1.5">Paper tier</legend>
        <div className="grid grid-cols-2 gap-2">
          {TIERS.map((t) => (
            <button
              key={t}
              type="button"
              aria-pressed={fields.tier === t}
              onClick={() => setFields((f) => (f ? { ...f, tier: t } : f))}
              className={`h-11 rounded-lg border text-sm font-medium ${fields.tier === t ? "border-text bg-text text-bg" : "border-line"}`}
            >
              {TIER_LABEL[t]}
            </button>
          ))}
        </div>
      </fieldset>
      <label className="flex flex-col gap-1.5">
        <span className="label">Where you met</span>
        <input className="field" value={fields.metAt} onChange={set("metAt")} placeholder="Event, city, or how you met" />
      </label>
      <label className="flex flex-col gap-1.5">
        <span className="label">Date</span>
        <input className="field" type="date" value={fields.metOn} onChange={set("metOn")} />
      </label>
      <label className="flex flex-col gap-1.5">
        <span className="label">Note</span>
        <textarea className="field" value={fields.note} onChange={set("note")} placeholder="What you talked about" />
      </label>
      <button onClick={save} disabled={step === "saving"} className="btn btn-primary mt-2">
        {step === "saving" ? "Saving…" : "Add to binder"}
      </button>
    </div>
  );
}
