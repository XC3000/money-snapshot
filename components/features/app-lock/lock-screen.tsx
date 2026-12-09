"use client";

import { startAuthentication } from "@simplewebauthn/browser";
import { Fingerprint, Lock, LogOut, WifiOff } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { Button } from "@/components/ui/button";
import { PinPad } from "./pin-pad";

/** Set on a device once it registers a passkey (no secret, just a UI hint). */
export const PASSKEY_HINT_KEY = "paisa:passkey-device";

interface UnlockResult {
  ok: boolean;
  error?: string;
  attemptsLeft?: number;
  lockedUntil?: string | null;
}

async function postJson<T>(url: string, body: unknown = {}): Promise<T> {
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    cache: "no-store",
  });
  if (res.status === 401 || res.status === 403) {
    return { ok: false, error: "Your session ended. Sign in again." } as T;
  }
  return (await res.json()) as T;
}

export function LockScreen({
  next,
  email,
  initialLockedUntil,
}: {
  next: string;
  email: string | null;
  initialLockedUntil: string | null;
}) {
  const [pin, setPin] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [errorNonce, setErrorNonce] = useState(0);
  const [lockedUntil, setLockedUntil] = useState<number | null>(() => {
    const t = initialLockedUntil ? Date.parse(initialLockedUntil) : NaN;
    return Number.isFinite(t) && t > Date.now() ? t : null;
  });
  const [now, setNow] = useState(() => Date.now());
  const [online, setOnline] = useState(true);
  const [hasPasskey, setHasPasskey] = useState(false);
  const [showForgot, setShowForgot] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const autoTried = useRef(false);

  const waitSeconds = lockedUntil ? Math.max(0, Math.ceil((lockedUntil - now) / 1000)) : 0;
  const paused = waitSeconds > 0;

  useEffect(() => {
    setOnline(navigator.onLine);
    const up = () => setOnline(true);
    const down = () => setOnline(false);
    window.addEventListener("online", up);
    window.addEventListener("offline", down);
    setHasPasskey(
      Boolean(localStorage.getItem(PASSKEY_HINT_KEY)) &&
        typeof window.PublicKeyCredential !== "undefined",
    );
    return () => {
      window.removeEventListener("online", up);
      window.removeEventListener("offline", down);
    };
  }, []);

  useEffect(() => {
    if (!lockedUntil) return;
    const id = window.setInterval(() => {
      const t = Date.now();
      setNow(t);
      if (t >= lockedUntil) {
        setLockedUntil(null);
        setMessage(null);
      }
    }, 500);
    return () => window.clearInterval(id);
  }, [lockedUntil]);

  const finish = useCallback(() => {
    window.location.replace(next);
  }, [next]);

  const fail = (res: UnlockResult) => {
    setPin("");
    setErrorNonce((n) => n + 1);
    const until = res.lockedUntil ? Date.parse(res.lockedUntil) : NaN;
    if (Number.isFinite(until) && until > Date.now()) {
      setLockedUntil(until);
      setNow(Date.now());
      setMessage("Too many attempts.");
      return;
    }
    if (typeof res.attemptsLeft === "number" && res.attemptsLeft > 0 && res.attemptsLeft <= 3) {
      setMessage(
        `Wrong PIN. ${res.attemptsLeft} ${res.attemptsLeft === 1 ? "try" : "tries"} left before a pause.`,
      );
      return;
    }
    setMessage(res.error ?? "Wrong PIN.");
  };

  const submitPin = async (value: string) => {
    if (busy || paused) return;
    if (!navigator.onLine) {
      setMessage("Connect to the internet to unlock.");
      return;
    }
    setBusy(true);
    setMessage(null);
    try {
      const res = await postJson<UnlockResult>("/api/app-lock/unlock", { pin: value });
      if (res.ok) {
        finish();
        return;
      }
      fail(res);
    } catch {
      setPin("");
      setMessage("Couldn't reach Paisa. Check your connection.");
    } finally {
      setBusy(false);
    }
  };

  const unlockWithPasskey = useCallback(
    async (auto = false) => {
      if (!navigator.onLine) return;
      setBusy(true);
      if (!auto) setMessage(null);
      try {
        const opts = await postJson<
          | { ok: true; options: Parameters<typeof startAuthentication>[0]["optionsJSON"] }
          | { ok: false; error: string }
        >("/api/app-lock/passkey/options");
        if (!opts.ok) {
          if (!auto) setMessage(opts.error);
          return;
        }
        const response = await startAuthentication({ optionsJSON: opts.options });
        const res = await postJson<UnlockResult>("/api/app-lock/passkey/verify", { response });
        if (res.ok) {
          finish();
          return;
        }
        setMessage(res.error ?? "Biometric check failed. Use your PIN.");
      } catch (err) {
        // Cancelled, timed out, or needs a tap first (auto attempt): stay quiet.
        if (!auto && !(err instanceof Error && err.name === "NotAllowedError")) {
          setMessage("Biometrics aren't available right now. Use your PIN.");
        }
      } finally {
        setBusy(false);
      }
    },
    [finish],
  );

  useEffect(() => {
    if (!hasPasskey || autoTried.current || paused) return;
    autoTried.current = true;
    void unlockWithPasskey(true);
  }, [hasPasskey, paused, unlockWithPasskey]);

  const signOut = async () => {
    setSigningOut(true);
    try {
      await createClient().auth.signOut();
    } finally {
      window.location.replace("/login");
    }
  };

  const status = !online
    ? "Connect to the internet to unlock."
    : paused
      ? `Too many attempts. Try again in ${waitSeconds}s.`
      : message;

  return (
    <div className="flex w-full max-w-xs flex-col items-center gap-8 text-center">
      <div className="flex flex-col items-center gap-3">
        <span className="flex size-14 items-center justify-center rounded-2xl bg-primary text-primary-foreground shadow-sm shadow-primary/25">
          <Lock className="size-6" aria-hidden="true" />
        </span>
        <h1 className="font-heading text-2xl font-semibold tracking-tight">Enter your PIN</h1>
        {email ? (
          <p className="max-w-full truncate text-sm text-muted-foreground">{email}</p>
        ) : null}
      </div>

      <p
        aria-live="polite"
        role="status"
        className="flex min-h-5 items-center gap-1.5 text-sm font-medium text-destructive"
      >
        {!online ? <WifiOff className="size-4" aria-hidden="true" /> : null}
        {status}
      </p>

      <PinPad
        label="PIN"
        value={pin}
        onChange={(v) => {
          setPin(v);
          if (message && !paused) setMessage(null);
        }}
        onSubmit={submitPin}
        disabled={busy || paused || !online}
        errorNonce={errorNonce}
      />

      <div className="flex flex-col items-center gap-2">
        {hasPasskey ? (
          <Button
            type="button"
            variant="outline"
            onClick={() => void unlockWithPasskey(false)}
            disabled={busy || !online}
          >
            <Fingerprint className="size-4" aria-hidden="true" />
            Use Face ID / fingerprint
          </Button>
        ) : null}

        {showForgot ? (
          <div className="mt-2 flex flex-col items-center gap-3 rounded-2xl bg-muted px-4 py-3 text-sm text-muted-foreground">
            <p>
              Sign out, then sign back in with your password. You&apos;ll be let in and can set a
              new PIN in Profile.
            </p>
            <Button
              type="button"
              variant="outline"
              size="sm"
              isLoading={signingOut}
              onClick={signOut}
            >
              <LogOut className="size-4" aria-hidden="true" />
              Sign out
            </Button>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => setShowForgot(true)}
            className="text-sm text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
          >
            Forgot PIN?
          </button>
        )}
      </div>
    </div>
  );
}
