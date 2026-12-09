import { describe, expect, it, vi, beforeEach } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

const api = vi.hoisted(() => ({ get: vi.fn(), save: vi.fn() }));
vi.mock("@/lib/api/feedbackFaq", () => ({
  getFeedbackFaq: api.get,
  saveFeedbackFaq: api.save,
}));
vi.mock("@/lib/hooks/useTitle", () => ({ useTitle: () => {} }));

import { FeedbackFaqPage } from "../FeedbackFaqPage";

const topics = [
  { name: "Generelt", questions: [{ question: "Kan man være venner?", answer: "Ikke lige nu." }] },
];

function show() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <FeedbackFaqPage />
    </QueryClientProvider>,
  );
}

describe("Ofte stillede spørgsmål", () => {
  beforeEach(() => {
    api.get.mockReset();
    api.save.mockReset();
  });

  it("shows the topics and their questions, with no Redigér for a reader", async () => {
    api.get.mockResolvedValue({ topics, can: { edit: false } });
    show();
    expect(await screen.findByRole("heading", { level: 1, name: "Ofte stillede spørgsmål" })).toBeTruthy();
    expect(screen.getAllByText("Kan man være venner?").length).toBeGreaterThan(0);
    expect(screen.queryByRole("button", { name: "Redigér" })).toBeNull();
  });

  it("says so when there are no answers", async () => {
    api.get.mockResolvedValue({ topics: [], can: { edit: false } });
    show();
    expect(await screen.findByText("Der er ingen svar endnu.")).toBeTruthy();
  });

  it("lets an admin rename, add and delete, and saves the whole list", async () => {
    api.get.mockResolvedValue({ topics, can: { edit: true } });
    api.save.mockImplementation(async (next) => ({ topics: next, can: { edit: true } }));
    show();
    fireEvent.click(await screen.findByRole("button", { name: "Redigér" }));

    fireEvent.change(screen.getByLabelText("Emne 1"), { target: { value: "Venner" } });
    fireEvent.click(screen.getByRole("button", { name: "Tilføj emne" }));
    fireEvent.change(screen.getByLabelText("Emne 2"), { target: { value: "Grupper" } });
    fireEvent.change(screen.getByLabelText("Spørgsmål 2.1"), { target: { value: "Hvordan opretter jeg en?" } });
    fireEvent.change(screen.getByLabelText("Svar 2.1"), { target: { value: "Under Grupper." } });
    fireEvent.click(screen.getByRole("button", { name: "Slet spørgsmål: Kan man være venner?" }));
    expect(screen.getByRole("dialog").textContent).toContain("Er du sikker på, at du vil slette spørgsmålet?");
    fireEvent.click(screen.getByRole("button", { name: "Annullér" }));
    expect((screen.getByLabelText("Spørgsmål 1.1") as HTMLInputElement).value).toBe("Kan man være venner?");
    fireEvent.click(screen.getByRole("button", { name: "Slet spørgsmål: Kan man være venner?" }));
    fireEvent.click(screen.getByRole("button", { name: "Slet" }));
    fireEvent.click(screen.getByRole("button", { name: "Gem ændringer" }));

    await waitFor(() =>
      expect(api.save).toHaveBeenCalledWith([
        { name: "Venner", questions: [] },
        { name: "Grupper", questions: [{ question: "Hvordan opretter jeg en?", answer: "Under Grupper." }] },
      ]),
    );
    expect(await screen.findByRole("button", { name: "Redigér" })).toBeTruthy();
  });

  it("has one Gem ændringer, awake once anything changes, and asks for every field before saving", async () => {
    api.get.mockResolvedValue({ topics, can: { edit: true } });
    show();
    fireEvent.click(await screen.findByRole("button", { name: "Redigér" }));
    const save = () => screen.getByRole("button", { name: "Gem ændringer" }) as HTMLButtonElement;
    expect(save().disabled).toBe(true);
    fireEvent.change(screen.getByLabelText("Emne 1"), { target: { value: "Venner" } });
    expect(save().disabled).toBe(false);
    fireEvent.change(screen.getByLabelText("Emne 1"), { target: { value: "Generelt" } });
    expect(save().disabled).toBe(true);
    fireEvent.change(screen.getByLabelText("Svar 1.1"), { target: { value: "Ikke endnu." } });
    expect(save().disabled).toBe(false);

    fireEvent.click(screen.getByRole("button", { name: "Tilføj spørgsmål" }));
    expect((screen.getByLabelText("Spørgsmål 1.1") as HTMLInputElement).value).toBe("");
    expect((screen.getByLabelText("Spørgsmål 1.2") as HTMLInputElement).value).toBe("Kan man være venner?");
    fireEvent.click(save());
    expect(screen.getByRole("alert").textContent).toBe("Udfyld alle felter, før du gemmer.");
    expect(api.save).not.toHaveBeenCalled();
  });
});
