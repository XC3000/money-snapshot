/**
 * Normalises thrown values (Error instances, Next.js server-action errors with
 * digests, Supabase/PostgREST error objects, or offline network failures) into
 * a human-readable reason string suitable for toasts and `activity_logs`.
 */

const GENERIC_NEXT_ACTION_ERROR =
  "An error occurred in the Server Components render";

function pickString(value: unknown): string | null {
  return typeof value === "string" && value.trim().length > 0
    ? value.trim()
    : null;
}

export interface ExtractErrorOptions {
  /** Override offline detection (primarily for unit tests). */
  isOnline?: boolean;
}

/** Extract a concise, non-empty human-readable failure reason from `err`. */
export function extractErrorReason(
  err: unknown,
  fallback: string,
  options?: ExtractErrorOptions,
): string {
  const isOnline =
    options?.isOnline ??
    (typeof navigator !== "undefined" && typeof navigator.onLine === "boolean"
      ? navigator.onLine
      : true);

  if (isOnline === false) {
    return "You appear to be offline — could not reach the server.";
  }

  let message: string | null = null;
  let causeMsg: string | null = null;
  let hint: string | null = null;
  let code: string | null = null;
  let digest: string | null = null;

  if (typeof err === "string") {
    message = pickString(err);
  } else if (err instanceof Error) {
    message = pickString(err.message);
    const anyErr = err as Error & {
      digest?: unknown;
      code?: unknown;
      hint?: unknown;
    };
    digest = pickString(anyErr.digest);
    code = pickString(anyErr.code);
    hint = pickString(anyErr.hint);
    if (err.cause instanceof Error) {
      causeMsg = pickString(err.cause.message);
    } else if (typeof err.cause === "string") {
      causeMsg = pickString(err.cause);
    }
  } else if (err && typeof err === "object") {
    const obj = err as Record<string, unknown>;
    message =
      pickString(obj.message) ??
      pickString(obj.error_description) ??
      pickString(obj.error) ??
      pickString(obj.reason);
    causeMsg = pickString(obj.details);
    hint = pickString(obj.hint);
    code = pickString(obj.code);
    digest = pickString(obj.digest);
  }

  // Next.js strips production Server Component/Action error messages and attaches a digest.
  if (message && message.startsWith(GENERIC_NEXT_ACTION_ERROR) && digest) {
    return `Server error while saving (ref ${digest}).`;
  }

  const base = message ?? causeMsg ?? fallback;
  const extras: string[] = [];

  if (causeMsg && causeMsg !== base && !base.includes(causeMsg)) {
    extras.push(causeMsg);
  }
  if (hint && !base.includes(hint)) {
    extras.push(hint);
  }
  if (code && !base.includes(code)) {
    extras.push(`code ${code}`);
  }
  if (digest && !base.includes(digest)) {
    extras.push(`ref ${digest}`);
  }

  return extras.length > 0 ? `${base} (${extras.join(" · ")})` : base;
}

/** Extract structured error metadata for `activity_logs.details`. */
export function extractErrorDetails(
  err: unknown,
  options?: ExtractErrorOptions,
): Record<string, unknown> {
  const details: Record<string, unknown> = {};
  const isOnline =
    options?.isOnline ??
    (typeof navigator !== "undefined" ? navigator.onLine : undefined);

  if (isOnline === false) {
    details.online = false;
  }

  if (err instanceof Error) {
    if (err.name && err.name !== "Error") {
      details.error_name = err.name;
    }
    const anyErr = err as Error & {
      digest?: unknown;
      code?: unknown;
      hint?: unknown;
    };
    const digest = pickString(anyErr.digest);
    const code = pickString(anyErr.code);
    const hint = pickString(anyErr.hint);
    if (digest) details.digest = digest;
    if (code) details.code = code;
    if (hint) details.hint = hint;
  } else if (err && typeof err === "object") {
    const obj = err as Record<string, unknown>;
    const code = pickString(obj.code);
    const digest = pickString(obj.digest);
    const hint = pickString(obj.hint);
    if (code) details.code = code;
    if (digest) details.digest = digest;
    if (hint) details.hint = hint;
  }

  return details;
}
