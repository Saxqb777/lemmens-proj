"use client";

import { AnimatePresence, motion } from "motion/react";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { CardFace } from "@/components/CardFace";
import { CropEditor } from "@/components/CropEditor";
import { IconClose, IconPhoto } from "@/components/icons";
import { LiftOut } from "@/components/LiftOut";
import { WalletCard } from "@/components/WalletCard";
import { shrinkImage } from "@/lib/image";
import { isPersonal, KIND_LABEL, KINDS, type Kind } from "@/lib/kinds";
import { TIER_LABEL, TIERS, type Tier } from "@/lib/tiers";
import { cutOut, defaultQuad, loadImage, quadFromAI, type Quad } from "@/lib/warp";

type Ind = { slug: string; label: string; short: string; color: string };
type Fields = {
  kind: Kind;
  name: string;
  title: string;
  company: string;
  phone: string;
  email: string;
  website: string;
  address: string;
  industry: string;
  tier: Tier;
  docLabel: string;
  docNumber: string;
  expiresOn: string;
  metAt: string;
  metOn: string;
  note: string;
};
type Side = { photo: Blob; url: string; aspect: number; quad: Quad; cut: { blob: Blob; url: string; aspect: number } | null };
type Saved = { id: string; num: number; industry: string; imageUrl: string | null };
type Step = "capture" | "reading" | "lift" | "review" | "saving" | "reveal";

const today = () => new Date().toISOString().slice(0, 10);
const buzz = (p: number | number[]) => {
  if (typeof navigator !== "undefined" && "vibrate" in navigator) navigator.vibrate?.(p);
};

