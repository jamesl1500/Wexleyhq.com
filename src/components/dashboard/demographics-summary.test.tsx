// @vitest-environment jsdom
import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/supabase/server", () => ({ createClient: vi.fn() }));

const { DemographicsTotals } = await import("./demographics-summary");

const empty = { gender: {}, race_ethnicity: {}, veteran_status: {}, disability_status: {} };

describe("DemographicsTotals", () => {
  it("holds back totals until enough candidates have responded", () => {
    render(<DemographicsTotals summary={{ responses: 3, counts: { ...empty, gender: { female: 2, male: 1 } } }} />);
    expect(screen.getByText(/at least 5 candidates/)).toBeTruthy();
    expect(screen.queryByText("Female")).toBeNull();
  });

  it("shows counts and shares for the questions that were asked", () => {
    render(<DemographicsTotals summary={{ responses: 8, counts: { ...empty, gender: { female: 4, male: 2, declined: 2 } } }} />);
    expect(screen.getByText("8 responses · visible to owners and admins only")).toBeTruthy();
    const female = screen.getByRole("rowheader", { name: "Female" }).closest("tr");
    expect(female?.textContent).toContain("4");
    expect(female?.textContent).toContain("50%");
    expect(screen.queryByText("Veteran status")).toBeNull();
  });
});
