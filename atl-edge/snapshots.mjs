import {digest, empty, encode, exact, isKey, noStore, object, parse, readBody, verified} from "./common.mjs";
import {validate} from "./validate.mjs";

const MiB = 1024 ** 2;
const INDEX = 64 * 1024;
const lifetime = 600_000;
const publicKey = "atl/public/v1.json";
const adminKey = "atl/admin/v1.pack";
export const sections = ["overview", "portfolio", "council", "research", "strategies",
  "models", "resources", "logs", "workers"];
const adminPage = /^([a-z]+)\/(all|XKRX|XNYS)\/([1-9][0-9]{0,5})$/;
const check = (condition, status = 422) => { if (!condition) throw empty(status); };

// Compare at microsecond precision, including midnight and sub-millisecond updates.
function canonical(value) {
  check(typeof value === "string");
  const hit = /^([0-9]{4}-\d\d-\d\dT\d\d:\d\d:\d\d)(?:\.(\d{1,6}))?(?:Z|\+00:00)$/.exec(value);
  check(hit && Number.isFinite(Date.parse(value)) &&
    new Date(value).toISOString().slice(0,19) === hit[1]);
  const fraction = (hit[2] || "").padEnd(6,"0");
  return hit[1] + (fraction === "000000" ? "" : "." + fraction) + "+00:00";
}

function applyPublic(data, update, previous) {
  check(update.changes.generated_at === update.generated_at);
  const result = {...data, ...update.changes, generated_at:canonical(update.generated_at)};
  try { validate(result); } catch { throw empty(422); }
  const ends = new Map(result.accounts.map(a => [a.id, a.end || ""]));
  for (const old of previous?.accounts || []) check(ends.get(old.id) >= (old.end || ""), 409);
  // Only the publisher has precise liquidation times and the all-account holdings exclusion.
  // Also reject trades whose venue day could not possibly have cleared the embargo.
  const cutoff = Date.parse(result.generated_at) - result.delay_hours * 3600_000;
  for (const trade of result.history) {
    const maxOffset = trade.account.startsWith("XKRX-") ? 9 : -4;
    check(trade.day <= new Date(cutoff + maxOffset * 3600_000).toISOString().slice(0,10));
  }
  const bytes = encode(JSON.stringify(result));
  check(bytes.length <= MiB, 413);
  return bytes;
}

function checkPrivate(value, depth=0) {
  check(depth<=16);
  if (Array.isArray(value)) {
    for (const item of value) checkPrivate(item,depth+1);
  } else if (object(value)) {
    for (const key of Object.keys(value)) {
      check(key !== "_history" || depth === 0);
      check(!/^(?:__proto__|constructor|prototype)$|(?:^|[_-])(?:token|cookie|password|passwd|authorization|credential|secret|session|prompt|api[_-]?key)(?:$|[_-])/i.test(key));
      checkPrivate(value[key],depth+1);
    }
  } else if (typeof value === "number") check(Number.isFinite(value));
  else if (typeof value === "string") {
    check(!/(?:bearer\s|(?:api|access|private|secret)[_ -]?(?:key|code|token)|password|authorization|session[_ -]?(?:id|token|cookie)|cookie\s*[:=]|(?:token|토큰|암호)\s*[:=]|(?:gh[pousr]_|github_pat_|sk-|AIza|gsk_|eyJ)[\w.-]{6,}|:\/\/[^\s]*[@?])/i.test(value));
  }
}

const chunkSize = 128;
const chunkLimit = 256 * 1024;
const pageRows = 40;
const transaction = ["주문 시각","계좌","종목","구분","수량","체결가","상태","실현손익","상세"];
const detail = new Set(["fee","sell_tax","currency","price_source","reason"]);
const scalar = v => v === null || ["string","number","boolean"].includes(typeof v);

function checkRows(rows, venue="all", previous="") {
  check(Array.isArray(rows) && rows.length > 0 && rows.length <= chunkSize);
  checkPrivate(rows);
  for (const row of rows) {
    check(exact(row,transaction) && typeof row.계좌 === "string" && /^(XNYS|XKRX) · .+/.test(row.계좌) &&
      (venue === "all" || row.계좌.startsWith(venue)) &&
      transaction.every(k => k === "상세" || scalar(row[k])) &&
      object(row.상세) && Object.entries(row.상세).every(([k,v]) => detail.has(k) && scalar(v)));
    const stamp = canonical(row["주문 시각"]);
    check(stamp >= previous);
    previous = stamp;
  }
  return previous;
}

