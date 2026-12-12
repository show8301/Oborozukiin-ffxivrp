import { expect, it } from "vitest";
import { sourceImageDimensions } from "../../src/shared/source-image";
import { tinyWebp } from "../fixtures/media";

// Header guard fixtures; these deliberately do not claim full PNG decoding.
function pngHeader(width: number, height: number) {
  const bytes = new Uint8Array(45);
  bytes.set([137,80,78,71,13,10,26,10]);
  const view = new DataView(bytes.buffer);
  view.setUint32(8,13); bytes.set(new TextEncoder().encode("IHDR"),12);
  view.setUint32(16,width);view.setUint32(20,height);
  bytes.set(new TextEncoder().encode("IEND"),37);
  return bytes;
}
it("bounds source dimensions before browser decode", () => {
  expect(sourceImageDimensions(pngHeader(8192,1),"image/png")).toEqual({width:8192,height:1});
  expect(sourceImageDimensions(pngHeader(6000,4000),"image/png")).toEqual({width:6000,height:4000});
  for (const [width,height] of [[8193,1],[6000,4001]]) {
    expect(()=>sourceImageDimensions(pngHeader(width!,height!),"image/png")).toThrow("PAYLOAD_TOO_LARGE");
  }
  expect(()=>sourceImageDimensions(pngHeader(0,1),"image/png")).toThrow("UNSUPPORTED_MEDIA_TYPE");
  expect(()=>sourceImageDimensions(new Uint8Array(),"image/jpeg")).toThrow("UNSUPPORTED_MEDIA_TYPE");
  expect(sourceImageDimensions(tinyWebp(),"image/webp")).toEqual({width:2,height:2});
});
