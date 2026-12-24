// @vitest-environment jsdom
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { JobQuestion } from "@/lib/jobs/form-schema";
import { ApplyForm } from "./apply-form";

const h = vi.hoisted(() => ({ upload: vi.fn() }));
vi.mock("@/lib/supabase/client", () => ({
  createClient: () => ({ storage: { from: () => ({ uploadToSignedUrl: h.upload }) } }),
}));

const JOB = "0b6b8a4e-1c2d-4e5f-8a9b-0c1d2e3f4a5b";
const RESUME = "1b6b8a4e-1c2d-4e5f-8a9b-0c1d2e3f4a5b";

const questions: JobQuestion[] = [
  { id: "years", label: "Years of experience", type: "number", required: true, ai_fillable: true },
  { id: "why", label: "Why us?", type: "long_text", required: false, ai_fillable: false },
];

type Reply = { status?: number; body: unknown };
let replies: Record<string, Reply>;
// The init argument is read back through fetchMock.mock.calls.
const fetchMock = vi.fn<(url: string, init?: RequestInit) => Promise<Response>>(async (url) => {
  const reply = replies[url] ?? { status: 500, body: {} };
  return new Response(JSON.stringify(reply.body), { status: reply.status ?? 200 });
});

function sentBody(url: string) {
  const call = fetchMock.mock.calls.find(([u]) => u === url);
  return call ? JSON.parse(String(call[1]?.body)) : undefined;
}

function setup() {
  render(
    <ApplyForm jobId={JOB} questions={questions} orgName="Acme" jobTitle="Engineer" careersHref="/jobs/acme" />,
  );
  return userEvent.setup();
}

const input = (label: string) => screen.getByLabelText(label, { exact: false }) as HTMLInputElement;

async function fillRequired(user: ReturnType<typeof userEvent.setup>) {
  await user.type(input("Full name"), "Ada Lovelace");
  await user.type(input("Email"), "ada@example.com");
  await user.type(input("Years of experience"), "5");
}

describe("ApplyForm self-identification", () => {
  beforeEach(() => {
    replies = { "/api/apply/submit": { status: 201, body: { applicationId: "app-1" } } };
    vi.stubGlobal("fetch", fetchMock);
    localStorage.clear();
  });
  afterEach(() => vi.unstubAllGlobals());

  it("asks only what the job enables, requires a response when set, and never drafts the answers", async () => {
    render(
      <ApplyForm
        jobId={JOB}
        questions={questions}
        demographics={{ fields: ["gender", "veteran_status"], require_response: true }}
        orgName="Acme"
        jobTitle="Engineer"
        careersHref="/jobs/acme"
      />,
    );
    const user = userEvent.setup();
    expect(screen.getByText("Voluntary self-identification")).toBeTruthy();
    expect(screen.queryByText("Disability status")).toBeNull();

    await fillRequired(user);
    await user.click(screen.getAllByLabelText("I don't wish to answer")[0]);
    await user.click(screen.getByRole("button", { name: "Submit application" }));
    expect((await screen.findAllByText("Choose an option, or “I don't wish to answer”.")).length).toBeGreaterThan(0);
    expect(sentBody("/api/apply/submit")).toBeUndefined();

    await user.click(screen.getByLabelText("I am not a protected veteran"));
    await user.click(screen.getByRole("button", { name: "Submit application" }));
    await waitFor(() => expect(sentBody("/api/apply/submit")).toBeTruthy());
    expect(sentBody("/api/apply/submit").demographics).toEqual({ gender: "declined", veteran_status: "not_protected_veteran" });
    expect(JSON.stringify(localStorage)).not.toContain("not_protected_veteran");
  });
});

