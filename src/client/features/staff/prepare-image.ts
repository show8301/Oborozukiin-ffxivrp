import {
  IMAGE_TYPES, OUTPUT_IMAGE_BYTES, SOURCE_IMAGE_BYTES, SOURCE_IMAGE_EDGE, SOURCE_IMAGE_PIXELS,
  IMAGE_EDGE, WEBP_QUALITIES, IMAGE_MAX_SIZES, IMAGE_SCALE_STEP,
} from "../../../shared/image-policy";
import { sourceImageDimensions, SourceImageError } from "../../../shared/source-image";
import { validateWebp } from "../../../shared/webp";

export class ImagePreparationError extends Error {}
export type EncodeAttempt = { width: number; height: number; quality: number; bytes: number };

async function removeCanvasMetadata(blob: Blob) {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  const view = new DataView(bytes.buffer);
  const tag = (at: number) => String.fromCharCode(...bytes.subarray(at, at + 4));
  if (bytes.length < 20 || tag(0) !== "RIFF" || tag(8) !== "WEBP" || view.getUint32(4, true) + 8 !== bytes.length) {
    throw new ImagePreparationError("瀏覽器未產生合規 WebP，請更換瀏覽器。");
  }
  const chunks: Uint8Array[] = [];
  for (let offset = 12; offset < bytes.length;) {
    if (offset + 8 > bytes.length) throw new ImagePreparationError("WebP 結構異常。");
    const type = tag(offset), size = view.getUint32(offset + 4, true);
    const end = offset + 8 + size + (size & 1);
    if (end > bytes.length) throw new ImagePreparationError("WebP 結構異常。");
    if (!["ICCP", "EXIF", "XMP "].includes(type)) {
      const chunk = bytes.slice(offset, end);
      if (type === "VP8X" && size === 10) chunk[8] = chunk[8]! & ~0x2c;
      chunks.push(chunk);
    }
    offset = end;
  }
  const output = new Uint8Array(12 + chunks.reduce((size, chunk) => size + chunk.length, 0));
  output.set(bytes.subarray(0, 12)); new DataView(output.buffer).setUint32(4, output.length - 8, true);
  let offset = 12; for (const chunk of chunks) { output.set(chunk, offset); offset += chunk.length; }
  return new Blob([output], { type: "image/webp" });
}

export async function prepareImage(file: File, longEdge = IMAGE_EDGE,
  options: { signal?: AbortSignal; onAttempt?: (attempt: EncodeAttempt) => void } = {}): Promise<Blob> {
  const { signal, onAttempt } = options;
  const check = () => signal?.throwIfAborted();
  check();
  const type = IMAGE_TYPES.find(type => type === file.type);
  if (!type || file.size === 0 || file.size > SOURCE_IMAGE_BYTES || longEdge !== IMAGE_EDGE) {
    throw new ImagePreparationError("請選擇 20 MB 以下的 JPEG、PNG 或 WebP 圖片。");
  }
  try {
    sourceImageDimensions(new Uint8Array(await file.arrayBuffer()), type);
  } catch (error) {
    throw new ImagePreparationError(error instanceof SourceImageError && error.code === "PAYLOAD_TOO_LARGE"
      ? "圖片超過 24 MP 或單邊 8192 px。" : "圖片檔案格式異常，請更換圖片。");
  }
  check();
  let image: ImageBitmap;
  try { image = await createImageBitmap(file, { imageOrientation: "from-image" }); }
  catch { throw new ImagePreparationError("無法解碼圖片，請更換圖片或瀏覽器。"); }
  const canvas = document.createElement("canvas");
  let fallback = false;
  try {
    check();
    if (!image.width || !image.height || Math.max(image.width, image.height) > SOURCE_IMAGE_EDGE || image.width * image.height > SOURCE_IMAGE_PIXELS) {
      throw new ImagePreparationError("圖片超過 24 MP 或單邊 8192 px。");
    }
    const context = canvas.getContext("2d");
    if (!context) throw new ImagePreparationError("瀏覽器無法處理圖片，請更換瀏覽器後再試。");
    let edge = Math.min(longEdge, Math.max(image.width, image.height));
    for (let step = 0; step < IMAGE_MAX_SIZES; step++) {
      const ratio = Math.min(1, edge / Math.max(image.width, image.height));
      canvas.width = Math.max(1, Math.round(image.width * ratio));
      canvas.height = Math.max(1, Math.round(image.height * ratio));
      context.drawImage(image, 0, 0, canvas.width, canvas.height);
      for (const quality of WEBP_QUALITIES) {
        check();
        let encoded: Blob | null = null;
        if (!fallback) {
          try { encoded = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/webp", quality)); }
          catch { /* Try the local WASM encoder below. */ }
          fallback = !encoded || encoded.type !== 'image/webp' || encoded.size === 0;
        }
        check();
        if (fallback) {
          try {
            const { encodeWebpFallback } = await import('./webp-fallback');
            check();
            encoded = await encodeWebpFallback(canvas, quality, signal);
          } catch {
            check();
            throw new ImagePreparationError('圖片壓縮失敗，請重新選圖或稍後再試；原圖片不會被替換。');
          }
        }
        const blob = await removeCanvasMetadata(encoded!);
        onAttempt?.({ width: canvas.width, height: canvas.height, quality, bytes: blob.size });
        if (blob.size <= OUTPUT_IMAGE_BYTES) {
          try { validateWebp(new Uint8Array(await blob.arrayBuffer())); }
          catch { throw new ImagePreparationError("瀏覽器未產生合規 WebP，請更換瀏覽器。"); }
          check();
          return blob;
        }
      }
      if (edge === 1) break;
      edge = Math.max(1, Math.floor(edge * IMAGE_SCALE_STEP));
    }
    throw new ImagePreparationError("圖片在壓縮與縮尺寸後仍超過 1.5 MiB，請更換圖片。");
  } finally { image.close(); canvas.width = 0; canvas.height = 0; }
}
