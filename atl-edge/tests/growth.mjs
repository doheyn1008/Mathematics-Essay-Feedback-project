// Synthetic projections, not raw ledger rows or production traffic.
import assert from "node:assert/strict";
import {fixture, publicSample, ownerSample, demoCode,origin} from "./fixture.mjs";

const bytes=x=>Buffer.byteLength(JSON.stringify(x));
const {mf,call,upload}=await fixture();
try {
  const session=await call("/api/session",{method:"POST",headers:{Origin:origin,"Content-Type":"application/json"},
    body:JSON.stringify({code:demoCode})});
  const token=session.headers.get("Set-Cookie").split(";")[0];
  const now=Date.now()-5000;
  for (const months of [1,3,6,12]) {
    const base=now+months*1000;
    const data=publicSample(base);
    const bookPages=ownerSample(data.generated_at);
    const points=Array.from({length:21*months},(_,i)=>{
      const d=new Date(base-86400000*(21*months+2-i)).toISOString().slice(0,10);
      return [d,10000+25*i,0.25*i,0,0.05*i];
    });
    data.accounts.push(...data.accounts.map(book=>({...book,venue:"XKRX",currency:"KRW",id:"XKRX-"+book.mode})));
    for (const book of data.accounts) {
      book.points=points;
      book.start=book.excess_from=points[0][0];
      book.end=points.at(-1)[0];
      book.samples=points.length;
      book.equity=points.at(-1)[1];
      book.return_pct=points.at(-1)[2];
    }
    const count=Math.ceil(months*21/40);
    for(let p=1;p<=count;p++) {
      const history=bookPages["logs/all/1"];
      bookPages["logs/all/"+p]={...history,page:p,more:p<count,groups:[{title:"합성 로그",rows:
        points.slice((p-1)*40,p*40).map(([day])=>({"집계일":day,"상태":"정상","자료":"합성 기록"}))}]};
    }
    const next=new Date(base+500).toISOString();
    const metrics=[];
    for(const [scope,changes,increment] of [["public",data,{generated_at:next,markets:{XNYS:false,XKRX:true}}],
      ["admin",bookPages,{"workers/all/1":{...bookPages["workers/all/1"],as_of:next,jobs:{queued:1}}}]]) {
      const full={base:null,generated_at:data.generated_at,changes};
      const delta={base:data.generated_at,generated_at:next,changes:increment};
      assert.equal((await upload(scope,full)).status,204);
      assert.equal((await upload(scope,delta)).status,204);
      assert.ok(bytes(delta)<bytes(full));
      metrics.push({scope,full:bytes(full),delta:bytes(delta)});
    }
    const samples=[];
    for (let i=0;i<25;i++) {
      const start=performance.now();
      const r=await call("/api/admin/logs?page="+(1+i%count),{headers:{Cookie:token}});
      assert.equal(r.status,200); assert.equal((await r.json()).page,1+i%count);
      samples.push(performance.now()-start);
    }
    samples.sort((a,b)=>a-b);
    console.log(JSON.stringify({months,points:points.length*8,metrics,p95_ms:+samples[23].toFixed(2)}));
  }
} finally {await mf.dispose();}
