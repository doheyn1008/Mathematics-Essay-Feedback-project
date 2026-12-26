// Read-only inventory check. It runs only on an explicitly approved --apply path.
// Never report API bodies: settings can include other applications' credentials.
const uuid = /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/;
const id = /^[a-f0-9]{32}$/;
const domain = "atl.qed.it.kr";
const worker = "atl-read-edge";
const buckets = ["atl-edge-public","atl-edge-private"];
const requireMatch = (ok,message) => { if (!ok) throw new Error(message); };

function hostMatches(pattern) {
  const host=pattern.replace(/^https?:\/\//,"").split("/")[0].toLowerCase();
  if (!host) return true;
  return host.startsWith("*") ? domain.endsWith(host.slice(1)) : host === domain;
}

export async function preflight(action,env,request=fetch) {
  const {CLOUDFLARE_ACCOUNT_ID:account,CLOUDFLARE_API_TOKEN:token,ATL_ZONE_ID:zone,
    ATL_AUTH_D1_ID:atl,QED_D1_ID:qed}=env;
  requireMatch(["stage","switch","rollback"].includes(action),"Unknown release operation");
  requireMatch([atl,qed].every(x=>uuid.test(x) && !x.startsWith("00000000-")) && atl!==qed,
    "Confirm two distinct production D1 UUIDs");
  requireMatch(id.test(account) && id.test(zone) && token,"Confirm account, zone and token");
  async function read(path) {
    const response=await request("https://api.cloudflare.com/client/v4"+path,{
      method:"GET",redirect:"error",headers:{Authorization:"Bearer "+token},
    });
    requireMatch(response.ok,"Unable to verify the Cloudflare inventory");
    const data=await response.json();
    const info=data.result_info;
    requireMatch(data.success===true && data.result!=null &&
      !(info?.total_pages>1 || info?.total_count>data.result.length || info?.cursors?.after),
      "Incomplete Cloudflare inventory");
    return data.result;
  }
  const base="/accounts/"+account;
  const site="/zones/"+zone;
  const zoneInfo=await read(site);
  requireMatch(zoneInfo.account?.id===account && zoneInfo.name==="qed.it.kr","Unexpected Cloudflare zone");
  for(const [expected,name] of [[qed,"mathgrade-studio"],[atl,"atl-read-auth"]]) {
    const database=await read(base+"/d1/database/"+expected);
    requireMatch(database.uuid===expected && database.name===name,"Unverified D1 name or ID");
  }
  for (const name of buckets) {
    const bucket=await read(base+"/r2/buckets/"+name);
    requireMatch(bucket.name===name && bucket.storage_class==="Standard","Unverified ATL R2 bucket");
  }
  const scripts=base+"/workers/scripts";
  const inventory=await read(scripts);
  requireMatch(inventory.every(s=>typeof s.id==="string") && inventory.some(s=>s.id==="mathgrade-studio") &&
    inventory.some(s=>s.id===worker)===(action!=="stage"),"Unexpected Worker inventory");
  const bindings=async name=>(await read(scripts+"/"+name+"/settings")).bindings;
  const d1=(b,name,db)=>b.type==="d1" && b.name===name && (b.database_id??b.id)===db;
  const live=await bindings("mathgrade-studio");
  requireMatch(live.some(b=>d1(b,"DB",qed)) &&
    !live.some(b=>(b.type==="d1" && (b.database_id??b.id)===atl) || buckets.includes(b.bucket_name)),
    "Conflicting QED bindings");
  if(action!=="stage") {
    const saved=await bindings(worker);
    requireMatch(saved.filter(b=>b.type==="d1").length===1 && saved.some(b=>d1(b,"ATL_AUTH",atl)) &&
      saved.filter(b=>b.type==="r2_bucket").length===2 &&
      ["ATL_PUBLIC","ATL_ADMIN"].every((name,i)=>saved.some(b=>
        b.name===name && b.type==="r2_bucket" && b.bucket_name===buckets[i])),
      "Conflicting ATL bindings");
  }
  const routes=await read(site+"/workers/routes");
  requireMatch(!routes.some(r=>hostMatches(r.pattern) || r.script===worker),"Worker route conflict");
  const domains=await read(base+"/workers/domains");
  const related=domains.filter(d=>d.hostname===domain || d.service===worker);
  const dns=await read(site+"/dns_records?name="+domain);
  if(action==="rollback") {
    requireMatch(related.length===1 && related[0].service===worker && related[0].hostname===domain &&
      related[0].zone_id===zone,"Domain is not bound exclusively to ATL");
  } else {
    requireMatch(!related.length && Array.isArray(dns) && !dns.length,"Hostname already in use");
  }
  return atl;
}
