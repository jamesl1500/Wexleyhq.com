/**
 * Building blocks for transactional email HTML. Email clients ignore <style>
 * blocks unevenly and don't support flexbox, so this is table layout with inline
 * styles. Every interpolated value goes through esc(): names, job titles and
 * answers are typed by candidates and recruiters.
 */

export function esc(value: string | number | null | undefined): string {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/** Only http(s) links make it into an email; anything else becomes "#". */
export function safeHref(url: string): string {
  try {
    const u = new URL(url);
    return u.protocol === "https:" || u.protocol === "http:" ? esc(u.toString()) : "#";
  } catch {
    return "#";
  }
}

const FONT = "-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif";
export const INK = "#1c1917";
const MUTED = "#57534e";
const FAINT = "#a8a29e";
const LINE = "#e7e5e4";

/** Accent colors come from the org's branding; fall back to ink if one looks off. */
export function safeColor(hex: string | null | undefined): string {
  return hex && /^#[0-9a-f]{6}$/i.test(hex) ? hex : INK;
}

export function heading(text: string): string {
  return `<h1 style="margin:0 0 12px;font-size:22px;line-height:1.3;font-weight:600;color:${INK};letter-spacing:-0.01em">${esc(text)}</h1>`;
}

/** A paragraph of trusted markup: callers escape their own values. */
export function para(html: string, opts: { muted?: boolean; small?: boolean } = {}): string {
  const size = opts.small ? "13px" : "15px";
  const color = opts.muted ? MUTED : INK;
  return `<p style="margin:0 0 16px;font-size:${size};line-height:1.6;color:${color}">${html}</p>`;
}

export function button(label: string, href: string, accent: string = INK): string {
  return `<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:8px 0 24px"><tr><td style="border-radius:8px;background:${safeColor(accent)}"><a href="${safeHref(href)}" target="_blank" style="display:inline-block;padding:12px 22px;font-family:${FONT};font-size:15px;font-weight:600;color:#ffffff;text-decoration:none;border-radius:8px">${esc(label)}</a></td></tr></table>`;
}

/** A label/value list, e.g. interview details. Values are trusted markup. */
export function details(rows: [label: string, valueHtml: string][]): string {
  const body = rows
    .map(
      ([label, value], i) =>
        `<tr><td style="padding:10px 0;${i ? `border-top:1px solid ${LINE};` : ""}font-size:13px;color:${MUTED};width:120px;vertical-align:top">${esc(label)}</td><td style="padding:10px 0;${i ? `border-top:1px solid ${LINE};` : ""}font-size:14px;color:${INK};vertical-align:top">${value}</td></tr>`,
    )
    .join("");
  return `<table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="margin:4px 0 24px;border-collapse:collapse">${body}</table>`;
}

/** Numbered "what happens next" steps. */
export function steps(items: [title: string, body: string][]): string {
  const rows = items
    .map(
      ([title, body], i) =>
        `<tr><td style="padding:0 12px 14px 0;vertical-align:top;width:24px"><div style="width:24px;height:24px;border-radius:12px;background:#f5f5f4;color:${MUTED};font-size:12px;font-weight:600;line-height:24px;text-align:center">${i + 1}</div></td><td style="padding:0 0 14px;vertical-align:top"><div style="font-size:14px;font-weight:600;color:${INK}">${esc(title)}</div><div style="font-size:14px;line-height:1.5;color:${MUTED}">${esc(body)}</div></td></tr>`,
    )
    .join("");
  return `<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:4px 0 16px">${rows}</table>`;
}

export function divider(): string {
  return `<div style="height:1px;background:${LINE};margin:8px 0 20px"></div>`;
}

export type LayoutOptions = {
  /** Shown in the inbox list after the subject; never visible in the body. */
  preheader: string;
  /** Name in the header: the hiring company for candidate emails, Wexley otherwise. */
  brand: string;
  accent?: string;
  /** The company's logo (an https URL), shown in place of the initial. */
  logoUrl?: string | null;
  body: string;
  /** Short line under the card explaining why they got this email. */
  footer: string;
};

export function layout({ preheader, brand, accent, logoUrl, body, footer }: LayoutOptions): string {
  const color = safeColor(accent);
  const initial = esc(brand.trim().charAt(0).toUpperCase() || "W");
  const logo = logoUrl && safeHref(logoUrl).startsWith("https://") ? safeHref(logoUrl) : null;
  const mark = logo
    ? `<td style="width:28px;height:28px"><img src="${logo}" width="28" height="28" alt="" style="display:block;width:28px;height:28px;border-radius:7px;object-fit:contain;background:#ffffff"></td>`
    : `<td style="width:28px;height:28px;border-radius:7px;background:${color};color:#ffffff;font-size:14px;font-weight:700;text-align:center;line-height:28px">${initial}</td>`;
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="light">
<meta name="supported-color-schemes" content="light">
<title>${esc(preheader)}</title>
</head>
<body style="margin:0;padding:0;background:#f5f5f4;font-family:${FONT};-webkit-font-smoothing:antialiased">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent">${esc(preheader)}&#8204;&nbsp;&#8204;&nbsp;&#8204;&nbsp;&#8204;&nbsp;&#8204;&nbsp;&#8204;&nbsp;</div>
<table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="background:#f5f5f4">
<tr><td align="center" style="padding:32px 16px">
<table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="max-width:560px">
<tr><td style="padding:0 4px 16px">
<table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr>
${mark}
<td style="padding-left:10px;font-size:15px;font-weight:600;color:${INK}">${esc(brand)}</td>
</tr></table>
</td></tr>
<tr><td style="background:#ffffff;border-radius:12px;border:1px solid ${LINE};border-top:3px solid ${color};padding:32px 32px 16px;font-family:${FONT}">
${body}
</td></tr>
<tr><td style="padding:20px 8px 0;font-size:12px;line-height:1.6;color:${FAINT};text-align:center">
${esc(footer)}<br>Sent by Wexley, the hiring platform.
</td></tr>
</table>
</td></tr>
</table>
</body>
</html>`;
}
