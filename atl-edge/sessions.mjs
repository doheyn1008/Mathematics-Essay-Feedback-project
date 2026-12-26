import {digest, empty, encode, exact, hex, isKey, parse, readBody, verified} from "./common.mjs";

const cookie = "__Host-atl-edge";
const ttl = 86400;
const mint = () => hex(crypto.getRandomValues(new Uint8Array(32)));
const setCookie = token => empty(204, {"Set-Cookie":
  cookie + "=" + token + "; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age=" + (token ? ttl : 0)});

function configured(env) {
  const keys = [env.ATL_OWNER_VERIFIER, env.ATL_LOGIN_PEPPER, env.ATL_PUBLIC_PUSH_KEY, env.ATL_ADMIN_PUSH_KEY];
  return keys.every(isKey) && new Set(keys).size === keys.length;
}

async function sessionHash(request, env) {
  if (!configured(env)) return null;
  const parts = (request.headers.get("Cookie") || "").split(";")
    .map(s => s.trim()).filter(c => c.startsWith(cookie+"="));
  const token = parts.length === 1 && parts[0].slice(cookie.length+1);
  // The credential fingerprint prevents restoring access with old sessions after rotation.
  return isKey(token) ? digest(encode(env.ATL_LOGIN_PEPPER + ":" + env.ATL_OWNER_VERIFIER + ":" + token)) : null;
}

export async function active(request, env) {
  const hash = await sessionHash(request, env);
  if (!hash) return false;
  return Boolean(await env.ATL_AUTH.prepare(
    "SELECT 1 FROM owner_sessions WHERE token_hash=? AND expires_at>?").bind(hash, Date.now()).first());
}

export async function session(request, env, revokeAll) {
  if (request.headers.get("Origin") !== new URL(request.url).origin) return empty(403);
  if (!configured(env)) return empty(503);
  const db = env.ATL_AUTH;
  const old = await sessionHash(request, env);
  if (request.method === "DELETE") {
    if (revokeAll) {
      if (!old) return empty(401);
      const result = await db.prepare("DELETE FROM owner_sessions WHERE EXISTS " +
        "(SELECT 1 FROM owner_sessions WHERE token_hash=? AND expires_at>?)")
        .bind(old, Date.now()).run();
      if (!result.meta.changes) return empty(401);
    } else if (old) {
      await db.prepare("DELETE FROM owner_sessions WHERE token_hash=?").bind(old).run();
    }
    return setCookie("");
  }
  if (request.method !== "POST" || revokeAll) return empty(405);
  const now = Date.now();
  const attempt = mint();
  const client = await digest(encode(env.ATL_LOGIN_PEPPER + ":ip:" +
    (request.headers.get("CF-Connecting-IP") || "local")));
  // D1 serializes the global and per-client admission decisions. No raw IPs or codes.
  const [, traffic] = await db.batch([
    db.prepare("DELETE FROM login_traffic WHERE started_at<=?").bind(now - 60000),
    db.prepare("INSERT INTO login_traffic SELECT ?,?,? WHERE " +
      "(SELECT COUNT(*) FROM login_traffic)<240 AND " +
      "(SELECT COUNT(*) FROM login_traffic WHERE client_hash=?)<8").bind(attempt, client, now, client),
  ]);
  if (!traffic.meta.changes) return empty(429, {"Retry-After": "60"});
  const body = parse(await readBody(request,1024));
  if (!exact(body, ["code"]) || typeof body.code !== "string") return empty(400);
  // Global sliding 5-in-60s budget, including concurrent attempts across edge locations.
  const [, admission] = await db.batch([
    db.prepare("DELETE FROM login_reservations WHERE started_at<=?").bind(now - 60000),
    db.prepare("INSERT INTO login_reservations SELECT ?,? WHERE " +
      "(SELECT COUNT(*) FROM login_reservations)<5").bind(attempt, now),
  ]);
  if (!admission.meta.changes) return empty(429, {"Retry-After": "60"});
  if (!/^\d{32}$/.test(body.code) || !await verified(env.ATL_LOGIN_PEPPER,
    env.ATL_OWNER_VERIFIER, "atl-owner-v1:" + body.code)) return empty(401);

  const token = mint();
  const hash = await digest(encode(env.ATL_LOGIN_PEPPER + ":" + env.ATL_OWNER_VERIFIER + ":" + token));
  await db.batch([
    db.prepare("DELETE FROM login_reservations WHERE attempt=?").bind(attempt),
    db.prepare("DELETE FROM owner_sessions WHERE expires_at<=? OR token_hash=?").bind(now,old || ""),
    db.prepare("DELETE FROM owner_sessions WHERE token_hash IN " +
      "(SELECT token_hash FROM owner_sessions ORDER BY expires_at DESC LIMIT -1 OFFSET 31)"),
    db.prepare("INSERT INTO owner_sessions VALUES(?,?)").bind(hash, now + ttl * 1000),
  ]);
  return setCookie(token);
}
