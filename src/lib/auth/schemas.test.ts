import { describe, expect, it } from "vitest";
import {
  emailSchema,
  inviteSchema,
  profileSchema,
  resetPasswordSchema,
  signInSchema,
  signUpSchema,
  toFieldErrors,
  workspaceSchema,
} from "./schemas";

function errorsOf(result: { success: boolean; error?: unknown }) {
  if (result.success) return {};
  return toFieldErrors(result.error as Parameters<typeof toFieldErrors>[0]);
}

describe("email normalisation", () => {
  it("trims and lowercases", () => {
    expect(emailSchema.parse({ email: "  Ada@Example.COM " })).toEqual({ email: "ada@example.com" });
  });

  it.each(["", "ada", "ada@", "@example.com", "ada@example", "a b@example.com"])("rejects %j", (email) => {
    expect(errorsOf(emailSchema.safeParse({ email }))).toEqual({ email: "Enter a valid email address" });
  });

  it("rejects emails over 320 characters", () => {
    const email = `${"a".repeat(64)}@${"b".repeat(252)}.com`;
    expect(emailSchema.safeParse({ email }).success).toBe(false);
  });
});

describe("signInSchema", () => {
  it("accepts any non-empty password (strength is a sign-up concern)", () => {
    expect(signInSchema.safeParse({ email: "a@b.co", password: "x" }).success).toBe(true);
  });

  it("requires a password", () => {
    expect(errorsOf(signInSchema.safeParse({ email: "a@b.co", password: "" }))).toEqual({
      password: "Enter your password",
    });
  });
});

describe("signUpSchema", () => {
  const valid = { fullName: "Ada Lovelace", email: "ada@example.com", password: "correct horse" };

  it("accepts a valid sign-up", () => {
    expect(signUpSchema.parse(valid)).toEqual(valid);
  });

  it("trims the name and rejects blanks", () => {
    expect(signUpSchema.parse({ ...valid, fullName: "  Ada  " }).fullName).toBe("Ada");
    expect(errorsOf(signUpSchema.safeParse({ ...valid, fullName: "   " }))).toEqual({ fullName: "Enter your name" });
  });

  it("enforces 8–72 character passwords (bcrypt's limit)", () => {
    expect(errorsOf(signUpSchema.safeParse({ ...valid, password: "1234567" }))).toEqual({
      password: "Use at least 8 characters",
    });
    expect(signUpSchema.safeParse({ ...valid, password: "12345678" }).success).toBe(true);
    expect(signUpSchema.safeParse({ ...valid, password: "x".repeat(72) }).success).toBe(true);
    expect(errorsOf(signUpSchema.safeParse({ ...valid, password: "x".repeat(73) }))).toEqual({
      password: "Use 72 characters or fewer",
    });
  });

  it("reports every invalid field at once", () => {
    expect(Object.keys(errorsOf(signUpSchema.safeParse({ fullName: "", email: "x", password: "" }))).sort()).toEqual([
      "email",
      "fullName",
      "password",
    ]);
  });
});

describe("resetPasswordSchema", () => {
  it("requires matching passwords and reports on confirm", () => {
    expect(resetPasswordSchema.safeParse({ password: "new password", confirm: "new password" }).success).toBe(true);
    expect(errorsOf(resetPasswordSchema.safeParse({ password: "new password", confirm: "new passw0rd" }))).toEqual({
      confirm: "Passwords don't match",
    });
  });

  it("still enforces the length rule", () => {
    expect(errorsOf(resetPasswordSchema.safeParse({ password: "short", confirm: "short" }))).toEqual({
      password: "Use at least 8 characters",
    });
  });
});

