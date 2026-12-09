"use server";

import { updateTag } from "next/cache";
import {
  generateAuthenticationOptions,
  generateRegistrationOptions,
  verifyAuthenticationResponse,
  verifyRegistrationResponse,
  type AuthenticationResponseJSON,
  type PublicKeyCredentialCreationOptionsJSON,
  type PublicKeyCredentialRequestOptionsJSON,
  type RegistrationResponseJSON,
} from "@simplewebauthn/server";
import { isoBase64URL } from "@simplewebauthn/server/helpers";
import { z } from "zod";
import { userTags } from "@/lib/data/cache-tags";
import { DEFAULT_RELOCK_SECONDS, isRelockSeconds } from "@/lib/app-lock/constants";
import {
  clearAppLockCookies,
  getRelyingParty,
  setChallengeCookie,
  setLockStateCookie,
  setLockedCookie,
  setUnlockedCookie,
  takeChallenge,
} from "@/lib/app-lock/server-cookies";
import { getAppLockSecret } from "@/lib/app-lock/tokens";
import { createClient } from "@/lib/supabase/server";

const pinSchema = z.string().regex(/^\d{4,6}$/, "PIN must be 4–6 digits.");

export interface PinCheckResult {
  ok: boolean;
  error?: string;
  attemptsLeft?: number;
  /** ISO time until which PIN entry is paused. */
  lockedUntil?: string | null;
}

export interface AppLockOverview {
  enabled: boolean;
  relockSeconds: number;
  hasPin: boolean;
  /** Signed in within 10 min: PIN can be changed / lock disabled without the PIN. */
  recentAuth: boolean;
  configured: boolean;
  passkeys: {
    id: string;
    credentialId: string;
    deviceLabel: string | null;
    createdAt: string;
    lastUsedAt: string | null;
  }[];
}

type StatusRow = {
  enabled: boolean;
  relock_after_seconds: number;
  has_pin: boolean;
  locked_until: string | null;
  recent_auth: boolean;
};

type CheckRow = { ok: boolean; attempts_left: number; locked_until: string | null };

async function getContext() {
  const supabase = await createClient();
  const { data, error } = await supabase.auth.getClaims();
  const claims = data?.claims;
  if (error || !claims?.sub) return null;
  return {
    supabase,
    uid: claims.sub as string,
    sid: typeof claims.session_id === "string" ? claims.session_id : "",
    email: typeof claims.email === "string" ? claims.email : null,
  };
}

type Ctx = NonNullable<Awaited<ReturnType<typeof getContext>>>;

async function getStatus(ctx: Ctx): Promise<StatusRow | null> {
  const { data, error } = await ctx.supabase.rpc("get_app_lock_status");
  if (error) return null;
  return ((Array.isArray(data) ? data[0] : data) as StatusRow | undefined) ?? null;
}

function firstRow(data: unknown): CheckRow | null {
  return ((Array.isArray(data) ? data[0] : data) as CheckRow | undefined) ?? null;
}

function pinFailure(row: CheckRow | null, fallback = "Wrong PIN."): PinCheckResult {
  if (row?.locked_until && new Date(row.locked_until) > new Date()) {
    return {
      ok: false,
      error: "Too many attempts. Try again shortly.",
      attemptsLeft: 0,
      lockedUntil: row.locked_until,
    };
  }
  return {
    ok: false,
    error: fallback,
    attemptsLeft: row?.attempts_left,
    lockedUntil: null,
  };
}

function notConfigured(): PinCheckResult | null {
  return getAppLockSecret()
    ? null
    : { ok: false, error: "App lock isn't configured on the server (APP_LOCK_SECRET)." };
}

function invalidateProfile(uid: string) {
  updateTag(userTags.profile(uid));
  updateTag(userTags.shell(uid));
}

// ---------------------------------------------------------------------------
// Status
// ---------------------------------------------------------------------------

