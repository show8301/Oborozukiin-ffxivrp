import { expect,it } from "vitest";
import { validateUploadedImage } from "../../src/server/modules/media/image";
import { OUTPUT_IMAGE_BYTES } from "../../src/shared/image-policy";
import { structuralWebp,tinyWebp } from "../fixtures/media";

function stream(bytes:Uint8Array,block=65536) {
  let offset=0;
  return new ReadableStream<Uint8Array>({pull(c){if(offset===bytes.length)c.close();else{const end=Math.min(offset+block,bytes.length);c.enqueue(bytes.slice(offset,end));offset=end;}}});
}
it("bounds actual streamed bodies even with missing or under-reported Content-Length",async()=>{
  for(const length of [undefined,"1"]){
    const request=new Request("https://example.invalid",{method:"PUT",headers:{"Content-Type":"image/webp",...(length?{"Content-Length":length}:{})},body:stream(new Uint8Array(OUTPUT_IMAGE_BYTES+1))});
    await expect(validateUploadedImage(request)).rejects.toMatchObject({code:"PAYLOAD_TOO_LARGE"});
  }
  const exact=structuralWebp(1,1,OUTPUT_IMAGE_BYTES);
  const valid=await validateUploadedImage(new Request("https://example.invalid",{method:"PUT",headers:{"Content-Type":"image/webp"},body:stream(exact)}));
  expect(valid.bytes.length).toBe(OUTPUT_IMAGE_BYTES);
});
it("rejects source formats, empty files and malformed declarations without Images",async()=>{
  for(const type of ["image/png","image/jpeg","image/svg+xml","text/html"]){
    await expect(validateUploadedImage(new Request("https://example.invalid",{method:"PUT",headers:{"Content-Type":type},body:tinyWebp()}))).rejects.toMatchObject({code:"UNSUPPORTED_MEDIA_TYPE"});
  }
  await expect(validateUploadedImage(new Request("https://example.invalid",{method:"PUT",headers:{"Content-Type":"image/webp"},body:new Uint8Array()}))).rejects.toMatchObject({code:"UNSUPPORTED_MEDIA_TYPE"});
});
