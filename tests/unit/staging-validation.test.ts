import { Hono } from "hono";
import { expect,it } from "vitest";
import { isPhaseTwoAllowed,isLocalPhaseTwo } from "../../src/server/http/api";
import type { AppEnv } from "../../src/server/http/api";
const app = new Hono<AppEnv>().get("/",(c)=>c.json({allowed:isPhaseTwoAllowed(c),local:isLocalPhaseTwo(c)}));
it("restricts hosted validation to a short-lived authenticated Staging request without making its Cookie local",async()=>{
  const now=Date.now();
  const settings={STAGING_VALIDATION_TOKEN:"synthetic-test-only",STAGING_VALIDATION_EXPIRES:String(now+60_000)};
  for(const [url,authorization,vars,allowed] of [
    ["https://dev.oborozuki-in.net/","Bearer synthetic-test-only",settings,true],
    ["https://oborozuki-in.net/","Bearer synthetic-test-only",settings,false],
    ["https://dev.oborozuki-in.net/","",settings,false],
    ["https://dev.oborozuki-in.net/","Bearer wrong",settings,false],
    ["https://dev.oborozuki-in.net/","Bearer synthetic-test-only",{...settings,STAGING_VALIDATION_EXPIRES:String(now)},false],
    ["https://dev.oborozuki-in.net/","Bearer synthetic-test-only",{},false],
  ] as const){
    const response=await app.request(url,{headers:{Authorization:authorization}},vars as unknown as WorkerEnv);
    expect(await response.json()).toEqual({allowed,local:false});
  }
});
