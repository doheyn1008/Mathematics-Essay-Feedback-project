// Verify the hosted page and its assets, rather than trusting a deploy status.
import assert from "node:assert/strict";

const base = process.env.QED_PREVIEW_URL;
if (!base || new URL(base).protocol !== "https:") throw new Error("QED_PREVIEW_URL must be an HTTPS URL.");
const expectedRevision = process.env.QED_PREVIEW_EXPECTED_REVISION;
if (!/^[a-f0-9]{40}$/i.test(expectedRevision ?? "")) throw new Error("QED_PREVIEW_EXPECTED_REVISION must be the PR head SHA.");
const deadline = Date.now() + 240_000;
let verified = false;
let lastError;
while (Date.now() < deadline && !verified) {
  try {
    const root = await fetch(base, { signal: AbortSignal.timeout(15_000), cache: "no-store" });
    if (root.status === 401 || root.status === 403) {
      const error = new Error(`Hosted preview requires access (HTTP ${root.status}); page content is unverified.`);
      error.name = "PreviewAccessRequired";
      throw error;
    }
    assert.equal(root.status, 200, "Homepage must return 200");
    const html = await root.text();
    const revision = html.match(/name=["']?qed-preview-revision["']?\s+content=["']?([a-f0-9]{40}|local)/i)?.[1];
    assert.equal(revision, expectedRevision.toLowerCase(), "Preview must serve the current PR revision");
    assert(html.includes("Q.E.D. · UI 미리보기"), "Expected UI preview title");
    assert(html.includes("수리논술 첨삭"), "Expected the real homepage content");
    const assets = [...html.matchAll(/(?:src|href)="(\/assets\/[^\"]+)"/g)].map(match => match[1]);
    assert(assets.some(asset => asset.endsWith(".js")) && assets.some(asset => asset.endsWith(".css")), "Expected bundled assets");
    for (const asset of new Set(assets)) {
      const response = await fetch(new URL(asset, base), { signal: AbortSignal.timeout(15_000) });
      assert.equal(response.status, 200, `Missing asset: ${asset}`);
      assert(!response.headers.get("content-type")?.includes("text/html"), `Asset was rewritten to HTML: ${asset}`);
    }
    for (const path of ["/login", "/?demo=1", "/workspace?demo=1", "/account?demo=1", "/terms", "/privacy"]) {
      const response = await fetch(new URL(path, base), { signal: AbortSignal.timeout(15_000) });
      assert.equal(response.status, 200, `Client route must open: ${path}`);
      assert((await response.text()).includes('id="qed-preview-root"'), `Client route did not load the preview: ${path}`);
    }
    verified = true;
    console.log(`Verified hosted Q.E.D. homepage, JavaScript, stylesheets and client routes: ${base}`);
  } catch (error) {
    if (error?.name === "PreviewAccessRequired") throw error;
    lastError = error;
    if (Date.now() < deadline) await new Promise(resolve => setTimeout(resolve, 15_000));
  }
}
if (!verified) throw lastError ?? new Error("Preview verification timed out.");
