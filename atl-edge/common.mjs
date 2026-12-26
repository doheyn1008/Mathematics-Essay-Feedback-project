export const noStore = {
  "Cache-Control": "private, no-store",
  "Referrer-Policy": "no-referrer",
  "Cross-Origin-Resource-Policy": "same-origin",
  "X-Content-Type-Options": "nosniff",
  "X-Frame-Options": "DENY",
  "Content-Security-Policy": "default-src 'self'; connect-src 'self'; base-uri 'none'; form-action 'self'; object-src 'none'; frame-ancestors 'none'",
};

export const empty = (status, extra) => new Response(null, {status, headers:{...noStore, ...extra}});
export const encode = text => new TextEncoder().encode(text);
export const digest = async input => hex(await crypto.subtle.digest("SHA-256", input));
export const hex = input => Array.from(new Uint8Array(input), b=>b.toString(16).padStart(2, "0")).join("");
export const isKey = v => typeof v === "string" && /^[0-9a-f]{64}$/.test(v);
const bytes = value => Uint8Array.from(value.match(/../g), byte => parseInt(byte,16));

export async function verified(secret, tag, text) {
  if (!isKey(secret) || !isKey(tag)) return false;
  const key = await crypto.subtle.importKey("raw", bytes(secret),
    {name:"HMAC", hash:"SHA-256"}, false, ["verify"]);
  return crypto.subtle.verify("HMAC", key, bytes(tag), encode(text));
}

// Workers Static Assets can deliver a stream without a Content-Length header.
export async function readBody(request, limit) {
  if (request.headers.get("Content-Type")?.split(";")[0].trim() !== "application/json" ||
      request.headers.has("Content-Encoding")) throw empty(415);
  const size = Number(request.headers.get("Content-Length"));
  if (!request.body || !Number.isSafeInteger(size) || size < 0 || size > limit) throw empty(413);
  const chunk = new Uint8Array(size || limit);
  const reader = request.body.getReader();
  let used = 0;
  for (;;) {
    const {done, value} = await reader.read();
    if (done) break;
    if (used + value.length > chunk.length) {
      await reader.cancel();
      throw empty(413);
    }
    chunk.set(value, used);
    used += value.length;
  }
  if (!used || (size && used !== size)) throw empty(400);
  return chunk.subarray(0, used);
}

export function parse(bytes) {
  try { return JSON.parse(new TextDecoder("utf-8", {fatal:true}).decode(bytes)); }
  catch { throw empty(400); }
}

export const object = item => item !== null && typeof item === "object" && !Array.isArray(item);
export const exact = (item, keys) => object(item) && Object.keys(item).length === keys.length &&
    keys.every(k => Object.hasOwn(item,k));
