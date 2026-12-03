import katex from "katex";

type TextSegment = { kind: "text"; text: string };
type MathSegment = { kind: "inline" | "block"; text: string; source: string };
export type MathSegmentValue = TextSegment | MathSegment;

const delimiters = [
  { open: "\\[", close: "\\]", kind: "block" }, { open: "\\(", close: "\\)", kind: "inline" },
  { open: "$$", close: "$$", kind: "block" }, { open: "$", close: "$", kind: "inline" },
] as const;
const maxFormulaLength = 3000;

export function splitMath(text: string): MathSegmentValue[] {
  const parts: MathSegmentValue[] = [];
  let start = 0, escaped = false;
  for (let at = 0; at < text.length && parts.length < 190; at++) {
    if (escaped) { escaped = false; continue; }
    const delimiter = delimiters.find(value => text.startsWith(value.open, at));
    if (!delimiter) { escaped = text[at] === "\\"; continue; }
    const first = at + delimiter.open.length;
    const dollar = delimiter.open === "$";
    if (dollar && (!text[first] || /\s/.test(text[first]))) continue;
    let end = first;
    for (; end < text.length && end - first <= maxFormulaLength; end++) {
      if (delimiter.kind === "inline" && text[end] === "\n") break;
      if (text.startsWith(delimiter.close, end)) break;
      if (text.startsWith(delimiter.open, end)) break;
      if (text[end] === "\\") end++;
    }
    if (end === first || end - first > maxFormulaLength || !text.startsWith(delimiter.close, end) ||
      (dollar && (/\s/.test(text[end - 1]) || /\p{N}/u.test(text[end + 1] ?? "")))) {
      at = first - 1;
      continue;
    }
    if (at > start) parts.push({ kind: "text", text: text.slice(start, at) });
    start = end + delimiter.close.length;
    parts.push({ kind: delimiter.kind, text: text.slice(first, end), source: text.slice(at, start) });
    at = start - 1;
  }
  if (start < text.length) parts.push({ kind: "text", text: text.slice(start) });
  return parts;
}

export function renderFormula(segment: MathSegment, output: "html" | "htmlAndMathml" = "htmlAndMathml") {
  try {
    return katex.renderToString(segment.text, { displayMode: segment.kind === "block", output, throwOnError: true, trust: false,
      strict: "error", maxSize: 12, maxExpand: 300 });
  } catch { return null; }
}
