// @vitest-environment jsdom
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

const scheduleInterview = vi.fn();
const submitScorecard = vi.fn();
const cancelInterview = vi.fn();
const offerInterviewSlots = vi.fn();
vi.mock("../../actions/interviews", () => ({
  offerInterviewSlots: (...a: unknown[]) => offerInterviewSlots(...a),
  scheduleInterview: (...a: unknown[]) => scheduleInterview(...a),
  submitScorecard: (...a: unknown[]) => submitScorecard(...a),
  cancelInterview: (...a: unknown[]) => cancelInterview(...a),
}));

const { InterviewsPanel, ScheduleForm, ScorecardForm } = await import("./interviews");

const APP = "50b0df93-6172-43a4-9ef0-5b6c7d8e9fa0";
const team = [
  { id: "u1", name: "Sam Rivera", email: "sam@x.co", role: "recruiter" as const },
  { id: "u2", name: "Priya Shah", email: "priya@x.co", role: "interviewer" as const },
];

beforeEach(() => {
  scheduleInterview.mockReset().mockResolvedValue({ id: "iv1" });
  submitScorecard.mockReset().mockResolvedValue({});
  cancelInterview.mockReset().mockResolvedValue({});
  offerInterviewSlots.mockReset().mockResolvedValue({ id: "iv2" });
});

describe("ScheduleForm", () => {
  it("requires a panel, then sends an absolute time", async () => {
    const onDone = vi.fn();
    render(<ScheduleForm applicationId={APP} team={team} onDone={onDone} />);
    const user = userEvent.setup();

    await user.click(screen.getByRole("button", { name: "Schedule interview" }));
    expect((await screen.findByText("Choose at least one interviewer")).textContent).toBeTruthy();
    expect(scheduleInterview).not.toHaveBeenCalled();

    await user.click(screen.getByRole("checkbox", { name: /Priya Shah/ }));
    expect(screen.getByText("(1 selected)")).toBeTruthy();
    const when = screen.getByLabelText(/Date and time/) as HTMLInputElement;
    await user.clear(when);
    await user.type(when, "2026-12-15T15:30");
    await user.click(screen.getByRole("button", { name: "Schedule interview" }));

    await waitFor(() => expect(onDone).toHaveBeenCalledWith("Interview", false));
    expect(scheduleInterview).toHaveBeenCalledWith({
      applicationId: APP,
      title: "Interview",
      scheduledAt: new Date("2026-12-15T15:30").toISOString(),
      durationMinutes: 45,
      interviewerIds: ["u2"],
      meetingUrl: "",
      notifyCandidate: true,
      timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
    });
  });

  it("offers several times for the candidate to pick", async () => {
    const onDone = vi.fn();
    render(<ScheduleForm applicationId={APP} team={team} onDone={onDone} />);
    const user = userEvent.setup();
    await user.click(screen.getByText("Let the candidate choose"));
    expect(screen.queryByLabelText(/Date and time/)).toBeNull();
    expect(screen.getAllByLabelText(/^Time \d$/)).toHaveLength(3);

    await user.click(screen.getByRole("button", { name: "Remove time 3" }));
    const [first, second] = screen.getAllByLabelText(/^Time \d$/) as HTMLInputElement[];
    await user.clear(first);
    await user.type(first, "2026-12-15T15:30");
    await user.clear(second);
    await user.type(second, "2026-12-16T10:00");
    await user.click(screen.getByRole("checkbox", { name: /Sam Rivera/ }));
    await user.click(screen.getByRole("button", { name: "Send times to candidate" }));

    await waitFor(() => expect(onDone).toHaveBeenCalledWith("Interview", true));
    expect(scheduleInterview).not.toHaveBeenCalled();
    expect(offerInterviewSlots).toHaveBeenCalledWith({
      applicationId: APP,
      title: "Interview",
      slots: [new Date("2026-12-15T15:30").toISOString(), new Date("2026-12-16T10:00").toISOString()],
      durationMinutes: 45,
      interviewerIds: ["u1"],
      meetingUrl: "",
      timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
    });
  });

  it("won't offer the same time twice", async () => {
    render(<ScheduleForm applicationId={APP} team={team} onDone={vi.fn()} />);
    const user = userEvent.setup();
    await user.click(screen.getByText("Let the candidate choose"));
    const [first, second] = screen.getAllByLabelText(/^Time \d$/) as HTMLInputElement[];
    await user.clear(second);
    await user.type(second, first.value);
    await user.click(screen.getByRole("checkbox", { name: /Sam Rivera/ }));
    await user.click(screen.getByRole("button", { name: "Send times to candidate" }));
    expect(await screen.findByText("Each time can only be offered once")).toBeTruthy();
    expect(offerInterviewSlots).not.toHaveBeenCalled();
  });

  it("shows server field errors on the right field", async () => {
    scheduleInterview.mockResolvedValue({ fieldErrors: { scheduledAt: "Pick a date and time" } });
    render(<ScheduleForm applicationId={APP} team={team} onDone={vi.fn()} />);
    const user = userEvent.setup();
    await user.click(screen.getByRole("checkbox", { name: /Sam Rivera/ }));
    await user.click(screen.getByRole("button", { name: "Schedule interview" }));
    expect((await screen.findByRole("alert")).textContent).toBe("Pick a date and time");
  });
});

