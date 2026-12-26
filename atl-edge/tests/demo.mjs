import {fixture,demoCode} from "./fixture.mjs";
const port = 8789;
const {mf,seed} = await fixture(port);
try { await seed(); } catch(e) {await mf.dispose(); throw e;}
console.log("Synthetic ATL only. http://localhost:"+port+"/admin  test code "+demoCode);
const timer = setInterval(async () => {try {await seed();} catch {console.error("Fixture refresh failed");}},15000);
async function stop() {clearInterval(timer); await mf.dispose();}
process.once("SIGINT",stop);
process.once("SIGTERM",stop);
setTimeout(stop,60*60*1000).unref();
