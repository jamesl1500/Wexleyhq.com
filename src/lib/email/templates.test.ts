import { describe, expect, it } from "vitest";
import { esc, safeColor, safeHref } from "./html";
import { buildIcs } from "./ics";
import { EMAIL_SAMPLES } from "./samples";
import { applicationReceived, applicationRejected, formatWhen, interviewScheduled, interviewSlotsOffered, teamInvite } from "./templates";

describe("email templates", () => {
  it.each(Object.entries(EMAIL_SAMPLES))("%s renders a complete email", (_name, sample) => {
    const email = sample.render();
    expect(email.subject.length).toBeGreaterThan(5);
    expect(email.subject).not.toMatch(/[\r\n]/);
    for (const part of [email.subject, email.html, email.text]) {
      expect(part).not.toMatch(/undefined|null|\[object Object\]|NaN/);
    }
    expect(email.html).toMatch(/^<!DOCTYPE html>/);
    expect(email.text.trim().length).toBeGreaterThan(20);
  });

  it("escapes everything people type", () => {
    const email = applicationReceived({
      candidateName: `<img src=x onerror="alert(1)">`,
      orgName: `Acme & "Sons"`,
      jobTitle: "<script>alert(1)</script>",
      careersUrl: "javascript:alert(1)",
      portalUrl: "https://wexleyhq.com/candidate",
    });
    expect(email.html).not.toContain("<script>");
    expect(email.html).not.toContain("<img src=x");
    expect(email.html).toContain("Acme &amp; &quot;Sons&quot;");
    expect(email.html).not.toContain("javascript:");
    // Plain text isn't HTML, so it keeps the raw characters.
    expect(email.text).toContain("Acme & \"Sons\"");
  });

  it("keeps subjects on one line", () => {
    const email = teamInvite({ inviterName: "Eve\r\nBcc: x@y.z", orgName: "Acme", role: "admin", acceptUrl: "https://x.co/i/t", expiresInDays: 14 });
    expect(email.subject).toBe("Eve Bcc: x@y.z invited you to join Acme on Wexley");
    expect(email.html).toContain("as an <strong>admin</strong>");
  });

  it("writes interview times in the scheduler's zone, falling back to UTC", () => {
    const at = new Date("2026-12-15T19:00:00Z");
    expect(formatWhen(at, "America/New_York")).toBe("Tuesday, December 15, 2026 at 2:00 PM EST");
    expect(formatWhen(at, "Nowhere/Land")).toBe("Tuesday, December 15, 2026 at 7:00 PM UTC");
  });

  it("only offers the candidate a join button when there's a link", () => {
    const base = {
      audience: "candidate" as const,
      recipientName: "Ada",
      candidateName: "Ada",
      orgName: "Acme",
      jobTitle: "Engineer",
      interviewTitle: "Intro",
      start: new Date("2026-12-15T19:00:00Z"),
      durationMinutes: 90,
      timeZone: "UTC",
      interviewerNames: ["Grace Hopper", "Alan Turing", "Ken Thompson"],
    };
    const withLink = interviewScheduled({ ...base, meetingUrl: "https://meet.example.com/x" });
    expect(withLink.html).toContain("Join the meeting");
    expect(withLink.text).toContain("With: Grace Hopper, Alan Turing and Ken Thompson");
    expect(withLink.text).toContain("Length: 1 hour 30 minutes");

    const without = interviewScheduled({ ...base, meetingUrl: null });
    expect(without.html).not.toContain("Join the meeting");
    expect(without.text).toContain("Where: Details to follow");
  });
});

describe("interviewSlotsOffered", () => {
  it("lists each time in the scheduler's zone and links to the portal", () => {
    const email = interviewSlotsOffered({
      candidateName: "Ada Lovelace",
      orgName: "Acme",
      jobTitle: "Engineer",
      interviewTitle: "Intro call",
      slots: [new Date("2026-12-15T19:00:00Z"), new Date("2026-12-16T15:30:00Z")],
      durationMinutes: 30,
      timeZone: "America/New_York",
      interviewerNames: ["Grace", "Alan"],
      portalUrl: "https://wexleyhq.com/candidate/applications/a1",
    });
    expect(email.subject).toBe("Pick a time: Intro call with Acme");
    expect(email.text).toContain("Hi Ada,");
    expect(email.text).toContain("- Tuesday, December 15, 2026 at 2:00 PM EST");
    expect(email.text).toContain("- Wednesday, December 16, 2026 at 10:30 AM EST");
    expect(email.text).toContain("with Grace and Alan");
    expect(email.html).toContain('href="https://wexleyhq.com/candidate/applications/a1"');
  });
});

