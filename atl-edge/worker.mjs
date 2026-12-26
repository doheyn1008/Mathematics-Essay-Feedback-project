import {empty, noStore} from "./common.mjs";
import {active, session} from "./sessions.mjs";
import {adminRead, publicRead, publish, sections} from "./snapshots.mjs";

const publicPages = new Set(["/", "/performance", "/organization", "/council", "/research", "/history", "/about"]);
const ownerPages = new Set(sections.map(s => s === "overview" ? "/admin" : "/admin/" + s));
const adminAPI = new Map(sections.map(s => ["/api/admin/" + s, s]));
const publicFiles = /^\/static\/(?:(?:activity|performance|portal|access)\.(?:css|js)|public\.js)$/;
const ownerFiles = /^\/static\/owner\.(?:css|js)$/;

async function asset(request, env, path, privacy, status = 200) {
  // Do not forward user cookies, queries, browser validators or any credential to the asset store.
  const res = await env.ATL_ASSETS.fetch(new Request(new URL(path,request.url)));
  if (res.status !== 200) return empty(503);
  const headers = {...noStore,"Content-Type":res.headers.get("Content-Type")};
  if (!privacy) headers["Cache-Control"] = "public, max-age=120, must-revalidate";
  return new Response(request.method === "HEAD" ? null : res.body, {status,headers});
}

async function route(request, env, ctx) {
  const url = new URL(request.url);
  const path = url.pathname;
  const local = env.ATL_LOCAL_TEST === "1" && ["127.0.0.1","localhost"].includes(url.hostname);
  if (!local && url.origin !== "https://atl.qed.it.kr") return empty(404);
  if (url.search && !adminAPI.has(path)) return empty(400);
  const history = /^\/_atl\/history\/([0-9a-f]{64})$/.exec(path);
  if (history) {
    if (request.method !== "PUT") return empty(405);
    return publish(request,env,"history",history[1]);
  }
  if (path === "/_atl/public" || path === "/_atl/admin") {
    if (request.method !== "PUT") return empty(405);
    return publish(request,env,path.slice(6));
  }
  // Approximate per-location pressure relief before D1 and R2. D1 is the authoritative login limiter.
  const budget = path === "/api/session" && request.method === "POST" ? env.ATL_LOGIN_BUDGET :
    path === "/status" || path === "/api/public/snapshot" ? env.ATL_READ_BUDGET : env.ATL_WEB_BUDGET;
  const key = request.headers.get("CF-Connecting-IP") || "local";
  if (!(await budget.limit({key})).success) return empty(429, {"Retry-After":"60"});
  if (path === "/api/session" || path === "/api/session/all") {
    return session(request,env,path === "/api/session/all");
  }
  if (!["GET","HEAD"].includes(request.method)) return empty(405);
  if (path === "/status" || path === "/api/public/snapshot") return publicRead(request,env,ctx,path);
  if (publicPages.has(path)) return asset(request,env,"/portal.html",false);
  if (publicFiles.test(path)) return asset(request,env,path,false);
  if (!adminAPI.has(path) && !ownerPages.has(path) && !ownerFiles.test(path)) return empty(404);
  if (!await active(request,env)) {
    return ownerPages.has(path) ? asset(request,env,"/login.html",true,401) : empty(401);
  }
  if (!adminAPI.has(path)) return asset(request,env,ownerFiles.test(path) ? path : "/owner.html",true);
  const response = await adminRead(request,env,adminAPI.get(path),url.searchParams);
  return await active(request,env) ? response : empty(401);
}

export default {
  async fetch(request, env, ctx) {
    try { return await route(request, env, ctx); }
    catch (error) { return error instanceof Response ? error : empty(503); }
  },
};