describe("ScorecardForm", () => {
  it("needs a recommendation, and sends ratings that can be cleared", async () => {
    const onDone = vi.fn();
    render(<ScorecardForm interviewId="iv1" existing={null} onDone={onDone} />);
    const user = userEvent.setup();

    await user.click(screen.getByRole("button", { name: "Submit scorecard" }));
    expect((await screen.findByText("Choose a recommendation")).textContent).toBeTruthy();

    const skills = screen.getByRole("radiogroup", { name: "Role skills" });
    await user.click(skills.querySelector('[aria-label="3 of 4"]')!);
    const comms = screen.getByRole("radiogroup", { name: "Communication" });
    await user.click(comms.querySelector('[aria-label="2 of 4"]')!);
    await user.click(comms.querySelector('[aria-label="2 of 4"]')!); // clicking again clears
    await user.click(screen.getByRole("radio", { name: "Strong yes" }));
    await user.type(screen.getByLabelText(/Notes/), "Great debugging.");
    await user.click(screen.getByRole("button", { name: "Submit scorecard" }));

    await waitFor(() => expect(onDone).toHaveBeenCalled());
    expect(submitScorecard).toHaveBeenCalledWith({
      interviewId: "iv1",
      ratings: { skills: 3, problem_solving: 0, communication: 0, collaboration: 0 },
      recommendation: "strong_yes",
      notes: "Great debugging.",
    });
  });

  it("starts from an existing scorecard", () => {
    render(
      <ScorecardForm
        interviewId="iv1"
        existing={{ id: "c1", author_id: "u2", authorName: "Priya", ratings: { skills: 4 }, recommendation: "no", notes: "Hmm", submitted_at: "2026-12-01T00:00:00Z" }}
        onDone={vi.fn()}
      />,
    );
    expect(screen.getByRole("radio", { name: "No" })).toHaveProperty("checked", true);
    expect(screen.getByRole("button", { name: "Update scorecard" })).toBeTruthy();
    expect(screen.getByRole("radiogroup", { name: "Role skills" }).querySelector('[aria-checked="true"]')?.getAttribute("aria-label")).toBe("4 of 4");
  });
});

describe("InterviewsPanel", () => {
  const interview = {
    id: "iv1",
    title: "Technical",
    scheduled_at: "2026-12-01T15:00:00Z",
    duration_minutes: 60,
    meeting_url: "https://meet.test/x",
    interviewers: [{ id: "u2", name: "Priya Shah" }],
    scorecards: [
      { id: "c1", author_id: "u2", authorName: "Priya Shah", ratings: { skills: 4, communication: 3 }, recommendation: "yes", notes: "Solid", submitted_at: "2026-12-01T17:00:00Z" },
    ],
  };

  it("summarises scorecards and lets the interviewer edit theirs", () => {
    render(
      <InterviewsPanel applicationId={APP} candidateName="Ada" interviews={[interview]} team={team} canSchedule={false} currentUserId="u2" now="2026-12-10T12:00:00Z" />,
    );
    expect(screen.getByText("1 scorecard:")).toBeTruthy();
    expect(screen.getByText("3.5 / 4")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Edit your scorecard" })).toBeTruthy();
    // Past interviews don't offer a join link; interviewers can't schedule or cancel.
    expect(screen.queryByRole("link", { name: /Join/ })).toBeNull();
    expect(screen.queryByRole("button", { name: /Schedule/ })).toBeNull();
    expect(screen.queryByRole("button", { name: "Cancel" })).toBeNull();
  });

  it("lets staff open the scheduler and cancel", async () => {
    const confirm = vi.spyOn(window, "confirm").mockReturnValue(true);
    render(
      <InterviewsPanel applicationId={APP} candidateName="Ada" interviews={[interview]} team={team} canSchedule currentUserId="u1" now="2026-12-10T12:00:00Z" />,
    );
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: "Cancel" }));
    await waitFor(() => expect(cancelInterview).toHaveBeenCalledWith("iv1", Intl.DateTimeFormat().resolvedOptions().timeZone));

    await user.click(screen.getByRole("button", { name: /Schedule/ }));
    expect(screen.getByRole("dialog", { name: "Schedule an interview" })).toBeTruthy();
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("dialog")).toBeNull();
    confirm.mockRestore();
  });
});
