import { IMAGE_EDGE, OUTPUT_IMAGE_BYTES } from "./image-policy";

export class WebpError extends Error {
  constructor(readonly code: "UNSUPPORTED_MEDIA_TYPE" | "PAYLOAD_TOO_LARGE") { super(code); }
}
const invalid = (): never => { throw new WebpError("UNSUPPORTED_MEDIA_TYPE"); };

// Container/header validation only. Does not decode VP8 entropy/pixel data.
export function validateWebp(bytes: Uint8Array) {
  if (bytes.length > OUTPUT_IMAGE_BYTES) throw new WebpError("PAYLOAD_TOO_LARGE");
  if (bytes.length < 26) return invalid();
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const tag = (at: number) => String.fromCharCode(...bytes.subarray(at, at + 4));
  const uint24 = (at: number) => bytes[at]! | (bytes[at + 1]! << 8) | (bytes[at + 2]! << 16);
  if (tag(0) !== "RIFF" || tag(8) !== "WEBP" || view.getUint32(4, true) + 8 !== bytes.length) return invalid();
  let canvas: { width: number; height: number } | undefined;
  let pixels: { width: number; height: number } | undefined;
  let alpha = false;
  let alphaFlag = false;
  let losslessAlpha = false;
  let offset = 12;
  while (offset < bytes.length) {
    if (offset + 8 > bytes.length) return invalid();
    const type = tag(offset);
    const size = view.getUint32(offset + 4, true);
    const start = offset + 8;
    const end = start + size;
    if (size === 0 || end + (size & 1) > bytes.length || ((size & 1) && bytes[end] !== 0)) return invalid();
    if (type === "VP8X") {
      if (offset !== 12 || canvas || size !== 10 || (bytes[start]! & ~0x10) ||
          bytes[start + 1] || bytes[start + 2] || bytes[start + 3]) return invalid();
      alphaFlag = !!(bytes[start]! & 0x10);
      canvas = { width: uint24(start + 4) + 1, height: uint24(start + 7) + 1 };
    } else if (type === "ALPH") {
      if (!canvas || !alphaFlag || alpha || pixels || size < 2) return invalid();
      const header = bytes[start]!;
      if ((header & 0xc0) || ((header >>> 4) & 3) > 1 || (header & 3) > 1) return invalid();
      if ((header & 3) === 0 && size !== 1 + canvas.width * canvas.height) return invalid();
      alpha = true;
    } else if (type === "VP8 ") {
      if (pixels || size < 10) return invalid();
      const frame = uint24(start);
      if ((frame & 1) || ((frame >>> 1) & 7) > 3 || !(frame & 16) ||
          (frame >>> 5) > size - 10 || bytes[start + 3] !== 0x9d || bytes[start + 4] !== 1 || bytes[start + 5] !== 0x2a) return invalid();
      const w = view.getUint16(start + 6, true), h = view.getUint16(start + 8, true);
      if ((w & 0xc000) || (h & 0xc000)) return invalid();
      pixels = { width: w, height: h };
    } else if (type === "VP8L") {
      if (pixels || alpha || size < 6 || bytes[start] !== 0x2f) return invalid();
      const bits = view.getUint32(start + 1, true);
      if (bits >>> 29) return invalid();
      losslessAlpha = !!(bits & 0x10000000);
      pixels = { width: (bits & 0x3fff) + 1, height: ((bits >>> 14) & 0x3fff) + 1 };
    } else return invalid();
    offset = end + (size & 1);
  }
  if (!pixels || pixels.width < 1 || pixels.height < 1 ||
      (canvas && (canvas.width !== pixels.width || canvas.height !== pixels.height || alphaFlag !== (alpha || losslessAlpha)))) return invalid();
  if (Math.max(pixels.width, pixels.height) > IMAGE_EDGE) throw new WebpError("PAYLOAD_TOO_LARGE");
  return pixels;
}
