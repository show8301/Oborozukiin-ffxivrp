import {
  IMAGE_TYPES, OUTPUT_IMAGE_BYTES, SOURCE_IMAGE_BYTES, SOURCE_IMAGE_EDGE, SOURCE_IMAGE_PIXELS, WEBP_QUALITY,
} from "../../../shared/image-policy";
import { bytesToHex } from "@noble/hashes/utils.js";
import { ApiError } from "../../http/api";
import { readBounded } from "../../http/validation";

type Dimensions = { width: number; height: number };

function matches(bytes: Uint8Array, offset: number, ...signature: number[]) {
  return signature.every((byte, index) => bytes[offset + index] === byte);
}

function ascii(bytes: Uint8Array, offset: number) {
  return String.fromCharCode(...bytes.subarray(offset, offset + 4));
}

function png(bytes: Uint8Array, view: DataView): Dimensions | null {
  if (bytes.length < 33 || !matches(bytes, 0, 137, 80, 78, 71, 13, 10, 26, 10) ||
      ascii(bytes, 12) !== "IHDR" || view.getUint32(8) !== 13) return null;
  for (let offset = 8; offset + 12 <= bytes.length;) {
    const length = view.getUint32(offset);
    const type = ascii(bytes, offset + 4);
    offset += length + 12;
    if (offset > bytes.length || type === "acTL") return null;
    if (type === "IEND") {
      return length === 0 && offset === bytes.length
        ? { width: view.getUint32(16), height: view.getUint32(20) } : null;
    }
  }
  return null;
}

function jpeg(bytes: Uint8Array, view: DataView): Dimensions | null {
  if (!matches(bytes, 0, 0xff, 0xd8) || !matches(bytes, bytes.length - 2, 0xff, 0xd9)) return null;
  let dimensions: Dimensions | null = null;
  for (let offset = 2; offset + 4 <= bytes.length;) {
    if (bytes[offset++] !== 0xff) return null;
    while (bytes[offset] === 0xff) offset++;
    const type = bytes[offset++];
    if (offset + 2 > bytes.length) return null;
    const length = view.getUint16(offset);
    if (length < 2 || offset + length > bytes.length) return null;
    if (type === 0xda) return dimensions;
    if (type !== undefined && type >= 0xc0 && type <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(type)) {
      if (length < 8 || dimensions) return null;
      dimensions = { width: view.getUint16(offset + 5), height: view.getUint16(offset + 3) };
    }
    offset += length;
  }
  return null;
}

function webp(bytes: Uint8Array, view: DataView, sanitized: boolean): Dimensions | null {
  if (bytes.length < 20 || ascii(bytes, 0) !== "RIFF" || ascii(bytes, 8) !== "WEBP" ||
      view.getUint32(4, true) + 8 !== bytes.length) return null;
  let canvas: Dimensions | null = null;
  let pixels: Dimensions | null = null;
  let offset = 12;
  for (; offset + 8 <= bytes.length;) {
    const type = ascii(bytes, offset);
    const size = view.getUint32(offset + 4, true);
    const start = offset + 8;
    offset = start + size + (size % 2);
    if (offset > bytes.length || type === "ANIM" || type === "ANMF") return null;
    if (sanitized && !["VP8X", "VP8 ", "VP8L", "ALPH"].includes(type)) return null;
    if (type === "VP8X") {
      if (size !== 10 || start !== 20 || (view.getUint8(start) & (sanitized ? 0x2e : 0x02))) return null;
      canvas = {
        width: (view.getUint32(start + 4, true) & 0xffffff) + 1,
        height: (view.getUint32(start + 6, true) >>> 8) + 1,
      };
    }
    if (type === "VP8 " && size >= 10 && matches(bytes, start + 3, 0x9d, 1, 0x2a)) {
      if (pixels) return null;
      pixels = { width: view.getUint16(start + 6, true) & 0x3fff, height: view.getUint16(start + 8, true) & 0x3fff };
    }
    if (type === "VP8L" && size >= 5 && bytes[start] === 0x2f) {
      if (pixels) return null;
      const bits = view.getUint32(start + 1, true);
      pixels = { width: (bits & 0x3fff) + 1, height: ((bits >>> 14) & 0x3fff) + 1 };
    }
  }
  if (offset !== bytes.length || !pixels ||
      (canvas && (canvas.width !== pixels.width || canvas.height !== pixels.height))) return null;
  return pixels;
}

export function imageDimensions(bytes: Uint8Array, type: typeof IMAGE_TYPES[number], sanitized = false) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const dimensions = type === "image/jpeg" ? jpeg(bytes, view)
    : type === "image/png" ? png(bytes, view) : webp(bytes, view, sanitized);
  if (!dimensions || dimensions.width < 1 || dimensions.height < 1) {
    throw new ApiError("UNSUPPORTED_MEDIA_TYPE");
  }
  if (Math.max(dimensions.width, dimensions.height) > SOURCE_IMAGE_EDGE || dimensions.width * dimensions.height > SOURCE_IMAGE_PIXELS) {
    throw new ApiError("PAYLOAD_TOO_LARGE");
  }
  return dimensions;
}

export async function normalizeImage(request: Request, images: ImagesBinding, longEdge: number) {
  const declared = request.headers.get("content-type")?.split(";")[0]?.trim().toLowerCase();
  const type = IMAGE_TYPES.find((format) => format === declared);
  if (!type) throw new ApiError("UNSUPPORTED_MEDIA_TYPE");

  const source = await readBounded(request.body, SOURCE_IMAGE_BYTES, request.headers.get("content-length"));
  imageDimensions(source, type);
  let output: ReadableStream<Uint8Array>;
  try {
    const transform = await images.input(new Blob([source]).stream())
      .transform({ width: longEdge, height: longEdge, fit: "scale-down" })
      .output({ format: "image/webp", quality: WEBP_QUALITY, anim: false });
    if (transform.contentType() !== "image/webp") throw new ApiError("SERVICE_UNAVAILABLE");
    output = transform.image();
  } catch (error) {
    if (error instanceof ApiError) throw error;
    const code = typeof error === "object" && error !== null && "code" in error ? Number(error.code) : 0;
    throw new ApiError(code === 9412 || code === 9523 ? "UNSUPPORTED_MEDIA_TYPE" : "SERVICE_UNAVAILABLE");
  }

  const bytes = await readBounded(output, OUTPUT_IMAGE_BYTES);
  const dimensions = imageDimensions(bytes, "image/webp", true);
  if (Math.max(dimensions.width, dimensions.height) > longEdge) throw new ApiError("SERVICE_UNAVAILABLE");
  const sourceHash = bytesToHex(new Uint8Array(await crypto.subtle.digest("SHA-256", source)));
  return { bytes, sourceHash, ...dimensions };
}
