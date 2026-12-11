// @vitest-environment jsdom
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

const signUp = vi.fn();
const resendConfirmation = vi.fn();
vi.mock("../actions", () => ({
  signUp: (...args: unknown[]) => signUp(...args),
  resendConfirmation: (...args: unknown[]) => resendConfirmation(...args),
}));

const { SignupForm } = await import("./signup-form");

function setUrl(search: string) {
  window.history.replaceState(null, "", `/signup${search}`);
}

async function fillIn(values: { name?: string; email?: string; password?: string }) {
  const user = userEvent.setup();
  if (values.name) await user.type(screen.getByLabelText("Full name"), values.name);
  if (values.email) await user.type(screen.getByLabelText("Work email"), values.email);
  if (values.password) await user.type(screen.getByLabelText("Password"), values.password);
  await user.click(screen.getByRole("button", { name: "Create account" }));
  return user;
}

beforeEach(() => {
  setUrl("");
  signUp.mockReset();
  resendConfirmation.mockReset();
});

describe("SignupForm", () => {
  it("validates in the browser without calling the server", async () => {
    render(<SignupForm />);
    await fillIn({ email: "nope", password: "short" });

    expect(await screen.findByText("Enter your name")).toBeTruthy();
    expect(screen.getByText("Enter a valid email address")).toBeTruthy();
    expect(screen.getByText("Use at least 8 characters")).toBeTruthy();
    expect(screen.getByLabelText("Full name").getAttribute("aria-invalid")).toBe("true");
    expect(signUp).not.toHaveBeenCalled();
  });

  it("submits normalised values with plan and next from the URL, then asks to confirm", async () => {
    setUrl("?plan=growth&next=%2Finvite%2Fabc");
    signUp.mockResolvedValue({ sentTo: "ada@example.com" });
    render(<SignupForm />);

    expect(screen.getByText(/Growth/)).toBeTruthy();
    expect(screen.getByText(/email your invitation was sent to/)).toBeTruthy();

    await fillIn({ name: "Ada Lovelace", email: "Ada@Example.com", password: "correct horse" });

    await waitFor(() => expect(signUp).toHaveBeenCalledTimes(1));
    expect(signUp).toHaveBeenCalledWith(
      { fullName: "Ada Lovelace", email: "ada@example.com", password: "correct horse" },
      { next: "/invite/abc", plan: "growth" },
    );
    expect(await screen.findByText("Confirm your email")).toBeTruthy();
    expect(screen.getByText("ada@example.com")).toBeTruthy();
  });

  it("prefills the invited email", async () => {
    setUrl("?email=grace%40example.com&next=%2Finvite%2Fabc");
    render(<SignupForm />);
    await waitFor(() => expect((screen.getByLabelText("Work email") as HTMLInputElement).value).toBe("grace@example.com"));
  });

  it("shows server field errors on the right field", async () => {
    signUp.mockResolvedValue({ fieldErrors: { password: "This password has appeared in a data breach." } });
    render(<SignupForm />);
    await fillIn({ name: "Ada", email: "ada@example.com", password: "password123" });

    expect(await screen.findByText("This password has appeared in a data breach.")).toBeTruthy();
    expect(screen.queryByText("Confirm your email")).toBeNull();
  });

  it("shows server form errors in an alert", async () => {
    signUp.mockResolvedValue({ error: "New sign-ups are paused right now." });
    render(<SignupForm />);
    await fillIn({ name: "Ada", email: "ada@example.com", password: "correct horse" });

    expect((await screen.findByRole("alert")).textContent).toMatch(/paused/);
  });

  it("can resend the confirmation email", async () => {
    signUp.mockResolvedValue({ sentTo: "ada@example.com" });
    resendConfirmation.mockResolvedValue({ sentTo: "ada@example.com", notice: "sent" });
    render(<SignupForm />);
    const user = await fillIn({ name: "Ada", email: "ada@example.com", password: "correct horse" });

    await user.click(await screen.findByRole("button", { name: "Resend confirmation email" }));
    expect(resendConfirmation).toHaveBeenCalledWith({ email: "ada@example.com" }, { next: null });
    expect(await screen.findByText("We sent a new confirmation link.")).toBeTruthy();
  });
});
