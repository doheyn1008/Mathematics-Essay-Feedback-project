import {test} from "node:test";
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {spawnSync} from "node:child_process";
import {join} from "node:path";
import {fileURLToPath} from "node:url";
import {mkdirSync,mkdtempSync,writeFileSync,readFileSync,utimesSync,unlinkSync,rmdirSync} from "node:fs";
import {ownerSample,root} from "./fixture.mjs";
import {plan} from "../scripts/plan-history.mjs";
import {applyAdmin} from "../snapshots.mjs";

const sha=data=>createHash("sha256").update(data).digest("hex");
const day=86400_000;
const stamp=n=>new Date(n).toISOString();
const current=sha("current"),backup=sha("backup"),active=sha("active"),orphan=sha("orphan");
const key=id=>"history/v1/"+id;
function makePack(now,id,mutate=()=>{}) {
  const owners=ownerSample(stamp(now-5000));
  for(const venue of ["all","XNYS","XKRX"]) {
    const page=owners["portfolio/"+venue+"/1"];
    page.groups.push({title:"주문과 체결 이력",rows:[]});
    page._history=venue==="XKRX"?{total:0,size:128,chunks:[]}:{total:1,size:128,chunks:[id]};
  }
  mutate(owners);
  return Buffer.from(applyAdmin(null,owners,now,sha("update")));
}

function fixture(t) {
  const now=Date.now();
  const temp=join(root,".wrangler","tests");
  mkdirSync(temp,{recursive:true});
  const dir=mkdtempSync(join(temp,"offline-"));
  const files=["inventory","checkpoint","current","backup"].map(p=>join(dir,p));
  const [inv,state,live,old]=files;
  t.after(()=>{for (const path of files) unlinkSync(path); rmdirSync(dir);});
  writeFileSync(state,JSON.stringify([active]));
  writeFileSync(live,makePack(now,current));
  writeFileSync(old,makePack(now,backup));
  const objects=[current,backup,active,orphan,sha("young"),sha("boundary")].map((id,index)=>({
    key:key(id),size:512,uploaded:stamp(now-day*[500,500,500,31,29,30][index])}));
  const meta={schema:1,bucket:"atl-edge-private",prefix:"history/v1/",captured_at:stamp(now),
    count:objects.length,objects,truncated:false,checkpoint_sha256:sha(readFileSync(state)),
    current_sha256:sha(readFileSync(live)),rollback_sha256:[sha(readFileSync(old))]};
  const save=data=>writeFileSync(inv,JSON.stringify(data));
  save(meta);
  const args=["30",...files];
  const run=()=>plan(args,now);
  return {meta,save,args,run,now,live,state,old,inv};
}

test("offline review protects current, rollback, exporter checkpoint and retention boundary",t=>{
  const f=fixture(t);
  const report=f.run();
  assert.equal(report.review_only,true);
  assert.equal(report.protected_count,3);
  assert.equal(report.candidate_bytes,512);
  assert.deepEqual(report.candidates,[f.meta.objects[3]]);
  const script=fileURLToPath(new URL("../scripts/plan-history.mjs",import.meta.url));
  const result=spawnSync(process.execPath,[script,...f.args],{encoding:"utf8"});
  assert.equal(result.status,0);
  assert.deepEqual(JSON.parse(result.stdout),report);
  assert.equal(sha(readFileSync(f.state)),f.meta.checkpoint_sha256);
  f.save({...f.meta,truncated:true});
  const failed=spawnSync(process.execPath,[script,...f.args],{encoding:"utf8"});
  assert.equal(failed.status,1);
  assert.equal(failed.stdout,"");
  assert.ok(!failed.stderr.includes(orphan));
});

test("offline review rejects incomplete inventory, missing references and unbounded or unsafe retention",t=>{
  const {meta,save,run,args,now}=fixture(t);
  for(const value of ["","0","6","7.1","3651","30h"]) assert.throws(()=>plan([value,...args.slice(1)],now));
  assert.throws(()=>plan(args.slice(0,-1),now));
  for(const change of [
    m=>m.bucket="atl-edge-public",m=>m.prefix="",m=>m.count++,m=>m.truncated=true,
    m=>m.captured_at=stamp(now+1),m=>m.captured_at=stamp(now-901_000),
    m=>m.objects[0].uploaded=stamp(now+1),m=>m.objects[1].uploaded="yesterday",
    m=>m.objects[1].size=300000,m=>m.objects[2].key="atl/admin/v1.pack",
    m=>m.objects[1].key=m.objects[0].key,
    m=>m.objects[0].key=key(sha("missing current")),m=>m.objects[1].key=key(sha("missing rollback")),
    m=>m.objects[2].key=key(sha("missing active")),m=>m.checkpoint_sha256=sha("stale"),
    m=>m.current_sha256=sha("wrong"),m=>m.rollback_sha256=[m.current_sha256],
    m=>m.rollback_sha256.push(sha("other")),
  ]) {
    const bad=structuredClone(meta);
    change(bad);
    save(bad);
    assert.throws(run);
  }
});

test("offline review rejects stale local exports, malformed manifests, duplicate state and oversized files",t=>{
  const f=fixture(t);
  const {state,old,inv,meta,save,now,run}=f;
  utimesSync(old,new Date(now-day),new Date(now-day));
  assert.throws(run);
  for(const raw of [Buffer.alloc(4),Buffer.alloc(3*1024*1024),makePack(now,backup,owners=>{
    delete owners["portfolio/XKRX/1"];
  }),makePack(now,backup,owners=>{
    owners["portfolio/XNYS/1"]._history.total=2;
  })]) {
    writeFileSync(old,raw);
    save({...meta,rollback_sha256:[sha(raw)]});
    assert.throws(run);
  }
  writeFileSync(old,makePack(now,backup));
  for (const data of [[active,active],["invalid"],{}]) {
    const raw=JSON.stringify(data);
    writeFileSync(state,raw);
    save({...meta,checkpoint_sha256:sha(raw)});
    assert.throws(run);
  }
  writeFileSync(inv,"[");
  assert.throws(run);
});
