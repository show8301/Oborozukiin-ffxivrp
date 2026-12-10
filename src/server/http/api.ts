import type { Context, MiddlewareHandler } from "hono";
import type { ContentfulStatusCode } from "hono/utils/http-status";

export type Role = "STAFF" | "POS_OPERATOR" | "ADMIN";
export type Actor = {
  id: string;
  username: string;
  tokenHash: string;
  staffId: string | null;
  mustChangePassword: boolean;
  credentialVersion: number;
  roles: Role[];
  expiresAt: number;
};
export type AppEnv = {
  Bindings: WorkerEnv;
  Variables: { requestId: string; actor: Actor };
};
export type ApiContext = Context<AppEnv>;

const errors = {
  VALIDATION_FAILED: [400, "請檢查輸入資料"],
  MALFORMED_JSON: [400, "JSON 格式錯誤"],
  UNAUTHENTICATED: [401, "請先登入"],
  INVALID_CREDENTIALS: [401, "帳號或密碼不正確"],
  FORBIDDEN: [403, "沒有操作權限"],
  PASSWORD_CHANGE_REQUIRED: [403, "請先修改密碼"],
  CSRF_REJECTED: [403, "請從本站發送請求"],
  NOT_FOUND: [404, "找不到資源"],
  METHOD_NOT_ALLOWED: [405, "此路徑不支援指定的方法"],
  CONFLICT: [409, "資料已變動或已存在，請重新確認"],
  LAST_ADMIN: [409, "請先交接管理權限"],
  PHOTO_LIMIT_REACHED: [409, "相簿最多五張圖片"],
  PAYLOAD_TOO_LARGE: [413, "檔案或請求超過大小上限"],
  UNSUPPORTED_MEDIA_TYPE: [415, "不支援此檔案或請求格式"],
  RATE_LIMITED: [429, "操作過於頻繁，請稍後再試"],
  INTERNAL_ERROR: [500, "系統暫時無法處理請求"],
  SERVICE_UNAVAILABLE: [503, "此功能暫時無法使用"],
} as const satisfies Record<string, readonly [ContentfulStatusCode, string]>;

type ErrorCode = keyof typeof errors;

export class ApiError extends Error {
  constructor(readonly code: ErrorCode, readonly field?: string, readonly retryAfter?: number) {
    super(errors[code][1]);
  }
}

export function errorResponse(context: ApiContext, error: ApiError) {
  const [status, message] = errors[error.code];
  if (error.retryAfter !== undefined) context.header("Retry-After", String(error.retryAfter));
  return context.json({
    error: {
      code: error.code,
      message,
      requestId: context.get("requestId") ?? crypto.randomUUID(),
      ...(error.field ? { details: { fields: [{ path: error.field, code: "INVALID" }] } } : {}),
    },
  }, status);
}

export const apiHeaders: MiddlewareHandler<AppEnv> = async (context, next) => {
  const requestId = crypto.randomUUID();
  context.set("requestId", requestId);
  await next();
  context.header("X-Request-Id", requestId);
  context.header("Cache-Control", "no-store");
  context.header("X-Content-Type-Options", "nosniff");
};

export const sameOrigin: MiddlewareHandler<AppEnv> = async (context, next) => {
  if (context.req.header("Origin") !== new URL(context.req.url).origin) {
    throw new ApiError("CSRF_REJECTED");
  }
  await next();
};

export function isLocalPhaseTwo(context: ApiContext) {
  const { hostname } = new URL(context.req.url);
  return context.env?.LOCAL_PHASE_TWO === "enabled" && ["127.0.0.1", "localhost", "[::1]"].includes(hostname);
}

export const requireLocalPhaseTwo: MiddlewareHandler<AppEnv> = async (context, next) => {
  if (!isLocalPhaseTwo(context)) throw new ApiError("SERVICE_UNAVAILABLE");
  await next();
};
