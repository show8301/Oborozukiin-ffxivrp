import { ApiError } from "./api";

export async function readBounded(body: ReadableStream<Uint8Array> | null, limit: number, length: string | null = null) {
  if (length !== null && Number(length) > limit) throw new ApiError("PAYLOAD_TOO_LARGE");
  if (!body) throw new ApiError("VALIDATION_FAILED");
  const reader = body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > limit) {
        await reader.cancel();
        throw new ApiError("PAYLOAD_TOO_LARGE");
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  if (chunks.length === 1) return chunks[0]!;
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return bytes;
}

export async function jsonObject(request: Request, allowed: readonly string[]) {
  if (request.headers.get("Content-Type")?.split(";")[0]?.trim().toLowerCase() !== "application/json") {
    throw new ApiError("UNSUPPORTED_MEDIA_TYPE");
  }
  const bytes = await readBounded(request.body, 16_384, request.headers.get("Content-Length"));
  let value: unknown;
  try {
    value = JSON.parse(new TextDecoder("utf-8", { fatal: true, ignoreBOM: false }).decode(bytes));
  } catch {
    throw new ApiError("MALFORMED_JSON");
  }
  if (!value || typeof value !== "object" || Array.isArray(value) ||
      Object.keys(value).some((key) => !allowed.includes(key))) {
    throw new ApiError("VALIDATION_FAILED");
  }
  return value as Record<string, unknown>;
}

export function textField(value: unknown, field: string, min: number, max: number) {
  if (typeof value !== "string" || value.length < min || value.length > max) {
    throw new ApiError("VALIDATION_FAILED", field);
  }
  return value;
}

export function idField(value: unknown, name = "id") {
  const id = textField(value, name, 36, 36);
  if (!/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(id)) {
    throw new ApiError("VALIDATION_FAILED", name);
  }
  return id;
}

export function choice<T extends string>(value: unknown, name: string, values: readonly T[]): T {
  const match = values.find((item) => item === value);
  if (!match) throw new ApiError("VALIDATION_FAILED", name);
  return match;
}

export function booleanField(value: unknown, name: string) {
  if (typeof value !== "boolean") throw new ApiError("VALIDATION_FAILED", name);
  return Number(value);
}

export function integer(value: unknown, field: string, min = 0) {
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < min) throw new ApiError('VALIDATION_FAILED',field);
  return value;
}
