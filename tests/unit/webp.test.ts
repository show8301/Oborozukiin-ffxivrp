import { expect, it } from "vitest";
import { validateWebp } from "../../src/shared/webp";
import { OUTPUT_IMAGE_BYTES } from "../../src/shared/image-policy";
import { container, chunk, structuralWebp, tinyWebp } from "../fixtures/media";

it("accepts actual Canvas WebP and structural byte/edge boundaries", () => {
  expect(validateWebp(tinyWebp())).toEqual({width:2,height:2});
  expect(validateWebp(structuralWebp(4096,4096))).toEqual({width:4096,height:4096});
  expect(() => validateWebp(structuralWebp(4097,1))).toThrow("PAYLOAD_TOO_LARGE");
  expect(validateWebp(structuralWebp(1,1,OUTPUT_IMAGE_BYTES))).toEqual({width:1,height:1});
  expect(() => validateWebp(new Uint8Array(OUTPUT_IMAGE_BYTES+1))).toThrow("PAYLOAD_TOO_LARGE");
});
it("rejects malformed containers, padding, trailers, metadata, animations and duplicate data", () => {
  const valid=structuralWebp();
  const length=valid.slice();new DataView(length.buffer).setUint32(4,100,true);
  const version=valid.slice();version[24]=0xe0;
  const badPad=container(chunk("VP8L",new Uint8Array([0x2f,0,0,0,0,0,1])));badPad[badPad.length-1]=1;
  const truncated=valid.slice(0,-1);
  const data=valid.slice(12);
  for(const bytes of [new Uint8Array(),length,version,badPad,truncated,
    container(data, data),container(data,chunk("JUNK",new Uint8Array(2))),
    ...["EXIF","XMP ","ICCP","ANIM","ANMF"].map(type=>container(data,chunk(type,new Uint8Array(2)))),
  ]) expect(()=>validateWebp(bytes)).toThrow("UNSUPPORTED_MEDIA_TYPE");
});
it("allows structural lossless and ALPH transparency while checking flags and ordering", () => {
  const extended=new Uint8Array(10);extended[0]=0x10;
  const lossless=new Uint8Array([0x2f,0,0,0,0x10,0]);
  expect(validateWebp(container(chunk("VP8X",extended),chunk("VP8L",lossless)))).toEqual({width:1,height:1});
  const vp8=new Uint8Array([0x10,0,0,0x9d,1,0x2a,1,0,1,0]);
  const alpha=chunk("ALPH",new Uint8Array([0,128]));
  const header=chunk("VP8X",extended), pixel=chunk("VP8 ",vp8);
  expect(validateWebp(container(header,alpha,pixel))).toEqual({width:1,height:1});
  for(const chunks of [[alpha,pixel],[header,pixel,alpha],[header,alpha,alpha,pixel]]) {
    expect(()=>validateWebp(container(...chunks))).toThrow("UNSUPPORTED_MEDIA_TYPE");
  }
  for(const flag of [1,2,4,8,0x20,0x40,0x80]) {
    const bad=extended.slice();bad[0]=flag;
    expect(()=>validateWebp(container(chunk("VP8X",bad),pixel))).toThrow("UNSUPPORTED_MEDIA_TYPE");
  }
});
it("documents that a valid container does not prove entropy data can decode", () => {
  expect(validateWebp(structuralWebp())).toEqual({width:1,height:1});
});
