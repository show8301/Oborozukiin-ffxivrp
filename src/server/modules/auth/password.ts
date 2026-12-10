import { argon2id } from "@noble/hashes/argon2.js";
import { bytesToHex, hexToBytes } from "@noble/hashes/utils.js";

const params = { m: 19 * 1024, t: 2, p: 1, version: 0x13, dkLen: 32 };
const prefix = "argon2id$v=19$m=19456,t=2,p=1";
const dummySalt = new Uint8Array(16);
const dummyDigest = new Uint8Array(32);

// Candidate for local Workers only. Production availability is gated separately.
export function hashPassword(password: string) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  return [prefix, bytesToHex(salt), bytesToHex(argon2id(password, salt, params))].join("$");
}

export function verifyPassword(password: string, record?: string) {
  const [algorithm, version, settings, salt, digest, extra] = record?.split("$") ?? [];
  const valid = [algorithm, version, settings].join("$") === prefix && extra === undefined &&
    !!salt && /^[0-9a-f]{32}$/.test(salt) && !!digest && /^[0-9a-f]{64}$/.test(digest);
  const expected = valid ? hexToBytes(digest) : dummyDigest;
  const actual = argon2id(password, valid ? hexToBytes(salt) : dummySalt, params);
  return crypto.subtle.timingSafeEqual(expected, actual) && valid;
}

export async function digest(value: string) {
  return bytesToHex(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value))));
}

export function newToken() {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  return btoa(String.fromCharCode(...bytes)).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "");
}
