"use client";

import { motion, useAnimation } from "motion/react";
import { useEffect, useRef, useState } from "react";

// A 4 to 6 digit PIN field shown as dots. Submits on "Done" or after 6 digits; shakes on a wrong PIN.
export function PinInput({ onComplete, disabled, error }: { onComplete: (pin: string) => void; disabled?: boolean; error?: string | null }) {
  const [pin, setPin] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const shake = useAnimation();

  useEffect(() => {
    input.current?.focus();
  }, []);

  useEffect(() => {
    if (!error) return;
    void shake.start({ x: [0, -10, 10, -7, 7, 0], transition: { duration: 0.4 } });
    const id = requestAnimationFrame(() => setPin(""));
    return () => cancelAnimationFrame(id);
  }, [error, shake]);

  function submit(value = pin) {
    if (value.length >= 4 && !disabled) onComplete(value);
  }

  return (
    <form
      className="flex w-full flex-col items-center gap-3"
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
    >
      <motion.label animate={shake} className="relative flex cursor-text gap-3 py-2" onClick={() => input.current?.focus()}>
        <span className="sr-only">PIN</span>
        {[0, 1, 2, 3, 4, 5].map((i) => (
          <motion.span
            key={i}
            className={`h-4 w-4 rounded-full border-2 ${i < pin.length ? "border-text bg-text" : i < 4 ? "border-line-strong" : "border-line border-dashed"}`}
            animate={{ scale: i === pin.length - 1 ? [1, 1.3, 1] : 1 }}
            transition={{ duration: 0.18 }}
          />
        ))}
        <input
          ref={input}
          value={pin}
          disabled={disabled}
          onChange={(e) => {
            const v = e.target.value.replace(/\D/g, "").slice(0, 6);
            setPin(v);
            if (v.length === 6) submit(v);
          }}
          inputMode="numeric"
          autoComplete="off"
          type="password"
          aria-label="PIN, 4 to 6 digits"
          className="absolute inset-0 opacity-0"
        />
      </motion.label>
      {error && (
        <p role="alert" className="text-center text-sm text-accent">
          {error}
        </p>
      )}
      <button type="submit" disabled={pin.length < 4 || disabled} className="btn btn-primary w-full">
        {disabled ? "Checking…" : "Done"}
      </button>
    </form>
  );
}
