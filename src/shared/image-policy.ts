export const IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"] as const;
export const SOURCE_IMAGE_BYTES = 20_000_000;
export const OUTPUT_IMAGE_BYTES = 1_572_864;
export const SOURCE_IMAGE_PIXELS = 24_000_000;
export const SOURCE_IMAGE_EDGE = 8192;
export const IMAGE_EDGE = 4096;
export const AVATAR_EDGE = IMAGE_EDGE;
export const GALLERY_EDGE = IMAGE_EDGE;
export const PRODUCT_EDGE = IMAGE_EDGE;
export const WEBP_QUALITIES = [0.95, 0.91, 0.87] as const;
// At most 10 sizes / 30 encodes; always redraw the original bitmap.
export const IMAGE_SCALE_STEP = 0.8;
export const IMAGE_MAX_SIZES = 10;
