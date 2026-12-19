// Serialize WASM work across simultaneous image selections; only one codec heap is retained.
let queue = Promise.resolve();
let worker: Worker | undefined;
let idle: ReturnType<typeof setTimeout> | undefined;
function dispose() { worker?.terminate(); worker = undefined; }

export async function encodeWebpFallback(canvas: HTMLCanvasElement, quality: number, signal?: AbortSignal): Promise<Blob> {
  const previous = queue;
  let release = () => {};
  queue = new Promise<void>(resolve => { release = resolve; });
  await previous;
  try {
    signal?.throwIfAborted();
    clearTimeout(idle);
    worker ??= new Worker(new URL('./webp-encoder.worker.ts', import.meta.url), { type: 'module' });
    const current = worker;
    const pixels = canvas.getContext('2d')!.getImageData(0, 0, canvas.width, canvas.height).data;
    return await new Promise<Blob>((resolve, reject) => {
      const finish = () => {
        signal?.removeEventListener('abort', abort);
        current.onmessage = null; current.onerror = null;
        clearTimeout(timeout);
      };
      const fail = (error: unknown) => { finish(); dispose(); reject(error); };
      const abort = () => fail(signal?.reason ?? new DOMException('Aborted', 'AbortError'));
      // Bound stalled codec/network work without accepting an uncompressed original.
      const timeout = setTimeout(() => fail(new Error('WebP encoder timed out')), 60_000);
      current.onmessage = ({ data }: MessageEvent<{ bytes?: ArrayBuffer; failed?: boolean }>) => {
        if (!data.bytes || data.failed) { fail(new Error('WebP encoding failed')); return; }
        finish(); resolve(new Blob([data.bytes], { type: 'image/webp' }));
      };
      current.onerror = event => { event.preventDefault(); fail(new Error('WebP encoder unavailable')); };
      signal?.addEventListener('abort', abort, { once: true });
      try { current.postMessage({ pixels, width: canvas.width, height: canvas.height, quality }, [pixels.buffer]); }
      catch (error) { fail(error); }
    });
  } finally {
    idle = setTimeout(dispose, 30_000);
    release();
  }
}
