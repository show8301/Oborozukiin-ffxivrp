# Staging-only Argon2id POC binary

`hash-wasm-argon2.wasm` is the **unchanged Argon2 binary** embedded in npm
`hash-wasm@4.13.0`, `dist/argon2.umd.min.js` (`name:"argon2",data:"…"`).
The archive was obtained with `npm pack hash-wasm@4.13.0`.

- Binary SHA-256: `7a25eff94eb7bc559acb7305d8352ed24470670a9ae653d79d86f92f8a395c3d`
- Upstream: <https://github.com/Daninet/hash-wasm>
- License: [MIT](HASH_WASM_LICENSE); upstream `src/argon2.c` says it is based on Go crypto Argon2 and written by Dani Biró.
- `../hash-wasm.ts` adapts upstream `lib/argon2.ts` H′ initialization to a static
  Workers module import, using the existing noble BLAKE2b implementation. No
  runtime compilation, fetched code, alternate KDF or lowered parameters.
- Fixed Argon2id v19, m=19456 KiB, t=2, p=1, 16-byte salt, 32-byte digest.
  Tests compare four input vectors with noble, including empty, UTF-8 and
  legacy 256-character passwords, plus salted create/verify/dummy work.
- A single synchronous instance is reused. It is initialized once and its
  workspace is cleared after each call. Reported linear memory excludes the
  rest of the isolate and is **not** a peak-memory acceptance result.

This is an experiment, not an approved production cryptographic dependency.
The ordinary application entrypoint does not import it. Promotion requires
CPU headroom, full authentication-path tests and a review of provenance,
memory/zeroization and maintenance. The initial argon2-browser candidate was
discarded after a slow local probe; its binaries are not shipped here.
