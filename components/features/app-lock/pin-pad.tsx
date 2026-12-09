"use client";

import { Check, Delete } from "lucide-react";
import { motion, useAnimationControls } from "motion/react";
import { useEffect, useRef } from "react";
import { cn } from "@/lib/utils";

export const PIN_MIN = 4;
export const PIN_MAX = 6;

const KEYS = ["1", "2", "3", "4", "5", "6", "7", "8", "9"] as const;

interface PinPadProps {
  value: string;
  onChange: (value: string) => void;
  /** Called with Enter / the ✓ key, or automatically at 6 digits. */
  onSubmit: (value: string) => void;
  disabled?: boolean;
  /** Increment to play the "wrong PIN" shake and clear. */
  errorNonce?: number;
  /** Listen to the physical keyboard (only one pad on screen should). */
  captureKeyboard?: boolean;
  label: string;
  className?: string;
}

/** iOS-style passcode dots + keypad. 4–6 digits; ✓ submits shorter PINs. */
export function PinPad({
  value,
  onChange,
  onSubmit,
  disabled = false,
  errorNonce = 0,
  captureKeyboard = true,
  label,
  className,
}: PinPadProps) {
  const controls = useAnimationControls();
  const stateRef = useRef({ value, disabled, onChange, onSubmit });
  useEffect(() => {
    stateRef.current = { value, disabled, onChange, onSubmit };
  });

  useEffect(() => {
    if (errorNonce === 0) return;
    void controls.start({
      x: [0, -14, 12, -9, 6, -3, 0],
      transition: { duration: 0.42, ease: "easeOut" },
    });
    navigator.vibrate?.(80);
  }, [errorNonce, controls]);

  const press = (digit: string) => {
    const { value: v, disabled: d, onChange: change, onSubmit: submit } = stateRef.current;
    if (d || v.length >= PIN_MAX) return;
    const next = v + digit;
    change(next);
    if (next.length === PIN_MAX) submit(next);
  };
  const backspace = () => {
    const { value: v, disabled: d, onChange: change } = stateRef.current;
    if (!d) change(v.slice(0, -1));
  };
  const submit = () => {
    const { value: v, disabled: d, onSubmit: done } = stateRef.current;
    if (!d && v.length >= PIN_MIN) done(v);
  };

  useEffect(() => {
    if (!captureKeyboard) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (/^\d$/.test(e.key)) {
        e.preventDefault();
        press(e.key);
      } else if (e.key === "Backspace") {
        e.preventDefault();
        backspace();
      } else if (e.key === "Enter") {
        e.preventDefault();
        submit();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [captureKeyboard]);

  const keyClass =
    "press flex size-[4.5rem] items-center justify-center rounded-full text-2xl font-medium tabular-nums transition-colors focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none disabled:opacity-40";

  return (
    <div className={cn("flex flex-col items-center gap-8", className)}>
      <motion.div
        animate={controls}
        role="img"
        aria-label={`${label}: ${value.length} of up to ${PIN_MAX} digits entered`}
        className="flex h-4 items-center gap-4"
      >
        {Array.from({ length: Math.max(PIN_MIN, Math.min(PIN_MAX, value.length + (value.length < PIN_MAX ? 1 : 0))) }).map(
          (_, i) => (
            <span
              key={i}
              className={cn(
                "size-3.5 rounded-full border-2 border-foreground/70 transition-colors duration-150",
                i < value.length && "border-foreground bg-foreground",
              )}
            />
          ),
        )}
      </motion.div>

      <div className="grid grid-cols-3 gap-x-6 gap-y-4">
        {KEYS.map((k) => (
          <button
            key={k}
            type="button"
            disabled={disabled}
            onClick={() => press(k)}
            className={cn(keyClass, "bg-muted hover:bg-muted/70")}
          >
            {k}
          </button>
        ))}
        <button
          type="button"
          disabled={disabled || value.length === 0}
          onClick={backspace}
          aria-label="Delete last digit"
          className={cn(keyClass, "text-muted-foreground hover:bg-muted/60")}
        >
          <Delete className="size-6" aria-hidden="true" />
        </button>
        <button
          type="button"
          disabled={disabled}
          onClick={() => press("0")}
          className={cn(keyClass, "bg-muted hover:bg-muted/70")}
        >
          0
        </button>
        <button
          type="button"
          disabled={disabled || value.length < PIN_MIN}
          onClick={submit}
          aria-label="Submit PIN"
          className={cn(keyClass, "bg-primary text-primary-foreground hover:brightness-110")}
        >
          <Check className="size-6" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}
