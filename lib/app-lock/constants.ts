/** iOS "Require Passcode"-style relock choices (seconds). */
export const RELOCK_OPTIONS = [
  { seconds: 0, label: "Immediately" },
  { seconds: 60, label: "After 1 minute" },
  { seconds: 300, label: "After 5 minutes" },
  { seconds: 900, label: "After 15 minutes" },
  { seconds: 3600, label: "After 1 hour" },
  { seconds: 14400, label: "After 4 hours" },
] as const;

export type RelockSeconds = (typeof RELOCK_OPTIONS)[number]["seconds"];

export const DEFAULT_RELOCK_SECONDS: RelockSeconds = 60;

export function isRelockSeconds(value: number): value is RelockSeconds {
  return RELOCK_OPTIONS.some((o) => o.seconds === value);
}

export function relockLabel(seconds: number): string {
  return RELOCK_OPTIONS.find((o) => o.seconds === seconds)?.label ?? "After 1 minute";
}

export const UNLOCK_COOKIE = "paisa_unlock";
export const LOCK_STATE_COOKIE = "paisa_lock_state";
export const CHALLENGE_COOKIE = "paisa_lock_challenge";

/**
 * Server-side idle backstop: the unlock token slides forward on every app
 * request and expires after max(relock, 15 min) without one, even if the
 * client never got to lock (app killed, JS disabled).
 */
export const SERVER_IDLE_FLOOR_SECONDS = 15 * 60;
/** How long the proxy trusts its cached copy of the lock settings. */
export const LOCK_STATE_TTL_SECONDS = 5 * 60;
/** A sign-in this recent counts as an unlock for its session. */
export const FRESH_SIGNIN_SECONDS = 5 * 60;
export const CHALLENGE_TTL_SECONDS = 5 * 60;
/** "Locked" markers outlive any unlock so a fresh sign-in can't auto-unlock. */
export const LOCKED_MARKER_TTL_SECONDS = 7 * 24 * 60 * 60;

export function unlockTtlSeconds(relockSeconds: number): number {
  return Math.max(relockSeconds, SERVER_IDLE_FLOOR_SECONDS);
}

/** Paths reachable while the app is locked. */
export function isLockExemptPath(pathname: string): boolean {
  return (
    pathname === "/lock" ||
    pathname.startsWith("/api/app-lock/") ||
    pathname === "/offline" ||
    pathname === "/login" ||
    pathname.startsWith("/auth/")
  );
}