function checkManifest(page) {
  const m = page._history;
  check(exact(m,["total","chunks","size"]) && m.size === chunkSize &&
    Number.isSafeInteger(m.total) && m.total >= 0 && m.total <= chunkSize*1024 &&
    Array.isArray(m.chunks) && m.chunks.length === Math.ceil(m.total/chunkSize) && m.chunks.every(isKey));
  const last = page.groups.at(-1);
  check(last?.title === "주문과 체결 이력" && !last.rows.length &&
    !page.groups.slice(0,-1).some(g => g.title === last.title));
}

async function chunk(bucket, id) {
  const object = await bucket.get("history/v1/"+id);
  check(object && object.size <= chunkLimit,503);
  const bytes = new Uint8Array(await object.arrayBuffer());
  check(await digest(bytes) === id,503);
  return bytes;
}

async function insertChunk(bucket, id, bytes) {
  checkRows(parse(bytes));
  const result = await bucket.put("history/v1/"+id,bytes,{onlyIf:{etagDoesNotMatch:"*"}});
  if (!result) await chunk(bucket,id); // retry only succeeds for identical stored bytes
  return empty(204);
}

async function paginate(bucket, data, venue, page) {
  const {total,chunks} = data._history;
  const end = total - (page - 1) * pageRows;
  check(end > 0 || page === 1,404);
  const start = Math.max(0,end - pageRows);
  const first = Math.floor(start/chunkSize);
  const rows = [];
  let stamp = "";
  // Only the one or two overlapping chunks can be touched by this request.
  for (let i = first; i*chunkSize < end; i++) {
    try {
      const part = parse(await chunk(bucket,chunks[i]));
      stamp = checkRows(part,venue,stamp);
      check(part.length === Math.min(chunkSize,total - i*chunkSize));
      rows.push(...part);
    } catch { throw empty(503); }
  }
  data.groups.at(-1).rows = rows.slice(start-first*chunkSize,end-first*chunkSize).reverse();
  data.page = page;
  data.more = start > 0;
  delete data._history;
}

export function verifyPage(key, page, at) {
  const match = adminPage.exec(key);
  check(match && sections.includes(match[1]) && (match[1] !== "workers" || key === "workers/all/1"));
  if (page === null) return;
  checkPrivate(page);
  check(object(page) && page.section === match[1] && Date.parse(canonical(page.as_of)) <= at + 30_000);
  if (match[1] === "workers") {
    check(exact(page, ["section","as_of","initialized","jobs","workers"]) &&
      typeof page.initialized === "boolean" && object(page.jobs) && Array.isArray(page.workers));
    for (const item of page.workers) {
      check(exact(item, ["worker_id","revoked","last_seen","online","snapshot","running","stats"]) &&
        typeof item.worker_id === "string" && typeof item.online === "boolean" &&
        typeof item.revoked === "boolean" && object(item.snapshot) && object(item.stats) &&
        Array.isArray(item.running));
    }
    return;
  }
  const history = Object.hasOwn(page,"_history");
  const fields = ["section","as_of","page","more","groups","kpis","warnings"];
  if (history) {
    check(match[1] === "portfolio" && match[3] === "1");
    fields.push("_history");
  }
  check(exact(page, fields) &&
    page.page === Number(match[3]) && typeof page.more === "boolean" &&
    object(page.kpis) && Array.isArray(page.warnings) && Array.isArray(page.groups));
  for (const group of page.groups) {
    check(object(group) && typeof group.title === "string" && Array.isArray(group.rows) && group.rows.every(object));
  }
  if (history) checkManifest(page);
}

// One atomic R2 object. Immutable byte slices for untouched pages are copied without
// parsing the complete private ledger. A read needs only the index and one page.
export function readIndex(raw, size) {
  const length = new DataView(raw.buffer, raw.byteOffset, raw.byteLength).getUint32(0);
  check(length > 0 && length <= INDEX - 4,503);
  const map = parse(raw.subarray(4, 4+length));
  check(object(map),503);
  for (const [key,entry] of Object.entries(map)) {
    const [at,n] = entry;
    check(adminPage.test(key) && Number.isSafeInteger(at) && Number.isSafeInteger(n) &&
      at >= INDEX && n > 0 && at + n <= size,503);
  }
  return map;
}

