import { argon2id } from "@noble/hashes/argon2.js";
import { bytesToHex } from "@noble/hashes/utils.js";
import { expect, it } from "vitest";

// Test-only candidates. No production password format or parameters are approved.
const argon2Parameters = { m: 19 * 1024, t: 2, p: 1, version: 0x13, dkLen: 32 };

function enroll(password: string) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  return { salt, hash: argon2id(password, salt, argon2Parameters) };
}

function verify(password: string, record: ReturnType<typeof enroll>) {
  const candidate = argon2id(password, record.salt, argon2Parameters);
  return crypto.subtle.timingSafeEqual(candidate, record.hash);
}

function measure<T>(label: string, operation: () => T): T {
  const started = performance.now();
  const result = operation();
  console.info(`Argon2id ${label}: ${(performance.now() - started).toFixed(1)} ms local elapsed`);
  return result;
}

it("enrolls, verifies and replaces Argon2id hashes with independent salts", () => {
  const original = "synthetic original passphrase";
  const replacement = "synthetic replacement passphrase";

  const record = measure("create", () => enroll(original));
  const anotherRecord = enroll(original);
  expect(record.hash).toHaveLength(32);
  expect(record.salt).not.toEqual(anotherRecord.salt);
  expect(record.hash).not.toEqual(anotherRecord.hash);
  expect(measure("verify", () => verify(original, record))).toBe(true);
  expect(verify(replacement, record)).toBe(false);

  const resetRecord = measure("reset", () => enroll(replacement));
  expect(resetRecord.salt).not.toEqual(record.salt);
  expect(verify(replacement, resetRecord)).toBe(true);
  expect(verify(original, resetRecord)).toBe(false);
});

it("probes native PBKDF2-SHA256 at 600,000 iterations in local workerd", async () => {
  const password = new TextEncoder().encode("synthetic PBKDF2 passphrase");
  const salt = new TextEncoder().encode("test salt vector");
  const key = await crypto.subtle.importKey("raw", password, "PBKDF2", false, ["deriveBits"]);

  const started = performance.now();
  const hash = await crypto.subtle.deriveBits(
    { name: "PBKDF2", hash: "SHA-256", iterations: 600_000, salt },
    key,
    256,
  );
  console.info(`PBKDF2 derive: ${(performance.now() - started).toFixed(1)} ms local elapsed`);

  expect(bytesToHex(new Uint8Array(hash))).toBe(
    "da95e7ce1e29b13c8b5b25ce455e2c97a31f373a97a32bfe62b545eb81ed4c15",
  );
});