describe("ApplyForm", () => {
  beforeEach(() => {
    localStorage.clear();
    replies = { "/api/apply/submit": { status: 201, body: { applicationId: "app-1" } } };
    vi.stubGlobal("fetch", fetchMock);
    h.upload.mockResolvedValue({ error: null });
  });
  afterEach(() => vi.unstubAllGlobals());

  it("checks the form in the browser before sending", async () => {
    const user = setup();
    await user.type(input("Email"), "not-an-email");
    await user.click(screen.getByRole("button", { name: "Submit application" }));

    const summary = await screen.findByRole("alert");
    expect(summary.textContent).toContain("Full name: Enter your name");
    expect(summary.textContent).toContain("Email: Enter a valid email");
    expect(summary.textContent).toContain("Years of experience: This question is required.");
    expect(input("Full name").getAttribute("aria-invalid")).toBe("true");
    expect(document.activeElement).toBe(input("Full name"));
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("fills only empty fields from the resume and marks them", async () => {
    replies["/api/apply/upload-url"] = { body: { resumeId: RESUME, path: "p", token: "t" } };
    replies["/api/apply/parse"] = {
      body: {
        fields: { full_name: "From Resume", email: "resume@example.com", location: "Berlin" },
        answers: { years: "7" },
        prefilled: ["full_name", "email", "location", "q:years"],
      },
    };
    const user = setup();
    await user.type(input("Full name"), "Ada Lovelace");

    const file = new File(["%PDF-1.4"], "cv.pdf", { type: "application/pdf" });
    await user.upload(screen.getByLabelText("Resume file"), file);

    expect(await screen.findByText("Filled in 3 fields. Please check them below.")).toBeTruthy();
    expect(input("Full name").value).toBe("Ada Lovelace");
    expect(input("Email").value).toBe("resume@example.com");
    expect(input("Years of experience").value).toBe("7");
    expect(screen.getAllByText("From your resume")).toHaveLength(3);

    // Editing a filled field means the candidate owns it now.
    await user.clear(input("Location"));
    await user.type(input("Location"), "Paris");
    expect(screen.getAllByText("From your resume")).toHaveLength(2);

    await user.click(screen.getByRole("button", { name: "Submit application" }));
    await screen.findByText("Application sent");
    expect(sentBody("/api/apply/submit")).toMatchObject({
      resumeId: RESUME,
      fields: { full_name: "Ada Lovelace", email: "resume@example.com", location: "Paris" },
      answers: { years: "7", why: "" },
      aiPrefilled: expect.arrayContaining(["email", "q:years"]),
    });
    expect(sentBody("/api/apply/submit").aiPrefilled).toHaveLength(2);
  });

  it("takes a Word file the browser reports no type for", async () => {
    replies["/api/apply/upload-url"] = { body: { resumeId: RESUME, path: "p", token: "t" } };
    replies["/api/apply/parse"] = { body: { fields: {}, answers: {}, prefilled: [] } };
    const user = userEvent.setup({ applyAccept: false });
    setup();
    await user.upload(screen.getByLabelText("Resume file"), new File(["x"], "CV.DOCX", { type: "" }));
    await screen.findByText(/Attached/);
    expect(sentBody("/api/apply/upload-url").mimeType).toBe(
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    );
  });

  it("sends the source the candidate arrived with", async () => {
    sessionStorage.setItem("wexley:source:acme", "linkedin");
    replies["/api/apply/submit"] = { status: 201, body: { applicationId: "app-1" } };
    const user = setup();
    await fillRequired(user);
    await user.click(screen.getByRole("button", { name: "Submit application" }));
    await waitFor(() => expect(sentBody("/api/apply/submit")?.source).toBe("linkedin"));
    sessionStorage.clear();
  });

  it("rejects unsupported files without uploading", async () => {
    const user = userEvent.setup({ applyAccept: false });
    render(<ApplyForm jobId={JOB} questions={[]} orgName="Acme" jobTitle="Engineer" careersHref="/jobs/acme" />);
    await user.upload(screen.getByLabelText("Resume file"), new File(["x"], "cv.png", { type: "image/png" }));
    expect(screen.getByText("Upload a PDF or Word (.docx) file.")).toBeTruthy();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("shows server errors on the fields they belong to", async () => {
    replies["/api/apply/submit"] = {
      status: 400,
      body: { error: "Some details need attention", details: { fields: { email: "Use a work email" }, answers: { years: "Too many" } } },
    };
    const user = setup();
    await fillRequired(user);
    await user.click(screen.getByRole("button", { name: "Submit application" }));

    const summary = await screen.findByRole("alert");
    expect(summary.textContent).toContain("Some details need attention");
    expect(summary.textContent).toContain("Email: Use a work email");
    expect(summary.textContent).toContain("Years of experience: Too many");
    await waitFor(() => expect(document.activeElement).toBe(input("Email")));
  });

  it("shows a plain message when already applied", async () => {
    replies["/api/apply/submit"] = { status: 409, body: { error: "You've already applied to this job with that email." } };
    const user = setup();
    await fillRequired(user);
    await user.click(screen.getByRole("button", { name: "Submit application" }));
    expect((await screen.findByRole("alert")).textContent).toContain("already applied");
  });

  it("restores a saved draft and can start over", async () => {
    localStorage.setItem(
      `wexley:apply:${JOB}`,
      JSON.stringify({ savedAt: Date.now(), fields: { full_name: "Saved Name" }, answers: { q_why: "Because" } }),
    );
    const user = setup();

    expect(await screen.findByText(/We restored the answers/)).toBeTruthy();
    expect(input("Full name").value).toBe("Saved Name");
    expect((screen.getByLabelText("Why us?") as HTMLTextAreaElement).value).toBe("Because");
    expect(screen.getByText("7 / 5,000")).toBeTruthy();

    await user.click(screen.getByRole("button", { name: "Start over" }));
    expect(input("Full name").value).toBe("");
    expect(localStorage.getItem(`wexley:apply:${JOB}`)).toBeNull();
  });

  it("saves a draft while typing and clears it after sending", async () => {
    const user = setup();
    await user.type(input("Full name"), "Ada");
    await waitFor(() => expect(localStorage.getItem(`wexley:apply:${JOB}`)).toContain("Ada"));

    await user.type(input("Full name"), " Lovelace");
    await user.type(input("Email"), "ada@example.com");
    await user.type(input("Years of experience"), "5");
    await user.click(screen.getByRole("button", { name: "Submit application" }));

    expect(await screen.findByText("Application sent")).toBeTruthy();
    expect(screen.getByText(/Any updates go to ada@example.com/)).toBeTruthy();
    expect(screen.getByRole("link", { name: "See other roles at Acme" }).getAttribute("href")).toBe("/jobs/acme");
    await new Promise((r) => setTimeout(r, 500));
    expect(localStorage.getItem(`wexley:apply:${JOB}`)).toBeNull();
  });
});
