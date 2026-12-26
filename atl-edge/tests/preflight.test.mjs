import {test} from "node:test";
import assert from "node:assert/strict";
import {randomUUID} from "node:crypto";
import {preflight} from "../scripts/preflight.mjs";

function inventory(action) {
  const account="a".repeat(32),zone="b".repeat(32),qed=randomUUID(),atl=randomUUID();
  const env={CLOUDFLARE_ACCOUNT_ID:account,CLOUDFLARE_API_TOKEN:"fixture",ATL_ZONE_ID:zone,
    QED_D1_ID:qed,ATL_AUTH_D1_ID:atl};
  const site="/zones/"+zone;
  const base="/accounts/"+account;
  const scripts=base+"/workers/scripts";
  const worker="atl-read-edge";
  const live=[{type:"d1",name:"DB",database_id:qed}];
  const target=[{type:"d1",name:"ATL_AUTH",database_id:atl},
    {type:"r2_bucket",name:"ATL_PUBLIC",bucket_name:"atl-edge-public"},
    {type:"r2_bucket",name:"ATL_ADMIN",bucket_name:"atl-edge-private"}];
  const list=[{id:"mathgrade-studio"}],routes=[{pattern:"qed.it.kr/*"}],dns=[],domains=[];
  if(action!=="stage") list.push({id:worker});
  if(action==="rollback") domains.push({service:worker,hostname:"atl.qed.it.kr",zone_id:zone});
  const records={
    [site]:{account:{id:account},name:"qed.it.kr"},
    [base+"/d1/database/"+qed]:{uuid:qed,name:"mathgrade-studio"},
    [base+"/d1/database/"+atl]:{uuid:atl,name:"atl-read-auth"},
    [scripts]:list,
    [scripts+"/mathgrade-studio/settings"]:{bindings:live},
    [scripts+"/"+worker+"/settings"]:{bindings:target},
    [base+"/workers/domains"]:domains,
    [site+"/workers/routes"]:routes,
    [site+"/dns_records?name=atl.qed.it.kr"]:dns,
  };
  for (const name of ["atl-edge-public","atl-edge-private"])
    records[base+"/r2/buckets/"+name]={name,storage_class:"Standard"};
  async function read(path,opts) {
    assert.equal(opts.method,"GET");
    assert.equal(opts.redirect,"error");
    const result=records[path.replace("https://api.cloudflare.com/client/v4","")];
    assert.ok(result);
    return Response.json({success:true,result});
  }
  return {env,live,target,list,routes,dns,domains,run:()=>preflight(action,env,read)};
}

test("production IDs must be distinct, non-placeholder and match QED's live binding",async()=>{
  for (const action of ["stage","switch","rollback"]) {
    const f=inventory(action);
    assert.equal(await f.run(),f.env.ATL_AUTH_D1_ID);
    for(const id of [undefined,"00000000-0000-4000-8000-000000000000",f.env.ATL_AUTH_D1_ID]) {
      const bad=inventory(action);
      bad.env.QED_D1_ID=id===f.env.ATL_AUTH_D1_ID?bad.env.ATL_AUTH_D1_ID:id;
      await assert.rejects(bad.run,/distinct/);
    }
    f.live[0].database_id=f.env.ATL_AUTH_D1_ID;
    await assert.rejects(f.run,/QED bindings/);
    await assert.rejects(preflight(action,f.env,()=>Response.json({success:false})),/Incomplete/);
  }
});

test("existing Worker, foreign R2, DNS, wildcard route and rollback owner conflicts stop release",async()=>{
  for(const [action,mutate,reason] of [
    ["stage",f=>f.list.push({id:"atl-read-edge"}),/inventory/],
    ["switch",f=>f.target[2].bucket_name="mathgrade-studio-uploads",/ATL bindings/],
    ["switch",f=>f.dns.push({type:"A"}),/Hostname/],
    ["stage",f=>f.routes.push({pattern:"https://*.qed.it.kr/dashboard/*"}),/route conflict/],
    ["rollback",f=>f.domains[0].service="mathgrade-studio",/exclusively/],
  ]) {
    const f=inventory(action);
    mutate(f);
    await assert.rejects(f.run,reason);
  }
});
