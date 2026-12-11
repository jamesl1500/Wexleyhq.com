// @vitest-environment jsdom
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

const inviteTeam = vi.fn();
vi.mock("../actions", () => ({ inviteTeam: (...args: unknown[]) => inviteTeam(...args) }));

const { TeamForm } = await import("./team-form");

const emailInputs = () => screen.getAllByRole("textbox") as HTMLInputElement[];
const send = () => screen.getByRole("button", { name: "Send invites" });

beforeEach(() => {
  inviteTeam.mockReset();
});

describe("TeamForm", () => {
  it("starts with three rows and can add and remove them", async () => {
    const user = userEvent.setup();
    render(<TeamForm />);
    expect(emailInputs()).toHaveLength(3);

    await user.click(screen.getByRole("button", { name: "+ Add another" }));
    expect(emailInputs()).toHaveLength(4);

    await user.type(screen.getByLabelText("Teammate 2 email"), "keep@x.co");
    await user.click(screen.getByRole("button", { name: "Remove teammate 1" }));
    expect(emailInputs()).toHaveLength(3);
    expect(emailInputs()[0].value).toBe("keep@x.co");
  });

  it("asks for at least one email", async () => {
    const user = userEvent.setup();
    render(<TeamForm />);
    await user.click(send());
    expect(await screen.findByText("Add at least one email, or skip for now")).toBeTruthy();
    expect(inviteTeam).not.toHaveBeenCalled();
  });

  it("flags duplicates in the browser", async () => {
    const user = userEvent.setup();
    render(<TeamForm />);
    await user.type(screen.getByLabelText("Teammate 1 email"), "grace@x.co");
    await user.type(screen.getByLabelText("Teammate 2 email"), "Grace@X.co");
    await user.click(send());
    expect(await screen.findByText("Already on the list")).toBeTruthy();
    expect(screen.getByLabelText("Teammate 2 email").getAttribute("aria-invalid")).toBe("true");
    expect(inviteTeam).not.toHaveBeenCalled();
  });

  it("shows the server's self-invite error on the right row", async () => {
    inviteTeam.mockResolvedValue({ fieldErrors: { "invites.1.email": "That's you! You're already in." } });
    const user = userEvent.setup();
    render(<TeamForm />);
    await user.type(screen.getByLabelText("Teammate 1 email"), "grace@x.co");
    await user.type(screen.getByLabelText("Teammate 2 email"), "me@x.co");
    await user.click(send());
    expect(await screen.findByText("That's you! You're already in.")).toBeTruthy();
    expect(screen.getByLabelText("Teammate 2 email").getAttribute("aria-invalid")).toBe("true");
  });

  it("submits roles and shows copyable links", async () => {
    inviteTeam.mockResolvedValue({
      invites: [{ email: "grace@x.co", role: "admin", url: "https://app.test/invite/aaa" }],
    });
    const user = userEvent.setup();
    render(<TeamForm />);
    await user.type(screen.getByLabelText("Teammate 1 email"), "grace@x.co");
    await user.selectOptions(screen.getByLabelText("Teammate 1 role"), "admin");
    await user.click(send());

    await waitFor(() =>
      expect(inviteTeam).toHaveBeenCalledWith({
        invites: [
          { email: "grace@x.co", role: "admin" },
          { email: "", role: "recruiter" },
          { email: "", role: "recruiter" },
        ],
      }),
    );
    expect(await screen.findByText("Invitation created.", { exact: false })).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Copy link" }));
    // user-event installs a clipboard stub on setup(); read back what was copied.
    expect(await navigator.clipboard.readText()).toBe("https://app.test/invite/aaa");
    expect(await screen.findByRole("button", { name: "Copied ✓" })).toBeTruthy();
  });
});
