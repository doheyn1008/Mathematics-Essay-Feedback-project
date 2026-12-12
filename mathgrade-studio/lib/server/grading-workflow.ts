import { examTypes } from "../exam-type";
import type { ExamResult, ExamSubmission, GradingTrace, ItemFeedback } from "../product-types";
import { AiProviderError, type AiFormat, type AiGradeInput, type AiUsage, type GradingProvider } from "./ai-provider";
import { assessmentFormat, gradingPromptVersion, roundScore, rubricFormat, transcriptionFormat, verificationFormat } from "./grading-contract";
import { canonicalProblem, matchOriginalPdf, matchProblem, problemBankActive } from "./problem-bank";
import { tokenHash } from "./product-login";

export async function prepareGrading(db: D1Database, input: AiGradeInput, item: ExamSubmission, pdfHash?: string) {
  const problemFiles = input.attachments.filter(file => file.role === "problem" || file.role === "mixed");
  const savedText = item.exam.problemText ?? "";
  const pdf = pdfHash ? await matchOriginalPdf(db, pdfHash) : null;
  // When both sources are provided, the registered PDF must agree with the saved text.
  const original = pdf && (!savedText || canonicalProblem(savedText) === pdf.document.problemText) ? pdf : null;
  const transcribe = !original && problemFiles.length > 0;
  const match = original ?? (transcribe ? null : await matchProblem(db, savedText, true));
  const provided = item.exam.items.some(entry => entry.criteria.trim()) || input.attachments.some(file => file.role === "rubric");
  const official = !provided && match?.match === "EXACT" && (!item.exam.items.length || (item.exam.items.length === match.document.items.length && item.exam.items.every(entry =>
    match.document.items.some(reference => reference.itemId === entry.id && reference.maxScore === entry.maxScore && reference.label === entry.label)))) ? match : null;
  return { problemFiles, savedText, original, transcribe, match, provided, official, calls: 2 + Number(transcribe) + Number(!official) };
}

function badResult() {
  return new AiProviderError(502, "AI 채점 결과와 문항별 기준을 검증할 수 없습니다.", "AI_INVALID_RESPONSE");
}

