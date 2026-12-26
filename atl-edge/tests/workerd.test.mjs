import assert from "node:assert/strict";
import test from "node:test";
import {demoCode, fixture, origin, ownerSample, publicSample} from "./fixture.mjs";
import {sections} from "../snapshots.mjs";

const login = (call,code=demoCode,from=origin) => call("/api/session",{
  method:"POST", body:JSON.stringify({code}),headers:{"Content-Type":"application/json",Origin:from},
});
const auth = cookie => ({headers:{Cookie:cookie}});
const cookieOf = response => response.headers.get("Set-Cookie")?.split(";")[0];
const full = data => ({generated_at:data.generated_at,base:null,changes:data});
const latest = "/api/public/snapshot";

test("all 7 public pages, 8 administrator pages and workers; QED isolated; raw files closed", async t=>{
  const {mf,call,seed} = await fixture();
  t.after(()=>mf.dispose());
  assert.equal((await call(latest)).status,503);
  assert.equal((await mf.dispatchFetch("https://qed.it.kr/admin")).status,404);
  for(const path of ["/api/session?key=a","/api/public/snapshot?section=logs","/_atl/admin?key=b"]) {
    assert.equal((await call(path)).status,400);
  }
  for (const path of ["/owner.html","/login.html","/portal.html","/static/secret.js",
    "/api/grading","/api/admin","/v1/poll","/api/orders","/wrangler.json","/tests/demo.mjs","/atl"]) {
    assert.equal((await call(path)).status,404,path);
  }
  const d = await seed();
  for (const path of ["/", "/performance", "/council", "/organization", "/history", "/research", "/about"]) {
    const response=await call(path);
    assert.equal(response.status,200,path);
    assert.match(await response.text(),/static\/public.js/);
    assert.match(response.headers.get("Content-Security-Policy"),/frame-ancestors 'none'/);
  }
  const snapshot = await call(latest,auth("mg_session=qed"));
  assert.deepEqual(await snapshot.json(),d);
  assert.equal(snapshot.headers.get("X-ATL-Stale"),"0");
  assert.equal((await call(latest,{headers:{"If-None-Match":snapshot.headers.get("ETag")}})).status,304);
  assert.equal(await (await call(latest,{method:"HEAD"})).text(),"");
  assert.deepEqual(await (await call("/status")).json(),d.health);
  const cache=(await mf.getCaches()).default;
  assert.ok(await cache.match(origin+latest));
  const res = await login(call);
  assert.equal(res.status,204);
  assert.match(res.headers.get("Set-Cookie"),/^__Host-atl-edge=[0-9a-f]{64}; Path=\/; Secure; HttpOnly; SameSite=Strict; Max-Age=86400/);
  const owner=auth(cookieOf(res));
  assert.equal((await call("/static/owner.js")).status,401);
  assert.equal((await call("/static/owner.js",owner)).status,200);
  for (const s of sections) {
    const api="/api/admin/"+s, path=s==="overview"?"/admin":"/admin/"+s;
    const unauth = await call(path,auth("mg_session=abc; __Host-atl-session=other"));
    assert.equal(unauth.status,401);
    assert.match(await unauth.text(),/access-form/);
    const page=await call(path,owner);
    assert.equal(page.status,200);
    assert.match(await page.text(),/static\/owner.js/);
    const privateData = await call(api,owner);
    assert.equal(privateData.status,200,api);
    assert.equal(privateData.headers.get("Cache-Control"),"private, no-store");
    assert.equal((await privateData.json()).section,s);
    assert.equal((await call(api)).status,401);
    assert.equal(await cache.match(origin+api),undefined);
    assert.equal(await cache.match(origin+path),undefined);
  }
  for (const suffix of ["?page=0","?venue=X&venue=XKRX","?page=1&page=1","?venue=other","?id=1","?page=1000000"]) {
    assert.equal((await call("/api/admin/portfolio"+suffix,owner)).status,400);
  }
  assert.match(await (await call("/api/admin/portfolio?venue=XKRX&page=1",owner)).text(),/XKRX/);
  assert.doesNotMatch(await (await call(latest,owner)).text(),/HIDDEN-FIXTURE|sample-one|worker_id/);
});

