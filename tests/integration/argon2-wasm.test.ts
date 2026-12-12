import { argon2id } from "@noble/hashes/argon2.js";
import { bytesToHex } from "@noble/hashes/utils.js";
import { expect, it } from "vitest";
import { deriveWasm, hashWasm, verifyWasm, wasmMemoryBytes } from "../../src/server/validation/argon2-wasm";

it.each(["hash-wasm"] as const)("cross-checks %s Argon2id without reducing parameters", (variant) => {
  const salt = Uint8Array.from({ length: 16 }, (_, i) => i);
  for (const password of ["SyntheticCloud1!", "", "A".repeat(256), "月影1!"]) {
    const expected = argon2id(password, salt, { m: 19456, t: 2, p: 1, version: 19, dkLen: 32 });
    expect(deriveWasm(password, salt, variant)).toEqual(expected);
    const record = `argon2id$v=19$m=19456,t=2,p=1$${bytesToHex(salt)}$${bytesToHex(expected)}`;
    expect(verifyWasm(password, record, variant)).toBe(true);
    expect(verifyWasm("wrong", record, variant)).toBe(false);
  }
  const original = hashWasm("SyntheticCloud1!", variant);
  expect(hashWasm("SyntheticCloud1!", variant)).not.toBe(original);
  expect(verifyWasm("SyntheticCloud1!", original, variant)).toBe(true);
  expect(verifyWasm("SyntheticCloud1!", undefined, variant)).toBe(false);
  expect(verifyWasm("SyntheticCloud1!", original.replace("t=2", "t=1"), variant)).toBe(false);
  expect(wasmMemoryBytes()).toBeLessThanOrEqual(32 * 1024 * 1024);
}, 180_000);