describe("company logo", () => {
  const base = {
    candidateName: "Ada Lovelace",
    orgName: "Acme",
    jobTitle: "Engineer",
    careersUrl: "https://wexleyhq.com/jobs/acme",
    portalUrl: "https://wexleyhq.com/candidate",
  };

  it("shows the logo in the header instead of the initial", () => {
    const html = applicationReceived({ ...base, logoUrl: "https://proj.supabase.co/storage/v1/object/public/org-branding/a/logo.png" }).html;
    expect(html).toContain('<img src="https://proj.supabase.co/storage/v1/object/public/org-branding/a/logo.png"');
  });

  it("ignores anything but an https URL", () => {
    for (const logoUrl of ["javascript:alert(1)", "http://insecure.example/logo.png", null]) {
      expect(applicationReceived({ ...base, logoUrl }).html).not.toContain("<img");
    }
  });
});

describe("applicationRejected", () => {
  const base = {
    candidateName: "Ada Lovelace",
    orgName: "Acme",
    jobTitle: "Engineer",
    careersUrl: "https://wexleyhq.com/jobs/acme",
  };

  it("greets the candidate and fills the workspace's message", () => {
    const email = applicationRejected({ ...base, message: "Thanks for applying for {job_title}.\n\nWe chose someone else at {company}." });
    expect(email.subject).toContain("Acme");
    expect(email.text).toContain("Hi Ada,");
    expect(email.text).toContain("Thanks for applying for Engineer.");
    expect(email.text).toContain("We chose someone else at Acme.");
    expect(email.text).toContain("https://wexleyhq.com/jobs/acme");
    expect(email.html).toContain("<p");
  });

  it("escapes what the workspace wrote", () => {
    const email = applicationRejected({ ...base, message: "<script>alert(1)</script> {first_name}" });
    expect(email.html).not.toContain("<script>");
    expect(email.html).toContain("&lt;script&gt;");
  });

  it("never mentions the internal reason", () => {
    const email = applicationRejected({ ...base, message: "Thanks." });
    expect(email.text).not.toMatch(/reason|category/i);
  });
});

describe("html helpers", () => {
  it("escapes, and only allows web links and hex colors", () => {
    expect(esc(`<a href="x">'&'</a>`)).toBe("&lt;a href=&quot;x&quot;&gt;&#39;&amp;&#39;&lt;/a&gt;");
    expect(safeHref("https://x.co/a?b=1&c=2")).toBe("https://x.co/a?b=1&amp;c=2");
    expect(safeHref("data:text/html,hi")).toBe("#");
    expect(safeColor("#4f46e5")).toBe("#4f46e5");
    expect(safeColor("red;background:url(x)")).toBe("#1c1917");
  });
});

describe("buildIcs", () => {
  const event = {
    uid: "interview-1@wexleyhq.com",
    start: new Date("2026-12-15T19:00:00Z"),
    durationMinutes: 45,
    title: "Intro, with; Acme",
    description: "Line one\nLine two",
    location: "https://meet.example.com/x",
    organizer: { name: 'Acme "HQ"', email: "notifications@wexleyhq.com" },
    attendees: [{ name: "Ada", email: "ada@example.com" }],
    method: "REQUEST" as const,
    sequence: 0,
    now: new Date("2026-12-10T00:00:00Z"),
  };

  it("writes a valid UTC event with escaped text", () => {
    const ics = buildIcs(event);
    expect(ics).toContain("METHOD:REQUEST\r\n");
    expect(ics).toContain("DTSTART:20261215T190000Z\r\n");
    expect(ics).toContain("DTEND:20261215T194500Z\r\n");
    expect(ics).toContain("SUMMARY:Intro\\, with\\; Acme\r\n");
    expect(ics).toContain("DESCRIPTION:Line one\\nLine two\r\n");
    expect(ics).toContain('ORGANIZER;CN="Acme HQ":mailto:notifications@wexleyhq.com');
    expect(ics.endsWith("END:VCALENDAR\r\n")).toBe(true);
  });

  it("folds long lines and cancels with a higher sequence", () => {
    const ics = buildIcs({ ...event, description: "x".repeat(200), method: "CANCEL", sequence: 1 });
    for (const line of ics.split("\r\n")) expect(new TextEncoder().encode(line).length).toBeLessThanOrEqual(75);
    expect(ics).toContain("STATUS:CANCELLED");
    expect(ics).toContain("SEQUENCE:1");
  });
});
