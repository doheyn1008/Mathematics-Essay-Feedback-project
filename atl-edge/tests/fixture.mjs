// In-memory bindings and randomly generated test keys only. This directory is outside assets.
import {createRequire} from "node:module";
import {fileURLToPath} from "node:url";
import {mkdirSync,readFileSync} from "node:fs";
import {createHash,createHmac,randomBytes} from "node:crypto";
import {sample} from "./sample.mjs";
import {sections} from "../snapshots.mjs";

const require = createRequire(new URL("../../mathgrade-studio/package.json",import.meta.url));
const {Miniflare} = require("miniflare");
export const root = fileURLToPath(new URL("../",import.meta.url));
export const demoCode = "12345678901234567890123456789012";
const secret = () => randomBytes(32).toString("hex");
const sign = (key,value) => createHmac("sha256",Buffer.from(key,"hex")).update(value).digest("hex");
const config = JSON.parse(readFileSync(root+"wrangler.json","utf8"));
export const origin = "https://atl.qed.it.kr";

export function publicSample(at = Date.now()) {
  const data=sample(at);
  const marks = Array.from({length:20},(_,i)=>[
    new Date(at - (35 - i) * 86400000).toISOString().slice(0,10),10000+20*i,0.2*i,0,0.02*i]);
  for (const mode of ["price","council","benchmark","shadow"]) {
    data.accounts.push({
      id:"XNYS-"+mode,venue:"XNYS",mode,currency:"USD", start:marks[0][0], end:marks.at(-1)[0],
      excess_from:marks[0][0], as_of:data.generated_at, valuation_missing:false,
      fills:2,closed:1,samples:20,win_streak:1,loss_streak:0,equity:10380,return_pct:3.8,
      day_pct:0.1, week_pct:1, excess_pp:0.2,mdd_pct:0,win_pct:100, volatility_pct:1,
      sharpe:1,points:marks,months:[[marks[0][0].slice(0,7),0.5]],
    });
  }
  data.history = [{day:marks[2][0],account:"XNYS-price",ticker:"DEMO",side:"SELL",realized_pct:1}];
  data.research.available=true;
  data.research.hypotheses=4;
  data.research.completed=2;
  data.research.running=1;
  data.research.progress=50;
  data.council.meetings=3;
  return data;
}

export function ownerSample(as_of = new Date().toISOString()) {
  const result={};
  for(const section of sections.filter(x => x!=="workers")) {
    for (const venue of ["all","XNYS","XKRX"]) {
      result[section+"/"+venue+"/1"]={section,as_of,
        warnings:["합성 자료 · 실제 운용과 무관합니다."],
        page:1, more:false, kpis:{"예시 항목":2},
        groups:[{title:"로컬 점검 · "+venue,rows:[
          {"항목":"검증용 A","표시":"HIDDEN-FIXTURE","시장":venue},
          {"항목":"검증용 B","표시":"정상","시장":venue}]}]};
    }
  }
  result["workers/all/1"]={section:"workers",as_of,initialized:true,jobs:{queued:9,leased:0},workers:[
    {worker_id:"sample-one",online:true,revoked:false,last_seen:Date.now()/1000,
      snapshot:{cpu_pct:15,gpu_pct:12,cpu_c:65,gpu_c:51,thermal_stage:"normal",profile:"ECO",
        reason:"owner_off",ram_mb:16384,ram_free_mb:8500,vram_mb:8192,vram_free_mb:7000},
      stats:{wh:12.5},running:[]},
    {worker_id:"sample-two",online:false,revoked:false,last_seen:null,snapshot:{},stats:{},running:[]},
  ]};
  return result;
}

export async function fixture(port, suppliedKeys) {
  if (process.platform==="win32") {
    mkdirSync(root+".wrangler/tests",{recursive:true});
    process.env.TEMP=process.env.TMP=root+".wrangler/tests";
  }
  if (port && suppliedKeys) throw new Error("Ephemeral keys belong only to in-process contract tests");
  const keys=suppliedKeys ?? {public:secret(),admin:secret()};
  const pepper=secret();
  const mf=new Miniflare({
    host:"127.0.0.1",port,modulesRoot:root,
    compatibilityDate:config.compatibility_date,
    modules:["worker","sessions","snapshots","validate","common"].map(name=>({type:"ESModule",path:root+name+".mjs"})),
    assets:{directory:root+"assets",binding:config.assets.binding,
      routerConfig:{has_user_worker:true,invoke_user_worker_ahead_of_assets:true},
      assetConfig:{html_handling:"none",not_found_handling:"none"}},
    d1Databases:["ATL_AUTH"], r2Buckets:["ATL_PUBLIC","ATL_ADMIN"],
    ratelimits:Object.fromEntries(config.ratelimits.map(({name,simple})=>[name,{simple}])),
    bindings:{ATL_LOCAL_TEST:"1",ATL_PUBLIC_PUSH_KEY:keys.public,ATL_ADMIN_PUSH_KEY:keys.admin,
      ATL_LOGIN_PEPPER:pepper,ATL_OWNER_VERIFIER:sign(pepper,"atl-owner-v1:"+demoCode)},
    outboundService(){throw new Error("No origin requests allowed");}
  });
  const call=(path,init)=>mf.dispatchFetch(origin+path,init);
  const upload=(scope,update,alter={})=>{
    const body=JSON.stringify(update);
    const digest=createHash("sha256").update(body).digest("hex");
    const headers={"Content-Type":"application/json","X-ATL-Digest":digest,
      "X-ATL-Signature":sign(keys[scope],"atl-v1:"+scope+":"+digest)};
    return call("/_atl/"+scope,{method:"PUT",body,...alter,headers:{...headers,...alter.headers}});
  };
  const db=await mf.getD1Database("ATL_AUTH");
  const schema=readFileSync(root+"migrations/0001_sessions.sql","utf8");
  for (const sql of schema.split(";")) if (sql.trim()) await db.prepare(sql).run();
  const seed = async () => {
    const data=publicSample(), generated_at=data.generated_at;
    for(const [scope,changes] of [["public",data],["admin",ownerSample(generated_at)]]) {
      const r=await upload(scope,{generated_at,base:null,changes});
      if (r.status!==204) throw new Error("Unexpected "+scope+" fixture status "+r.status);
    }
    return data;
  };
  return {mf,call,upload,db,seed};
}
