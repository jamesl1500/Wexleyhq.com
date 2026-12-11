/**
 * Only allow same-site relative paths as post-auth destinations, so a crafted
 * ?next= can't bounce a freshly signed-in user to another site.
 */
export function safeNext(value: unknown, fallback = "/dashboard"): string {
  if (typeof value !== "string" || value.length === 0 || value.length > 512) return fallback;
  // Control characters (tab, newline…) are stripped by the URL parser, which
  // would turn "/\t/evil.com" into "//evil.com".
  if (/[\u0000-\u001f\u007f]/.test(value)) return fallback;
  if (!value.startsWith("/") || value.startsWith("//") || value.startsWith("/\\")) return fallback;
  // Belt and braces: whatever the browser makes of it must stay on this site.
  const base = "https://wexley.invalid";
  let resolved: URL;
  try {
    resolved = new URL(value, base);
  } catch {
    return fallback;
  }
  if (resolved.origin !== base) return fallback;
  // Never send people back into the auth pages themselves.
  if (/^\/(login|signup|auth\/)/.test(resolved.pathname)) return fallback;
  return value;
}
