// @vitest-environment jsdom
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { RoleBrowser, type RoleCard } from "./role-browser";

const role = (over: Partial<RoleCard>): RoleCard => ({
  id: over.slug ?? "x",
  title: "Role",
  slug: "role",
  department: null,
  location: null,
  remoteType: null,
  meta: [],
  salary: null,
  isNew: false,
  ...over,
});

const roles = [
  role({ title: "Backend Engineer", slug: "backend", department: "Engineering", location: "Berlin", remoteType: "hybrid", isNew: true }),
  role({ title: "Frontend Engineer", slug: "frontend", department: "Engineering", remoteType: "remote" }),
  role({ title: "Product Designer", slug: "designer", department: "Design", location: "London", remoteType: "onsite" }),
  role({ title: "Office Manager", slug: "office" }),
];

function titles() {
  return screen.queryAllByRole("link").map((a) => a.getAttribute("href"));
}

describe("RoleBrowser", () => {
  it("groups roles by team with uncategorised roles last", () => {
    render(<RoleBrowser orgSlug="acme" roles={roles} />);
    const headings = screen.getAllByRole("heading").map((h) => h.textContent);
    expect(headings[0]).toContain("Design");
    expect(headings.at(-1)).toContain("Other roles");
    expect(screen.getByText("4 open roles")).toBeTruthy();
    expect(screen.getByText("New")).toBeTruthy();
  });

  it("filters by search, team and workplace together", async () => {
    const user = userEvent.setup();
    render(<RoleBrowser orgSlug="acme" roles={roles} />);

    await user.type(screen.getByRole("searchbox", { name: "Search roles" }), "engineer");
    expect(titles()).toEqual(["/jobs/acme/backend", "/jobs/acme/frontend"]);

    await user.selectOptions(screen.getByRole("combobox", { name: "Workplace" }), "remote");
    expect(titles()).toEqual(["/jobs/acme/frontend"]);
    expect(screen.getByText("1 of 4 roles")).toBeTruthy();

    await user.clear(screen.getByRole("searchbox", { name: "Search roles" }));
    await user.selectOptions(screen.getByRole("combobox", { name: "Workplace" }), "");
    const teams = screen.getByRole("group", { name: "Filter by team" });
    await user.click(within(teams).getByRole("button", { name: /Design/ }));
    expect(within(teams).getByRole("button", { name: /Design/ }).getAttribute("aria-pressed")).toBe("true");
    expect(titles()).toEqual(["/jobs/acme/designer"]);
  });

  it("searches location and offers a way out of an empty result", async () => {
    const user = userEvent.setup();
    render(<RoleBrowser orgSlug="acme" roles={roles} />);

    await user.type(screen.getByRole("searchbox", { name: "Search roles" }), "london");
    expect(titles()).toEqual(["/jobs/acme/designer"]);

    await user.type(screen.getByRole("searchbox", { name: "Search roles" }), " nowhere");
    expect(screen.getByText("No roles match those filters")).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Clear filters" }));
    expect(titles()).toHaveLength(4);
  });
});
