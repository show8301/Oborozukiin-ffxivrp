export class RequestError extends Error {
  constructor(readonly status: number, readonly code: string, message: string) {
    super(message);
  }
}

export async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch("/api" + path, init);
  if (response.status === 204) return undefined as T;

  const body = await response.json() as { data: T; error?: { code: string; message: string } };
  if (!response.ok) {
    if ((response.status === 401 && body.error?.code === "UNAUTHENTICATED") || response.status === 403 &&
      ["FORBIDDEN", "PASSWORD_CHANGE_REQUIRED"].includes(body.error?.code ?? "")) {
      window.dispatchEvent(new Event("session-invalidated"));
    }
    throw new RequestError(response.status, body.error?.code ?? "UNKNOWN", body.error?.message ?? "請稍後再試");
  }
  return body.data;
}

export function jsonRequest(method: string, data: object): RequestInit {
  return { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(data) };
}

export function message(error: unknown) {
  return error instanceof RequestError ? error.message : "無法完成請求，請重試。";
}
