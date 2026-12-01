import { afterEach, describe, expect, it } from "vitest";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { DemoProvider, useDemo } from "./demo-provider";

function Harness() {
  const demo = useDemo();
  return (
    <>
      <span data-testid="tickets">{demo.tickets.length}</span>
      <span data-testid="name">{demo.preferences.displayName}</span>
      <button
        onClick={() =>
          demo.createTicket({
            title: "Outlook problem",
            description: "Mail will not sync",
            category: "Email",
            priority: "Medium",
          })
        }
      >
        Create ticket
      </button>
      <button
        onClick={() =>
          demo.savePreferences({
            ...demo.preferences,
            displayName: "Sam Taylor",
          })
        }
      >
        Save name
      </button>
      <button onClick={demo.reset}>Reset</button>
    </>
  );
}
afterEach(() => {
  cleanup();
  localStorage.clear();
});
describe("browser-local demo state", () => {
  it("persists new tickets and preferences across remounts", async () => {
    const view = render(
      <DemoProvider>
        <Harness />
      </DemoProvider>,
    );
    fireEvent.click(screen.getByText("Create ticket"));
    fireEvent.click(screen.getByText("Save name"));
    await waitFor(() =>
      expect(screen.getByTestId("tickets")).toHaveTextContent("11"),
    );
    view.unmount();
    render(
      <DemoProvider>
        <Harness />
      </DemoProvider>,
    );
    await waitFor(() =>
      expect(screen.getByTestId("tickets")).toHaveTextContent("11"),
    );
    expect(screen.getByTestId("name")).toHaveTextContent("Sam Taylor");
    fireEvent.click(screen.getByText("Reset"));
    expect(screen.getByTestId("tickets")).toHaveTextContent("10");
    expect(screen.getByTestId("name")).toHaveTextContent("Alex Morgan");
  });
  it("recovers from malformed saved data", async () => {
    localStorage.setItem("resolve-capstone-demo-v1", "invalid-json");
    render(
      <DemoProvider>
        <Harness />
      </DemoProvider>,
    );
    await waitFor(() =>
      expect(screen.getByTestId("tickets")).toHaveTextContent("10"),
    );
  });
});