export async function gradeWithRubric(db: D1Database, provider: GradingProvider, input: AiGradeInput, item: ExamSubmission,
  runId: string, guard: () => Promise<void>, meter: (usage: AiUsage | null) => void,
  prepared: Awaited<ReturnType<typeof prepareGrading>>): Promise<{ result: Omit<ExamResult, "total" | "maximum">; officialId?: string }> {
  const { problemFiles, savedText, original, transcribe, official, provided } = prepared;
  const authorizedSource = official?.row.id ?? original?.row.id;
  async function ask<T>(format: AiFormat<T>, context: object, attachments: AiGradeInput["attachments"]) {
    await guard();
    if (authorizedSource && !await problemBankActive(db, authorizedSource)) throw new AiProviderError(409, "문제은행 자료의 이용 상태가 변경되었습니다.", "AI_REFERENCE_CHANGED");
    const text = JSON.stringify(context);
    if (new TextEncoder().encode(text).length > 240_000) throw badResult();
    let response;
    try { response = await provider.structured({ text, attachments }, format); }
    catch (error) {
      if (!(error instanceof AiProviderError) || !error.rejected || error.usage) meter(error instanceof AiProviderError ? error.usage : null);
      throw error;
    }
    meter(response.usage);
    return response.result;
  }
  const extracted = transcribe ? await ask(transcriptionFormat, { problemText: savedText || undefined, selectedType: item.exam.examType }, problemFiles) : null;
  const problemText = original?.document.problemText ?? extracted?.text ?? savedText;
  // Transcription can omit a condition while reporting confidence. Require the saved original text for an exact match.
  const match = prepared.match ?? await matchProblem(db, problemText, false);
  const typeHint = item.exam.examType ?? official?.document.examType ?? extracted?.examType;
  const sourceFiles = problemFiles.filter(file => file.role === "problem");
  const rubricFiles = input.attachments.filter(file => file.role === "rubric");
  const independentContext = { problemText, items: item.exam.items, examType: typeHint, typeGuidance: typeHint && examTypes[typeHint].guidance,
    difficulty: item.exam.difficulty, nonAuthoritativeSearchHints: match.match === "CANDIDATE" ? match.hints : [] };
  const plan = official ? { items: official.document.items, examType: official.document.examType, issues: [] }
    : await ask(rubricFormat, independentContext, [...sourceFiles, ...rubricFiles]);
  if (item.exam.items.length && (item.exam.items.length !== plan.items.length || item.exam.items.some(entry => !plan.items.some(part =>
    part.itemId === entry.id && part.maxScore === entry.maxScore && part.label === entry.label)))) throw badResult();
  const examType = item.exam.examType ?? plan.examType;
  const context = { problemText, examType, typeGuidance: examTypes[examType].guidance, rubric: plan.items, figures: official?.document.figures,
    answerText: item.answerText || undefined, studentQuestion: item.question || undefined,
    itemStructure: item.exam.items.some(entry => entry.parentId) ? item.exam.items.map(({ id, parentId }) => ({ id, parentId })) : undefined };
  const assessed = await ask(assessmentFormat, context, input.attachments);
  if (assessed.items.length !== plan.items.length || new Set(assessed.items.map(entry => entry.itemId)).size !== assessed.items.length) throw badResult();
  const items: ItemFeedback[] = plan.items.map(entry => {
    const evaluated = assessed.items.find(row => row.itemId === entry.itemId);
    if (!evaluated || evaluated.awards.length !== entry.criteria.length || new Set(evaluated.awards.map(award => award.criterionId)).size !== evaluated.awards.length) throw badResult();
    const criteriaAwards = entry.criteria.map(criterion => {
      const award = evaluated.awards.find(candidate => candidate.criterionId === criterion.id);
      if (!award || award.score > criterion.points || (award.error === "missing" && award.score > 0)) throw badResult();
      return { ...award, title: criterion.title, description: criterion.description, maximum: criterion.points };
    });
    const maxScore = entry.maxScore ?? 10;
    const fullCredit = criteriaAwards.every(award => award.score === award.maximum);
    const score = fullCredit ? maxScore : Math.min(maxScore, roundScore(criteriaAwards.reduce((sum, award) => sum + award.score, 0)));
    const evidence = criteriaAwards.map(award => `${award.title} (${award.score}/${award.maximum}): ${award.evidence}`).join("\n");
    return { itemId: entry.itemId, label: entry.label, maxScore, score,
      evidence: evidence.length > 6000 ? `${evidence.slice(0, 5999)}…` : evidence, feedback: evaluated.feedback.trim() || "기준별 평가 근거를 확인하세요.",
      solution: [entry.solution, ...entry.alternatives.map(solution => `대안 풀이: ${solution}`)].join("\n\n"), uncertainty: evaluated.uncertainty, criteriaAwards };
  });
  const checked = await ask(verificationFormat, { ...context, provisionalAssessment: assessed.items, questionResponse: assessed.questionResponse || undefined }, input.attachments);
  const issues = [...(extracted?.issues ?? []), ...(extracted?.hasUnrepresentedVisuals ? ["문제의 그림 또는 지면 조건을 확인해야 합니다."] : []),
    ...plan.issues, ...assessed.uncertainties, ...assessed.items.flatMap(row => row.uncertainty ? [row.uncertainty] : []), ...checked.issues,
    ...(items.some(row => row.criteriaAwards?.some(award => award.error === "unreadable")) ? ["답안의 판독이 어려운 부분이 있습니다."] : []),
    ...(!checked.passed && !checked.issues.length ? ["독립 검증에서 점수 또는 풀이를 확인하지 못했습니다."] : [])];
  const trace: GradingTrace = { runId, inputHash: await tokenHash(JSON.stringify([input.text, item.exam.files.map(file => file.id), item.files.map(file => file.id)])),
    rubricHash: await tokenHash(JSON.stringify(plan.items)), promptVersion: gradingPromptVersion, provider: provider.name, deployment: provider.deployment, examRevision: item.exam.revision, examType,
    typeSource: item.exam.examType ? "selected" : official ? "registered" : "classified", match: match.match, rubricSource: provided ? "provided" : official ? "official" : "generated",
    ...(official ? { officialReference: { title: official.document.title, url: official.document.sourceUrl, revision: official.row.revision } } : {}),
    verification: checked.passed && !issues.length ? "verified" : "needs_review", estimatedMaximum: plan.items.some(entry => entry.maxScore === null),
    reviewReasons: [...new Set(issues.map(issue => issue.trim()).filter(Boolean))].slice(0, 100) };
  if (authorizedSource && !await problemBankActive(db, authorizedSource)) throw new AiProviderError(409, "문제은행 자료의 이용 상태가 변경되었습니다.", "AI_REFERENCE_CHANGED");
  return { result: { items, grading: trace, basis: provided ? "provided" : "general", summary: assessed.summary,
    questionResponse: assessed.questionResponse, uncertainties: trace.reviewReasons }, officialId: authorizedSource };
}
