import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { DataState, Pagination, useResource } from "./backend-provider";
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});
function Harness({ path }: { path: string }) {
  const resource = useResource<{ value: string }>(path);
  return (
    <>
      <DataState {...resource} retry={resource.reload} />
      <span>{resource.data?.value}</span>
    </>
  );
}
it("shows loading, backend errors, retry, and fresh data when filters change", async () => {
  let resolve: (r: Response) => void = () => {};
  const fetcher = vi
    .fn()
    .mockImplementationOnce(
      () =>
        new Promise<Response>((r) => {
          resolve = r;
        }),
    )
    .mockResolvedValueOnce(Response.json({ value: "persisted" }))
    .mockResolvedValueOnce(Response.json({ value: "filtered" }));
  vi.stubGlobal("fetch", fetcher);
  const view = render(<Harness path="tickets" />);
  expect(screen.getByRole("status")).toHaveTextContent(
    "Loading from PostgreSQL",
  );
  resolve(
    Response.json(
      { error: { message: "Database unavailable" } },
      { status: 503 },
    ),
  );
  await screen.findByRole("alert");
  expect(screen.queryByText("persisted")).not.toBeInTheDocument();
  fireEvent.click(screen.getByText("Retry"));
  await screen.findByText("persisted");
  view.rerender(<Harness path="tickets?q=vpn" />);
  await screen.findByText("filtered");
  await waitFor(() =>
    expect(screen.queryByText("persisted")).not.toBeInTheDocument(),
  );
});
it("uses server total and limit for pagination boundaries", () => {
  const change = vi.fn();
  const view = render(
    <Pagination total={41} offset={0} limit={20} onChange={change} />,
  );
  expect(screen.getByText("Previous")).toBeDisabled();
  fireEvent.click(screen.getByText("Next"));
  expect(change).toHaveBeenCalledWith(20);
  view.rerender(
    <Pagination total={41} offset={40} limit={20} onChange={change} />,
  );
  expect(screen.getByText("Next")).toBeDisabled();
  expect(screen.getByText("41–41 of 41")).toBeVisible();
});
