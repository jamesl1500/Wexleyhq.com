import { describe, expect, it } from "vitest";
import { parseDescription, parseInline } from "./description";

describe("parseInline", () => {
  it("splits bold runs and leaves unclosed markers alone", () => {
    expect(parseInline("We use **TypeScript** daily")).toEqual([
      { text: "We use " },
      { text: "TypeScript", bold: true },
      { text: " daily" },
    ]);
    expect(parseInline("2 ** 3")).toEqual([{ text: "2 ** 3" }]);
  });
});

describe("parseDescription", () => {
  it("reads headings, paragraphs and both kinds of list", () => {
    const blocks = parseDescription(
      [
        "## About the role",
        "You'll own the billing system.",
        "It touches every customer.",
        "",
        "What you'll do:",
        "- Ship features",
        "* Review code",
        "• Mentor",
        "",
        "Process",
        "1. Intro call",
        "2) Take-home",
      ].join("\r\n"),
    );

    expect(blocks).toEqual([
      { type: "heading", text: "About the role" },
      {
        type: "paragraph",
        lines: [[{ text: "You'll own the billing system." }], [{ text: "It touches every customer." }]],
      },
      { type: "heading", text: "What you'll do" },
      { type: "list", ordered: false, items: [[{ text: "Ship features" }], [{ text: "Review code" }], [{ text: "Mentor" }]] },
      { type: "heading", text: "Process" },
      { type: "list", ordered: true, items: [[{ text: "Intro call" }], [{ text: "Take-home" }]] },
    ]);
  });

  it("does not treat sentences or mid-paragraph lines as headings", () => {
    const blocks = parseDescription("We are hiring.\nNote:\n\nThis is a sentence ending in a colon that is far too long to be a heading:");
    expect(blocks.map((b) => b.type)).toEqual(["paragraph", "paragraph"]);
  });

  it("starts a new list when bullets switch to numbers", () => {
    const blocks = parseDescription("- one\n1. two");
    expect(blocks).toEqual([
      { type: "list", ordered: false, items: [[{ text: "one" }]] },
      { type: "list", ordered: true, items: [[{ text: "two" }]] },
    ]);
  });

  it("returns nothing for blank text", () => {
    expect(parseDescription("  \n\n ")).toEqual([]);
  });
});
