// @vitest-environment jsdom
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

const respond = vi.fn();
vi.mock("../../../actions", () => ({ respondToInterview: (...a: unknown[]) => respond(...a) }));

const { InterviewResponse } = await import("./interview-response");

const IV = "83e3a2c6-94a5-46d7-8123-8e9fa0b1c2d3";

beforeEach(() => respond.mockReset().mockResolvedValue({}));

describe("InterviewResponse", () => {
  it("confirms in one click", async () => {
    const user = userEvent.setup();
    render(<InterviewResponse interviewId={IV} response={null} note={null} />);
    await user.click(screen.getByRole("button", { name: "Yes, I'll be there" }));
    expect(respond).toHaveBeenCalledWith({ interviewId: IV, response: "confirmed", note: "" });
  });

  it("asks for another time with a note, showing server errors", async () => {
    respond.mockResolvedValueOnce({ fieldErrors: { note: "Tell the team which days and times work for you" } });
    const user = userEvent.setup();
    render(<InterviewResponse interviewId={IV} response={null} note={null} />);

    await user.click(screen.getByRole("button", { name: "Ask for another time" }));
    await user.click(screen.getByRole("button", { name: "Send to the team" }));
    expect(await screen.findByText("Tell the team which days and times work for you")).toBeTruthy();

    await user.type(screen.getByLabelText("Which days and times work for you?"), "Thursday morning");
    await user.click(screen.getByRole("button", { name: "Send to the team" }));
    await waitFor(() =>
      expect(respond).toHaveBeenLastCalledWith({ interviewId: IV, response: "reschedule_requested", note: "Thursday morning" }),
    );
  });

  it("shows an earlier answer and lets the candidate change it", async () => {
    const user = userEvent.setup();
    render(<InterviewResponse interviewId={IV} response="reschedule_requested" note="Mornings only" />);
    expect(screen.getByRole("status").textContent).toContain("You asked for another time.");
    expect(screen.getByText("“Mornings only”")).toBeTruthy();

    await user.click(screen.getByRole("button", { name: "Change" }));
    await user.click(screen.getByRole("button", { name: "Yes, I'll be there" }));
    expect(respond).toHaveBeenCalledWith({ interviewId: IV, response: "confirmed", note: "" });
  });

  it("shows other errors", async () => {
    respond.mockResolvedValue({ error: "This interview has already started" });
    const user = userEvent.setup();
    render(<InterviewResponse interviewId={IV} response={null} note={null} />);
    await user.click(screen.getByRole("button", { name: "Yes, I'll be there" }));
    expect((await screen.findByRole("alert")).textContent).toContain("already started");
  });
});
