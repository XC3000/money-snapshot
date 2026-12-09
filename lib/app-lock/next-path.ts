/** Only same-app relative paths; never back to /lock, never protocol-relative. */
export function sanitizeNextPath(raw: unknown): string {
  if (typeof raw !== "string" || !raw.startsWith("/")) return "/dashboard";
  if (raw.startsWith("//") || raw.startsWith("/\\")) return "/dashboard";
  if (raw === "/lock" || raw.startsWith("/lock?") || raw.startsWith("/api/")) return "/dashboard";
  if (/[\u0000-\u001f]/.test(raw)) return "/dashboard";
  return raw;
}
