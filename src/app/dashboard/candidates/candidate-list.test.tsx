// @vitest-environment jsdom
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ move: vi.fn(), moveMany: vi.fn(), reject: vi.fn(), save: vi.fn(), remove: vi.fn() }));
vi.mock("../actions/applications", () => ({
  moveApplication: h.move,
  moveApplications: h.moveMany,
  rejectApplications: h.reject,
}));
vi.mock("../actions/views", () => ({ saveView: h.save, deleteView: h.remove }));

const { CandidateList } = await import("./candidate-list");
const { SavedViews } = await import("./saved-views");
const { ToastProvider } = await import("@/components/dashboard/toast");

const rows = [
  {
    id: "c1",
    full_name: "Ada Lovelace",
    email: "ada@x.co",
    location: "London",
    created_at: "2026-12-01T00:00:00Z",
    applications: [{ id: "a1", stageId: "s1", jobTitle: "Engineer", stageName: "Applied", stageKind: "applied" as const }],
  },
  {
    id: "c2",
    full_name: "=Grace Hopper",
    email: "grace@x.co",
    location: null,
    created_at: "2026-12-02T00:00:00Z",
    applications: [{ id: "a2", stageId: "s9", jobTitle: "Designer", stageName: "Phone screen", stageKind: "screen" as const }],
  },
];

const list = () =>
  render(
    <ToastProvider>
      <CandidateList rows={rows} now="2026-12-10T12:00:00Z" canAct rejectPreview={{ message: "Thanks for {job_title}.", company: "Acme" }} />
    </ToastProvider>,
  );

beforeEach(() => {
  for (const fn of Object.values(h)) fn.mockReset();
  h.move.mockResolvedValue({});
});

describe("CandidateList", () => {
  it("moves the selected candidates' latest applications, with an undo", async () => {
    h.moveMany.mockResolvedValue({ moved: ["a1"] });
    list();
    const user = userEvent.setup();
    await user.click(screen.getByLabelText("Select everyone on this page"));
    expect(screen.getByText("2 candidates selected")).toBeTruthy();
    await user.selectOptions(screen.getByLabelText("Move to stage"), "interview");
    await waitFor(() => expect(h.moveMany).toHaveBeenCalledWith({ applicationIds: ["a1", "a2"], kind: "interview" }));
    expect(await screen.findByText("Moved 1 candidate to Interview (1 already there or later)")).toBeTruthy();

    await user.click(screen.getByRole("button", { name: "Undo" }));
    await waitFor(() => expect(h.move).toHaveBeenCalledWith({ applicationId: "a1", stageId: "s1" }));
    expect(h.move).toHaveBeenCalledTimes(1);
  });

  it("rejects the selected candidates through the reject dialog", async () => {
    h.reject.mockResolvedValue({ rejected: 1 });
    list();
    const user = userEvent.setup();
    await user.click(screen.getByLabelText("Select Ada Lovelace"));
    await user.click(screen.getByRole("button", { name: "Reject" }));
    const dialog = await screen.findByRole("dialog", { name: "Reject Ada Lovelace" });
    await user.selectOptions(within(dialog).getByLabelText("Reason"), "skills");
    await user.click(within(dialog).getByText("Preview the email"));
    expect(within(dialog).getByText("Thanks for Engineer.")).toBeTruthy();
    await user.click(within(dialog).getByRole("button", { name: "Reject" }));
    await waitFor(() => expect(h.reject).toHaveBeenCalledWith({ applicationIds: ["a1"], category: "skills", reason: "", timing: "tomorrow" }));
  });

  it("exports the selection as CSV, defusing formulas", async () => {
    const created: Blob[] = [];
    const createObjectURL = vi.fn((b: Blob) => (created.push(b), "blob:x"));
    Object.assign(URL, { createObjectURL, revokeObjectURL: vi.fn() });
    const click = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
    list();
    const user = userEvent.setup();
    await user.click(screen.getByLabelText("Select everyone on this page"));
    await user.click(screen.getByRole("button", { name: "Export CSV" }));
    expect(click).toHaveBeenCalled();
    const text = await created[0].text();
    expect(text.split("\r\n")[0]).toBe("Name,Email,Location,Job,Stage,First applied");
    expect(text).toContain("Ada Lovelace,ada@x.co,London,Engineer,Applied,2026-12-01");
    expect(text).toContain("'=Grace Hopper,grace@x.co,,Designer,Phone screen,2026-12-02");
    click.mockRestore();
  });

  it("hides selection from people who can't act", () => {
    render(<CandidateList rows={rows} now="2026-12-10T12:00:00Z" canAct={false} rejectPreview={null} />);
    expect(screen.queryByLabelText(/^Select /)).toBeNull();
  });
});

describe("SavedViews", () => {
  const views = [
    { id: "v1", name: "Screens", shared: false, mine: true, ownerName: null, filters: { stage: "screen" as const } },
    { id: "v2", name: "Offers", shared: true, mine: false, ownerName: "Sam Rivera", filters: { stage: "offer" as const } },
  ];

  it("links each view, marks the active one, and only lets you delete your own", () => {
    render(<SavedViews views={views} current={{ stage: "screen" }} canDeleteShared={false} />);
    expect(screen.getByRole("link", { name: /Screens/ }).getAttribute("aria-current")).toBe("page");
    expect(screen.getByRole("link", { name: /Offers/ }).getAttribute("href")).toBe("/dashboard/candidates?stage=offer");
    expect(screen.getByText("· Sam")).toBeTruthy();
    expect(screen.getByLabelText("Delete view Screens")).toBeTruthy();
    expect(screen.queryByLabelText("Delete view Offers")).toBeNull();
    // These filters are already saved.
    expect(screen.queryByRole("button", { name: "+ Save this view" })).toBeNull();
  });

  it("saves the current filters under a name", async () => {
    h.save.mockResolvedValue({ id: "v3" });
    render(
      <ToastProvider>
        <SavedViews views={views} current={{ stage: "interview", q: "ada" }} canDeleteShared />
      </ToastProvider>,
    );
    const user = userEvent.setup();
    expect(screen.getByLabelText("Delete view Offers")).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "+ Save this view" }));
    await user.type(screen.getByLabelText("Name"), "Ada interviews");
    await user.click(screen.getByLabelText(/Share with the team/));
    await user.click(screen.getByRole("button", { name: "Save view" }));
    await waitFor(() =>
      expect(h.save).toHaveBeenCalledWith({ name: "Ada interviews", shared: true, filters: { stage: "interview", q: "ada" } }),
    );
    expect(await screen.findByText("Saved “Ada interviews”")).toBeTruthy();
  });

  it("shows nothing when there are no views and no filters", () => {
    const { container } = render(<SavedViews views={[]} current={{}} canDeleteShared={false} />);
    expect(container.textContent).toBe("");
  });
});
