import { OUTPUT_IMAGE_BYTES } from "../../../shared/image-policy";
import { validateWebp, WebpError } from "../../../shared/webp";
import { bytesToHex } from "@noble/hashes/utils.js";
import { ApiError } from "../../http/api";
import { readBounded } from "../../http/validation";

export async function validateUploadedImage(request: Request) {
  if (request.headers.get("content-type")?.split(";")[0]?.trim().toLowerCase() !== "image/webp") {
    throw new ApiError("UNSUPPORTED_MEDIA_TYPE");
  }
  const bytes = await readBounded(request.body, OUTPUT_IMAGE_BYTES, request.headers.get("content-length"));
  try {
    const dimensions = validateWebp(bytes);
    const sourceHash = bytesToHex(new Uint8Array(await crypto.subtle.digest("SHA-256", bytes)));
    return { bytes, sourceHash, ...dimensions };
  } catch (error) {
    if (error instanceof WebpError) throw new ApiError(error.code);
    throw error;
  }
}
