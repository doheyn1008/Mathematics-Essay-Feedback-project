import { renderToStaticMarkup } from "react-dom/server";
import { Landing } from "@/components/product-landing";
import { PreviewFrame } from "./frame";
import { publicState } from "./api.mjs";

export function renderHome() {
  return renderToStaticMarkup(<PreviewFrame><Landing error="" data={publicState} demo /></PreviewFrame>);
}
