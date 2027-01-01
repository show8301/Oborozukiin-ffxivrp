import type { Context, MiddlewareHandler } from "hono";
import type { ContentfulStatusCode } from "hono/utils/http-status";
import { isProductionRequest } from './production';
import type { ProductionSettings } from './production';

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
  guestDesk?: boolean;
  payrollManager?: boolean;
};
export type AppEnv = {
  Bindings: WorkerEnv;
  Variables: { requestId: string; actor: Actor; passwordHash?: string };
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

// Hosted validation is explicitly bounded to the existing Staging hostname and a short-lived secret.
export function isStagingValidation(context: ApiContext) {
  const env = context.env as WorkerEnv & { STAGING_VALIDATION_TOKEN?: string; STAGING_VALIDATION_EXPIRES?: string };
  const token = context.req.header("Authorization");
  return new URL(context.req.url).hostname === "dev.oborozuki-in.net" &&
    !!env.STAGING_VALIDATION_TOKEN && Number(env.STAGING_VALIDATION_EXPIRES) > Date.now() &&
    token === "Bearer " + env.STAGING_VALIDATION_TOKEN;
}

export type StagingTrialSettings = {
  STAGING_AUTH_TRIAL?: string;
  STAGING_MEDIA_TRIAL?: string;
  STAGING_PBKDF2_ITERATIONS?: string;
};

export function stagingTrialConfigured(env: StagingTrialSettings) {
  return env.STAGING_AUTH_TRIAL === "enabled" && env.STAGING_PBKDF2_ITERATIONS === "5000";
}

export function isStagingTrial(context: ApiContext) {
  return new URL(context.req.url).hostname === "dev.oborozuki-in.net" &&
    stagingTrialConfigured(context.env as StagingTrialSettings);
}

// Guest rehearsal is independent of the production login settings.
export function orderPreview(c:ApiContext){
 const env=c.env as WorkerEnv & {DEPLOYMENT_ENV?:string;STAGING_GUEST_TRIAL?:string};
 return isLocalPhaseTwo(c)||(isStagingTrial(c)&&env.DEPLOYMENT_ENV==='staging'&&env.STAGING_GUEST_TRIAL==='enabled'&&
  new URL(c.req.url).protocol==='https:');
}

export const requireMediaTrial: MiddlewareHandler<AppEnv> = async (context, next) => {
  const env = context.env as StagingTrialSettings & ProductionSettings;
  if (!(isLocalPhaseTwo(context) || isStagingValidation(context) ||
    isStagingTrial(context) && env.STAGING_MEDIA_TRIAL === "enabled" ||
    isProductionRequest(context.req.url, env) && env.PRODUCTION_MEDIA_ENABLED === 'enabled')) throw new ApiError("SERVICE_UNAVAILABLE");
  await next();
};

export function isPhaseTwoAllowed(context: ApiContext) {
  return isLocalPhaseTwo(context) || isStagingValidation(context) || isStagingTrial(context) ||
    isProductionRequest(context.req.url, context.env as ProductionSettings);
}

export const requireLocalPhaseTwo: MiddlewareHandler<AppEnv> = async (context, next) => {
  if (!isPhaseTwoAllowed(context)) throw new ApiError("SERVICE_UNAVAILABLE");
  await next();
};
