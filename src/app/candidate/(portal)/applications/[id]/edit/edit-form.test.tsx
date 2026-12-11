// @vitest-environment jsdom
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { JobQuestion } from "@/lib/jobs/form-schema";

const update = vi.fn();
vi.mock("../../../../actions", () => ({ updateApplication: (...a: unknown[]) => update(...a) }));

const { EditApplicationForm, checkEdit } = await import("./edit-form");
type Values = Parameters<typeof checkEdit>[1];

const APP = "50b0df93-6172-43a4-9ef0-5b6c7d8e9fa0";

const QUESTIONS: JobQuestion[] = [
  { id: "why", label: "Why us?", type: "long_text", required: true, ai_fillable: false },
  { id: "visa", label: "Need a visa?", type: "yes_no", required: false, ai_fillable: true },
];

const INITIAL: Values = {
  fields: { full_name: "Ada", phone: "", location: "London", linkedin_url: "", github_url: "", portfolio_url: "" },
  answers: { why: "Because", visa: "" },
};

function renderForm() {
  return render(
    <EditApplicationForm
      applicationId={APP}
      orgName="Acme"
      email="ada@example.com"
      resumeFileName="ada.pdf"
      questions={QUESTIONS}
      initial={INITIAL}
      cancelHref={`/candidate/applications/${APP}`}
    />,
  );
}

beforeEach(() => update.mockReset().mockResolvedValue(undefined));

describe("checkEdit", () => {
  it("uses the apply form's rules", () => {
    expect(checkEdit(QUESTIONS, INITIAL)).toEqual({ fields: {}, answers: {} });
    const bad = checkEdit(QUESTIONS, {
      fields: { ...INITIAL.fields, full_name: "  ", github_url: "nope" },
      answers: { why: "", visa: "perhaps" },
    });
    expect(Object.keys(bad.fields).sort()).toEqual(["full_name", "github_url"]);
    expect(Object.keys(bad.answers).sort()).toEqual(["visa", "why"]);
  });
});

describe("EditApplicationForm", () => {
  it("shows the email as fixed and saves only once something changed", async () => {
    const user = userEvent.setup();
    renderForm();
    expect(screen.getByText("ada@example.com")).toBeTruthy();
    expect(screen.queryByRole("textbox", { name: "Email" })).toBeNull();

    const save = screen.getByRole("button", { name: "Save changes" }) as HTMLButtonElement;
    expect(save.disabled).toBe(true);

    await user.type(screen.getByLabelText("Phone"), "555 0100");
    await user.click(screen.getByLabelText("No"));
    expect(save.disabled).toBe(false);
    await user.click(save);

    await waitFor(() =>
      expect(update).toHaveBeenCalledWith({
        applicationId: APP,
        fields: { ...INITIAL.fields, phone: "555 0100" },
        answers: { why: "Because", visa: "no" },
      }),
    );
  });

  it("stops on invalid input and focuses the first problem", async () => {
    const user = userEvent.setup();
    renderForm();
    await user.clear(screen.getByLabelText(/Why us\?/));
    await user.click(screen.getByRole("button", { name: "Save changes" }));

    expect(await screen.findByText("This question is required.")).toBeTruthy();
    expect(document.activeElement?.id).toBe("edit-q-why");
    expect(update).not.toHaveBeenCalled();
  });

  it("shows what the server sends back", async () => {
    update.mockResolvedValue({ error: "This application is already closed." });
    const user = userEvent.setup();
    renderForm();
    await user.type(screen.getByLabelText("Location"), ", UK");
    await user.click(screen.getByRole("button", { name: "Save changes" }));
    expect((await screen.findByRole("alert")).textContent).toMatch(/already closed/);
  });
});
