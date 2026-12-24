// @vitest-environment jsdom
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ changeMemberRole: vi.fn() }));
vi.mock("../actions/team", () => ({
  changeMemberRole: h.changeMemberRole,
  inviteMember: vi.fn(),
  removeMember: vi.fn(),
  revokeInvite: vi.fn(),
}));

const { MemberControls } = await import("./team-client");

it("goes back to the current role when a change is refused, and keeps one that works", async () => {
  const user = userEvent.setup();
  render(<MemberControls userId="u1" name="Ada" role="recruiter" />);
  const select = screen.getByLabelText("Role for Ada") as HTMLSelectElement;

  h.changeMemberRole.mockResolvedValueOnce({ error: "You can't change this person's role." });
  await user.selectOptions(select, "admin");
  await screen.findByRole("alert");
  expect(select.value).toBe("recruiter");

  h.changeMemberRole.mockResolvedValueOnce({});
  await user.selectOptions(select, "hiring_manager");
  expect(select.value).toBe("hiring_manager");
});
