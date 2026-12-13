import { afterEach, describe, expect, it, vi } from "vitest";
import { privacy } from "./content/privacy";
import { terms } from "./content/terms";
import { legal, legalPagesVisible } from "./legal";

afterEach(() => {
  vi.unstubAllEnvs();
});

function strings(value: unknown): string[] {
  if (typeof value === "string") return [value];
  return value && typeof value === "object" ? Object.values(value).flatMap(strings) : [];
}

describe.each([privacy, terms])("$title", (doc) => {
  it("has unique section anchors", () => {
    const ids = doc.sections.map((s) => s.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("only links inside the site or to email", () => {
    const hrefs = [...JSON.stringify(doc).matchAll(/\]\(([^)]+)\)/g)].map((m) => m[1]);
    expect(hrefs.length).toBeGreaterThan(0);
    for (const href of hrefs) expect(href).toMatch(/^(\/|mailto:)/);
  });

  it("can't be published with a placeholder left in it or without a date", () => {
    if (!legal.published) return;
    // Checked string by string: JSON.stringify of a table's rows contains "[[" by itself.
    expect(strings(doc).filter((text) => /\[\[|\]\]/.test(text))).toEqual([]);
    expect(legal.effectiveDate).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });
});

describe("section references in the terms", () => {
  it.each([
    [7, "acceptable-use"],
    [8, "candidates"],
    [14, "claims"],
  ])("section %i is %s", (n, id) => {
    expect(terms.sections[n - 1].id).toBe(id);
  });
});

describe("legalPagesVisible", () => {
  it("hides drafts on the live site only", () => {
    vi.stubEnv("VERCEL_ENV", "production");
    expect(legalPagesVisible()).toBe(legal.published);
    vi.stubEnv("VERCEL_ENV", "preview");
    expect(legalPagesVisible()).toBe(true);
  });
});
