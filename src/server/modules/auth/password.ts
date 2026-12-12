import { argon2id } from "@noble/hashes/argon2.js";
import { bytesToHex, hexToBytes } from "@noble/hashes/utils.js";

const params = { m: 19 * 1024, t: 2, p: 1, version: 0x13, dkLen: 32 };
const prefix = "argon2id$v=19$m=19456,t=2,p=1";
const dummySalt = new Uint8Array(16);
const dummyDigest = new Uint8Array(32);
export const PBKDF2_TEST_POINTS = [100_000, 50_000, 25_000, 10_000, 5_000] as const;
export type Pbkdf2Iterations = typeof PBKDF2_TEST_POINTS[number];

// Explicit test configuration only. Undefined retains the legacy local candidate.
export function passwordTestIterations(value?: string): Pbkdf2Iterations | undefined {
  if (value === undefined) return undefined;
  const point = PBKDF2_TEST_POINTS.find(point => String(point) === value);
  if (!point) throw new Error("Unsupported KDF test configuration");
  return point;
}

export async function derivePbkdf2(password: string, salt: Uint8Array, iterations: Pbkdf2Iterations) {
  if (!PBKDF2_TEST_POINTS.includes(iterations) || salt.length !== 16 || password.length > 256) throw new Error("Invalid KDF input");
  const bytes = new TextEncoder().encode(password);
  try {
    const key = await crypto.subtle.importKey("raw", bytes, "PBKDF2", false, ["deriveBits"]);
    return new Uint8Array(await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", iterations, salt: new Uint8Array(salt) }, key, 256));
  } finally { bytes.fill(0); }
}

export async function hashPassword(password: string, iterations?: Pbkdf2Iterations) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  if (iterations !== undefined) {
    return [`pbkdf2-sha256$v=1$i=${iterations}`, bytesToHex(salt), bytesToHex(await derivePbkdf2(password, salt, iterations))].join("$");
  }
  return [prefix, bytesToHex(salt), bytesToHex(argon2id(password, salt, params))].join("$");
}

export async function verifyPassword(password: string, record?: string, dummyIterations?: Pbkdf2Iterations) {
  const legacy = record?.match(/^argon2id\$v=19\$m=19456,t=2,p=1\$([0-9a-f]{32})\$([0-9a-f]{64})$/);
  if (legacy) {
    const actual = argon2id(password, hexToBytes(legacy[1]!), params);
    return crypto.subtle.timingSafeEqual(hexToBytes(legacy[2]!), actual);
  }
  const parsed = record?.match(/^pbkdf2-sha256\$v=1\$i=(100000|50000|25000|10000|5000)\$([0-9a-f]{32})\$([0-9a-f]{64})$/);
  const iterations = parsed ? passwordTestIterations(parsed[1]) : dummyIterations;
  const salt = parsed ? hexToBytes(parsed[2]!) : dummySalt;
  const expected = parsed ? hexToBytes(parsed[3]!) : dummyDigest;
  const actual = iterations === undefined ? argon2id(password, salt, params) : await derivePbkdf2(password, salt, iterations);
  return crypto.subtle.timingSafeEqual(expected, actual) && !!parsed;
}

export async function digest(value: string) {
  return bytesToHex(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value))));
}

export function newToken() {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  return btoa(String.fromCharCode(...bytes)).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "");
}
