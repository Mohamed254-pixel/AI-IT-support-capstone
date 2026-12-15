import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { SupportChat } from "./support-chat";
import { guidance } from "@/test/support-fixture";
vi.mock("./demo-provider", () => ({
  useDemo: () => ({ preferences: { showAgents: true }, notify: vi.fn() }),
}));
beforeEach(() => {
  HTMLElement.prototype.scrollIntoView = vi.fn();
  HTMLDialogElement.prototype.showModal = function () {
    this.setAttribute("open", "");
  };
  HTMLDialogElement.prototype.close = function () {
    this.removeAttribute("open");
  };
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});
it("waits for the backend before marking nodes, prevents duplicate sends and displays real evidence", async () => {
  let resolve: (response: Response) => void = () => {};
  const fetcher = vi.fn().mockImplementation(
    () =>
      new Promise<Response>((r) => {
        resolve = r;
      }),
  );
  vi.stubGlobal("fetch", fetcher);
  const view = render(<SupportChat />);
  fireEvent.click(screen.getByRole("button", { name: "VPN" }));
  expect(screen.getByRole("status")).toHaveTextContent(
    "Waiting for support response",
  );
  expect(
    view.container.querySelectorAll('[data-executed="true"]'),
  ).toHaveLength(0);
  expect(screen.getByRole("button", { name: "Send message" })).toBeDisabled();
  await act(async () => {
    resolve(
      Response.json({
        ...guidance,
        sources: [
          ...guidance.sources,
          { ...guidance.sources[0], chunkId: "second" },
        ],
        answer:
          "1. Check your connection.\n2. Restart the VPN.\n3. Contact IT.",
      }),
    );
  });
  expect(screen.getAllByRole("listitem")).toHaveLength(3);
  expect(screen.getByText("Did this fix your issue?")).toBeVisible();
  expect(view.container).not.toHaveTextContent("cosine distance");
  expect(view.container).not.toHaveTextContent(guidance.sources[0].text);
  const summary = screen.getByText("Retrieved sources (1)");
  expect(summary.closest("details")).not.toHaveAttribute("open");
  fireEvent.click(summary);
  expect(screen.getByRole("link", { name: "VPN guidance" })).toHaveAttribute(
    "href",
    "/knowledge?article=kb-vpn-disconnect",
  );
  expect(
    view.container.querySelectorAll('.agent-desktop [data-executed="true"]'),
  ).toHaveLength(2);
  expect(fetcher).toHaveBeenCalledTimes(1);
  expect(fetcher.mock.calls[0][0]).toBe("/api/resolve/support");
  expect(JSON.parse(fetcher.mock.calls[0][1].body)).toEqual({
    message: "My VPN keeps disconnecting",
  });
});
it("retains failed input, offers retry and never substitutes simulated responses", async () => {
  const fetcher = vi
    .fn()
    .mockResolvedValueOnce(
      Response.json(
        { error: { message: "Agents unavailable" } },
        { status: 503 },
      ),
    )
    .mockResolvedValueOnce(Response.json(guidance));
  vi.stubGlobal("fetch", fetcher);
  render(<SupportChat />);
  fireEvent.change(screen.getByLabelText("Describe your IT issue"), {
    target: { value: "VPN issue" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Send message" }));
  expect(await screen.findByRole("alert")).toHaveTextContent(
    "Agents unavailable",
  );
  expect(screen.getByLabelText("Describe your IT issue")).toHaveValue(
    "VPN issue",
  );
  expect(
    screen.queryByRole("region", { name: "Retrieved sources" }),
  ).not.toBeInTheDocument();
  fireEvent.click(screen.getByText("Retry request"));
  await screen.findByRole("region", { name: "Retrieved sources" });
  expect(screen.getAllByText("You", { exact: true })).toHaveLength(1);
  await waitFor(() =>
    expect(screen.queryByRole("alert")).not.toBeInTheDocument(),
  );
});
it("shows pending handoffs without creating tickets or claiming execution", async () => {
  const fetcher = vi.fn().mockResolvedValue(
    Response.json({
      ...guidance,
      sources: [],
      trace: ["Intake", "Workflow"],
      outcome: "workflow_pending",
      answer: "No action executed.",
      mode: null,
      handoff: {
        action: "create_ticket",
        executed: false,
        requires_authorization: true,
      },
    }),
  );
  vi.stubGlobal("fetch", fetcher);
  render(<SupportChat />);
  fireEvent.change(screen.getByLabelText("Describe your IT issue"), {
    target: { value: "Create a ticket for VPN" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Send message" }));
  expect(await screen.findByText("Workflow pending")).toBeVisible();
  expect(
    screen.getByText(
      "No action executed. No ticket or notification was created by the agents.",
    ),
  ).toBeVisible();
  expect(fetcher).toHaveBeenCalledTimes(1);
});
