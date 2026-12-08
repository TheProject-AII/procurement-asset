const BASE_URL = import.meta.env.VITE_API_URL ?? "";

export class ApiError extends Error {
  status: number;

  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

async function request<T>(
  path: string,
  method: string,
  body?: unknown,
): Promise<T> {
  const res = await fetch(`${BASE_URL}${path}`, {
    method,
    credentials: "include",
    headers:
      body === undefined ? undefined : { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });

  if (!res.ok) {
    if (res.status === 401 && !path.startsWith("/api/auth/")) {
      window.dispatchEvent(new Event("auth:unauthorized"));
    }
    let message = `Request failed (${res.status})`;
    try {
      const data = await res.json();
      if (data?.error) message = data.error;
    } catch {
      // respons bukan JSON, pakai pesan bawaan
    }
    throw new ApiError(res.status, message);
  }
  return res.json() as Promise<T>;
}

export const apiGet = <T>(path: string) => request<T>(path, "GET");
export const apiPost = <T>(path: string, body?: unknown) =>
  request<T>(path, "POST", body);

export const apiPatch = <T>(path: string, body?: unknown) =>
  request<T>(path, "PATCH", body);

export const apiDelete = <T>(path: string) => request<T>(path, "DELETE");