describe("profileSchema", () => {
  it("accepts a known role with or without a hiring plan", () => {
    expect(profileSchema.safeParse({ fullName: "Ada", hiringRole: "recruiter", hiringPlan: "" }).success).toBe(true);
    expect(profileSchema.safeParse({ fullName: "Ada", hiringRole: "founder", hiringPlan: "6–20 hires" }).success).toBe(
      true,
    );
  });

  it("rejects unknown roles and plans", () => {
    expect(errorsOf(profileSchema.safeParse({ fullName: "Ada", hiringRole: "ceo", hiringPlan: "" }))).toEqual({
      hiringRole: "Choose the closest match",
    });
    expect(profileSchema.safeParse({ fullName: "Ada", hiringRole: "founder", hiringPlan: "lots" }).success).toBe(false);
  });

  it("asks for a role when none is chosen", () => {
    expect(errorsOf(profileSchema.safeParse({ fullName: "Ada", hiringPlan: "" }))).toEqual({
      hiringRole: "Choose the closest match",
    });
  });
});

describe("workspaceSchema", () => {
  it("normalises the slug", () => {
    expect(workspaceSchema.parse({ name: " Harbor Labs ", slug: " Harbor-Labs " })).toEqual({
      name: "Harbor Labs",
      slug: "harbor-labs",
    });
  });

  it("surfaces slug problems on the slug field", () => {
    expect(errorsOf(workspaceSchema.safeParse({ name: "Acme", slug: "admin" }))).toEqual({
      slug: "That address is reserved. Try another.",
    });
    expect(errorsOf(workspaceSchema.safeParse({ name: "Acme", slug: "-acme" })).slug).toMatch(/lowercase/);
  });

  it("requires a name", () => {
    expect(errorsOf(workspaceSchema.safeParse({ name: "", slug: "acme" }))).toEqual({
      name: "Enter your company's name",
    });
  });
});

describe("inviteSchema", () => {
  it("ignores blank rows and normalises emails", () => {
    const parsed = inviteSchema.parse({
      invites: [
        { email: "", role: "recruiter" },
        { email: " Grace@Example.com ", role: "hiring_manager" },
      ],
    });
    expect(parsed.invites[1]).toEqual({ email: "grace@example.com", role: "hiring_manager" });
  });

  it("requires at least one email", () => {
    expect(errorsOf(inviteSchema.safeParse({ invites: [{ email: "", role: "recruiter" }] }))).toEqual({
      "invites.0.email": "Add at least one email, or skip for now",
    });
    expect(errorsOf(inviteSchema.safeParse({ invites: [] }))).toEqual({
      "invites.0.email": "Add at least one email, or skip for now",
    });
  });

  it("flags duplicates case-insensitively on the later row", () => {
    expect(
      errorsOf(
        inviteSchema.safeParse({
          invites: [
            { email: "grace@example.com", role: "recruiter" },
            { email: "linus@example.com", role: "recruiter" },
            { email: "GRACE@example.com", role: "admin" },
          ],
        }),
      ),
    ).toEqual({ "invites.2.email": "Already on the list" });
  });

  it("flags invalid emails on their own row", () => {
    expect(
      errorsOf(
        inviteSchema.safeParse({
          invites: [
            { email: "ok@example.com", role: "recruiter" },
            { email: "not-an-email", role: "recruiter" },
          ],
        }),
      ),
    ).toEqual({ "invites.1.email": "Enter a valid email address" });
  });

  it("does not allow inviting owners", () => {
    expect(inviteSchema.safeParse({ invites: [{ email: "a@b.co", role: "owner" }] }).success).toBe(false);
  });

  it("caps a batch at 20", () => {
    const invites = Array.from({ length: 21 }, (_, i) => ({ email: `p${i}@example.com`, role: "interviewer" }));
    expect(inviteSchema.safeParse({ invites }).success).toBe(false);
    expect(inviteSchema.safeParse({ invites: invites.slice(0, 20) }).success).toBe(true);
  });
});

describe("toFieldErrors", () => {
  it("keeps the first message per path and drops path-less issues", () => {
    const result = signUpSchema.safeParse({ fullName: "", email: "", password: "" });
    expect(result.success).toBe(false);
    const errors = toFieldErrors(result.error!);
    expect(errors.fullName).toBe("Enter your name");
    expect(Object.values(errors).every((m) => typeof m === "string")).toBe(true);

    const rootOnly = emailSchema.safeParse("not an object");
    expect(toFieldErrors(rootOnly.error!)).toEqual({});
  });
});
