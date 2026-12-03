import { renderFormula, splitMath } from "@/lib/math-content";

export function MathContent({ text }: { text: string }) {
  return <span className="p-math-content">{splitMath(text).map((part, index) => {
    if (part.kind === "text") return <span key={index}>{part.text}</span>;
    const formula = renderFormula(part);
    return formula ? <span key={index} className={`p-math-${part.kind}`} dangerouslySetInnerHTML={{ __html: formula }} />
      : <span className="p-math-fallback" key={index}>{part.source}</span>;
  })}</span>;
}
