// @vitest-environment jsdom
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

const checkSlug = vi.fn();
const createWorkspace = vi.fn();
vi.mock("../actions", () => ({
  checkSlug: (...args: unknown[]) => checkSlug(...args),
  createWorkspace: (...args: unknown[]) => createWorkspace(...args),
}));

const { WorkspaceForm } = await import("./workspace-form");

const nameInput = () => screen.getByLabelText("Company name") as HTMLInputElement;
const slugInput = () => screen.getByLabelText("Careers page address") as HTMLInputElement;

beforeEach(() => {
  checkSlug.mockReset().mockResolvedValue({ available: true });
  createWorkspace.mockReset();
});

describe("WorkspaceForm", () => {
  it("derives the slug from the name and checks availability once typing settles", async () => {
    const user = userEvent.setup();
    render(<WorkspaceForm host="wexleyhq.com" />);
    await user.type(nameInput(), "Harbor Labs, Inc.");

    expect(slugInput().value).toBe("harbor-labs-inc");
    expect(await screen.findByText(/Available/)).toBeTruthy();
    // Debounced: one lookup for the final value, not one per keystroke.
    expect(checkSlug).toHaveBeenCalledTimes(1);
    expect(checkSlug).toHaveBeenCalledWith("harbor-labs-inc");
    expect(screen.getByText("wexleyhq.com/jobs/harbor-labs-inc")).toBeTruthy();
  });

  it("stops following the name once the slug is edited by hand", async () => {
    const user = userEvent.setup();
    render(<WorkspaceForm host="wexleyhq.com" />);
    await user.type(nameInput(), "Harbor");
    await user.clear(slugInput());
    await user.type(slugInput(), "Harbor HQ!");
    expect(slugInput().value).toBe("harborhq");

    await user.type(nameInput(), " Labs");
    expect(slugInput().value).toBe("harborhq");
  });

  it("shows a taken slug and blocks submit", async () => {
    checkSlug.mockResolvedValue({ available: false, message: "That address is taken. Try another." });
    const user = userEvent.setup();
    render(<WorkspaceForm host="wexleyhq.com" />);
    await user.type(nameInput(), "Acme");
    expect(await screen.findByText("That address is taken. Try another.")).toBeTruthy();

    await user.click(screen.getByRole("button", { name: "Create workspace" }));
    expect(createWorkspace).not.toHaveBeenCalled();
    expect(slugInput().getAttribute("aria-invalid")).toBe("true");
  });

  it("flags a reserved address while typing, before submitting", async () => {
    const user = userEvent.setup();
    render(<WorkspaceForm host="wexleyhq.com" />);
    await user.type(nameInput(), "Admin");
    expect(screen.getByText("That address is reserved. Try another.")).toBeTruthy();
  });

  it("doesn't hit the server for invalid or reserved slugs", async () => {
    const user = userEvent.setup();
    render(<WorkspaceForm host="wexleyhq.com" />);
    await user.type(nameInput(), "Admin");
    await user.click(screen.getByRole("button", { name: "Create workspace" }));

    expect(await screen.findByText("That address is reserved. Try another.")).toBeTruthy();
    await new Promise((r) => setTimeout(r, 400));
    expect(checkSlug).not.toHaveBeenCalled();
    expect(createWorkspace).not.toHaveBeenCalled();
  });

  it("submits and maps a race-lost slug from the server", async () => {
    createWorkspace.mockResolvedValue({ fieldErrors: { slug: "That address was just taken. Try another." } });
    const user = userEvent.setup();
    render(<WorkspaceForm host="wexleyhq.com" />);
    await user.type(nameInput(), "Harbor");
    await screen.findByText(/Available/);
    await user.click(screen.getByRole("button", { name: "Create workspace" }));

    await waitFor(() => expect(createWorkspace).toHaveBeenCalledWith({ name: "Harbor", slug: "harbor" }));
    expect(await screen.findByText("That address was just taken. Try another.")).toBeTruthy();
  });
});
