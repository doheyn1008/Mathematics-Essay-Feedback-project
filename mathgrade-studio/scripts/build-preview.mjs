import { build } from "vite";
import react from "@vitejs/plugin-react";
import { readFile, writeFile, rm } from "node:fs/promises";
import { fileURLToPath, pathToFileURL } from "node:url";
import { resolve } from "node:path";

const project = fileURLToPath(new URL("..", import.meta.url));
const output = resolve(project, "dist-preview");
const ssrOutput = resolve(project, ".preview-render");
const shared = {
  configFile: false,
  root: resolve(project, "preview"),
  plugins: [react()],
  resolve: { alias: { "@": project } },
  define: { "import.meta.env.SITES_HOSTING": "false" },
};

try {
  // A client bundle, not the Cloudflare Worker output, is served by Netlify.
  await build({ ...shared, publicDir: resolve(project, "public"), build: { outDir: output, emptyOutDir: true } });
  // Render the real homepage components so an HTTP check can verify page content.
  await build({ ...shared, publicDir: false, build: {
    ssr: resolve(project, "preview/prerender.tsx"), outDir: ssrOutput, emptyOutDir: true,
    rollupOptions: { output: { entryFileNames: "prerender.mjs" } },
  } });
  const { renderHome } = await import(pathToFileURL(resolve(ssrOutput, "prerender.mjs")).href);
  const index = resolve(output, "index.html");
  const html = await readFile(index, "utf8");
  if (!html.includes("<!--qed-home-->")) throw new Error("Preview homepage insertion point is missing.");
  const candidate = process.env.COMMIT_REF ?? process.env.GITHUB_SHA ?? "local";
  const revision = /^[a-f0-9]{40}$/i.test(candidate) ? candidate.toLowerCase() : "local";
  const rendered = html.replace("<!--qed-home-->", renderHome())
    .replace("</head>", `<meta name="qed-preview-revision" content="${revision}"></head>`);
  if (!rendered.includes("수리논술 첨삭")) throw new Error("Preview homepage was not rendered.");
  const assets = [...rendered.matchAll(/(?:src|href)="(\/assets\/[^\"]+)"/g)].map(match => match[1]);
  if (!assets.some(asset => asset.endsWith(".js")) || !assets.some(asset => asset.endsWith(".css"))) throw new Error("Preview JavaScript or stylesheet is missing.");
  for (const asset of assets) await readFile(resolve(output, asset.slice(1)));
  await writeFile(index, rendered);
  // Refreshing a client route must also open the preview application.
  await writeFile(resolve(output, "_redirects"), "/* /index.html 200\n");
  console.log("Q.E.D. static preview ready: dist-preview/index.html");
} finally {
  await rm(ssrOutput, { recursive: true, force: true });
}
