// Synthetic Canvas output. No person, metadata or application data.
export const WEBP_BASE64 = "UklGRlAAAABXRUJQVlA4WAoAAAAAAAAAAQAAAQAAVlA4IDIAAACQAQCdASoCAAIAAIAIJZQAAudFtmAA/th+6e0Pwh/n/2W+/7h2Ll3/+rvzt+p7YAAAAA==";
export const tinyWebp = () => Uint8Array.from(atob(WEBP_BASE64), c => c.charCodeAt(0));
export function chunk(type: string, payload: Uint8Array) {
  const bytes = new Uint8Array(8 + payload.length + (payload.length & 1));
  bytes.set([...type].map(c => c.charCodeAt(0)));
  new DataView(bytes.buffer).setUint32(4, payload.length, true); bytes.set(payload, 8);
  return bytes;
}
export function container(...chunks: Uint8Array[]) {
  const bytes = new Uint8Array(12 + chunks.reduce((n, c) => n + c.length, 0));
  bytes.set([82,73,70,70,0,0,0,0,87,69,66,80]);
  new DataView(bytes.buffer).setUint32(4, bytes.length - 8, true);
  let offset = 12; for (const c of chunks) { bytes.set(c,offset); offset += c.length; }
  return bytes;
}
// Deliberately structural only: no claim that these synthetic entropy bytes decode.
export function structuralWebp(width = 1, height = 1, length = 26) {
  const payload = new Uint8Array(length - 20);
  payload[0] = 0x2f;
  new DataView(payload.buffer).setUint32(1, (width - 1) | ((height - 1) << 14), true);
  return container(chunk("VP8L",payload));
}
