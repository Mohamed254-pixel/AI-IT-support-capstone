// @vitest-environment node
import { afterEach, describe, expect, it, vi } from "vitest";
import { proxy } from "./adapter";
import { ApiError, request as clientRequest } from "./client";
const url = "http://localhost:3110/api/resolve/tickets";
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});
describe("server adapter", () => {
  it("preserves pagination and server-generated IDs without caching or forwarding browser credentials", async () => {
    const fetcher = vi.fn().mockResolvedValue(
      Response.json({
        items: [{ id: "IT-server-generated" }],
        total: 201,
        limit: 20,
        offset: 20,
      }),
    );
    vi.stubGlobal("fetch", fetcher);
    vi.stubEnv("FASTAPI_BASE_URL", "http://localhost:8010");
    const response = await proxy(
      new Request(url + "?limit=20&offset=20", {
        headers: { Authorization: "private", Cookie: "private" },
      }),
      ["tickets"],
    );
    expect(await response.json()).toMatchObject({
      total: 201,
      offset: 20,
      items: [{ id: "IT-server-generated" }],
    });
    expect(String(fetcher.mock.calls[0][0])).toBe(
      "http://localhost:8010/api/tickets?limit=20&offset=20",
    );
    expect(fetcher.mock.calls[0][1]).toMatchObject({
      cache: "no-store",
      headers: { "Content-Type": "application/json" },
    });
    expect(response.headers.get("cache-control")).toBe("no-store");
  });
  it("accepts the browser Host when Next normalizes the internal request hostname", async () => {
    const fetcher = vi
      .fn()
      .mockResolvedValue(Response.json({ id: "IT-server" }, { status: 201 }));
    vi.stubGlobal("fetch", fetcher);
    const response = await proxy(
      new Request("http://localhost:3110/api/resolve/tickets", {
        method: "POST",
        headers: {
          host: "127.0.0.1:3110",
          origin: "http://127.0.0.1:3110",
          "Content-Type": "application/json",
        },
        body: "{}",
      }),
      ["tickets"],
    );
    expect(response.status).toBe(201);
  });
  it("preserves backend validation errors", async () => {
    const payload = {
      error: {
        code: "VALIDATION_ERROR",
        message: "Request validation failed",
        fields: { "body.title": "string_too_short" },
      },
    };
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(Response.json(payload, { status: 422 })),
    );
    const response = await proxy(
      new Request(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: "{}",
      }),
      ["tickets"],
    );
    expect(response.status).toBe(422);
    expect(await response.json()).toEqual(payload);
  });
  it("rejects unknown routes, path injection, and cross-origin writes before contacting FastAPI", async () => {
    const fetcher = vi.fn();
    vi.stubGlobal("fetch", fetcher);
    for (const path of [
      ["admin"],
      ["tickets", ".."],
      ["tickets", "http://evil"],
    ])
      expect((await proxy(new Request(url), path)).status).toBe(404);
    expect(
      (
        await proxy(
          new Request(url, {
            method: "POST",
            headers: { origin: "https://evil.example" },
          }),
          ["tickets"],
        )
      ).status,
    ).toBe(403);
    expect(fetcher).not.toHaveBeenCalled();
  });
  it("rejects invalid JSON and unsafe upstream configuration", async () => {
    expect(
      (
        await proxy(
          new Request(url, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: "{",
          }),
          ["tickets"],
        )
      ).status,
    ).toBe(400);
    vi.stubEnv("FASTAPI_BASE_URL", "http://user:secret@localhost:8000");
    const response = await proxy(new Request(url), ["tickets"]);
    expect(response.status).toBe(503);
    expect(await response.text()).not.toContain("secret");
  });
  it("returns a safe failure without mock fallback when backend is unreachable or non-JSON", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("private DSN")));
    const response = await proxy(new Request(url), ["tickets"]);
    expect(response.status).toBe(503);
    expect(await response.text()).not.toContain("private DSN");
  });
  it("browser client exposes field errors and never invents successful data", async () => {
    vi.stubGlobal(
      "fetch",
      vi
        .fn()
        .mockResolvedValue(
          Response.json(
            { error: { message: "Invalid", fields: { title: "required" } } },
            { status: 422 },
          ),
        ),
    );
    await expect(clientRequest("tickets")).rejects.toMatchObject({
      status: 422,
      fields: { title: "required" },
    } satisfies Partial<ApiError>);
  });
});

it("forwards support POST to the fixed backend and rejects support GET", async () => {
  const fetcher = vi
    .fn()
    .mockResolvedValue(Response.json({ trace: ["Intake", "Knowledge"] }));
  vi.stubGlobal("fetch", fetcher);
  const response = await proxy(
    new Request("http://localhost:3110/api/resolve/support", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ message: "VPN issue" }),
    }),
    ["support"],
  );
  expect(response.status).toBe(200);
  expect(String(fetcher.mock.calls[0][0])).toBe(
    "http://127.0.0.1:8000/api/support",
  );
  expect(JSON.parse(fetcher.mock.calls[0][1].body)).toEqual({
    message: "VPN issue",
  });
  expect(
    (
      await proxy(new Request("http://localhost:3110/api/resolve/support"), [
        "support",
      ])
    ).status,
  ).toBe(404);
});
