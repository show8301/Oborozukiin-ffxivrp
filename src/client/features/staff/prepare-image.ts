import {
  IMAGE_TYPES, OUTPUT_IMAGE_BYTES, SOURCE_IMAGE_BYTES, SOURCE_IMAGE_EDGE, SOURCE_IMAGE_PIXELS,
  IMAGE_EDGE, WEBP_QUALITIES, IMAGE_MAX_SIZES, IMAGE_SCALE_STEP,
} from "../../../shared/image-policy";
import { sourceImageDimensions, SourceImageError } from "../../../shared/source-image";
import { validEdit, rotatedBounds, type ImageEdit } from "../media/geometry";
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
  options: { signal?: AbortSignal; onAttempt?: (attempt: EncodeAttempt) => void; edit?: ImageEdit } = {}): Promise<Blob> {
  const { signal, onAttempt } = options;
  const check = () => signal?.throwIfAborted();
  check();
  if (longEdge !== IMAGE_EDGE) throw new ImagePreparationError("圖片長邊設定不符規格。");
  const image = await decodeSourceImage(file, signal);
  const canvas = document.createElement("canvas");
  let fallback = false;
  const edit = options.edit;
  const basisWidth = edit?.basisWidth ?? image.width, basisHeight = edit?.basisHeight ?? image.height;
  const sourceScale = Math.min(image.width / basisWidth, image.height / basisHeight);
  const width = edit ? edit.width * sourceScale : image.width, height = edit ? edit.height * sourceScale : image.height;
  try {
    check();
    if (!image.width || !image.height || Math.max(image.width, image.height) > SOURCE_IMAGE_EDGE || image.width * image.height > SOURCE_IMAGE_PIXELS) {
      throw new ImagePreparationError("圖片超過 24 MP 或單邊 8192 px。");
    }
    const context = canvas.getContext("2d");
    if (!context) throw new ImagePreparationError("瀏覽器無法處理圖片，請更換瀏覽器後再試。");
    let edge = Math.min(longEdge, Math.max(width, height));
    for (let step = 0; step < IMAGE_MAX_SIZES; step++) {
      const ratio = Math.min(1, edge / Math.max(width, height));
      canvas.width = Math.max(1, (edit ? Math.floor : Math.round)(width * ratio));
      canvas.height = Math.max(1, (edit ? Math.floor : Math.round)(height * ratio));
      if (edit) {
        if (!validEdit(basisWidth, basisHeight, edit)) throw new ImagePreparationError('裁切框超出有效圖片範圍，請縮小或移動裁切框。');
        const a = edit.angle * Math.PI / 180;
        const bounds = rotatedBounds(basisWidth, basisHeight, edit.angle);
        context.setTransform(canvas.width / edit.width, 0, 0, canvas.height / edit.height, 0, 0);
        context.translate(bounds.width / 2 - edit.left, bounds.height / 2 - edit.top);
        context.rotate(a); context.translate(-basisWidth / 2, -basisHeight / 2);
        context.drawImage(image, 0, 0, basisWidth, basisHeight); context.setTransform(1,0,0,1,0,0);
      } else context.drawImage(image, 0, 0, canvas.width, canvas.height);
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

export async function decodeSourceImage(file: File, signal?: AbortSignal): Promise<ImageBitmap> {
  signal?.throwIfAborted();
  const type = IMAGE_TYPES.find(type => type === file.type);
  if (!type || file.size === 0 || file.size > SOURCE_IMAGE_BYTES) {
    throw new ImagePreparationError("請選擇 20 MB 以下的 JPEG、PNG 或 WebP 圖片。");
  }
  try {
    sourceImageDimensions(new Uint8Array(await file.arrayBuffer()), type);
  } catch (error) {
    throw new ImagePreparationError(error instanceof SourceImageError && error.code === "PAYLOAD_TOO_LARGE"
      ? "圖片超過 24 MP 或單邊 8192 px。" : "圖片檔案格式異常，請更換圖片。");
  }
  signal?.throwIfAborted();
  let image: ImageBitmap;
  try { image = await createImageBitmap(file, { imageOrientation: "from-image" }); }
  catch { throw new ImagePreparationError("無法解碼圖片，請更換圖片或瀏覽器。"); }
  if (signal?.aborted || !image.width || !image.height || Math.max(image.width, image.height) > SOURCE_IMAGE_EDGE || image.width * image.height > SOURCE_IMAGE_PIXELS) {
    image.close(); signal?.throwIfAborted(); throw new ImagePreparationError('圖片超過 24 MP 或單邊 8192 px。');
  }
  return image;
}
