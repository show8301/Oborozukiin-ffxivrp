// POC only: not imported by the ordinary application entrypoint.
import { bytesToHex, hexToBytes } from "@noble/hashes/utils.js";
import { deriveHashWasm, hashWasmMemoryBytes } from "./hash-wasm";

export type Variant = "hash-wasm";
const prefix = "argon2id$v=19$m=19456,t=2,p=1";
export function deriveWasm(password: string, salt: Uint8Array, variant: Variant) {
  if (variant !== "hash-wasm") throw new Error("Unsupported implementation");
  return deriveHashWasm(password, salt);
}

export function hashWasm(password: string, variant: Variant) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  return [prefix, bytesToHex(salt), bytesToHex(deriveWasm(password, salt, variant))].join("$");
}

export function verifyWasm(password: string, record: string | undefined, variant: Variant) {
  const match = record?.match(/^argon2id\$v=19\$m=19456,t=2,p=1\$([0-9a-f]{32})\$([0-9a-f]{64})$/);
  const actual = deriveWasm(password, match ? hexToBytes(match[1]!) : new Uint8Array(16), variant);
  const expected = match ? hexToBytes(match[2]!) : new Uint8Array(32);
  return crypto.subtle.timingSafeEqual(actual, expected) && !!match;
}

// Linear memory only, not total isolate peak memory.
export function wasmMemoryBytes() { return hashWasmMemoryBytes(); }
