import {test} from "node:test";
import assert from "node:assert/strict";
import {randomBytes,createHash,createHmac} from "node:crypto";
import {fixture,origin,demoCode,ownerSample} from "./fixture.mjs";

const row = i => ({
  "주문 시각":new Date(Date.UTC(2024,0,1,0,0,i)).toISOString(),"계좌":"XNYS · 합성 시험",
  "종목":"TEST","구분":"BUY","수량":i+1,"체결가":1,"상태":"FILLED","실현손익":null,
  "상세":{fee:1,currency:"USD",price_source:"fixture"},
});
const batch=(start,n) => Array.from({length:n},(_,i) => row(start+i));
const hash = body => createHash("sha256").update(body).digest("hex");

async function setup(t) {
  const keys={public:randomBytes(32).toString("hex"),admin:randomBytes(32).toString("hex")};
  const {mf,call,upload}=await fixture(undefined,keys);
  t.after(()=>mf.dispose());
  const login=await call("/api/session",{method:"POST",headers:{Origin:origin,"Content-Type":"application/json"},
    body:JSON.stringify({code:demoCode})});
  const Cookie=login.headers.get("Set-Cookie").split(";")[0];
  const get=(page,venue="all")=>call("/api/admin/portfolio?venue="+venue+"&page="+page,{headers:{Cookie}});
  async function send(rows,status=204,key=keys.admin,route,tag="history") {
    const body=JSON.stringify(rows);
    const id=hash(body);
    const signature=createHmac("sha256",Buffer.from(key,"hex")).update("atl-v1:"+tag+":"+id).digest("hex");
    const result=await call("/_atl/history/"+(route??id),{method:"PUT",body,headers:{
      "X-ATL-Digest":id,"X-ATL-Signature":signature,"Content-Type":"application/json"}});
    assert.equal(result.status,status);
    return id;
  }
  let now=Date.now();
  async function publish(total,chunks,venue="all",alter=()=>{}) {
    const generated_at=new Date(++now).toISOString();
    const changes=ownerSample(generated_at);
    const page=changes["portfolio/"+venue+"/1"];
    page.groups.push({title:"주문과 체결 이력",rows:[]});
    page._history={total,chunks,size:128};
    alter(page,changes);
    const result=await upload("admin",{base:null,generated_at,changes});
    return result.status;
  }
  return {keys,send,publish,get,call,bucket:await mf.getR2Bucket("ATL_ADMIN"),upload};
}

test("38,400 private orders fit a bounded manifest and resolve newest-first across chunk boundaries", async t=>{
  const {send,publish,get,upload,bucket}=await setup(t);
  const chunks=[];
  const total=38_400;
  for(let start=0;start<total;start+=128) chunks.push(await send(batch(start,128)));
  assert.equal(await publish(total,chunks),204);
  const key="atl/admin/v1.pack";
  const head=await bucket.head(key);
  const generated_at=new Date(Date.now()+10).toISOString();
  const update=await upload("admin",{base:head.customMetadata.generated,generated_at,changes:{}});
  assert.equal(update.status,204);
  const time=[];
  for(const page of [1,4,456,959,960,...Array.from({length:20},(_,i)=>48*i+2)]) {
    const start=performance.now();
    const result=await get(page);
    assert.equal(result.status,200);
    const data=await result.json();
    time.push(performance.now()-start);
    assert.equal(data.page,page);
    assert.equal(data.more,page<960);
    assert.equal(data._history,undefined);
    assert.deepEqual(data.groups.at(-1).rows,batch(total-page*40,40).reverse());
  }
  t.diagnostic("38,400 orders, "+head.size+" packed bytes, 25 reads, local p95 "+time.sort((a,b)=>a-b)[23].toFixed(2)+"ms");
  assert.equal((await get(961)).status,404);
});

test("only admin-signed, bounded, ordered, sanitized chunks are accepted",async t=>{
  const {send,call,keys,bucket}=await setup(t);
  const rows=batch(0,2);
  const id=await send(rows);
  const etag=(await bucket.head("history/v1/"+id)).etag;
  assert.equal(await send(rows),id);
  assert.equal((await bucket.head("history/v1/"+id)).etag,etag);
  assert.equal((await call("/_atl/history/"+id)).status,405);
  assert.equal((await call("/api/admin/portfolio")).status,401);
  await send(rows,403,keys.public);
  await send(rows,403,keys.admin,hash("wrong"));
  await send(rows,403,keys.admin,id,"admin");
  await send([{...row(1),종목:"X".repeat(256*1024)}],413);
  for(const bad of [[],batch(0,129),rows.reverse(),[{...row(0),계좌:"unlisted"}],
    [{...row(0),상세:{other:1}}],[{...row(0),상세:{reason:"token=forbidden"}}],
    [{...row(0),상세:{reason:{}}}],[{...row(0),수량:{}}]]) await send(bad,422);
});

test("private pagination checks empty, partial, mismatched, missing and corrupt chunks",async t=>{
  const {send,publish,get,bucket}=await setup(t);
  assert.equal(await publish(0,[]),204);
  assert.deepEqual((await (await get(1)).json()).groups.at(-1).rows,[]);
  assert.equal((await get(2)).status,404);
  const chunks=[await send(batch(0,128)),await send(batch(128,3))];
  assert.equal(await publish(131,chunks,"XNYS"),204);
  const latest=await (await get(1,"XNYS")).json();
  assert.deepEqual(latest.groups.at(-1).rows,batch(91,40).reverse());
  const oldest=await (await get(4,"XNYS")).json();
  assert.deepEqual(oldest.groups.at(-1).rows,batch(0,11).reverse());
  assert.equal(oldest.more,false);
  assert.equal(await publish(131,chunks,"XKRX"),204);
  assert.equal((await get(1,"XKRX")).status,503);
  assert.equal(await publish(132,chunks),204);
  assert.equal((await get(1)).status,503);
  assert.equal(await publish(131,chunks),204);
  await bucket.put("history/v1/"+chunks[1],JSON.stringify(batch(122,3)));
  await send(batch(128,3),503);
  assert.equal((await get(1)).status,503);
  await bucket.delete("history/v1/"+chunks[0]);
  assert.equal((await get(4)).status,503);
});

test("invalid or ambiguous manifests cannot replace a valid generation",async t=>{
  const {publish,send,get}=await setup(t);
  const h=[await send(batch(0,1))];
  assert.equal(await publish(1,h),204);
  for(const [count,ids] of [[2,[]],[1,["bad"]],[-1,[]],[0.5,h],[131073,Array(1025).fill(h[0])]])
    assert.equal(await publish(count,ids),422);
  for(const alter of [
    p=>p._history.size=40,
    p=>p.groups.at(-1).rows.push(row(0)),
    p=>p.groups.at(-1).title="wrong",
    p=>p.groups[0]._history=p._history,
    (p,c)=>c["logs/all/1"]._history=p._history,
    (p,c)=>c["portfolio/all/2"]={...p,page:2,_history:undefined},
  ]) assert.equal(await publish(1,h,"all",alter),422);
  assert.deepEqual((await (await get(1)).json()).groups.at(-1).rows,[row(0)]);
});
