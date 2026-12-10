import {
  IMAGE_TYPES, OUTPUT_IMAGE_BYTES, SOURCE_IMAGE_BYTES, SOURCE_IMAGE_EDGE, SOURCE_IMAGE_PIXELS, WEBP_QUALITY,
} from "../../../shared/image-policy";

export async function prepareImage(file: File, longEdge: number): Promise<Blob> {
  if (!IMAGE_TYPES.some((type) => type === file.type) || file.size > SOURCE_IMAGE_BYTES) {
    throw new Error("請選擇 20 MB 以下的 JPEG、PNG 或 WebP 圖片。");
  }
  const image = await createImageBitmap(file);
  try {
    if (Math.max(image.width, image.height) > SOURCE_IMAGE_EDGE || image.width * image.height > SOURCE_IMAGE_PIXELS) {
      throw new Error("圖片超過 24 MP 或單邊 8192 px。");
    }

    const ratio = Math.min(1, longEdge / Math.max(image.width, image.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(image.width * ratio));
    canvas.height = Math.max(1, Math.round(image.height * ratio));
    const context = canvas.getContext("2d");
    if (!context) return file;
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/webp", WEBP_QUALITY / 100));
    return blob?.type === "image/webp" && blob.size <= OUTPUT_IMAGE_BYTES ? blob : file;
  } finally {
    image.close();
  }
}