export async function getAppLockOverviewAction(): Promise<AppLockOverview | null> {
  const ctx = await getContext();
  if (!ctx) return null;
  const status = await getStatus(ctx);
  const { data: passkeys } = await ctx.supabase
    .from("app_lock_passkeys")
    .select("id, credential_id, device_label, created_at, last_used_at")
    .eq("user_id", ctx.uid)
    .order("created_at", { ascending: true });

  return {
    enabled: Boolean(status?.enabled),
    relockSeconds: status?.relock_after_seconds ?? DEFAULT_RELOCK_SECONDS,
    hasPin: Boolean(status?.has_pin),
    recentAuth: Boolean(status?.recent_auth),
    configured: Boolean(getAppLockSecret()),
    passkeys: (passkeys ?? []).map((p) => ({
      id: p.id,
      credentialId: p.credential_id,
      deviceLabel: p.device_label,
      createdAt: p.created_at,
      lastUsedAt: p.last_used_at,
    })),
  };
}

// ---------------------------------------------------------------------------
// Lock / unlock
// ---------------------------------------------------------------------------

export async function unlockWithPinAction(pin: string): Promise<PinCheckResult> {
  const misconfigured = notConfigured();
  if (misconfigured) return misconfigured;
  if (!pinSchema.safeParse(pin).success) return { ok: false, error: "Enter your PIN." };
  const ctx = await getContext();
  if (!ctx) return { ok: false, error: "You're signed out. Sign in again." };

  const { data, error } = await ctx.supabase.rpc("verify_app_lock_pin", { pin });
  if (error) return { ok: false, error: "Couldn't check the PIN. Try again." };
  const row = firstRow(data);
  if (!row?.ok) return pinFailure(row);

  const status = await getStatus(ctx);
  const relock = status?.relock_after_seconds ?? DEFAULT_RELOCK_SECONDS;
  await setUnlockedCookie(ctx.uid, ctx.sid, relock);
  await setLockStateCookie(ctx.uid, true, relock);
  return { ok: true };
}

export async function lockNowAction(): Promise<void> {
  const ctx = await getContext();
  if (ctx) await setLockedCookie(ctx.uid, ctx.sid);
}

/** Called on sign-out so the next account on this browser starts clean. */
export async function clearAppLockOnSignOutAction(): Promise<void> {
  await clearAppLockCookies();
}

// ---------------------------------------------------------------------------
// Settings
// ---------------------------------------------------------------------------

export async function enableAppLockAction(
  pin: string,
  confirmPin: string,
  relockSeconds: number = DEFAULT_RELOCK_SECONDS,
): Promise<PinCheckResult> {
  const misconfigured = notConfigured();
  if (misconfigured) return misconfigured;
  if (!pinSchema.safeParse(pin).success) return { ok: false, error: "PIN must be 4–6 digits." };
  if (pin !== confirmPin) return { ok: false, error: "PINs don't match." };
  if (!isRelockSeconds(relockSeconds)) return { ok: false, error: "Pick a lock delay." };
  const ctx = await getContext();
  if (!ctx) return { ok: false, error: "You're signed out." };

  const { error } = await ctx.supabase.rpc("enable_app_lock", {
    new_pin: pin,
    relock_seconds: relockSeconds,
  });
  if (error) {
    return {
      ok: false,
      error: error.message.includes("already_enabled")
        ? "App lock is already on."
        : "Couldn't turn on app lock.",
    };
  }
  // This device stays unlocked; other devices pick it up within 5 minutes.
  await setUnlockedCookie(ctx.uid, ctx.sid, relockSeconds);
  await setLockStateCookie(ctx.uid, true, relockSeconds);
  invalidateProfile(ctx.uid);
  return { ok: true };
}

export async function changeAppLockPinAction(
  currentPin: string,
  newPin: string,
  confirmPin: string,
): Promise<PinCheckResult> {
  if (!pinSchema.safeParse(newPin).success) {
    return { ok: false, error: "New PIN must be 4–6 digits." };
  }
  if (newPin !== confirmPin) return { ok: false, error: "New PINs don't match." };
  const ctx = await getContext();
  if (!ctx) return { ok: false, error: "You're signed out." };

  const { data, error } = await ctx.supabase.rpc("change_app_lock_pin", {
    current_pin: currentPin,
    new_pin: newPin,
  });
  if (error) return { ok: false, error: "Couldn't change the PIN." };
  const row = firstRow(data);
  if (!row?.ok) return pinFailure(row, "Current PIN is wrong.");
  invalidateProfile(ctx.uid);
  return { ok: true };
}

