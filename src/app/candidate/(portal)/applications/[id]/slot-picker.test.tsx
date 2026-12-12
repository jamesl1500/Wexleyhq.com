// @vitest-environment jsdom
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { portalDetail } from "@/lib/portal/model";

const h = vi.hoisted(() => ({ pick: vi.fn(), respond: vi.fn() }));
vi.mock("../../../actions", () => ({ pickInterviewSlot: h.pick, respondToInterview: h.respond }));

const { SlotPicker, groupSlots } = await import("./slot-picker");

const offer = {
  id: "iv1",
  title: "Intro call",
  duration_minutes: 30,
  panel: ["Grace", "Alan"],
  slots: ["2026-12-16T15:00:00Z", "2026-12-15T19:00:00Z", "2026-12-15T15:00:00Z"],
  candidate_response: null,
  candidate_note: null,
};

beforeEach(() => {
  h.pick.mockReset().mockResolvedValue({});
  h.respond.mockReset().mockResolvedValue({});
});

describe("groupSlots", () => {
  it("groups times by day, earliest first", () => {
    expect(groupSlots(offer.slots, "UTC")).toEqual([
      { day: "Tuesday, December 15", slots: ["2026-12-15T15:00:00Z", "2026-12-15T19:00:00Z"] },
      { day: "Wednesday, December 16", slots: ["2026-12-16T15:00:00Z"] },
    ]);
  });

  it("uses the reader's zone, which can move a time to another day", () => {
    expect(groupSlots(["2026-12-16T03:00:00Z"], "America/Los_Angeles")[0].day).toBe("Tuesday, December 15");
  });
});

describe("SlotPicker", () => {
  it("books the chosen time", async () => {
    render(<SlotPicker offer={offer} />);
    const user = userEvent.setup();
    const book = screen.getByRole("button", { name: "Book this time" }) as HTMLButtonElement;
    expect(book.disabled).toBe(true);
    expect(screen.getByText(/with Grace and Alan/)).toBeTruthy();

    const radios = screen.getAllByRole("radio");
    expect(radios).toHaveLength(3);
    await user.click(radios[1]);
    await user.click(book);
    await waitFor(() => expect(h.pick).toHaveBeenCalledWith({ interviewId: "iv1", slot: "2026-12-15T19:00:00Z" }));
  });

  it("explains when the time was just taken, and clears the choice", async () => {
    h.pick.mockResolvedValue({ error: "Sorry, that time was just taken. Please choose another.", slotTaken: true });
    render(<SlotPicker offer={offer} />);
    const user = userEvent.setup();
    await user.click(screen.getAllByRole("radio")[0]);
    await user.click(screen.getByRole("button", { name: "Book this time" }));
    expect((await screen.findByRole("alert")).textContent).toMatch(/just taken/);
    expect((screen.getByRole("button", { name: "Book this time" }) as HTMLButtonElement).disabled).toBe(true);
  });

  it("lets the candidate ask for other times", async () => {
    render(<SlotPicker offer={offer} />);
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: "None of these work" }));
    await user.type(screen.getByLabelText(/Which days and times work/), "Mornings next week");
    await user.click(screen.getByRole("button", { name: "Send to the team" }));
    await waitFor(() =>
      expect(h.respond).toHaveBeenCalledWith({ interviewId: "iv1", response: "reschedule_requested", note: "Mornings next week" }),
    );
  });

  it("goes straight to asking when no offered time is left", () => {
    render(<SlotPicker offer={{ ...offer, slots: [] }} />);
    expect(screen.getByText(/no longer available/)).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Back to the times" })).toBeNull();
  });

  it("shows that the candidate already asked for other times", () => {
    render(<SlotPicker offer={{ ...offer, slots: [], candidate_response: "reschedule_requested", candidate_note: "Fridays" }} />);
    expect(screen.getByRole("status").textContent).toMatch(/asked for other times/);
    expect(screen.getByText("“Fridays”")).toBeTruthy();
  });
});

describe("portal detail", () => {
  it("reads slot offers, and defaults to none for older responses", () => {
    const base = {
      id: "a1",
      applied_at: "2026-12-01T00:00:00Z",
      status: "interview",
      job: { title: "E", slug: "e", open: true, questions: [] },
      org: { name: "Acme", slug: "acme" },
      submitted: { full_name: "Ada", email: "ada@example.com", links: {}, answers: {} },
      interviews: [],
      events: [],
    };
    expect(portalDetail.parse(base).slot_offers).toEqual([]);
    expect(portalDetail.parse({ ...base, slot_offers: [offer] }).slot_offers[0].slots).toHaveLength(3);
  });
});