export function applyAdmin(previousBytes, changes, at, checksum) {
  const pages = new Map();
  if (previousBytes) {
    const old = readIndex(previousBytes, previousBytes.length);
    for (const [key,[offset,length,asOf,history]] of Object.entries(old)) {
      pages.set(key, [previousBytes.subarray(offset,offset + length),asOf,history]);
    }
  }
  for (const [key,page] of Object.entries(changes)) {
    verifyPage(key,page,at);
    if (page === null) pages.delete(key);
    else pages.set(key, [encode(JSON.stringify(page)),page.as_of,!!page._history]);
  }
  check(sections.every(section => pages.has(section+"/all/1")));
  check(pages.size <= 1024,413);
  const packed = Object.create(null);
  let end = INDEX;
  for (const [key,[body,asOf,history]] of pages) {
    const [section,venue,page] = key.split("/");
    if (section === "portfolio" && page !== "1") check(!pages.get("portfolio/"+venue+"/1")?.[2]);
    packed[key] = [end, body.length, asOf];
    if (history) packed[key].push(true);
    end += body.length;
  }
  check(end <= 2 * MiB + INDEX,413);
  const index = encode(JSON.stringify(packed));
  check(index.length + 4 + 64 <= INDEX,413);
  const out = new Uint8Array(end);
  new DataView(out.buffer).setUint32(0, index.length);
  out.set(index,4);
  // R2 ETags cover bytes only. A metadata-only heartbeat must advance the conditional-write key.
  out.set(encode(checksum),INDEX - 64);
  for (const [key,[body]] of pages) out.set(body, packed[key][0]);
  return out;
}

export async function publish(request, env, scope, chunkId) {
  const admin = scope === "admin" || scope === "history";
  const secret = admin ? env.ATL_ADMIN_PUSH_KEY : env.ATL_PUBLIC_PUSH_KEY;
  const checksum = request.headers.get("X-ATL-Digest");
  const signature = request.headers.get("X-ATL-Signature");
  check([env.ATL_PUBLIC_PUSH_KEY,env.ATL_ADMIN_PUSH_KEY].every(isKey) &&
    env.ATL_PUBLIC_PUSH_KEY !== env.ATL_ADMIN_PUSH_KEY && isKey(checksum) &&
    await verified(secret, signature, "atl-v1:" + scope + ":" + checksum),403);
  if (scope === "history") check(chunkId === checksum,403);
  const bytes = await readBody(request,scope === "history" ? chunkLimit : (admin ? 2 : 1) * MiB);
  check(await digest(bytes) === checksum,403);
  if (scope === "history") return insertChunk(env.ATL_ADMIN,checksum,bytes);
  const update = parse(bytes);
  check(exact(update,["generated_at","base","changes"]) && object(update.changes));
  const stamp = canonical(update.generated_at);
  const bucket = admin ? env.ATL_ADMIN : env.ATL_PUBLIC;
  const key = admin ? adminKey : publicKey;
  const previous = await bucket.get(key);
  const meta = previous?.customMetadata;
  if (previous && meta.digest === checksum) return empty(204);
  const at = Date.parse(stamp);
  const age = Date.now() - at;
  check(age <= 150_000 && age >= -30_000);
  if (previous) check(stamp > canonical(meta.generated),409);
  if (update.base !== null) check(previous && canonical(update.base) === canonical(meta.generated),409);
  check(!previous || previous.size <= (admin ? 2 * MiB + INDEX : MiB),503);
  let payload;
  if (admin) {
    const prior = update.base === null ? null : new Uint8Array(await previous.arrayBuffer());
    payload = applyAdmin(prior,update.changes,at,checksum);
  } else {
    const prior = previous ? await previous.json() : null;
    payload = applyPublic(update.base === null ? {} : prior,update,prior);
  }
  const saved = await bucket.put(key,payload,{
    onlyIf: previous ? {etagMatches: previous.etag} : {etagDoesNotMatch: "*"},
    customMetadata: {generated:stamp, digest:checksum},
  });
  if (!saved && (await bucket.head(key))?.customMetadata.digest !== checksum) return empty(409);
  return empty(204);
}

