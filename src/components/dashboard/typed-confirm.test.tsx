// @vitest-environment jsdom
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { TypedConfirm } from "./typed-confirm";

describe("TypedConfirm", () => {
  it("only runs once the name is typed, and shows what went wrong", async () => {
    const action = vi.fn().mockResolvedValue({ error: "Stripe is down" });
    render(<TypedConfirm label="Delete workspace" pendingLabel="Deleting…" title="Delete Harbor?" phrase="Harbor" action={action} />);
    fireEvent.click(screen.getByRole("button", { name: "Delete workspace" }));

    const dialog = screen.getByRole("dialog", { name: "Delete Harbor?" });
    const submit = dialog.querySelector<HTMLButtonElement>("button[type=submit]")!;
    const input = screen.getByLabelText("Type “Harbor” to confirm");
    expect(submit.disabled).toBe(true);
    fireEvent.change(input, { target: { value: "Harbo" } });
    fireEvent.submit(input.closest("form")!);
    expect(action).not.toHaveBeenCalled();

    fireEvent.change(input, { target: { value: "harbor " } });
    expect(submit.disabled).toBe(false);
    fireEvent.click(submit);
    await waitFor(() => expect(screen.getByRole("alert").textContent).toBe("Stripe is down"));
    expect(action).toHaveBeenCalledExactlyOnceWith("harbor ");
  });
});