test("D1 atomic login budget and per-location pressure relief", async t=>{
  const {mf,call,db} = await fixture();
  t.after(()=>mf.dispose());
  assert.equal((await login(call,demoCode,"https://qed.it.kr")).status,403);
  assert.equal((await login(call,"x".repeat(1025))).status,413);
  const failed=await Promise.all(Array.from({length:8},()=>login(call,"9".repeat(32))));
  assert.equal(failed.filter(r=>r.status===401).length,5);
  assert.equal(failed.filter(r=>r.status===429).length,3);
  assert.equal((await login(call)).status,429);
  await db.prepare("UPDATE login_reservations SET started_at=0").run();
  assert.equal((await login(call)).status,429);
  assert.ok((await db.prepare("SELECT count(*) AS n FROM login_traffic").first()).n<=8);
});

test("D1 expired sessions, rotation and single/global revocation", async t=>{
  const {mf,call,db}=await fixture();
  t.after(()=>mf.dispose());
  const first=cookieOf(await login(call)), second=cookieOf(await login(call));
  assert.ok(first && second && first!==second);
  const del = (Cookie,all=false,Origin=origin)=>call("/api/session"+(all?"/all":""),{
    method:"DELETE", headers:{Cookie,Origin}});
  assert.equal((await del(first,true,"https://qed.it.kr")).status,403);
  assert.equal((await del(first)).status,204);
  assert.equal((await call("/admin",auth(first))).status,401);
  assert.equal((await call("/admin",auth(second))).status,200);
  assert.equal((await del(first,true)).status,401);
  const third=cookieOf(await login(call));
  assert.equal((await del(third,true)).status,204);
  assert.equal((await call("/admin",auth(second))).status,401);
  assert.equal((await call("/admin",auth(third))).status,401);
  const fourth=cookieOf(await login(call));
  assert.equal((await call("/admin",auth(fourth+"; "+fourth))).status,401);
  await db.prepare("UPDATE owner_sessions SET expires_at=0").run();
  assert.equal((await call("/api/admin/logs",auth(fourth))).status,401);
});

test("signed public deltas, replay, timestamps, publication embargo and account regression",async t=>{
  const {mf,call,upload}=await fixture();
  t.after(()=>mf.dispose());
  const now=Date.now(), data=publicSample(now), payload=full(data);
  const push=(body,options)=>upload("public",body,options).then(r=>r.status);
  assert.equal((await call("/_atl/public",{method:"PUT"})).status,403);
  assert.equal(await push(payload,{body:"{}"}),403);
  assert.equal(await push(payload,{headers:{"Content-Encoding":"gzip"}}),415);
  assert.equal(await push(full(publicSample(now-151000))),422);
  assert.equal(await push(full(publicSample(now+50000))),422);
  assert.equal(await push({base:null,generated_at:data.generated_at,changes:ownerSample()}),422);
  assert.equal(await push(full({...data,delay_hours:23})),422);
  assert.equal(await push(full({...data,history:[{...data.history[0],day:"2125-03-03"}]})),422);
  assert.equal(await push(full({...data,secret:"x".repeat(1024**2)})),413);
  assert.equal(await push(payload),204);
  assert.equal(await push(payload),204);
  const next = new Date(now+1000).toISOString();
  const delta={generated_at:next,base:data.generated_at,changes:{generated_at:next,markets:{XNYS:false,XKRX:true}}};
  assert.equal(await push({...delta,base:next}),409);
  assert.equal(await push({...delta,changes:{...delta.changes,private_id:"never"}}),422);
  assert.equal(await push({...delta,changes:{...delta.changes,accounts:data.accounts.slice(1)}}),422);
  assert.equal(await push({...delta,changes:{...delta.changes,accounts:data.accounts.slice(0,-1)}}),409);
  assert.equal(await push(delta),204);
  assert.equal(await push(delta),204);
  assert.equal(await push(payload),409);
  const current = await (await call(latest)).json();
  assert.deepEqual(current.accounts,data.accounts);
  assert.deepEqual(current.markets,delta.changes.markets);
  const stamp=new Date(now+2000).toISOString();
  const statuses=await Promise.all([true,false].map(v=>push({base:next,generated_at:stamp,
    changes:{generated_at:stamp,markets:{XNYS:v,XKRX:true}}})));
  assert.deepEqual(statuses.sort(),[204,409]);
});

