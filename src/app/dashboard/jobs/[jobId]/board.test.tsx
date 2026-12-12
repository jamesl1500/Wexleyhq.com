// @vitest-environment jsdom
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

const moveApplication = vi.fn();
const rejectApplications = vi.fn();
const moveApplications = vi.fn();
vi.mock("../../actions/applications", () => ({
  moveApplications: (...a: unknown[]) => moveApplications(...a),
  moveApplication: (...a: unknown[]) => moveApplication(...a),
  rejectApplications: (...a: unknown[]) => rejectApplications(...a),
}));

const { Board } = await import("./board");
const { ToastProvider } = await import("@/components/dashboard/toast");

const stages = [
  { id: "s1", name: "Applied", kind: "applied" as const },
  { id: "s2", name: "Screen", kind: "screen" as const },
  { id: "s5", name: "Hired", kind: "hired" as const },
  { id: "s6", name: "Rejected", kind: "rejected" as const },
];
const apps = [
  { id: "a1", stage_id: "s1", created_at: "2026-12-09T12:00:00Z", ai_prefilled_fields: ["email"], candidates: { full_name: "Ada Lovelace", email: "ada@x.co" } },
  { id: "a2", stage_id: "s1", created_at: "2026-12-08T12:00:00Z", ai_prefilled_fields: [], candidates: { full_name: "Grace Hopper", email: "grace@x.co" } },
  { id: "a3", stage_id: "s6", created_at: "2026-12-01T12:00:00Z", ai_prefilled_fields: [], candidates: { full_name: "Linus T", email: "l@x.co" } },
];

const column = (name: RegExp) => screen.getByRole("region", { name });

beforeEach(() => {
  moveApplication.mockReset();
  rejectApplications.mockReset();
  moveApplications.mockReset();
});

const preview = { message: "Thanks for applying for {job_title}, {first_name}.", company: "Acme", jobTitle: "Engineer" };

