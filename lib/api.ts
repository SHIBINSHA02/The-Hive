// lib/api.ts
// fetch() for our own API routes: sends and reads JSON, and throws an ApiError with a readable message
// when the request fails.

export class ApiError extends Error {
  constructor(
    message: string,
    /** HTTP status; 0 when the server couldn't be reached. */
    readonly status: number,
    /** The JSON body of the failed response ({} if there was none). */
    readonly data: Record<string, unknown> = {},
  ) {
    super(message);
    this.name = "ApiError";
  }
}

interface ApiOptions extends Omit<RequestInit, "body"> {
  /** Sent as JSON. */
  body?: unknown;
  /** Shown when the server gives no message of its own. */
  fallback?: string;
}

export async function api<T = unknown>(
  url: string,
  { body, fallback = "Something went wrong.", ...init }: ApiOptions = {},
): Promise<T> {
  let res: Response;
  try {
    res = await fetch(url, {
      ...init,
      ...(body === undefined ? {} : { headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }),
    });
  } catch (err) {
    if (init.signal?.aborted) throw err; // cancelled on purpose
    throw new ApiError(fallback, 0);
  }
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new ApiError(typeof data?.error === "string" && data.error ? data.error : fallback, res.status, data ?? {});
  }
  const text = await res.text();
  try {
    return (text ? JSON.parse(text) : {}) as T;
  } catch {
    throw new ApiError(fallback, res.status); // not our JSON, e.g. a redirect to the sign-in page
  }
}

/** The message to show for anything that was thrown. */
export const messageOf = (err: unknown, fallback = "Something went wrong.") =>
  err instanceof Error && err.message ? err.message : fallback;

/** A contract's API route, e.g. contractUrl(id, "/invite"). */
export const contractUrl = (contractId: string, path = "") => `/api/contracts/${encodeURIComponent(contractId)}${path}`;
