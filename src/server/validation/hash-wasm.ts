// Fixed-parameter POC adapter for hash-wasm 4.13.0. H' follows upstream lib/argon2.ts.
import module from "./vendor/hash-wasm-argon2.wasm";
import { blake2b } from "@noble/hashes/blake2.js";

type Exports = WebAssembly.Exports & {
  memory: WebAssembly.Memory; Hash_GetBuffer: () => number;
  Hash_SetMemorySize: (size: number) => number; Hash_Calculate: (length: number, memory: number) => void;
};
let wasm: Exports | undefined;
const MEMORY = 19456;
function le(value: number) { const bytes = new Uint8Array(4); new DataView(bytes.buffer).setUint32(0, value, true); return bytes; }
function concat(...parts: Uint8Array[]) {
  const bytes = new Uint8Array(parts.reduce((size, part) => size + part.length, 0));
  let offset = 0; for (const part of parts) { bytes.set(part, offset); offset += part.length; }
  return bytes;
}
function hPrime(input: Uint8Array, length: number) {
  if (length <= 64) return blake2b(concat(le(length), input), { dkLen: length });
  const output = new Uint8Array(length);
  const rounds = Math.ceil(length / 32) - 2;
  let value = blake2b(concat(le(length), input));
  for (let i = 0; i < rounds; i++) {
    output.set(value.subarray(0, 32), i * 32);
    if (i < rounds - 1) value = blake2b(value);
  }
  output.set(blake2b(value, { dkLen: length - rounds * 32 }), rounds * 32);
  return output;
}
export function deriveHashWasm(password: string, salt: Uint8Array) {
  if (salt.length !== 16 || password.length > 256) throw new Error("Invalid POC input");
  const size = MEMORY * 1024 + 1024;
  if (!wasm) {
    const candidate = new WebAssembly.Instance(module).exports as Exports;
    candidate.Hash_GetBuffer();
    if (candidate.Hash_SetMemorySize(size) !== 0) throw new Error("WASM allocation failed");
    wasm = candidate;
  }
  const memory = new Uint8Array(wasm.memory.buffer, wasm.Hash_GetBuffer(), size);
  const pwd = new TextEncoder().encode(password);
  const init = concat(le(1), le(32), le(MEMORY), le(2), le(19), le(2));
  let seed: Uint8Array | undefined;
  try {
    seed = blake2b(concat(init, le(pwd.length), pwd, le(16), salt, le(0), le(0)));
    memory.set(init, MEMORY * 1024);
    memory.set(hPrime(concat(seed, le(0), le(0)), 1024), 0);
    memory.set(hPrime(concat(seed, le(1), le(0)), 1024), 1024);
    wasm.Hash_Calculate(0, MEMORY);
    return hPrime(memory.subarray(0, 1024), 32);
  } finally {
    pwd.fill(0); seed?.fill(0); memory.fill(0);
  }
}
export function hashWasmMemoryBytes() { return wasm?.memory.buffer.byteLength ?? 0; }