export async function disableAppLockAction(pin: string): Promise<PinCheckResult> {
  const ctx = await getContext();
  if (!ctx) return { ok: false, error: "You're signed out." };

  const { data, error } = await ctx.supabase.rpc("disable_app_lock", { pin });
  if (error) return { ok: false, error: "Couldn't turn off app lock." };
  const row = firstRow(data);
  if (!row?.ok) return pinFailure(row);

  const status = await getStatus(ctx);
  await setLockStateCookie(ctx.uid, false, status?.relock_after_seconds ?? 60);
  invalidateProfile(ctx.uid);
  return { ok: true };
}

export async function setRelockAction(seconds: number): Promise<PinCheckResult> {
  if (!isRelockSeconds(seconds)) return { ok: false, error: "Pick a lock delay." };
  const ctx = await getContext();
  if (!ctx) return { ok: false, error: "You're signed out." };

  const { error } = await ctx.supabase.rpc("set_app_lock_relock", { seconds });
  if (error) return { ok: false, error: "Couldn't save the lock delay." };
  const status = await getStatus(ctx);
  if (status?.enabled) {
    await setLockStateCookie(ctx.uid, true, seconds);
    await setUnlockedCookie(ctx.uid, ctx.sid, seconds);
  }
  invalidateProfile(ctx.uid);
  return { ok: true };
}

// ---------------------------------------------------------------------------
// Passkeys (Face ID / Touch ID / fingerprint)
// ---------------------------------------------------------------------------

export async function passkeyRegisterOptionsAction(): Promise<
  { ok: true; options: PublicKeyCredentialCreationOptionsJSON } | { ok: false; error: string }
> {
  if (!getAppLockSecret()) return { ok: false, error: "App lock isn't configured." };
  const ctx = await getContext();
  if (!ctx) return { ok: false, error: "You're signed out." };
  const status = await getStatus(ctx);
  if (!status?.enabled) return { ok: false, error: "Turn on app lock first." };

  const { data: existing } = await ctx.supabase
    .from("app_lock_passkeys")
    .select("credential_id, transports")
    .eq("user_id", ctx.uid);
  const { rpID } = await getRelyingParty();

  const options = await generateRegistrationOptions({
    rpName: "Paisa",
    rpID,
    userName: ctx.email ?? ctx.uid,
    userDisplayName: ctx.email ?? "Paisa user",
    userID: new TextEncoder().encode(ctx.uid),
    attestationType: "none",
    excludeCredentials: (existing ?? []).map((c) => ({
      id: c.credential_id,
      transports: (c.transports ?? []) as AuthenticatorTransport[],
    })),
    authenticatorSelection: {
      authenticatorAttachment: "platform",
      residentKey: "preferred",
      userVerification: "required",
    },
  });
  await setChallengeCookie(ctx.uid, "register", options.challenge);
  return { ok: true, options };
}

export async function passkeyRegisterVerifyAction(
  response: RegistrationResponseJSON,
  pin: string,
  deviceLabel: string,
): Promise<PinCheckResult & { credentialId?: string }> {
  const ctx = await getContext();
  if (!ctx) return { ok: false, error: "You're signed out." };
  const expectedChallenge = await takeChallenge(ctx.uid, "register");
  if (!expectedChallenge) return { ok: false, error: "Setup timed out. Try again." };
  const { rpID, origin } = await getRelyingParty();

  let verification;
  try {
    verification = await verifyRegistrationResponse({
      response,
      expectedChallenge,
      expectedOrigin: origin,
      expectedRPID: rpID,
      requireUserVerification: true,
    });
  } catch {
    return { ok: false, error: "This device's biometrics couldn't be verified." };
  }
  if (!verification.verified) {
    return { ok: false, error: "This device's biometrics couldn't be verified." };
  }

  const { credential } = verification.registrationInfo;
  const { data, error } = await ctx.supabase.rpc("add_app_lock_passkey", {
    pin,
    p_credential_id: credential.id,
    p_public_key: isoBase64URL.fromBuffer(credential.publicKey),
    p_counter: credential.counter,
    p_transports: credential.transports ?? [],
    p_device_label: deviceLabel.trim().slice(0, 60) || "This device",
  });
  if (error) return { ok: false, error: "Couldn't save this device." };
  const row = firstRow(data);
  if (!row?.ok) return pinFailure(row);
  invalidateProfile(ctx.uid);
  return { ok: true, credentialId: credential.id };
}

