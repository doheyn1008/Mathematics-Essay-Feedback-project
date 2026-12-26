// Generates a fresh set for a new isolated ATL instance. It does not publish secrets.
import {createHmac,randomBytes,randomInt} from "node:crypto";
import {mkdirSync,realpathSync,writeFileSync} from "node:fs";
import {resolve,dirname,basename,relative,isAbsolute,join} from "node:path";
import {fileURLToPath} from "node:url";

const arg=process.argv[2];
if (!arg || !isAbsolute(arg)) throw new Error("Specify a new private directory outside this checkout");
const root=realpathSync(fileURLToPath(new URL("../../",import.meta.url)));
const folder=resolve(realpathSync(dirname(arg)),basename(arg));
const rel=relative(root,folder);
if (!(isAbsolute(rel)||rel===".."||rel.startsWith("../")||rel.startsWith("..\\")))
  throw new Error("Refusing to write credentials inside the checkout");
const generate=()=>randomBytes(32).toString("hex");
const pepper=generate();
const code=Array.from({length:32},()=>randomInt(10)).join("");
const verifier=createHmac("sha256",Buffer.from(pepper,"hex")).update("atl-owner-v1:"+code).digest("hex");
mkdirSync(folder,{mode:0o700});
for (const [name,value] of Object.entries({
  ATL_PUBLIC_PUSH_KEY:generate(),ATL_ADMIN_PUSH_KEY:generate(),
  ATL_LOGIN_PEPPER:pepper,ATL_OWNER_VERIFIER:verifier,"owner-code":code,
})) writeFileSync(join(folder,name),value+"\n",{mode:0o600,flag:"wx"});
console.log("Created dedicated local credential files. No deployment or transfer performed.");
