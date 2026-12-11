// @vitest-environment jsdom
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

const moveApplication = vi.fn();
vi.mock("../../actions/applications", () => ({ moveApplication: (...a: unknown[]) => moveApplication(...a) }));

const { Board } = await import("./board");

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

beforeEach(() => moveApplication.mockReset());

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
});