describe("Board", () => {
  it("groups candidates by stage and hides closed stages by default", async () => {
    render(<Board stages={stages} applications={apps} canMove now="2026-12-10T12:00:00Z" />);
    expect(within(column(/^Applied, 2 candidates/)).getByText("Ada Lovelace")).toBeTruthy();
    expect(screen.queryByRole("region", { name: /^Rejected/ })).toBeNull();

    await userEvent.setup().click(screen.getByLabelText(/Show hired and rejected \(1\)/));
    expect(within(column(/^Rejected, 1 candidates/)).getByText("Linus T")).toBeTruthy();
  });

  it("moves a card immediately and keeps it there when the server agrees", async () => {
    let resolve!: (v: object) => void;
    moveApplication.mockReturnValue(new Promise((r) => (resolve = r)));
    render(<Board stages={stages} applications={apps} canMove now="2026-12-10T12:00:00Z" />);

    await userEvent.setup().selectOptions(screen.getByLabelText("Move Ada Lovelace to stage"), "s2");
    await waitFor(() => expect(within(column(/^Screen, 1 candidates/)).getByText("Ada Lovelace")).toBeTruthy());
    expect(moveApplication).toHaveBeenCalledWith({ applicationId: "a1", stageId: "s2" });
    resolve({});
  });

  it("puts the card back and explains when the server refuses", async () => {
    moveApplication.mockResolvedValue({ error: "You don't have permission to do that." });
    render(<Board stages={stages} applications={apps} canMove now="2026-12-10T12:00:00Z" />);

    await userEvent.setup().selectOptions(screen.getByLabelText("Move Ada Lovelace to stage"), "s2");
    expect((await screen.findByRole("alert")).textContent).toMatch(/permission/);
    expect(within(column(/^Applied, 2 candidates/)).getByText("Ada Lovelace")).toBeTruthy();
  });

  it("hides move controls from people who can't move candidates", () => {
    render(<Board stages={stages} applications={apps} canMove={false} now="2026-12-10T12:00:00Z" />);
    expect(screen.queryByLabelText(/to stage/)).toBeNull();
    expect(screen.getByRole("link", { name: "Ada Lovelace" }).getAttribute("href")).toBe("/dashboard/applications/a1");
  });

  it("moves a card by dragging it onto another column", async () => {
    moveApplication.mockResolvedValue({});
    render(<Board stages={stages} applications={apps} canMove now="2026-12-10T12:00:00Z" />);
    const card = screen.getByRole("link", { name: "Grace Hopper" }).closest("li")!;
    const data = new Map<string, string>();
    const dataTransfer = { setData: (k: string, v: string) => data.set(k, v), getData: (k: string) => data.get(k) ?? "", effectAllowed: "", dropEffect: "" };

    fireEvent.dragStart(card, { dataTransfer });
    const target = column(/^Screen, 0 candidates/);
    fireEvent.dragOver(target, { dataTransfer });
    expect(within(target).getByText("Drop here")).toBeTruthy();
    fireEvent.drop(target, { dataTransfer });

    await waitFor(() => expect(within(column(/^Screen, 1 candidates/)).getByText("Grace Hopper")).toBeTruthy());
    expect(moveApplication).toHaveBeenCalledWith({ applicationId: "a2", stageId: "s2" });
  });

  it("offers an undo that moves the candidate back", async () => {
    moveApplication.mockResolvedValue({});
    render(
      <ToastProvider>
        <Board stages={stages} applications={apps} canMove now="2026-12-10T12:00:00Z" />
      </ToastProvider>,
    );
    const user = userEvent.setup();
    await user.selectOptions(screen.getByLabelText("Move Ada Lovelace to stage"), "s2");
    expect(await screen.findByText("Moved Ada Lovelace to Screen")).toBeTruthy();

    await user.click(await screen.findByRole("button", { name: "Undo" }));
    await waitFor(() => expect(moveApplication).toHaveBeenLastCalledWith({ applicationId: "a1", stageId: "s1" }));
    expect(await screen.findByText(/Ada Lovelace is back in Applied/)).toBeTruthy();
  });

  it("filters cards by name or email", async () => {
    render(<Board stages={stages} applications={apps} canMove now="2026-12-10T12:00:00Z" />);
    await userEvent.setup().type(screen.getByLabelText("Filter candidates"), "grace");
    expect(within(column(/^Applied, 1 candidates/)).getByText("Grace Hopper")).toBeTruthy();
    expect(screen.queryByText("Ada Lovelace")).toBeNull();
    expect(screen.getByRole("status").textContent).toBe("1 match");
  });

  it("flags candidates waiting a week or more", () => {
    const old = [{ ...apps[1], updated_at: "2026-12-01T12:00:00Z" }];
    render(<Board stages={stages} applications={old} canMove={false} now="2026-12-10T12:00:00Z" />);
    expect(screen.getByText("9d in stage")).toBeTruthy();
  });

  it("asks why before rejecting, then schedules the email", async () => {
    moveApplication.mockResolvedValue({});
    render(
      <ToastProvider>
        <Board stages={stages} applications={apps} canMove now="2026-12-10T12:00:00Z" rejectPreview={preview} />
      </ToastProvider>,
    );
    const user = userEvent.setup();
    await user.selectOptions(screen.getByLabelText("Move Ada Lovelace to stage"), "s6");
    const dialog = await screen.findByRole("dialog", { name: "Reject Ada Lovelace" });
    expect(moveApplication).not.toHaveBeenCalled();

    // A reason is required.
    await user.click(within(dialog).getByRole("button", { name: "Reject" }));
    expect(within(dialog).getByRole("alert").textContent).toMatch(/Choose a reason/);

    await user.selectOptions(within(dialog).getByLabelText("Reason"), "experience");
    await user.click(within(dialog).getByText("Preview the email"));
    expect(within(dialog).getByText("Thanks for applying for Engineer, Ada.")).toBeTruthy();
    await user.click(within(dialog).getByRole("button", { name: "Reject" }));

    await waitFor(() =>
      expect(moveApplication).toHaveBeenCalledWith({ applicationId: "a1", stageId: "s6", category: "experience", reason: "", timing: "tomorrow" }),
    );
    expect(await screen.findByText("Rejected Ada Lovelace. The email goes out tomorrow")).toBeTruthy();
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("cancelling the dialog leaves the card where it was", async () => {
    render(<Board stages={stages} applications={apps} canMove now="2026-12-10T12:00:00Z" />);
    const user = userEvent.setup();
    await user.selectOptions(screen.getByLabelText("Move Ada Lovelace to stage"), "s6");
    await user.click(await screen.findByRole("button", { name: "Cancel" }));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(within(column(/^Applied, 2 candidates/)).getByText("Ada Lovelace")).toBeTruthy();
    expect(moveApplication).not.toHaveBeenCalled();
  });

  it("rejects ticked candidates together, with an undo", async () => {
    rejectApplications.mockResolvedValue({ rejected: 2 });
    moveApplication.mockResolvedValue({});
    render(
      <ToastProvider>
        <Board stages={stages} applications={apps} canMove now="2026-12-10T12:00:00Z" />
      </ToastProvider>,
    );
    const user = userEvent.setup();
    await user.click(screen.getByLabelText("Select Ada Lovelace"));
    await user.click(screen.getByLabelText("Select Grace Hopper"));
    expect(screen.getByText("2 candidates selected")).toBeTruthy();

    await user.click(screen.getByRole("button", { name: "Reject selected" }));
    const dialog = await screen.findByRole("dialog", { name: "Reject 2 candidates" });
    await user.selectOptions(within(dialog).getByLabelText("Reason"), "position_filled");
    await user.click(within(dialog).getByLabelText("Don't email"));
    await user.click(within(dialog).getByRole("button", { name: "Reject 2" }));

    await waitFor(() =>
      expect(rejectApplications).toHaveBeenCalledWith({ applicationIds: ["a1", "a2"], category: "position_filled", reason: "", timing: "none" }),
    );
    expect(await screen.findByText("Rejected 2 candidates. No email will be sent")).toBeTruthy();
    expect(screen.queryByText(/selected$/)).toBeNull();

    await user.click(screen.getByRole("button", { name: "Undo" }));
    await waitFor(() => expect(moveApplication).toHaveBeenCalledTimes(2));
    expect(moveApplication).toHaveBeenCalledWith({ applicationId: "a1", stageId: "s1" });
    expect(moveApplication).toHaveBeenCalledWith({ applicationId: "a2", stageId: "s1" });
  });

  it("moves ticked candidates to a stage together", async () => {
    moveApplications.mockResolvedValue({ moved: ["a1", "a2"] });
    render(
      <ToastProvider>
        <Board stages={stages} applications={apps} canMove now="2026-12-10T12:00:00Z" />
      </ToastProvider>,
    );
    const user = userEvent.setup();
    await user.click(screen.getByLabelText("Select Ada Lovelace"));
    await user.click(screen.getByLabelText("Select Grace Hopper"));
    expect((screen.getByLabelText("Move selected to stage") as HTMLSelectElement).querySelector('option[value="s6"]')).toBeNull();
    await user.selectOptions(screen.getByLabelText("Move selected to stage"), "s2");
    await waitFor(() => expect(moveApplications).toHaveBeenCalledWith({ applicationIds: ["a1", "a2"], stageId: "s2" }));
    expect(await screen.findByText("Moved 2 candidates to Screen")).toBeTruthy();
  });

  it("doesn't offer selection to people who can't move candidates", () => {
    render(<Board stages={stages} applications={apps} canMove={false} now="2026-12-10T12:00:00Z" />);
    expect(screen.queryByLabelText(/^Select /)).toBeNull();
  });
});
