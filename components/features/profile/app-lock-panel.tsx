"use client";

import { startRegistration } from "@simplewebauthn/browser";
import { Fingerprint, KeyRound, Lock, ShieldCheck, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import {
  changeAppLockPinAction,
  disableAppLockAction,
  enableAppLockAction,
  getAppLockOverviewAction,
  lockNowAction,
  passkeyRegisterOptionsAction,
  passkeyRegisterVerifyAction,
  removePasskeyAction,
  setRelockAction,
  type AppLockOverview,
  type PinCheckResult,
} from "@/lib/actions/app-lock";
import { DEFAULT_RELOCK_SECONDS, RELOCK_OPTIONS } from "@/lib/app-lock/constants";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Panel } from "@/components/ui/fields";
import { Skeleton } from "@/components/ui/skeleton";
import { PinPad } from "@/components/features/app-lock/pin-pad";
import { PASSKEY_HINT_KEY } from "@/components/features/app-lock/lock-screen";

type FlowKind = "enable" | "change" | "disable" | "passkey";

interface FlowStep {
  title: string;
  description: string;
}

function deviceLabel(): string {
  const ua = navigator.userAgent;
  if (/iPhone/.test(ua)) return "iPhone";
  if (/iPad/.test(ua)) return "iPad";
  if (/Android/.test(ua)) return "Android phone";
  if (/Macintosh/.test(ua)) return "Mac";
  if (/Windows/.test(ua)) return "Windows PC";
  return "This device";
}