test("one administrator page delta, idempotent heartbeat, deletion, ETag version, p95 sample",async t=>{
  const {mf,call,db,seed,upload}=await fixture();
  t.after(()=>mf.dispose());
  const data=await seed(), now=Date.now();
  const owner=auth(cookieOf(await login(call)));
  const pages=ownerSample();
  const update={base:data.generated_at,generated_at:new Date(now+1).toISOString(),
    changes:{"portfolio/all/2":{...pages["portfolio/all/1"],page:2}}};
  const push=body=>upload("admin",body).then(r=>r.status);
  assert.equal(await push({...update,changes:{"overview/all/1":null}}),422);
  assert.equal(await push({...update,changes:{"__proto__/all/3":null}}),422);
  assert.equal(await push({...update,changes:{"workers/all/1":{...pages["workers/all/1"],key:"forbidden"}}}),422);
  assert.equal(await push({...update,changes:{"logs/all/1":{...pages["logs/all/1"],kpis:{api_key:"forbidden"}}}}),422);
  assert.equal(await push({...update,changes:{"logs/all/1":{...pages["logs/all/1"],warnings:["Bearer redacted"]}}}),422);
  assert.equal(await push({...update,base:null}),422);
  assert.equal(await push(update),204);
  assert.equal(await push(update),204);
  assert.equal((await (await call("/api/admin/portfolio?page=2",owner)).json()).page,2);
  const bucket=await mf.getR2Bucket("ATL_ADMIN");
  const old=await bucket.head("atl/admin/v1.pack");
  const pulse={base:update.generated_at,generated_at:new Date(now+2).toISOString(),changes:{}};
  assert.equal(await push(pulse),204);
  const unchanged=await (await call("/api/admin/portfolio?page=2",owner)).json();
  assert.equal(Date.parse(unchanged.as_of),Date.parse(pulse.generated_at));
  const latest=await bucket.head("atl/admin/v1.pack");
  assert.notEqual(old.etag,latest.etag);
  assert.equal(await push({base:pulse.generated_at,generated_at:new Date(now+3).toISOString(),
    changes:{"portfolio/all/2":null}}),204);
  assert.equal((await call("/api/admin/portfolio?page=2",owner)).status,404);
  const latency=[];
  for (let i=0;i<45;i++) {
    const start=performance.now();
    const res=await call("/api/admin/"+sections[i%sections.length],owner);
    assert.equal(res.status,200);
    await res.json();
    latency.push(performance.now()-start);
  }
  latency.sort((a,b)=>a-b);
  t.diagnostic("local workerd authenticated GET x45 p95 ms "+latency[Math.ceil(latency.length*.95)-1].toFixed(1));
  assert.equal((await db.prepare("SELECT count(*) AS n FROM owner_sessions").first()).n,1);
});

test("origin outage retains latest safe output and removes stale public tickers",async t=>{
  const {mf,call,seed}=await fixture();
  t.after(()=>mf.dispose());
  await seed();
  const previous=publicSample(Date.now()-700000);
  const bucket=await mf.getR2Bucket("ATL_PUBLIC");
  await bucket.put("atl/public/v1.json",JSON.stringify(previous),{customMetadata:{generated:previous.generated_at}});
  const res=await call(latest);
  assert.equal(res.headers.get("X-ATL-Stale"),"1");
  const body=await res.json();
  assert.deepEqual(body.accounts,previous.accounts);
  assert.deepEqual(body.history,[]);
  assert.equal(body.council.state,"unknown");
  assert.equal(body.markets.XNYS,null);
  const admin=await mf.getR2Bucket("ATL_ADMIN");
  const pack=await admin.get("atl/admin/v1.pack");
  await admin.put("atl/admin/v1.pack",await pack.arrayBuffer(),{customMetadata:{generated:previous.generated_at}});
  const session=auth(cookieOf(await login(call)));
  const stale=await call("/api/admin/workers",session);
  assert.equal(stale.headers.get("X-ATL-Stale"),"1");
  assert.ok((await stale.json()).workers.every(w=>!w.online));
});
