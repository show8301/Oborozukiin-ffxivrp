// Decompose the supplied photo into a stationary light field and a rotating
// surface. Neutral gray leaves the underlying color intact in hard-light mode.
export const RECORD_SURFACE_SIZE = 448;

function blurAxis(source: Uint8ClampedArray, size: number, radius: number, horizontal: boolean) {
  const result = new Uint8ClampedArray(source.length);
  const stride = horizontal ? 4 : size * 4;
  const rowStride = horizontal ? size * 4 : 4;
  const windowSize = radius * 2 + 1;
  for (let row = 0; row < size; row++) {
    for (let channel = 0; channel < 3; channel++) {
      const start = row * rowStride + channel;
      let sum = 0;
      for (let offset = -radius; offset <= radius; offset++) {
        sum += source[start + Math.max(0, offset) * stride]!;
      }
      for (let column = 0; column < size; column++) {
        result[start + column * stride] = sum / windowSize;
        const leaving = Math.max(0, column - radius);
        const entering = Math.min(size - 1, column + radius + 1);
        sum += source[start + entering * stride]! - source[start + leaving * stride]!;
      }
    }
  }
  return result;
}

export function separateRecordSurface(image: HTMLImageElement, light: HTMLCanvasElement, texture: HTMLCanvasElement) {
  if (!CSS.supports('mix-blend-mode', 'hard-light')) return false;
  const size = RECORD_SURFACE_SIZE;
  const background = light.getContext('2d', { willReadFrequently: true });
  const material = texture.getContext('2d');
  if (!background || !material) return false;

  background.clearRect(0, 0, size, size);
  background.drawImage(image, 0, 0, size, size);
  const photo = background.getImageData(0, 0, size, size);
  const blurred = blurAxis(blurAxis(photo.data, size, 8, true), size, 8, false);
  const grain = material.createImageData(size, size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const pixel = (y * size + x) * 4;
      const radius = Math.hypot(x + .5 - size / 2, y + .5 - size / 2) / (size / 2);
      // Preserve the paper edge and the silhouette rather than smearing their
      // colors into the grooves. Only the vinyl annulus needs a moving layer.
      const weight = Math.max(0, Math.min(1, (radius - .36) / .10, (.985 - radius) / .06));
      if (weight === 0) continue;
      grain.data[pixel + 3] = photo.data[pixel + 3]!;
      for (let channel = 0; channel < 3; channel++) {
        const index = pixel + channel;
        const original = photo.data[index]!;
        const base = Math.round(original + (blurred[index]! - original) * weight);
        photo.data[index] = base;
        grain.data[index] = original < base
          ? 127.5 * original / base
          : 127.5 + 127.5 * (original - base) / Math.max(1, 255 - base);
      }
    }
  }
  background.putImageData(photo, 0, 0);
  material.putImageData(grain, 0, 0);
  return true;
}
