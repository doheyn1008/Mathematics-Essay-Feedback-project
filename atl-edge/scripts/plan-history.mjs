// Offline, read-only audit. The only output is a review list; no remote SDK or delete path.
import {openSync,closeSync,fstatSync,lstatSync,readSync} from "node:fs";
import {createHash} from "node:crypto";
import {isAbsolute,resolve} from "node:path";
import {fileURLToPath} from "node:url";
import {exact,isKey,parse} from "../common.mjs";
import {readIndex,sections,verifyPage} from "../snapshots.mjs";

const indexBytes=64*1024;
const maxPack=indexBytes+2*1024*1024;
const fresh=15*60_000;
const prefix="history/v1/";
const failUnless=(ok,why)=>{if(!ok) throw new Error(why);};
const hash=bytes=>createHash("sha256").update(bytes).digest("hex");

function localCopy(path,limit,now) {
  failUnless(isAbsolute(path) && !/^[\\/]{2}/.test(path),"Require local absolute paths");
  const stat=lstatSync(path);
  failUnless(stat.isFile() && stat.size>0 && stat.size<=limit &&
    stat.mtimeMs<=now+1000 && stat.mtimeMs>=now-fresh,"Invalid, stale or oversized local copy");
  const fd=openSync(path,"r");
  try {
    const same=()=>{
      const current=fstatSync(fd);
      failUnless(current.isFile() && stat.dev===current.dev && stat.ino===current.ino &&
        stat.size===current.size && stat.mtimeMs===current.mtimeMs,"File changed during audit");
    };
    same();
    const data=Buffer.alloc(stat.size);
    let offset=0;
    while(offset<data.length) {
      const count=readSync(fd,data,offset,data.length-offset,null);
      failUnless(count>0,"Incomplete local copy");
      offset+=count;
    }
    same();
    return data;
  } finally { closeSync(fd); }
}

function iso(text) {
  const millis=Date.parse(text);
  failUnless(typeof text==="string" && Number.isFinite(millis) &&
    new Date(millis).toISOString()===text,"Expected UTC timestamp including milliseconds");
  return millis;
}

function compact(bytes) {
  const value=parse(bytes);
  // Only unambiguous, compact JSON emitted by the pack writer and inventory tool.
  failUnless(bytes.toString("utf8").trim()===JSON.stringify(value),"Ambiguous or noncompact JSON");
  return value;
}

function protectedByPack(bytes,expected,refs,captured) {
  failUnless(isKey(expected) && hash(bytes)===expected && bytes.length>indexBytes,"Pack digest mismatch");
  const map=readIndex(bytes,bytes.length);
  const n=bytes.readUInt32BE(0);
  failUnless(n<=indexBytes-68 && bytes.toString("utf8",4,4+n)===JSON.stringify(map) &&
    !bytes.subarray(4+n,indexBytes-64).some(Boolean) &&
    isKey(bytes.toString("utf8",indexBytes-64,indexBytes)) &&
    Object.keys(map).length<=1024 && sections.every(s=>Object.hasOwn(map,s+"/all/1")),
    "Incomplete or malformed pack index");
  const counts={};
  let next=indexBytes;
  for(const [name,entry] of Object.entries(map)) {
    const [offset,length,asOf,history]=entry;
    failUnless(Array.isArray(entry) && offset===next,"Overlapping or incomplete pack");
    next+=length;
    const page=compact(bytes.subarray(offset,next));
    verifyPage(name,page,captured);
    failUnless(page && page.as_of===asOf,"Inconsistent page");
    if(page.section==="portfolio") {
      failUnless(entry.length===4 && history===true && page._history,"Missing history manifest");
      counts[name.split("/")[1]]=page._history.total;
      for(const id of page._history.chunks) refs.add(id);
    } else failUnless(entry.length===3,"Unexpected manifest marker");
  }
  failUnless(next===bytes.length && counts.all===counts.XNYS+counts.XKRX,
    "Market counts disagree or a market is missing");
}

export function plan(args,now=Date.now()) {
  const [days,inventory,checkpoint,current,...backups]=args;
  failUnless(/^[1-9][0-9]{0,3}$/.test(days) && +days>=7 && +days<=3650 &&
    backups.length>=1 && backups.length<=8,"Require retention and at least one rollback");
  const meta=compact(localCopy(inventory,8*1024*1024,now));
  failUnless(exact(meta,["schema","bucket","prefix","captured_at","truncated","count","objects",
    "checkpoint_sha256","current_sha256","rollback_sha256"]) &&
    meta.schema===1 && meta.bucket==="atl-edge-private" && meta.prefix===prefix &&
    meta.truncated===false && Array.isArray(meta.objects) && meta.count===meta.objects.length &&
    meta.count>0 && meta.count<=32_000 && Array.isArray(meta.rollback_sha256) &&
    meta.rollback_sha256.length===backups.length &&
    new Set([meta.current_sha256,...meta.rollback_sha256]).size===backups.length+1,"Incomplete inventory");
  const captured=iso(meta.captured_at);
  failUnless(captured<=now && now-captured<=fresh,"Stale or future inventory");
  const state=localCopy(checkpoint,1024*1024,now);
  const list=parse(state);
  failUnless(hash(state)===meta.checkpoint_sha256 && Array.isArray(list) && list.length<=8192 &&
    list.every((v,i)=>isKey(v) && (!i || list[i-1]<v)),"Invalid exporter checkpoint");
  const refs=new Set(list);
  protectedByPack(localCopy(current,maxPack,now),meta.current_sha256,refs,captured);
  backups.forEach((path,i)=>protectedByPack(localCopy(path,maxPack,now),meta.rollback_sha256[i],refs,captured));
  failUnless(refs.size>0,"No protected references");
  const seen=new Set(),candidates=[];
  const cutoff=captured-Number(days)*86400_000;
  let bytes=0;
  for(const row of meta.objects) {
    failUnless(exact(row,["key","size","uploaded"]) && typeof row.key==="string" &&
      row.key.startsWith(prefix) && isKey(row.key.slice(prefix.length)) &&
      Number.isSafeInteger(row.size) && row.size>0 && row.size<=256*1024,"Invalid inventory row");
    const id=row.key.slice(prefix.length);
    const at=iso(row.uploaded);
    failUnless(at<=captured && !seen.has(id),"Future or duplicate object");
    seen.add(id);
    if(!refs.has(id) && at<cutoff) {
      candidates.push(row);
      bytes+=row.size;
    }
  }
  for(const id of refs) failUnless(seen.has(id),"Referenced chunk missing; restore before review");
  return {review_only:true,captured_at:meta.captured_at,retention_days:Number(days),
    protected_count:refs.size,candidate_count:candidates.length,candidate_bytes:bytes,candidates};
}

if(process.argv[1] && resolve(process.argv[1])===fileURLToPath(import.meta.url)) {
  try {
    const report=plan(process.argv.slice(2));
    process.stdout.write(JSON.stringify(report)+"\n");
  } catch {
    // JSON and filesystem errors can contain sensitive input or full paths.
    console.error("Review blocked. Verify local inventory, retention, references and snapshots per retention.md.");
    process.exitCode=1;
  }
}
