export class ApiError extends Error {
  constructor(
    message: string,
    public status: number,
    public fields: Record<string, string> = {},
  ) {
    super(message);
  }
}
/** Same-origin only: the upstream URL and database credentials never enter the browser. */
export async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`/api/resolve/${path}`, {
    ...init,
    cache: "no-store",
    headers: { "Content-Type": "application/json", ...init?.headers },
  });
  const body = await response.json();
  if (!response.ok)
    throw new ApiError(
      body.error?.message ?? "Request failed",
      response.status,
      body.error?.fields ?? {},
    );
  return body as T;
}
export function queryString(
  values: Record<string, string | number | undefined>,
) {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(values))
    if (value !== undefined && value !== "") params.set(key, String(value));
  return params.toString();
}
