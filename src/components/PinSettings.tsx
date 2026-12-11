"use client";

import { useEffect, useState } from "react";
import { PinInput } from "./PinInput";

type Step = "idle" | "current" | "new" | "confirm" | "done";

// Create or change the PIN used to share personal cards.
// After a fresh Google sign-in ("Forgot PIN"), the current PIN is not needed.
export function PinSettings({ fresh, forgot }: { fresh: boolean; forgot: React.ReactNode }) {
  const [hasPin, setHasPin] = useState<boolean | null>(null);
  const [step, setStep] = useState<Step>("idle");
  const [current, setCurrent] = useState("");
  const [first, setFirst] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let off = false;
    fetch("/api/pin")
      .then((r) => r.json())
      .then((d) => !off && setHasPin(Boolean(d.hasPin)))
      .catch(() => !off && setHasPin(false));
    return () => {
      off = true;
    };
  }, []);

  function start() {
    setError(null);
    setStep(hasPin && !fresh ? "current" : "new");
  }

  async function onPin(pin: string) {
    setError(null);
    if (step === "current") {
      setCurrent(pin);
      setStep("new");
      return;
    }
    if (step === "new") {
      setFirst(pin);
      setStep("confirm");
      return;
    }
    if (pin !== first) {
      setError("Those didn't match. Try again.");
      setStep("new");
      return;
    }
    setBusy(true);
    const res = await fetch("/api/pin", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ pin, currentPin: current }) });
    const data = await res.json();
    setBusy(false);
    if (!res.ok) {
      setError(data.error ?? "Could not save your PIN.");
      setStep(hasPin && !fresh ? "current" : "new");
      return;
    }
    setHasPin(true);
    setStep("done");
  }

  const prompt = step === "current" ? "Enter your current PIN" : step === "new" ? "Choose a new PIN (4 to 6 digits)" : "Type it again";

  return (
    <section className="flex flex-col gap-3 border-t border-divider pt-5">
      <div className="flex flex-col gap-1">
        <h2 className="text-[17px] font-semibold">Sharing PIN</h2>
        <p className="text-sm leading-relaxed text-muted">Needed to share personal cards like IDs and memberships. Business cards never need it.</p>
      </div>
      {step === "idle" || step === "done" ? (
        <>
          {step === "done" && <p className="text-sm">PIN saved.</p>}
          <button onClick={start} disabled={hasPin === null} className="btn btn-ghost">
            {hasPin ? "Change PIN" : "Create PIN"}
          </button>
          {hasPin && !fresh && forgot}
        </>
      ) : (
        <div className="flex flex-col items-center gap-2">
          <span className="text-sm">{prompt}</span>
          <PinInput key={step} onComplete={onPin} disabled={busy} error={error} />
          <button onClick={() => setStep("idle")} className="py-2 text-sm text-muted underline underline-offset-4">Cancel</button>
        </div>
      )}
    </section>
  );
}
