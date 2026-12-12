import { env } from "cloudflare:workers";
import { reset } from "cloudflare:test";
import { beforeEach, expect, it } from "vitest";
import { bytesToHex } from "@noble/hashes/utils.js";
import { app } from "../../src/server";
import { derivePbkdf2, hashPassword, verifyPassword, passwordTestIterations, PBKDF2_TEST_POINTS } from "../../src/server/modules/auth/password";
import { migrate, seedUser, LOCAL_ORIGIN, EXAMPLE_PASSWORD } from "./phase-two-fixture";

const vectors = [
  "bc3ce165d78ec84f2bbe871cd6f6f77fc3b0e507c23b373cd50fd1544ffa7efe",
  "bfcde8fa7ad63c1e0b4c0bc84712e4690093f1c448db503ea5ad3697ee42f49b",
  "a1140ae7ae25b977b1268a1d1da1f4f220a59bd6de38ef6dbb416bd1667cdbab",
  "268dfefdba8672e65ea1f3ccf4439674f18087b6c79678b381b97adb27d3ef3f",
  "fd780f5f3a4f15db357a91a15bc1010eb0b7c9067cd53cc5fd43619ccd6c80e4",
]; // Independently computed by Python hashlib.pbkdf2_hmac.
beforeEach(async()=>{await reset();await migrate();});
it.each(PBKDF2_TEST_POINTS)("cross-checks %i, salts, strict parameters and legacy verification",async(iterations)=>{
  const salt=new TextEncoder().encode("test salt vector");
  expect(bytesToHex(await derivePbkdf2("synthetic PBKDF2 passphrase",salt,iterations))).toBe(vectors[PBKDF2_TEST_POINTS.indexOf(iterations)]);
  const record=await hashPassword("Synthetic1!",iterations);
  expect(record).not.toBe(await hashPassword("Synthetic1!",iterations));
  expect(await verifyPassword("Synthetic1!",record,iterations)).toBe(true);
  expect(await verifyPassword("wrong",record,iterations)).toBe(false);
  expect(await verifyPassword("Synthetic1!",undefined,iterations)).toBe(false);
  for(const value of [record.replace("v=1","v=2"),record.replace(`i=${iterations}`,"i=1"),record+"$extra","bad"]){
    expect(await verifyPassword("Synthetic1!",value,iterations)).toBe(false);
  }
  expect(await verifyPassword(EXAMPLE_PASSWORD,await hashPassword(EXAMPLE_PASSWORD),iterations)).toBe(true);
  expect(()=>passwordTestIterations("1")).toThrow();
});
it.each(PBKDF2_TEST_POINTS)("uses %i through HTTP create, login, first/general change, reset and reactivation",async(iterations)=>{
  await seedUser("p-admin",["ADMIN"]);
  const call=(path:string,method:string,json?:object,cookie?:string)=>app.request(LOCAL_ORIGIN+path,{method,headers:{Origin:LOCAL_ORIGIN,...(json?{"Content-Type":"application/json"}:{}),...(cookie?{Cookie:cookie}:{})},body:json&&JSON.stringify(json)}, {...env,KDF_TEST_ITERATIONS:String(iterations)} as WorkerEnv);
  const signin=async(name:string,password:string)=>{
    const response=await call("/api/auth/login","POST",{username:name,password});expect(response.status).toBe(200);
    return response.headers.get("set-cookie")!.split(";")[0]!;
  };
  const admin=await signin("p-admin",EXAMPLE_PASSWORD);
  const legacyId=await seedUser("p-legacy",["STAFF"]);
  expect((await call(`/api/admin/users/${legacyId}/reset-password`,"POST",{password:"SyntheticLegacy1!"},admin)).status).toBe(204);
  expect(await env.DB.prepare("SELECT password_hash FROM users WHERE id=?").bind(legacyId).first<string>("password_hash")).toContain(`pbkdf2-sha256$v=1$i=${iterations}$`);
  const created=await call("/api/admin/users","POST",{username:"p-worker",password:"Synthetic1!",roles:["STAFF"]},admin);
  expect(created.status).toBe(201);const {data:{id}}=await created.json<{data:{id:string}}>();
  const stored=()=>env.DB.prepare("SELECT password_hash FROM users WHERE id=?").bind(id).first<string>("password_hash");
  expect(await stored()).toContain(`pbkdf2-sha256$v=1$i=${iterations}$`);
  let cookie=await signin("p-worker","Synthetic1!");
  expect((await call("/api/admin/users","GET",undefined,cookie)).status).toBe(403);
  expect((await call("/api/auth/change-password","POST",{currentPassword:"Synthetic1!",newPassword:"Synthetic2!"},cookie)).status).toBe(204);
  expect((await call("/api/auth/me","GET",undefined,cookie)).status).toBe(401);
  cookie=await signin("p-worker","Synthetic2!");
  expect((await call("/api/auth/change-password","POST",{currentPassword:"Synthetic2!",newPassword:"Synthetic3!"},cookie)).status).toBe(204);
  expect((await call(`/api/admin/users/${id}/reset-password`,"POST",{password:"Synthetic4!"},admin)).status).toBe(204);
  cookie=await signin("p-worker","Synthetic4!");
  expect((await call(`/api/admin/users/${id}`,"PATCH",{active:false},admin)).status).toBe(204);
  expect((await call("/api/auth/me","GET",undefined,cookie)).status).toBe(401);
  expect((await call(`/api/admin/users/${id}`,"PATCH",{active:true,password:"Synthetic5!"},admin)).status).toBe(204);
  expect((await call("/api/auth/login","POST",{username:"p-worker",password:"Synthetic4!"})).status).toBe(401);
  await signin("p-worker","Synthetic5!");
  expect(await env.DB.prepare("SELECT must_change_password FROM users WHERE id=?").bind(id).first("must_change_password")).toBe(1);
  expect((await call("/api/auth/login","POST",{username:"unknown",password:"Synthetic1!"})).status).toBe(401);
},20000);
