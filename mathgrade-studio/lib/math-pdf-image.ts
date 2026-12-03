import { getFontEmbedCSS, toPng } from "html-to-image";
import { renderFormula, type MathSegmentValue } from "./math-content";

type Formula = Exclude<MathSegmentValue, { kind: "text" }>;

export function browserMathImages() {
  let fonts: Promise<string> | undefined;
  return async (segment: Formula) => {
    const markup = renderFormula(segment, "html");
    if (!markup) return null;
    const node = document.createElement("div");
    node.innerHTML = markup;
    node.style.cssText = "position:fixed;left:-10000px;top:0;display:inline-block;width:max-content;padding:4px;font-size:16px;white-space:nowrap;color:#252339;background:white";
    node.setAttribute("aria-hidden", "true");
    document.body.appendChild(node);
    try {
      await document.fonts.ready;
      const request = { credentials: "same-origin" as const };
      fonts ??= getFontEmbedCSS(node, { preferredFontFormat: "woff2", fetchRequestInit: request });
      const { width, height } = node.getBoundingClientRect();
      if (!width || !height || width > 2400 || height > 1000) return null;
      const png = await toPng(node, { width, height, pixelRatio: 2, fontEmbedCSS: await fonts, fetchRequestInit: request,
        style: { left: "0", top: "0", position: "static" } });
      return { png, width: width * .75, height: height * .75 };
    } catch { return null; }
    finally { node.remove(); }
  };
}
