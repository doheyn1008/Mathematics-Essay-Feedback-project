import test from "node:test";
import assert from "node:assert/strict";
import { previewFetch } from "../preview/api.mjs";

test("UI preview exposes only public state and never sends API requests or credentials", async () => {
  const calls = [];
  const preview = previewFetch("https://preview.test", async (...args) => { calls.push(args); return new Response("asset"); });
  const state = await (await preview("/api/product/state")).json();
  assert.equal(state.user, null);
  assert.equal(state.capabilities.storageReady, false);
  assert.deepEqual(await (await preview("/api/admin/access")).json(), { allowed: false });
  for (const input of ["/api/product/auth/login", new Request("https://preview.test/api/product/auth/signup", { method: "POST", body: "private" })]) {
    const result = await preview(input, { method: "POST", body: "private" });
    assert.equal(result.status, 503);
    assert.match((await result.json()).error, /미리보기/);
  }
  assert.equal((await preview("/api/product/submissions", { method: "POST" })).status, 503);
  assert.equal((await preview("https://service.test/api/state")).status, 503);
  assert.equal((await preview("/upload", { method: "POST" })).status, 503);
  assert.equal(calls.length, 0);
  assert.equal(await (await preview("/fonts/example.ttf")).text(), "asset");
  assert.equal(calls.length, 1);
});
