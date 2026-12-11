// @vitest-environment jsdom
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { emptyJob, JobForm } from "./job-form";

function setup(action = vi.fn().mockResolvedValue({})) {
  render(<JobForm action={action} submitLabel="Save draft" cancelHref="/dashboard/jobs" />);
  return { user: userEvent.setup(), action };
}

describe("JobForm", () => {
  it("validates in the browser before calling the server", async () => {
    const { user, action } = setup();
    await user.type(screen.getByLabelText("Minimum (yearly)"), "150000");
    await user.type(screen.getByLabelText("Maximum (yearly)"), "abc");
    await user.click(screen.getByRole("button", { name: "Save draft" }));

    expect(await screen.findByText("Give the role a title")).toBeTruthy();
    expect(screen.getByText("Enter a whole number, like 120000")).toBeTruthy();
    expect(action).not.toHaveBeenCalled();
  });

  it("adds a multiple-choice question and requires options", async () => {
    const { user, action } = setup();
    await user.type(screen.getByLabelText("Job title"), "Designer");
    await user.click(screen.getByRole("button", { name: "+ Add question" }));
    await user.type(screen.getByLabelText("Question"), "Preferred tool");
    await user.selectOptions(screen.getByLabelText("Answer type"), "single_select");
    await user.type(screen.getByLabelText("Options (one per line)"), "Figma");
    await user.click(screen.getByRole("button", { name: "Save draft" }));

    expect(await screen.findByText("Add at least two options, one per line")).toBeTruthy();
    expect(action).not.toHaveBeenCalled();

    await user.type(screen.getByLabelText("Options (one per line)"), "{enter}Sketch");
    await user.click(screen.getByRole("button", { name: "Save draft" }));
    await waitFor(() => expect(action).toHaveBeenCalledTimes(1));
    // Raw form values go to the server, which validates them again.
    expect(action.mock.calls[0][0]).toEqual({
      ...emptyJob,
      title: "Designer",
      questions: [{ id: "", label: "Preferred tool", type: "single_select", required: false, aiFillable: true, options: "Figma\nSketch" }],
    });
  });

  it("adds common legal questions once, and saves self-identification settings", async () => {
    const { user, action } = setup();
    await user.type(screen.getByLabelText("Job title"), "Designer");
    await user.click(screen.getByRole("button", { name: "+ Work authorization" }));
    expect((screen.getByRole("button", { name: "✓ Work authorization" }) as HTMLButtonElement).disabled).toBe(true);

    const requireResponse = screen.getByLabelText(/Require a response/) as HTMLInputElement;
    expect(requireResponse.disabled).toBe(true);
    await user.click(screen.getByLabelText("Gender"));
    await user.click(screen.getByLabelText("Disability status"));
    expect(requireResponse.disabled).toBe(false);
    await user.click(requireResponse);

    await user.click(screen.getByRole("button", { name: "Save draft" }));
    await waitFor(() => expect(action).toHaveBeenCalledTimes(1));
    const sent = action.mock.calls[0][0];
    expect(sent.questions).toEqual([
      {
        id: "",
        label: "Are you legally authorized to work in the country where this job is located?",
        type: "yes_no",
        required: true,
        aiFillable: false,
        options: "",
      },
    ]);
    expect(sent.demographics).toEqual({ fields: ["gender", "disability_status"], requireResponse: true });
  });

  it("reorders and removes questions", async () => {
    const { user } = setup();
    await user.click(screen.getByRole("button", { name: "+ Add question" }));
    await user.click(screen.getByRole("button", { name: "+ Add question" }));
    const [first, second] = screen.getAllByLabelText("Question") as HTMLInputElement[];
    await user.type(first, "One");
    await user.type(second, "Two");

    await user.click(screen.getByRole("button", { name: "Move question 2 up" }));
    expect((screen.getAllByLabelText("Question") as HTMLInputElement[]).map((i) => i.value)).toEqual(["Two", "One"]);

    await user.click(screen.getByRole("button", { name: "Remove question 1" }));
    expect((screen.getAllByLabelText("Question") as HTMLInputElement[]).map((i) => i.value)).toEqual(["One"]);
  });

  it("shows server errors on fields and in an alert", async () => {
    const { user } = setup(vi.fn().mockResolvedValue({ error: "We couldn't create that job. Please try again." }));
    await user.type(screen.getByLabelText("Job title"), "Designer");
    await user.click(screen.getByRole("button", { name: "Save draft" }));
    expect((await screen.findByRole("alert")).textContent).toMatch(/couldn't create/);
  });
});
