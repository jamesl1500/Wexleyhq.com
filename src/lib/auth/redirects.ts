/**
 * Only allow same-site relative paths as post-auth destinations, so a crafted
 * ?next= can't bounce a freshly signed-in user to another site.
 */
export function safeNext(value: unknown, fallback = "/dashboard"): string {
  if (typeof value !== "string" || value.length === 0 || value.length > 512) return fallback;
  if (!value.startsWith("/") || value.startsWith("//") || value.startsWith("/\\")) return fallback;
  // Never send people back into the auth pages themselves.
  if (/^\/(login|signup|auth\/)/.test(value)) return fallback;
  return value;
}
