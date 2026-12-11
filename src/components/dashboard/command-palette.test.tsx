// @vitest-environment jsdom
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

const push = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }) }));
const search = vi.fn();
vi.mock("@/app/dashboard/actions/search", () => ({ search: (...a: unknown[]) => search(...a) }));

const { CommandPalette } = await import("./command-palette");

const commands = [
  { id: "/dashboard", label: "Overview", href: "/dashboard", keys: "g o" },
  { id: "/dashboard/jobs", label: "Jobs", href: "/dashboard/jobs", keys: "g j" },
  { id: "new-job", label: "Create a job", href: "/dashboard/jobs/new" },
];

beforeEach(() => {
  push.mockReset();
  search.mockReset().mockResolvedValue({
    candidates: [{ id: "app1", name: "Ada Lovelace", email: "ada@x.co", job: "Engineer" }],
    jobs: [{ id: "job1", title: "Engineer", status: "open", department: "Eng" }],
  });
});

describe("CommandPalette", () => {
  it("opens with Ctrl+K and closes with Escape", async () => {
    render(<CommandPalette commands={commands} canSearch />);
    const user = userEvent.setup();
    expect(screen.queryByRole("dialog")).toBeNull();
    await user.keyboard("{Control>}k{/Control}");
    expect(screen.getByRole("dialog", { name: "Command palette" })).toBeTruthy();
    expect(document.activeElement).toBe(screen.getByRole("combobox"));
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("filters commands and runs one with Enter", async () => {
    render(<CommandPalette commands={commands} canSearch={false} />);
    const user = userEvent.setup();
    await user.keyboard("/");
    await user.type(screen.getByRole("combobox"), "job");
    const options = screen.getAllByRole("option");
    expect(options).toHaveLength(2);
    expect(options[0].textContent).toMatch(/^Jobs/);
    expect(options[0].getAttribute("aria-selected")).toBe("true");
    expect(options[1].textContent).toMatch(/^Create a job/);
    await user.keyboard("{ArrowDown}{Enter}");
    expect(push).toHaveBeenCalledWith("/dashboard/jobs/new");
    expect(search).not.toHaveBeenCalled();
  });

  it("searches candidates and jobs", async () => {
    render(<CommandPalette commands={commands} canSearch />);
    const user = userEvent.setup();
    await user.keyboard("{Control>}k{/Control}");
    await user.type(screen.getByRole("combobox"), "ada");
    await waitFor(() => expect(screen.getByText("Ada Lovelace")).toBeTruthy());
    expect(search).toHaveBeenLastCalledWith("ada");
    expect(screen.getByText("Candidates")).toBeTruthy();
    await user.keyboard("{Enter}");
    expect(push).toHaveBeenCalledWith("/dashboard/applications/app1");
  });

  it("jumps with g then a letter", async () => {
    render(<CommandPalette commands={commands} canSearch />);
    await userEvent.setup().keyboard("gj");
    expect(push).toHaveBeenCalledWith("/dashboard/jobs");
  });
});
