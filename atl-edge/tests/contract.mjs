// Optional interoperability check against a local ATL checkout, never a remote URL.
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {randomBytes} from "node:crypto";
import {resolve} from "node:path";
import {fixture,origin,demoCode} from "./fixture.mjs";
import {sections} from "../snapshots.mjs";

const checkout=process.argv[2];
if (!checkout) throw new Error("Pass the path of the local ATL checkout");
const keys={public:randomBytes(32).toString("hex"),admin:randomBytes(32).toString("hex")};
const data=JSON.parse(execFileSync(process.env.PYTHON || "python",["-B","-c",String.raw`
import datetime, json, os, sys, tempfile
from contextlib import chdir
from pathlib import Path
root=Path(sys.argv[1]).resolve()
sys.path.insert(0,str(root/"src"))
keys=json.load(sys.stdin)

with tempfile.TemporaryDirectory() as directory, chdir(directory):
    work=Path(directory)
    os.environ["ATL_FLEET_DB"]=str(work/"fleet.sqlite3")
    import edge_export as exporter
    from owner_dashboard import build_owner
    from worker_fleet import admin_snapshot
    from public_snapshot import publish, read_snapshot
    now=datetime.datetime.now(datetime.UTC)
    snapshot=work/"public.json"
    publish(work,snapshot,now)
    public=read_snapshot(snapshot)
    owners={}
    for section in exporter.SECTIONS:
        for venue in (None,"XNYS","XKRX"):
            owners[f"{section}/{venue or 'all'}/1"]=build_owner(None,now,section,root=work,venue=venue)
    owners["workers/all/1"]={**admin_snapshot(),"section":"workers","as_of":now.isoformat()}
    body=exporter.encode([{"주문 시각":now.isoformat(),"계좌":"XNYS · 합성", "종목":"TEST",
        "구분":"BUY","수량":1,"체결가":2,"상태":"FILLED","실현손익":None,"상세":{"fee":0.25}}])
    headers=exporter.sign("history",body,keys["admin"])
    digest=headers["X-ATL-Digest"]
    records=[{"scope":"history/"+digest,"body":body.decode(),"headers":headers}]
    owners["portfolio/all/1"]["_history"]={"total":1,"size":128,"chunks":[digest]}
    for scope,values in (("public",public),("admin",owners)):
        previous={}
        for second in (0,1):
            stamp=(now+datetime.timedelta(seconds=second)).isoformat()
            if scope=="public": values["generated_at"]=stamp
            else:
                for page in values.values(): page["as_of"]=stamp
            projection=exporter.project(scope,values.items())
            body=exporter.envelope(scope,stamp,projection,previous)
            records.append({"scope":scope,"headers":exporter.sign(scope,body,keys[scope]),"body":body.decode()})
            previous={"at":stamp,"marks":projection[1]}
    print(json.dumps(records))
`,resolve(checkout)],{input:JSON.stringify(keys),encoding:"utf8",maxBuffer:8*1024*1024}));
const {mf,call}=await fixture(undefined,keys);
try {
  for(const {scope,headers,body} of data) {
    const reply=await call("/_atl/"+scope,{method:"PUT",headers,body});
    console.log(scope.split("/")[0], Buffer.byteLength(body),"bytes",reply.status);
    assert.equal(reply.status,204);
  }
  const session=await call("/api/session",{method:"POST",headers:{Origin:origin,"Content-Type":"application/json"},
    body:JSON.stringify({code:demoCode})});
  const token=session.headers.get("Set-Cookie").split(";")[0];
  for(const section of sections) {
    const result=await call("/api/admin/"+section,{headers:{Cookie:token}});
    const view=await result.json();
    assert.equal(view.section,section);
    if(section==="portfolio") {
      assert.equal(view._history,undefined);
      assert.equal(view.groups.at(-1).rows[0].종목,"TEST");
    }
  }
  assert.equal((await call("/api/public/snapshot")).status,200);
} finally { await mf.dispose(); }