export async function passkeyAuthOptionsAction(): Promise<
  { ok: true; options: PublicKeyCredentialRequestOptionsJSON } | { ok: false; error: string }
> {
  if (!getAppLockSecret()) return { ok: false, error: "App lock isn't configured." };
  const ctx = await getContext();
  if (!ctx) return { ok: false, error: "You're signed out." };
  const { data: passkeys } = await ctx.supabase
    .from("app_lock_passkeys")
    .select("credential_id, transports")
    .eq("user_id", ctx.uid);
  if (!passkeys || passkeys.length === 0) {
    return { ok: false, error: "No Face ID / fingerprint set up yet." };
  }
  const { rpID } = await getRelyingParty();
  const options = await generateAuthenticationOptions({
    rpID,
    userVerification: "required",
    allowCredentials: passkeys.map((p) => ({
      id: p.credential_id,
      transports: (p.transports ?? []) as AuthenticatorTransport[],
    })),
  });
  await setChallengeCookie(ctx.uid, "auth", options.challenge);
  return { ok: true, options };
}

export async function passkeyAuthVerifyAction(
  response: AuthenticationResponseJSON,
): Promise<PinCheckResult> {
  const ctx = await getContext();
  if (!ctx) return { ok: false, error: "You're signed out." };
  const expectedChallenge = await takeChallenge(ctx.uid, "auth");
  if (!expectedChallenge) return { ok: false, error: "That took too long. Try again." };

  const { data: passkey } = await ctx.supabase
    .from("app_lock_passkeys")
    .select("id, credential_id, public_key, counter, transports")
    .eq("user_id", ctx.uid)
    .eq("credential_id", response.id)
    .maybeSingle();
  if (!passkey) return { ok: false, error: "This device isn't registered. Use your PIN." };

  const { rpID, origin } = await getRelyingParty();
  let verification;
  try {
    verification = await verifyAuthenticationResponse({
      response,
      expectedChallenge,
      expectedOrigin: origin,
      expectedRPID: rpID,
      requireUserVerification: true,
      credential: {
        id: passkey.credential_id,
        publicKey: isoBase64URL.toBuffer(passkey.public_key),
        counter: Number(passkey.counter),
        transports: (passkey.transports ?? []) as AuthenticatorTransport[],
      },
    });
  } catch {
    return { ok: false, error: "Biometric check failed. Use your PIN." };
  }
  if (!verification.verified) {
    return { ok: false, error: "Biometric check failed. Use your PIN." };
  }

  await ctx.supabase
    .from("app_lock_passkeys")
    .update({
      counter: verification.authenticationInfo.newCounter,
      last_used_at: new Date().toISOString(),
    })
    .eq("id", passkey.id);

  const status = await getStatus(ctx);
  if (!status?.enabled) return { ok: true };
  await setUnlockedCookie(ctx.uid, ctx.sid, status.relock_after_seconds);
  await setLockStateCookie(ctx.uid, true, status.relock_after_seconds);
  return { ok: true };
}

export async function removePasskeyAction(id: string): Promise<PinCheckResult> {
  if (!z.string().uuid().safeParse(id).success) return { ok: false, error: "Invalid device." };
  const ctx = await getContext();
  if (!ctx) return { ok: false, error: "You're signed out." };
  const { error } = await ctx.supabase
    .from("app_lock_passkeys")
    .delete()
    .eq("id", id)
    .eq("user_id", ctx.uid);
  if (error) return { ok: false, error: "Couldn't remove this device." };
  invalidateProfile(ctx.uid);
  return { ok: true };
}
