import {readFileSync,readdirSync} from "node:fs";
import assert from "node:assert/strict";
import test from "node:test";
import fallback from "../scripts/offline.mjs";

const read=path=>readFileSync(new URL(path,import.meta.url),"utf8");
const json=path=>JSON.parse(read(path));

test("QED, Sites and ATL do not share credentials, bindings, routes or default release targets",()=>{
  const qed=json("../../mathgrade-studio/wrangler.json");
  const edge=json("../wrangler.json");
  const scripts=json("../../package.json").scripts;
  assert.equal(qed.name,"mathgrade-studio");
  assert.equal(qed.vars.ADMIN_SITE_ORIGIN,"https://qed.it.kr");
  assert.equal(edge.name,"atl-read-edge");
  assert.equal(edge.workers_dev,false);
  assert.equal(edge.preview_urls,false);
  assert.equal(edge.routes,undefined);
  assert.ok(edge.assets.run_worker_first);
  assert.ok(!JSON.stringify(scripts).includes("atl-edge"));
  assert.notEqual(edge.d1_databases[0].database_id,qed.d1_databases[0].database_id);
  const existing=new Set([...qed.r2_buckets,...qed.d1_databases].flatMap(x=>[x.binding,x.bucket_name,x.database_name]));
  for (const db of [...edge.r2_buckets,...edge.d1_databases]) {
    assert.ok(!existing.has(db.binding) && !existing.has(db.database_name||db.bucket_name));
    assert.equal(db.remote,false);
  }
  assert.equal(new Set(edge.r2_buckets.map(b=>b.bucket_name)).size,2);
  assert.deepEqual(readdirSync(new URL("../assets",import.meta.url)).sort(),
    ["login.html","owner.html","portal.html","static"]);
  for (const filename of readdirSync(new URL("../assets/static/",import.meta.url))) {
    assert.match(filename,/^[a-z]+\.(js|css)$/);
    assert.doesNotMatch(read("../assets/static/"+filename),/ATL_(?:PUBLIC_PUSH_KEY|ADMIN_PUSH_KEY|OWNER_VERIFIER|LOGIN_PEPPER)|mg_session/);
  }
  assert.doesNotMatch(read("../../.github/workflows/atl-edge.yml"),/--apply|secrets\.|id-token:/);
});
test("first release fallback returns no data or cacheable responses",async()=>{
  for (const path of ["/","/api/admin/logs","/api/session","/api/public/snapshot","/_atl/admin"]) {
    const reply=await fallback.fetch(new Request("https://atl.qed.it.kr"+path));
    assert.equal(reply.status,503);
    assert.equal(reply.headers.get("Cache-Control"),"private, no-store");
    assert.match(await reply.text(),/전환이 보류/);
  }
});
