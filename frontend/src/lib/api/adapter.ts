/** Server-only transport, imported by Route Handlers and their isolated tests. */
const error = (status: number, code: string, message: string) =>
  Response.json(
    { error: { code, message, fields: {} } },
    { status, headers: { "Cache-Control": "no-store" } },
  );
export async function proxy(request: Request, path: string[]) {
  const collection =
    path.length === 1 && ["tickets", "knowledge", "logs"].includes(path[0]);
  const detail =
    path.length === 2 &&
    ["tickets", "knowledge"].includes(path[0]) &&
    /^[a-zA-Z0-9_-]{1,100}$/.test(path[1]) &&
    path[1] !== "search";
  const metrics = path.join("/") === "dashboard/metrics";
  const search = path.join("/") === "knowledge/search";
  const support = path.length === 1 && path[0] === "support";
  const allowed =
    request.method === "GET"
      ? collection || detail || metrics
      : request.method === "POST"
        ? path.join("/") === "tickets" ||
          search ||
          support ||
          path.join("/") === "feedback"
        : request.method === "PATCH" && detail && path[0] === "tickets";
  if (!allowed)
    return error(404, "NOT_FOUND", "Unsupported API route or method");
  // Protect local unauthenticated write endpoints from cross-origin form/fetch requests.
  const origin = request.headers.get("origin");
  if (
    request.method !== "GET" &&
    origin &&
    origin !==
      `${new URL(request.url).protocol}//${request.headers.get("host") ?? new URL(request.url).host}`
  )
    return error(403, "FORBIDDEN", "Cross-origin writes are not allowed");
  let body: string | undefined;
  if (request.method !== "GET") {
    if (!request.headers.get("content-type")?.startsWith("application/json"))
      return error(415, "CONTENT_TYPE", "Send JSON request data");
    const raw = await request.text();
    if (raw.length > 20000)
      return error(413, "TOO_LARGE", "Request body is too large");
    try {
      body = JSON.stringify(JSON.parse(raw));
    } catch {
      return error(400, "INVALID_JSON", "Request body must be valid JSON");
    }
  }
  try {
    const base = new URL(
      process.env.FASTAPI_BASE_URL ?? "http://127.0.0.1:8000",
    );
    if (
      !["http:", "https:"].includes(base.protocol) ||
      base.username ||
      base.password ||
      base.pathname !== "/" ||
      base.search ||
      base.hash
    )
      return error(503, "CONFIGURATION", "Check the server API configuration");
    const upstream = new URL(
      `/api/${path.map(encodeURIComponent).join("/")}`,
      base,
    );
    upstream.search = new URL(request.url).search;
    const response = await fetch(upstream, {
      method: request.method,
      body,
      headers: { "Content-Type": "application/json" },
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(search || support ? 60000 : 10000),
    });
    const data = await response.json();
    if (
      !response.ok &&
      (!data?.error || typeof data.error.message !== "string")
    )
      return error(
        502,
        "UPSTREAM_ERROR",
        "The backend returned an unexpected response",
      );
    return Response.json(data, {
      status: response.status,
      headers: { "Cache-Control": "no-store" },
    });
  } catch {
    return error(
      503,
      "BACKEND_UNAVAILABLE",
      "Cannot reach FastAPI. Check the local backend and PostgreSQL setup. A failed write may have completed; refresh tickets before retrying.",
    );
  }
}