export function ScanFlow({ industries, mine = false }: { industries: Ind[]; mine?: boolean }) {
  const [step, setStep] = useState<Step>("capture");
  const [sides, setSides] = useState<Side[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [fields, setFields] = useState<Fields | null>(null);
  const [allInd, setAllInd] = useState<Ind[]>(industries);
  const [saved, setSaved] = useState<Saved | null>(null);
  const [camOn, setCamOn] = useState(false);
  const [editSide, setEditSide] = useState<number | null>(null);

  const video = useRef<HTMLVideoElement>(null);
  const stream = useRef<MediaStream | null>(null);
  const fileCam = useRef<HTMLInputElement>(null);
  const fileLib = useRef<HTMLInputElement>(null);
  const recut = useRef<ReturnType<typeof setTimeout> | null>(null);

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
    const url = URL.createObjectURL(small);
    const img = await loadImage(url);
    const aspect = img.naturalWidth / img.naturalHeight;
    setSides((s) => [...s, { photo: small, url, aspect, quad: defaultQuad(aspect), cut: null }].slice(0, 2));
    buzz(20);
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
    if (!sides.length) return;
    setError(null);
    setStep("reading");
    const fd = new FormData();
    fd.append("front", sides[0].photo, "front.jpg");
    if (sides[1]) fd.append("back", sides[1].photo, "back.jpg");
    if (mine) fd.append("mine", "1");
    try {
      const res = await fetch("/api/scan", { method: "POST", body: fd });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Could not read the card.");
      const f = data.fields;
      const kind: Kind = mine && KINDS.includes(f.kind) ? f.kind : "business";
      if (!mine && !f.is_business_card) setError("That doesn't look like a business card, but you can still fill it in.");

      // Cut each side out of its photo, using the corners the AI found.
      const quads = [quadFromAI(f.front_corners), quadFromAI(f.back_corners)];
      const next = await Promise.all(
        sides.map(async (s, i) => {
          const quad = quads[i] ?? defaultQuad(s.aspect);
          const cut = await cutOut(s.url, quad).catch(() => null);
          return { ...s, quad, cut };
        }),
      );
      setSides(next);

      const label: string = f.industry || "Other";
      const known = allInd.find((i) => i.label.toLowerCase() === label.toLowerCase());
      if (!known && kind === "business") setAllInd((a) => [...a, { slug: `new:${label}`, label, short: label.split(" ")[0], color: "#8A94A3" }]);
      setFields({
        kind,
        name: f.name,
        title: f.title,
        company: f.company,
        phone: f.phone,
        email: f.email,
        website: f.website,
        address: f.address,
        industry: known?.slug ?? (kind === "business" ? `new:${label}` : (allInd[0]?.slug ?? "other")),
        tier: f.tier,
        docLabel: f.doc_label ?? "",
        docNumber: f.doc_number ?? "",
        expiresOn: /^\d{4}-\d{2}-\d{2}$/.test(f.expires_on ?? "") ? f.expires_on : "",
        metAt: "",
        metOn: mine ? "" : today(),
        note: "",
      });
      setStep(next[0].cut ? "lift" : "review");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not read the card.");
      setStep("capture");
    }
  }

  // Re-cut shortly after a corner is dragged.
  function changeQuad(i: number, quad: Quad) {
    setSides((all) => all.map((s, k) => (k === i ? { ...s, quad } : s)));
    if (recut.current) clearTimeout(recut.current);
    recut.current = setTimeout(async () => {
      const s = sides[i];
      if (!s) return;
      const cut = await cutOut(s.url, quad).catch(() => null);
      if (cut) setSides((all) => all.map((x, k) => (k === i ? { ...x, quad, cut } : x)));
    }, 220);
  }

  const liftDone = useCallback(() => setStep("review"), []);

  async function save() {
    if (!fields?.name.trim()) {
      setError("Add a name first.");
      return;
    }
    setError(null);
    setStep("saving");
    const industry = fields.industry.startsWith("new:") ? fields.industry.slice(4) : fields.industry;
    const fd = new FormData();
    fd.append("data", JSON.stringify({ ...fields, industry, mine }));
    const [front, back] = sides;
    if (front) {
      fd.append("front", front.cut?.blob ?? front.photo, "front.jpg");
      fd.append("frontOriginal", front.photo, "front-original.jpg");
    }
    if (back) {
      fd.append("back", back.cut?.blob ?? back.photo, "back.jpg");
      fd.append("backOriginal", back.photo, "back-original.jpg");
    }
    try {
      const res = await fetch("/api/cards", { method: "POST", body: fd });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Could not save.");
      if (data.industry && !allInd.some((i) => i.slug === data.industry.slug)) setAllInd((a) => [...a, data.industry]);
      setSaved({ id: data.card.id, num: data.card.num, industry: data.card.industry, imageUrl: sides[0]?.cut?.url ?? sides[0]?.url ?? null });
      setStep("reveal");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not save.");
      setStep("review");
    }
  }

  function reset() {
    sides.forEach((s) => {
      URL.revokeObjectURL(s.url);
      if (s.cut) URL.revokeObjectURL(s.cut.url);
    });
    setSides([]);
    setFields(null);
    setSaved(null);
    setError(null);
    setEditSide(null);
    setStep("capture");
  }

  const set = (k: keyof Fields) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) =>
    setFields((f) => (f ? { ...f, [k]: e.target.value } : f));
  const ind = (slug: string) => allInd.find((i) => i.slug === slug) ?? null;
  const front = sides[0];
  const preview = front?.cut?.url ?? front?.url ?? null;

  // ----- Capture and reading (always dark: it is a camera) -----
  if (step === "capture" || step === "reading") {
    return (
      <div className="fixed inset-0 z-40 flex flex-col bg-[#0f0f0e] text-[#edebe6]" data-theme="dark">
        <div className="relative flex-1 overflow-hidden bg-[#1b1916]">
          <video ref={video} playsInline muted className={`absolute inset-0 h-full w-full object-cover ${camOn && step === "capture" ? "" : "hidden"}`} />
          {!camOn && sides.length === 0 && (
            <div className="absolute inset-0 flex items-center justify-center p-10 text-center text-sm text-[#c9c6be]">
              Tap the shutter to open your camera, or pick a photo.
            </div>
          )}
          {step === "reading" && front ? (
            <div className="absolute inset-0 flex items-center justify-center p-6">
              <div className="relative w-full max-w-md overflow-hidden rounded-2xl" style={{ aspectRatio: front.aspect }}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={front.url} alt="" className="absolute inset-0 h-full w-full" />
                <div className="absolute inset-0 bg-black/25" />
                <div
                  className="absolute inset-x-0 top-0 h-1/3"
                  style={{
                    background: "linear-gradient(180deg, transparent, rgba(255,106,61,0.22) 70%, rgba(255,170,140,0.9) 98%, transparent)",
                    animation: "cdx-scanline 1.6s cubic-bezier(.45,0,.55,1) infinite",
                  }}
                />
              </div>
            </div>
          ) : (
            sides.length > 0 && (
              <div className="absolute inset-x-0 bottom-4 flex justify-center gap-3">
                {sides.map((s, i) => (
                  <motion.img
                    key={s.url}
                    src={s.url}
                    alt={i === 0 ? "Front of card" : "Back of card"}
                    className="h-20 rounded-md border-2 border-[#edebe6] object-cover shadow-lg"
                    initial={{ scale: 1.6, opacity: 0, y: -40 }}
                    animate={{ scale: 1, opacity: 1, y: 0 }}
                    transition={{ type: "spring", stiffness: 260, damping: 22 }}
                  />
                ))}
              </div>
            )
          )}
          {step === "capture" && (
            <div className="pointer-events-none absolute left-[8%] right-[8%] top-1/2 aspect-[1.6/1] -translate-y-1/2 rounded-lg">
              {/* Corner brackets instead of a full box: lighter, more like a real scanner. */}
              {["left-0 top-0 border-l-2 border-t-2", "right-0 top-0 border-r-2 border-t-2", "left-0 bottom-0 border-l-2 border-b-2", "right-0 bottom-0 border-r-2 border-b-2"].map((c) => (
                <span key={c} className={`absolute h-7 w-7 rounded-[3px] border-[#ff6a3d] ${c}`} />
              ))}
            </div>
          )}
          <div className="absolute inset-x-0 top-0 flex items-center justify-between p-4" style={{ paddingTop: "max(env(safe-area-inset-top), 16px)" }}>
            <Link href={mine ? "/wallet" : "/binder"} aria-label="Close scanner" className="flex h-11 w-11 items-center justify-center rounded-full bg-black/60">
              <IconClose size={18} />
            </Link>
            <span className="rounded-lg bg-black/60 px-3 py-2 font-mono text-xs tracking-wider">
              {step === "reading" ? (mine ? "READING YOUR CARD" : "READING") : sides.length === 0 ? (mine ? "YOUR CARD · FRONT" : "FRONT") : sides.length === 1 ? "BACK (OPTIONAL)" : "READY"}
            </span>
            <span className="w-11" />
          </div>
        </div>
        <div className="flex flex-col gap-4 px-5 pt-4" style={{ paddingBottom: "max(env(safe-area-inset-bottom), 24px)" }}>
          {error && <p role="alert" className="text-center text-sm text-[#ffb59c]">{error}</p>}
          <div className="flex items-center justify-between">
            <button onClick={() => fileLib.current?.click()} disabled={step === "reading"} aria-label="Pick a photo" className="flex h-12 w-12 items-center justify-center rounded-xl border border-[#2e2d2a] disabled:opacity-30">
              <IconPhoto size={22} />
            </button>
            <button
              onClick={shoot}
              disabled={sides.length >= 2 || step === "reading"}
              aria-label={sides.length === 0 ? "Take photo of the front" : "Take photo of the back"}
              className="h-[76px] w-[76px] rounded-full border-[3px] border-[#edebe6] p-[5px] transition-transform active:scale-95 disabled:opacity-40"
            >
              <span className="block h-full w-full rounded-full bg-[#edebe6]" />
            </button>
            <button
              onClick={read}
              disabled={!sides.length || step === "reading"}
              className="h-12 rounded-xl bg-[#edebe6] px-4 text-sm font-semibold text-[#0f0f0e] disabled:opacity-30"
            >
              {step === "reading" ? "Reading…" : "Read"}
            </button>
          </div>
          <span className="text-center text-xs text-[#9c9a93]">
            {step === "reading" ? "Finding the edges and reading the details." : sides.length === 0 ? "Fit the card inside the corners." : "Add the back side, or tap Read."}
          </span>
        </div>
        <input ref={fileCam} type="file" accept="image/*" capture="environment" className="hidden" onChange={(e) => e.target.files?.[0] && addPhoto(e.target.files[0])} />
        <input ref={fileLib} type="file" accept="image/*" className="hidden" onChange={(e) => e.target.files?.[0] && addPhoto(e.target.files[0])} />
      </div>
    );
  }

  // ----- The cut-out lifting out of the photo -----
  if (step === "lift" && front?.cut) {
    return (
      <div className="fixed inset-0 z-40 flex flex-col items-center justify-center gap-6 bg-[#0f0f0e] px-6 text-[#edebe6]" data-theme="dark">
        <div className="w-full max-w-md">
          <LiftOut photo={front.url} photoAspect={front.aspect} quad={front.quad} cut={front.cut.url} cutAspect={front.cut.aspect} onDone={liftDone} />
        </div>
        <motion.span className="label" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.6 }}>
          Card found
        </motion.span>
      </div>
    );
  }

  if (!fields) return null;
  const personal = isPersonal(fields.kind);

  // ----- Reveal: the finished card lands -----
  if (step === "reveal" && saved) {
    const i = ind(saved.industry);
    return (
      <div className="flex min-h-dvh flex-col items-center px-6 pb-10 pt-12">
        <motion.span className="label" initial={{ opacity: 0 }} animate={{ opacity: 1 }} style={{ color: !personal && fields.tier === "foil" ? "#C9A24A" : undefined }}>
          {personal ? (fields.docLabel || KIND_LABEL[fields.kind]) : TIER_LABEL[fields.tier]}
        </motion.span>
        <motion.h1 className="mt-1.5 text-[26px] font-semibold tracking-tight" initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }}>
          {mine ? "Added to My cards" : "Added to your binder"}
        </motion.h1>
        <div className="relative mt-10" style={{ width: personal ? 300 : 250, perspective: 1000 }}>
          {/* Shadow on the table, growing as the card comes down. */}
          <motion.span
            aria-hidden="true"
            className="absolute inset-x-6 -bottom-4 h-6 rounded-[50%] bg-black/50 blur-xl"
            initial={{ opacity: 0, scaleX: 0.4 }}
            animate={{ opacity: 1, scaleX: 1 }}
            transition={{ delay: 0.25, duration: 0.5 }}
          />
          <motion.div
            className="relative overflow-hidden rounded-xl"
            initial={{ y: -120, scale: 1.18, rotateX: 35, rotateZ: -6, opacity: 0 }}
            animate={{ y: 0, scale: 1, rotateX: 0, rotateZ: 0, opacity: 1 }}
            transition={{ type: "spring", stiffness: 170, damping: 14, mass: 0.9 }}
            onAnimationComplete={() => buzz([12, 30, 18])}
          >
            {personal ? (
              <WalletCard card={{ ...fields, imageUrl: saved.imageUrl }} reveal shine={0.3} />
            ) : (
              <CardFace card={{ ...fields, num: saved.num, imageUrl: saved.imageUrl }} industry={i} shine={0.3} />
            )}
            <span
              aria-hidden="true"
              className="pointer-events-none absolute inset-y-0 left-0 w-[45%]"
              style={{ background: "linear-gradient(100deg, transparent, rgba(255,255,255,0.35), transparent)", animation: "cdx-sweep .9s .7s ease-in-out both" }}
            />
          </motion.div>
        </div>
        <motion.dl className="mt-10 w-full max-w-sm border-t border-divider" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.7 }}>
          {(personal
            ? [["Group", KIND_LABEL[fields.kind]], ...(fields.expiresOn ? [["Expires", fields.expiresOn]] : [])]
            : [["Industry", i?.label ?? "Other"], ["Card", `#${String(saved.num).padStart(3, "0")}`], ...(fields.metAt ? [["Met", fields.metAt]] : [])]
          ).map(([k, v]) => (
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
  const businessFields = [
    ["name", "Name", "text"],
    ["title", "Role", "text"],
    ["company", "Company", "text"],
    ["phone", "Phone", "tel"],
    ["email", "Email", "email"],
    ["website", "Website", "url"],
    ["address", "Address", "text"],
  ] as const;
  const personalFields = [
    ["docLabel", "What it is", "text"],
    ["name", "Name on card", "text"],
    ["company", "Issued by", "text"],
    ["docNumber", fields.kind === "membership" ? "Member number" : "Number", "text"],
    ["expiresOn", "Expires", "date"],
  ] as const;
  const list = personal ? personalFields : businessFields;

  return (
    <div className="flex flex-col gap-4 px-5 pb-10 pt-6">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-semibold">Check the details</h1>
        <button onClick={reset} className="text-sm text-muted underline underline-offset-4">Retake</button>
      </div>

      <motion.div layout className={`mx-auto ${personal ? "w-64" : "w-44"}`} initial={{ opacity: 0, scale: 0.94 }} animate={{ opacity: 1, scale: 1 }}>
        {personal ? (
          <WalletCard card={{ ...fields, imageUrl: preview }} reveal />
        ) : (
          <CardFace card={{ ...fields, num: 0, imageUrl: preview }} industry={ind(fields.industry)} />
        )}
      </motion.div>

      {sides.length > 0 && (
        <div className="flex flex-col gap-2">
          <div className="flex justify-center gap-4">
            {sides.map((_, i) => (
              <button key={i} onClick={() => setEditSide(editSide === i ? null : i)} className="text-sm text-muted underline underline-offset-4">
                {editSide === i ? "Done adjusting" : `Adjust ${i === 0 ? (sides.length > 1 ? "front" : "") : "back"} edges`.replace("  ", " ")}
              </button>
            ))}
          </div>
          <AnimatePresence>
            {editSide !== null && sides[editSide] && (
              <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }} className="overflow-hidden">
                <CropEditor src={sides[editSide].url} aspect={sides[editSide].aspect} quad={sides[editSide].quad} onChange={(q) => changeQuad(editSide, q)} />
                <p className="pt-2 text-center text-xs text-muted">Drag the dots onto the card&apos;s corners.</p>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      )}

      {error && <p role="alert" className="text-sm text-accent">{error}</p>}

      {mine && (
        <fieldset className="flex flex-col gap-1.5">
          <legend className="label mb-1.5">Type of card</legend>
          <div className="grid grid-cols-4 gap-1.5">
            {KINDS.map((k) => (
              <button
                key={k}
                type="button"
                aria-pressed={fields.kind === k}
                onClick={() => setFields((f) => (f ? { ...f, kind: k } : f))}
                className={`h-10 rounded-lg border text-[13px] font-medium transition-colors ${fields.kind === k ? "border-text bg-text text-bg" : "border-line"}`}
              >
                {KIND_LABEL[k]}
              </button>
            ))}
          </div>
          {personal && <span className="pt-1 text-xs text-muted">Kept private. Sharing it needs your PIN.</span>}
        </fieldset>
      )}

      {list.map(([k, label, type], idx) => (
        <motion.label key={k} className="flex flex-col gap-1.5" initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.05 * idx }}>
          <span className="label">{label}</span>
          <input className="field" type={type} value={fields[k]} onChange={set(k)} />
        </motion.label>
      ))}

      {!personal && (
        <>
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
        </>
      )}

      {!mine && (
        <>
          <label className="flex flex-col gap-1.5">
            <span className="label">Where you met</span>
            <input className="field" value={fields.metAt} onChange={set("metAt")} placeholder="Event, city, or how you met" />
          </label>
          <label className="flex flex-col gap-1.5">
            <span className="label">Date</span>
            <input className="field" type="date" value={fields.metOn} onChange={set("metOn")} />
          </label>
        </>
      )}
      <label className="flex flex-col gap-1.5">
        <span className="label">Note</span>
        <textarea className="field" value={fields.note} onChange={set("note")} placeholder={mine ? "Anything to remember" : "What you talked about"} />
      </label>
      <button onClick={save} disabled={step === "saving"} className="btn btn-primary mt-2">
        {step === "saving" ? "Saving…" : mine ? "Add to My cards" : "Add to binder"}
      </button>
    </div>
  );
}
