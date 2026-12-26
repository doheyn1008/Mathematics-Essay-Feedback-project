// No published route in wrangler.json. Do not call this script from QED's deployment.
import {spawnSync} from "node:child_process";
import {readFileSync,writeFileSync,unlinkSync} from "node:fs";
import {fileURLToPath} from "node:url";

const cwd=fileURLToPath(new URL("../",import.meta.url));
const cli=fileURLToPath(new URL("../../mathgrade-studio/node_modules/wrangler/bin/wrangler.js",import.meta.url));
const id=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const exit=message=>{throw new Error(message);};
const [action,flag,...extra]=process.argv.slice(2);
if (!["check","stage","switch","rollback"].includes(action) || extra.length ||
    (flag && flag!=="--apply") || (action==="check" && flag)) exit("Unknown release command");
const apply=flag==="--apply";
const config=JSON.parse(readFileSync(cwd+"wrangler.json","utf8"));
const prior=process.env.ATL_ROLLBACK_VERSION;
if (config.name!=="atl-read-edge" || config.workers_dev || config.preview_urls || config.routes ||
  config.d1_databases.length!==1 || config.d1_databases[0].database_name!=="atl-read-auth" ||
  config.r2_buckets.map(b=>b.bucket_name).join(",")!=="atl-edge-public,atl-edge-private")
  exit("Unexpected release bindings");
if (apply) {
  if (process.env.ATL_RELEASE_APPROVED!==action+":atl.qed.it.kr") exit("Separate release approval required");
  const authId=process.env.ATL_AUTH_D1_ID;
  const qed=JSON.parse(readFileSync(cwd+"../mathgrade-studio/wrangler.json","utf8"));
  if (!id.test(authId) || authId.startsWith("00000000-") ||
    qed.d1_databases.some(d=>d.database_id.toLowerCase()===authId.toLowerCase()))
    exit("Supply the dedicated, non-QED ATL Auth D1 UUID");
  config.d1_databases[0].database_id=authId;
}
const run=(...args)=>{
  const result=spawnSync(process.execPath,[cli,...args],{
    cwd,stdio:"inherit",env:{...process.env,WRANGLER_SEND_METRICS:"false",WRANGLER_LOG_PATH:cwd+".wrangler/logs"},
  });
  if (result.error) throw result.error;
  if (result.status!==0) exit("Wrangler stopped. Inspect the last operation before continuing.");
};
if (action==="check") {
  run("deploy","--config","wrangler.json","--dry-run");
} else {
  // stage is for a dedicated new, unbound Worker only. Switch attaches exactly this new host.
  config.routes=action==="stage"?[]:[{pattern:"atl.qed.it.kr",custom_domain:true}];
  if (action==="rollback" && !prior) {
    config.main="scripts/offline.mjs";
    delete config.assets;
  }
  const file=action==="rollback"?"wrangler.rollback.json":"wrangler.release.json";
  writeFileSync(cwd+file,JSON.stringify(config),{flag:"wx",mode:0o600});
  try {
    if (action==="rollback" && prior) {
      if (!id.test(prior)) exit("Invalid previous Worker version");
      if (apply) run("rollback",prior,"--config",file,"--yes","--message","Restore prior ATL reader");
      else console.log("Plan only. Restore the previously confirmed ATL Worker version.");
    } else {
      run("deploy","--config",file,"--dry-run");
      if (apply) {
        if (action==="stage") run("d1","migrations","apply","ATL_AUTH","--remote","--config",file);
        run("deploy","--config",file,"--keep-vars");
      }
    }
  } finally {
    unlinkSync(cwd+file);
  }
}