export async function adminRead(request, env, section, query) {
  const venue = query.get("venue") ?? "all";
  const page = query.get("page") ?? "1";
  const lookup = section + "/" + venue + "/" + page;
  check(adminPage.test(lookup) && (section !== "workers" || lookup === "workers/all/1") &&
    [...query.keys()].every(k => ["venue","page"].includes(k) && query.getAll(k).length === 1),400);
  for (let attempt=0; attempt<2; attempt++) {
    const obj = await env.ATL_ADMIN.get(adminKey,{range:{offset:0,length:INDEX}});
    check(obj && obj.size <= INDEX + 2*MiB,503);
    const map = readIndex(new Uint8Array(await obj.arrayBuffer()),obj.size);
    const manifest = "portfolio/" + venue + "/1";
    const key = section === "portfolio" && map[manifest]?.[3] ? manifest : lookup;
    check(Object.hasOwn(map,key),404);
    const [offset,length] = map[key];
    const item = await env.ATL_ADMIN.get(adminKey, {
      range:{offset,length}, onlyIf:{etagMatches:obj.etag},
    });
    if (!item?.body) continue;
    // The signed exporter compares every page and never commits a partial failed read.
    // The generation timestamp therefore covers the complete map, including unchanged slices.
    const generated = canonical(obj.customMetadata.generated);
    const age = Date.now() - Date.parse(generated);
    const headers = {...noStore,"Content-Type":"application/json; charset=utf-8",
      "X-ATL-Synced-At":obj.uploaded.toISOString(),"X-ATL-Stale": age >= lifetime ? "1" : "0"};
    const data = await item.json();
    if (map[key][3]) await paginate(env.ATL_ADMIN,data,venue,Number(page));
    check(!Object.hasOwn(data,"_history"),503);
    if (request.method === "HEAD") return new Response(null,{headers});
    data.as_of = generated;
    if (section === "workers") {
      for (const worker of data.workers) {
        if (age >= lifetime || worker.revoked || !(worker.last_seen > 0) ||
            Date.now() - worker.last_seen * 1000 > 25_000) worker.online = false;
      }
    }
    return Response.json(data,{headers});
  }
  return empty(503);
}

function expire(data) {
  data.history = [];
  for (const key of Object.keys(data.markets)) data.markets[key] = null;
  for (const entry of Object.values(data.health)) entry.state = entry.last_seen ? "stale" : "unknown";
  data.council.state = "unknown";
  for (const row of data.council.recent) if (row.result === "ongoing") row.result = "unknown";
}

export async function publicRead(request, env, ctx, path) {
  const cache = globalThis.caches?.default;
  const cacheKey = new Request(new URL(path, request.url));
  let view = await cache?.match(cacheKey).catch(() => null);
  if (!view || (view.headers.get("X-ATL-Stale") !== "1" &&
      Date.parse(view.headers.get("X-ATL-Generated-At")) + lifetime <= Date.now())) {
    const object = await env.ATL_PUBLIC.get(publicKey);
    check(object && object.size <= MiB,503);
    const data = await object.json();
    validate(data);
    check(data.generated_at === object.customMetadata.generated,503);
    const remaining = Date.parse(data.generated_at) + lifetime - Date.now();
    const stale = remaining <= 0;
    if (stale) expire(data);
    const ttl = stale ? 30 : Math.min(30, Math.floor(remaining / 1000));
    view = Response.json(path === "/status" ? data.health : data, {headers: {
      ...noStore, "Cache-Control": "public, max-age=" + ttl + ", must-revalidate",
      "X-ATL-Synced-At": object.uploaded.toISOString(),
      "X-ATL-Generated-At": data.generated_at, "X-ATL-Stale": stale ? "1" : "0",
      ETag: 'W/"' + object.etag + (stale ? '-old' : '') + '"',
    }});
    if (cache && ttl > 0) ctx.waitUntil(cache.put(cacheKey, view.clone()).catch(() => {}));
  }
  const responseHeaders = new Headers(view.headers);
  responseHeaders.set("Cache-Control", "public, max-age=0, must-revalidate");
  const unchanged = request.headers.get("If-None-Match") === responseHeaders.get("ETag");
  return new Response(unchanged || request.method === "HEAD" ? null : view.body, {
    status: unchanged ? 304 : 200, headers: responseHeaders,
  });
}
