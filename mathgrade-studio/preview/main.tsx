import { createRoot } from "react-dom/client";
import { Landing } from "@/components/product-landing";
import ProductWorkspace from "@/components/product-workspace";
import { LegalDocument } from "@/components/legal-document";
import { PreviewFrame } from "./frame";
import { previewFetch, publicState } from "./api.mjs";
import "@/app/globals.css";
import "katex/dist/katex.min.css";
import "@/app/product.css";
import "@/app/qed-theme.css";
import "./preview.css";

window.fetch = previewFetch(location.origin, window.fetch.bind(window));
const path = location.pathname.replace(/\/$/, "") || "/";
const query = new URLSearchParams(location.search);
// Workspace and account screens always use the existing browser-only demo store.
if ((path === "/workspace" || path === "/account") && query.get("demo") !== "1") {
  query.set("demo", "1");
  history.replaceState(null, "", `${path}?${query}`);
}
const demo = query.get("demo") === "1";
const workspace = path === "/workspace" || path === "/account" || (path === "/" && demo && query.get("home") !== "1");
const page = path === "/terms" || path === "/privacy" ? <LegalDocument kind={path === "/terms" ? "terms" : "privacy"} />
  : path === "/login" ? <ProductWorkspace screen="login" />
  : path === "/account" ? <ProductWorkspace screen="account" />
  : path === "/workspace" ? <ProductWorkspace screen="workspace" />
  : path === "/" && demo ? <ProductWorkspace />
  : path === "/" ? <Landing error="" data={publicState} demo />
  : <main className="p-setup"><h1>미리볼 수 없는 페이지입니다</h1><a href="/">Q.E.D. 홈으로</a></main>;
createRoot(document.getElementById("qed-preview-root")!).render(<PreviewFrame workspace={workspace}>{page}</PreviewFrame>);
