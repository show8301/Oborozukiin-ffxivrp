import createEncoder from '@jsquash/webp/codec/enc/webp_enc.js';
import wasmUrl from '@jsquash/webp/codec/enc/webp_enc.wasm?url';
import { defaultOptions } from '@jsquash/webp/meta.js';

// The non-SIMD, single-thread codec also works without SharedArrayBuffer/COOP/COEP.
const encoder = fetch(wasmUrl).then(async response => {
  if (!response.ok) throw new Error('Encoder unavailable');
  return createEncoder({ wasmBinary: await response.arrayBuffer(), noInitialRun: true });
});
const scope = globalThis as unknown as {
  onmessage: (event: MessageEvent<{ pixels: Uint8ClampedArray; width: number; height: number; quality: number }>) => void;
  postMessage: (message: { bytes?: ArrayBuffer; failed?: boolean }, transfer?: Transferable[]) => void;
};
scope.onmessage = async ({ data }) => {
  try {
    const module = await encoder;
    const result = module.encode(data.pixels, data.width, data.height,
      { ...defaultOptions, quality: data.quality * 100, low_memory: 1 });
    if (!result) throw new Error('Encoding failed');
    const bytes = new Uint8Array(result).buffer;
    scope.postMessage({ bytes }, [bytes]);
  } catch { scope.postMessage({ failed: true }); }
};