function formatDate(iso: string | null): string {
  if (!iso) return "Never";
  return new Intl.DateTimeFormat("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(new Date(iso));
}

function stepsFor(kind: FlowKind, recentAuth: boolean): FlowStep[] {
  const current: FlowStep = {
    title: "Enter your current PIN",
    description: "Confirm it's you before changing app lock.",
  };
  switch (kind) {
    case "enable":
      return [
        { title: "Set a PIN", description: "Choose 4–6 digits. You'll use it to open Paisa." },
        { title: "Confirm your PIN", description: "Enter the same PIN again." },
      ];
    case "change":
      return [
        ...(recentAuth ? [] : [current]),
        { title: "New PIN", description: "Choose 4–6 digits." },
        { title: "Confirm new PIN", description: "Enter the new PIN again." },
      ];
    case "disable":
      return recentAuth ? [] : [{ ...current, description: "Enter your PIN to turn off app lock." }];
    case "passkey":
      return recentAuth
        ? []
        : [{ ...current, description: "Enter your PIN to add Face ID / fingerprint." }];
  }
}

export function AppLockPanel() {
  const router = useRouter();
  const [overview, setOverview] = useState<AppLockOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [savingRelock, setSavingRelock] = useState<number | null>(null);
  const [pendingRelock, setPendingRelock] = useState<number>(DEFAULT_RELOCK_SECONDS);
  const [flow, setFlow] = useState<FlowKind | null>(null);
  const [localCredential, setLocalCredential] = useState<string | null>(null);
  const [supportsPasskeys, setSupportsPasskeys] = useState(false);

  const load = useCallback(async () => {
    const data = await getAppLockOverviewAction().catch(() => null);
    setOverview(data);
    if (data) setPendingRelock(data.relockSeconds);
    setLoading(false);
  }, []);

  useEffect(() => {
    void load();
    setLocalCredential(localStorage.getItem(PASSKEY_HINT_KEY));
    if (typeof window.PublicKeyCredential !== "undefined") {
      void window.PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable?.()
        .then(setSupportsPasskeys)
        .catch(() => setSupportsPasskeys(false));
    }
  }, [load]);

  const afterChange = async () => {
    await load();
    router.refresh();
  };

  const changeRelock = async (seconds: number) => {
    if (!overview?.enabled) {
      setPendingRelock(seconds);
      return;
    }
    setSavingRelock(seconds);
    const res = await setRelockAction(seconds);
    setSavingRelock(null);
    if (!res.ok) {
      toast.error(res.error ?? "Couldn't save.");
      return;
    }
    setOverview({ ...overview, relockSeconds: seconds });
    router.refresh();
  };

  const startFlow = async (kind: FlowKind) => {
    const steps = stepsFor(kind, overview?.recentAuth ?? false);
    if (steps.length === 0) {
      // Fresh sign-in: no PIN needed.
      await completeFlow(kind, []);
      return;
    }
    setFlow(kind);
  };

  const completeFlow = async (kind: FlowKind, pins: string[]): Promise<PinCheckResult> => {
    const recent = overview?.recentAuth ?? false;
    let res: PinCheckResult;
    if (kind === "enable") {
      res = await enableAppLockAction(pins[0], pins[1], pendingRelock);
      if (res.ok) toast.success("App lock is on");
    } else if (kind === "change") {
      const [cur, next, confirm] = recent ? ["", pins[0], pins[1]] : pins;
      res = await changeAppLockPinAction(cur, next, confirm);
      if (res.ok) toast.success("PIN changed");
    } else if (kind === "disable") {
      res = await disableAppLockAction(pins[0] ?? "");
      if (res.ok) {
        localStorage.removeItem(PASSKEY_HINT_KEY);
        setLocalCredential(null);
        toast.success("App lock is off");
      }
    } else {
      res = await registerPasskey(pins[0] ?? "");
    }
    if (res.ok) {
      setFlow(null);
      await afterChange();
    } else if (!flow) {
      toast.error(res.error ?? "Something went wrong.");
    }
    return res;
  };

  const registerPasskey = async (pin: string): Promise<PinCheckResult> => {
    const opts = await passkeyRegisterOptionsAction();
    if (!opts.ok) return { ok: false, error: opts.error };
    let response;
    try {
      response = await startRegistration({ optionsJSON: opts.options });
    } catch (err) {
      const name = err instanceof Error ? err.name : "";
      return {
        ok: false,
        error:
          name === "InvalidStateError"
            ? "This device is already set up."
            : "Setup was cancelled.",
      };
    }
    const res = await passkeyRegisterVerifyAction(response, pin, deviceLabel());
    if (res.ok && res.credentialId) {
      localStorage.setItem(PASSKEY_HINT_KEY, res.credentialId);
      setLocalCredential(res.credentialId);
      toast.success("Face ID / fingerprint added");
    }
    return res;
  };

  const removePasskey = async (id: string, credentialId: string) => {
    const res = await removePasskeyAction(id);
    if (!res.ok) {
      toast.error(res.error ?? "Couldn't remove.");
      return;
    }
    if (credentialId === localCredential) {
      localStorage.removeItem(PASSKEY_HINT_KEY);
      setLocalCredential(null);
    }
    toast.success("Device removed");
    await load();
  };

  const lockNow = async () => {
    await lockNowAction();
    window.location.replace("/lock?next=%2Fprofile");
  };

  const enabled = overview?.enabled ?? false;
  const thisDeviceRegistered = Boolean(
    localCredential && overview?.passkeys.some((p) => p.credentialId === localCredential),
  );

  return (
    <Panel
      title={
        <span className="flex items-center gap-2">
          <ShieldCheck className="size-4 text-primary" aria-hidden="true" />
          App lock
        </span>
      }
      action={
        enabled ? (
          <Button type="button" variant="outline" size="sm" onClick={lockNow}>
            <Lock className="size-3.5" aria-hidden="true" />
            Lock now
          </Button>
        ) : null
      }
      className="rounded-3xl"
    >
      {loading ? (
        <div className="flex flex-col gap-3">
          <Skeleton className="h-5 w-64" />
          <Skeleton className="h-10 w-40 rounded-lg" />
        </div>
      ) : !overview ? (
        <p className="text-sm text-muted-foreground">Couldn&apos;t load app lock settings.</p>
      ) : (
        <div className="flex flex-col gap-5">
          <p className="-mt-2 text-sm text-muted-foreground">
            {enabled
              ? "Paisa asks for your PIN or Face ID / fingerprint when you come back to it."
              : "Ask for a PIN or Face ID / fingerprint whenever Paisa is reopened."}
          </p>

          {!overview.configured ? (
            <p className="rounded-xl bg-warn/15 px-3 py-2 text-sm">
              App lock needs <code className="font-mono">APP_LOCK_SECRET</code> set on the server.
            </p>
          ) : null}

          <div className="flex flex-col gap-2">
            <span className="text-sm font-medium">Require PIN</span>
            <div
              role="radiogroup"
              aria-label="Require PIN"
              className="grid grid-cols-2 gap-1.5 sm:grid-cols-3"
            >
              {RELOCK_OPTIONS.map((opt) => {
                const active = (enabled ? overview.relockSeconds : pendingRelock) === opt.seconds;
                return (
                  <button
                    key={opt.seconds}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    disabled={savingRelock !== null}
                    onClick={() => void changeRelock(opt.seconds)}
                    className={cn(
                      "press rounded-lg border border-border px-3 py-2 text-left text-sm transition-colors focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none",
                      active
                        ? "border-primary bg-primary/10 font-medium text-foreground"
                        : "text-muted-foreground hover:bg-muted",
                      savingRelock === opt.seconds && "opacity-60",
                    )}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          {enabled ? (
            <div className="flex flex-col gap-3 border-t border-border pt-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="flex items-center gap-2 text-sm font-medium">
                  <Fingerprint className="size-4" aria-hidden="true" />
                  Face ID / fingerprint
                </span>
                {supportsPasskeys && !thisDeviceRegistered ? (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => void startFlow("passkey")}
                  >
                    Set up on this device
                  </Button>
                ) : null}
              </div>
              {!supportsPasskeys ? (
                <p className="text-sm text-muted-foreground">
                  This browser can&apos;t use biometrics. Your PIN still works.
                </p>
              ) : null}
              {overview.passkeys.length > 0 ? (
                <ul className="flex flex-col divide-y divide-border rounded-xl border border-border">
                  {overview.passkeys.map((p) => (
                    <li key={p.id} className="flex items-center justify-between gap-3 px-3 py-2.5">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium">
                          {p.deviceLabel ?? "Device"}
                          {p.credentialId === localCredential ? (
                            <span className="ml-2 text-xs font-normal text-primary">
                              This device
                            </span>
                          ) : null}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          Added {formatDate(p.createdAt)} · Last used {formatDate(p.lastUsedAt)}
                        </p>
                      </div>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        aria-label={`Remove ${p.deviceLabel ?? "device"}`}
                        onClick={() => void removePasskey(p.id, p.credentialId)}
                      >
                        <Trash2 className="size-4" aria-hidden="true" />
                      </Button>
                    </li>
                  ))}
                </ul>
              ) : null}
            </div>
          ) : null}

          <div className="flex flex-wrap gap-2.5 border-t border-border pt-4">
            {enabled ? (
              <>
                <Button type="button" variant="outline" onClick={() => void startFlow("change")}>
                  <KeyRound className="size-4" aria-hidden="true" />
                  Change PIN
                </Button>
                <Button type="button" variant="ghost" onClick={() => void startFlow("disable")}>
                  Turn off app lock
                </Button>
              </>
            ) : (
              <Button
                type="button"
                disabled={!overview.configured}
                onClick={() => void startFlow("enable")}
              >
                <Lock className="size-4" aria-hidden="true" />
                Turn on app lock
              </Button>
            )}
          </div>

          {enabled ? (
            <p className="text-xs text-muted-foreground">
              Forgot your PIN? Sign out and sign back in with your password, then change it here.
            </p>
          ) : null}
        </div>
      )}

      <PinFlowDialog
        kind={flow}
        steps={flow ? stepsFor(flow, overview?.recentAuth ?? false) : []}
        onClose={() => setFlow(null)}
        onComplete={(pins) => completeFlow(flow!, pins)}
      />
    </Panel>
  );
}

function PinFlowDialog({
  kind,
  steps,
  onClose,
  onComplete,
}: {
  kind: FlowKind | null;
  steps: FlowStep[];
  onClose: () => void;
  onComplete: (pins: string[]) => Promise<PinCheckResult>;
}) {
  const open = kind !== null;
  const [index, setIndex] = useState(0);
  const [pins, setPins] = useState<string[]>([]);
  const [value, setValue] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [errorNonce, setErrorNonce] = useState(0);

  useEffect(() => {
    if (open) {
      setIndex(0);
      setPins([]);
      setValue("");
      setError(null);
    }
  }, [open, kind]);

  const step = steps[index];

  const submit = async (pin: string) => {
    if (busy || !step) return;
    const collected = [...pins, pin];
    // Catch a mismatched confirmation before any network call.
    const isConfirm = /^Confirm/.test(step.title);
    if (isConfirm && collected[collected.length - 2] !== pin) {
      setError("PINs don't match. Try again.");
      setErrorNonce((n) => n + 1);
      setPins(collected.slice(0, -2));
      setIndex(index - 1);
      setValue("");
      return;
    }
    if (index < steps.length - 1) {
      setPins(collected);
      setIndex(index + 1);
      setValue("");
      setError(null);
      return;
    }
    setBusy(true);
    setError(null);
    const res = await onComplete(collected);
    setBusy(false);
    if (!res.ok) {
      setErrorNonce((n) => n + 1);
      setValue("");
      const until = res.lockedUntil ? Date.parse(res.lockedUntil) : NaN;
      setError(
        Number.isFinite(until)
          ? `Too many attempts. Try again in ${Math.max(1, Math.ceil((until - Date.now()) / 1000))}s.`
          : (res.error ?? "Something went wrong."),
      );
      // Restart at the step whose input was wrong (the current PIN when asked).
      setIndex(0);
      setPins([]);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(o) => (!o && !busy ? onClose() : undefined)}>
      <DialogContent
        open={open}
        closeLabel="Close PIN dialog"
        className="max-w-sm p-6"
      >
        {open && step ? (
          <div className="flex flex-col items-center gap-6 text-center">
            <DialogHeader className="items-center pr-0">
              <DialogTitle className="font-heading text-lg font-semibold">{step.title}</DialogTitle>
              <DialogDescription className="text-sm text-muted-foreground">
                {step.description}
              </DialogDescription>
            </DialogHeader>
            <p aria-live="polite" role="status" className="min-h-5 text-sm font-medium text-destructive">
              {error}
            </p>
            <PinPad
              label={step.title}
              value={value}
              onChange={(v) => {
                setValue(v);
                if (error) setError(null);
              }}
              onSubmit={(v) => void submit(v)}
              disabled={busy}
              errorNonce={errorNonce}
            />
          </div>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
