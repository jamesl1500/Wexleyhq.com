/**
 * Job descriptions are plain text typed or pasted by recruiters. This turns them
 * into simple blocks (headings, paragraphs, lists) so the careers page reads
 * well, without ever rendering HTML from the text.
 *
 * Understood:
 *   "## Heading" / "# Heading"  → heading
 *   A short line ending in ":" on its own, or followed by a list → heading
 *   "- item", "* item", "• item" → bullet list
 *   "1. item", "1) item"         → numbered list
 *   **bold**                     → bold (inline)
 *   Blank lines separate paragraphs.
 */

export type Inline = { text: string; bold?: boolean };

export type Block =
  | { type: "heading"; text: string }
  | { type: "paragraph"; lines: Inline[][] }
  | { type: "list"; ordered: boolean; items: Inline[][] };

const BULLET = /^\s*[-*•]\s+(.*)$/;
const NUMBERED = /^\s*\d{1,2}[.)]\s+(.*)$/;
const MD_HEADING = /^\s*#{1,4}\s+(.*)$/;

/** Split **bold** runs. Unclosed markers are left as plain text. */
export function parseInline(text: string): Inline[] {
  const parts: Inline[] = [];
  const re = /\*\*(.+?)\*\*/g;
  let last = 0;
  for (let m = re.exec(text); m; m = re.exec(text)) {
    if (m.index > last) parts.push({ text: text.slice(last, m.index) });
    parts.push({ text: m[1], bold: true });
    last = m.index + m[0].length;
  }
  if (last < text.length) parts.push({ text: text.slice(last) });
  return parts.length ? parts : [{ text }];
}

function looksLikeHeading(line: string, next: string | undefined): boolean {
  const t = line.trim();
  if (t.length === 0 || t.length > 60 || BULLET.test(t) || NUMBERED.test(t)) return false;
  if (/[.!?]$/.test(t)) return false;
  const nextIsList = next !== undefined && (BULLET.test(next) || NUMBERED.test(next));
  return t.endsWith(":") ? next === undefined || nextIsList || next.trim() === "" : nextIsList;
}

export function parseDescription(raw: string): Block[] {
  const lines = raw.replace(/\r\n?/g, "\n").split("\n");
  const blocks: Block[] = [];
  let para: Inline[][] = [];
  let list: { ordered: boolean; items: Inline[][] } | null = null;

  const flushPara = () => {
    if (para.length) blocks.push({ type: "paragraph", lines: para });
    para = [];
  };
  const flushList = () => {
    if (list) blocks.push({ type: "list", ...list });
    list = null;
  };

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const trimmed = line.trim();
    const next = lines[i + 1];

    if (!trimmed) {
      flushPara();
      flushList();
      continue;
    }

    const md = MD_HEADING.exec(line);
    if (md) {
      flushPara();
      flushList();
      blocks.push({ type: "heading", text: md[1].trim().replace(/:$/, "") });
      continue;
    }

    const bullet = BULLET.exec(line);
    const numbered = bullet ? null : NUMBERED.exec(line);
    if (bullet || numbered) {
      flushPara();
      const ordered = Boolean(numbered);
      if (list && list.ordered !== ordered) flushList();
      list ??= { ordered, items: [] };
      list.items.push(parseInline((bullet ?? numbered)![1].trim()));
      continue;
    }

    flushList();
    // A heading only when it stands alone (not mid-paragraph).
    if (para.length === 0 && looksLikeHeading(line, next)) {
      blocks.push({ type: "heading", text: trimmed.replace(/:$/, "") });
      continue;
    }
    para.push(parseInline(trimmed));
  }
  flushPara();
  flushList();
  return blocks;
}
