// @vitest-environment jsdom
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, expect, it, vi } from "vitest";

const draft = vi.fn();
vi.mock("@/app/dashboard/actions/applications", () => ({ draftRejectionFeedback: (...a: unknown[]) => draft(...a) }));
const { RejectDialog } = await import("./reject-dialog");

const criteria = [
  { key: "skills" as const, label: "Role skills", average: 2 },
  { key: "problem_solving" as const, label: "Problem solving", average: 2.5 },
  { key: "communication" as const, label: "Communication", average: 3 },
];
const onConfirm = vi.fn();
const show = (over: object = {}) =>
  render(<RejectDialog open who="Ada" onClose={() => {}} onConfirm={onConfirm} feedback={{ applicationId: "app", criteria }} {...over} />);

beforeEach(() => {
  draft.mockReset().mockResolvedValue({ note: "You explained things well." });
  onConfirm.mockReset();
});

const reject = () => screen.getByRole("button", { name: /^Reject/ });

it("won't send an AI draft until someone has approved it", async () => {
  const user = userEvent.setup();
  show();
  await user.selectOptions(screen.getByLabelText("Reason"), "skills");
  await user.click(screen.getByRole("button", { name: /Add feedback/ }));
  expect((screen.getByRole("button", { name: "Draft with AI" }) as HTMLButtonElement).disabled).toBe(true);
  await user.click(screen.getByRole("checkbox", { name: /Role skills/ }));
  await user.click(screen.getByRole("checkbox", { name: /Problem solving/ }));
  expect((screen.getByRole("checkbox", { name: /Communication/ }) as HTMLInputElement).disabled).toBe(true);
  await user.type(screen.getByLabelText(/What did you see/), "Clear, but slow");
  await user.click(screen.getByRole("button", { name: "Draft with AI" }));
  expect(draft).toHaveBeenCalledWith({ applicationId: "app", criteria: ["skills", "problem_solving"], detail: "Clear, but slow" });
  await screen.findByDisplayValue("You explained things well.");

  await user.click(reject());
  expect(onConfirm).not.toHaveBeenCalled();
  expect(screen.getByRole("alert").textContent).toMatch(/tick the box/);

  await user.click(screen.getByRole("checkbox", { name: /fair and accurate/ }));
  await user.click(reject());
  expect(onConfirm).toHaveBeenCalledWith({ category: "skills", reason: "", timing: "tomorrow", feedback: "You explained things well.", feedbackAi: true });
});

it("sends a note they wrote themselves without the extra step, and none without an email", async () => {
  const user = userEvent.setup();
  show();
  await user.selectOptions(screen.getByLabelText("Reason"), "skills");
  await user.click(screen.getByRole("button", { name: /Add feedback/ }));
  await user.type(screen.getByLabelText(/What they.ll read/), "My words");
  await user.click(reject());
  expect(onConfirm).toHaveBeenLastCalledWith(expect.objectContaining({ feedback: "My words", feedbackAi: false }));
  await user.click(screen.getByRole("radio", { name: /Don't email/ }));
  await user.click(reject());
  expect(onConfirm).toHaveBeenLastCalledWith({ category: "skills", reason: "", timing: "none" });
});

it("shows why a draft failed and keeps what was typed", async () => {
  const user = userEvent.setup();
  draft.mockResolvedValue({ error: "Reads as personal" });
  show();
  await user.click(screen.getByRole("button", { name: /Add feedback/ }));
  await user.click(screen.getByRole("checkbox", { name: /Role skills/ }));
  await user.type(screen.getByLabelText(/What did you see/), "hm");
  await user.click(screen.getByRole("button", { name: "Draft with AI" }));
  expect((await screen.findByRole("alert")).textContent).toBe("Reads as personal");
  expect(screen.getByDisplayValue("hm")).toBeTruthy();
});

it("isn't offered in bulk or without scorecards", () => {
  const { unmount } = show({ count: 3 });
  expect(screen.queryByRole("button", { name: /Add feedback/ })).toBeNull();
  unmount();
  show({ feedback: { applicationId: "app", criteria: [] } });
  expect(screen.queryByRole("button", { name: /Add feedback/ })).toBeNull();
});
