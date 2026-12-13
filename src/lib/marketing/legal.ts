/**
 * The privacy policy and terms. Both are DRAFTS until a lawyer has approved them.
 *
 * To publish:
 *   1. Fill in the values below and every other [[placeholder]] in
 *      content/privacy.ts and content/terms.ts (a test fails if one is left).
 *   2. Set `effectiveDate`, then `published: true`.
 *
 * Until then the pages don't exist in production, carry a draft banner
 * everywhere else, and nothing links to them.
 */
export const legal = {
  published: true as boolean,
  /** YYYY-MM-DD. The date this version takes effect. */
  effectiveDate: "2026-12-12" as string | null,
  /** The registered company behind Wexley. */
  entity: "Foundry Frame LLC",
  address: "228 Mariners Circle, H, Sheffield Lake, OH 44053",
  /** For example "the State of Delaware". */
  governingLaw: "Ohio",
  /** For example "New Castle County, Delaware". */
  courts: "Lorain County, Ohio",
  contactEmail: "hello@wexleyhq.com",
};

/** Text may use **bold**, [links](/path) and [[placeholders]]. */
export type LegalBlock =
  | { type: "p"; text: string }
  | { type: "h3"; text: string }
  | { type: "ul"; items: string[] }
  | { type: "table"; head: string[]; rows: string[][] };

export type LegalSection = { id: string; title: string; blocks: LegalBlock[] };

export type LegalDocument = {
  title: string;
  description: string;
  path: string;
  /** The short version, above the sections. */
  summary: string[];
  sections: LegalSection[];
};

export const p = (text: string): LegalBlock => ({ type: "p", text });
export const h3 = (text: string): LegalBlock => ({ type: "h3", text });
export const ul = (...items: string[]): LegalBlock => ({ type: "ul", items });
export const table = (head: string[], ...rows: string[][]): LegalBlock => ({ type: "table", head, rows });

/** Drafts can be read locally and on preview deployments, never on the live site. */
export function legalPagesVisible(): boolean {
  return legal.published || process.env.VERCEL_ENV !== "production";
}

export const legalLinks = [
  { href: "/privacy", label: "Privacy" },
  { href: "/terms", label: "Terms" },
];
