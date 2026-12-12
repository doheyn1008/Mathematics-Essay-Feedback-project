import { env } from "cloudflare:workers";
import type { ExamSubmission, FeedbackVersion } from "../product-types";
import { canonicalProblem } from "./problem-bank";
import { tokenHash } from "./product-login";
import { HttpError, requireText } from "./validation";
import { redactDirectIdentifiers } from "./learning-privacy";

const policyVersion = "qed-ai-improvement-2026-11-v1";
const purposes = ["training", "evaluation"] as const;
type Purpose = typeof purposes[number];
type Consent = { id: string; purpose: Purpose; sequence: number; allowed: number; policy_version: string; created_at: string };
const latest = `NOT EXISTS (SELECT 1 FROM product_learning_consents newer
  WHERE newer.submission_id=c.submission_id AND newer.purpose=c.purpose AND newer.sequence>c.sequence)`;
const active = `c.allowed=1 AND c.policy_version=? AND ${latest}
  AND NOT EXISTS (SELECT 1 FROM product_closed_accounts closed WHERE closed.user_id=c.student_id)`;

function checkEnabled() {
  if (env.AI_LEARNING_DATA_ENABLED !== "true") throw new HttpError(404, "AI 성능 개선 설정을 사용할 수 없습니다.");
}

function purpose(value: unknown): Purpose {
  if (value === "training" || value === "evaluation") return value;
  throw new HttpError(400, "데이터 사용 목적을 확인하세요.");
}

export async function learningConsent(db: D1Database, submission: ExamSubmission, userId: string, body?: Record<string, unknown>) {
  if (submission.studentId !== userId) throw new HttpError(403, "본인의 제출 기록에서 동의를 설정하세요.");
  const accepting = env.AI_LEARNING_DATA_ENABLED === "true";
  const writes: D1PreparedStatement[] = [];
  if (body) {
    const kind = purpose(body.purpose);
    if (body.allowed === true) checkEnabled();
    if (typeof body.allowed !== "boolean" || (body.allowed && body.policyVersion !== policyVersion)) {
      throw new HttpError(409, "현재 AI 성능 개선 안내를 읽고 선택을 저장하세요.");
    }
    const date = new Date().toISOString();
    writes.push(
      db.prepare(`INSERT INTO product_learning_consents (id,submission_id,student_id,purpose,sequence,allowed,policy_version,created_at)
        SELECT ?,?,?,?,COALESCE(MAX(sequence),0)+1,?,?,? FROM product_learning_consents WHERE submission_id=? AND purpose=?
        HAVING NOT EXISTS (SELECT 1 FROM product_learning_consents c WHERE c.submission_id=? AND c.purpose=?
          AND c.allowed=? AND c.policy_version=? AND ${latest})`)
        .bind(crypto.randomUUID(), submission.id, userId, kind, Number(body.allowed), policyVersion, date,
          submission.id, kind, submission.id, kind, Number(body.allowed), policyVersion),
      ...(!body.allowed ? [db.prepare("DELETE FROM product_learning_candidates WHERE submission_id=? AND purpose=?").bind(submission.id, kind)] : []),
    );
  }
  const result = await db.batch<Consent>([
    ...writes,
    db.prepare(`SELECT purpose,sequence,allowed,policy_version,created_at,id FROM product_learning_consents c
      WHERE submission_id=? AND student_id=? AND ${latest}`).bind(submission.id, userId),
    db.prepare(`SELECT purpose,sequence,allowed,policy_version,created_at,id FROM product_learning_consents
      WHERE submission_id=? AND student_id=? ORDER BY created_at DESC, sequence DESC LIMIT 100`).bind(submission.id, userId),
  ]);
  const [currentRows, history] = result.slice(-2);
  const granted = new Map(currentRows.results.filter(row => row.allowed === 1).map(row => [row.purpose, row.policy_version]));
  return { policyVersion, accepting,
    choices: Object.fromEntries(purposes.map(kind => [kind, granted.get(kind) === policyVersion])),
    canWithdraw: Object.fromEntries(purposes.map(kind => [kind, granted.has(kind)])),
    history: history.results.map(({ purpose, allowed, policy_version, created_at, sequence }) => ({ purpose, sequence, allowed: allowed === 1, policyVersion: policy_version, at: created_at })) };
}

export function redactLearningText(text: string, names: string[]) {
  let redacted = text.normalize("NFC").replace(/[\u200B-\u200F\u202A-\u202E\u2060-\u206F]/g, "");
  for (const name of names.map(value => value.normalize("NFC").trim()).filter(value => value.length >= 2)) {
    redacted = redacted.replaceAll(name, "[가림]");
  }
  return redactDirectIdentifiers(redacted);
}

export async function curateLearningCandidate(db: D1Database, body: Record<string, unknown>, owner: string) {
  checkEnabled();
  const kind = purpose(body.purpose);
  if (body.confirmAnonymized !== true || body.confirmRights !== true || body.confirmGroup !== true) {
    throw new HttpError(400, "비식별 검토, 목적별 이용 권한과 동일 문제군을 확인하세요.");
  }
  const teacherId = requireText(body.teacherVersionId, "선생님 첨삭 버전", 100);
  const group = requireText(body.problemFamily, "문제군 식별자", 250).normalize("NFKC").toLowerCase();
  const groupHash = await tokenHash(`family:${group}`);
  const teacherRow = await db.prepare(`SELECT s.data AS submission,v.data AS version FROM product_versions v
     JOIN product_submissions s ON s.id=v.submission_id WHERE v.id=? AND v.published=1`).bind(teacherId).first<{ submission: string; version: string }>();
  if (!teacherRow) throw new HttpError(404, "확정 공개된 선생님 첨삭을 찾을 수 없습니다.");
  const submission = JSON.parse(teacherRow.submission) as ExamSubmission;
  const teacher = JSON.parse(teacherRow.version) as FeedbackVersion;
  if (teacher.authorType !== "teacher" || !teacher.teacherReviewed) throw new HttpError(400, "확정 공개된 선생님 첨삭을 선택하세요.");
  const [consent, aiRow, profile] = await Promise.all([
    db.prepare(`SELECT c.id FROM product_learning_consents c WHERE c.submission_id=? AND c.student_id=? AND c.purpose=? AND ${active}`)
      .bind(submission.id, submission.studentId, kind, policyVersion).first<{ id: string }>(),
    db.prepare(`SELECT data FROM product_versions WHERE submission_id=? AND version<? AND json_extract(data,'$.authorType')='ai'
      AND COALESCE(json_extract(data,'$.materialVersion'),1)=? ORDER BY version DESC LIMIT 1`)
      .bind(submission.id, teacher.version, teacher.materialVersion ?? 1).first<{ data: string }>(),
    db.prepare("SELECT display_name FROM product_profiles WHERE user_id=?").bind(submission.studentId).first<{ display_name: string }>(),
  ]);
  if (!consent || !aiRow) throw new HttpError(409, "현재 버전의 목적별 동의와 동일 제출 자료에 대한 선행 AI 첨삭이 필요합니다.");
  const ai = JSON.parse(aiRow.data) as FeedbackVersion;
  const teacherItems = new Map(teacher.result.items.map(item => [item.itemId, item]));
  if (teacherItems.size !== ai.result.items.length || ai.result.items.some(item => teacherItems.get(item.itemId)?.maxScore !== item.maxScore)) {
    throw new HttpError(409, "AI 첨삭과 선생님 첨삭의 문항 ID 및 배점이 일치하는 자료만 학습 후보로 등록할 수 있습니다.", "LEARNING_RUBRIC_MISMATCH");
  }
  const names = [submission.studentName, teacher.authorName, profile?.display_name ?? ""];
  const scores = (items: FeedbackVersion["result"]["items"]) => items.map(({ score, maxScore }, index) => ({ item: index + 1, score, maxScore }));
  const rightsUntil = body.rightsUntil === undefined || body.rightsUntil === "" ? null : requireText(body.rightsUntil, "이용 종료 시각(UTC ISO 8601)", 24);
  if (rightsUntil && (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(rightsUntil) || !Number.isFinite(Date.parse(rightsUntil)) ||
    new Date(rightsUntil).toISOString() !== rightsUntil || rightsUntil <= new Date().toISOString())) throw new HttpError(400, "유효한 이용 종료 시각을 입력하세요.");
  const sourceKey = submission.exam.problemText
    ? await tokenHash(`problem:${canonicalProblem(submission.exam.problemText)}`)
    : await tokenHash(`exam:${submission.exam.id}`);
  const data = {
    schemaVersion: "qed-grading-correction-v1", examType: ai.result.grading?.examType ?? submission.exam.examType ?? null,
    rightsUntil, sourceKey, problem: redactLearningText(requireText(body.redactedProblem, "검토된 문제 텍스트", 16000), names),
    answer: redactLearningText(requireText(body.redactedAnswer, "검토된 답안 텍스트", 16000), names),
    correction: redactLearningText(requireText(body.redactedCorrection, "검토된 수정 근거", 12000), names),
    aiScores: scores(ai.result.items), teacherScores: scores(ai.result.items.map(item => teacherItems.get(item.itemId)!)),
  };
  const id = crypto.randomUUID();
  const inserted = await db.prepare(`INSERT OR IGNORE INTO product_learning_candidates
    (id,submission_id,ai_version_id,teacher_version_id,consent_id,purpose,group_hash,rights_evidence,data,approved_by,approved_at)
    SELECT ?,c.submission_id,?,?,c.id,c.purpose,?,?,?,?,? FROM product_learning_consents c
    WHERE c.id=? AND ${active} AND NOT EXISTS (SELECT 1 FROM product_learning_groups other WHERE other.key IN (?,?) AND other.purpose!=?)
      AND NOT EXISTS (SELECT 1 FROM product_learning_candidates prior
        WHERE (prior.purpose<>c.purpose AND (prior.group_hash=? OR json_extract(prior.data,'$.sourceKey')=?))
          OR (json_extract(prior.data,'$.problem')=? AND (prior.purpose<>c.purpose OR json_extract(prior.data,'$.answer')=?)))`)
    .bind(id, ai.id, teacher.id, groupHash, requireText(body.rightsEvidence, "목적별 이용 허락 내부 근거", 2000), JSON.stringify(data), owner,
      new Date().toISOString(), consent.id, policyVersion, groupHash, sourceKey, kind, groupHash, sourceKey, data.problem, data.answer).run();
  if (!inserted.meta.changes) throw new HttpError(409, "동의 변경, 중복 첨삭 또는 다른 목적에 이미 배정된 문제군을 확인하세요.");
  return { id, purpose: kind };
}

export async function exportLearningData(db: D1Database, body: Record<string, unknown>) {
  checkEnabled();
  if (env.AI_DATA_EXPORT_ENABLED !== "true" || body.confirmExport !== true) throw new HttpError(403, "학습 자료 내보내기 승인 및 기능 활성화가 필요합니다.");
  const kind = purpose(body.purpose);
  const after = body.after === undefined ? "" : requireText(body.after, "내보내기 위치", 100);
  const rows = await db.prepare(`SELECT l.id, l.group_hash, l.data FROM product_learning_candidates l JOIN product_learning_consents c ON c.id=l.consent_id
    WHERE l.purpose=? AND l.id>? AND ${active} AND (json_extract(l.data,'$.rightsUntil') IS NULL OR json_extract(l.data,'$.rightsUntil')>?)
    ORDER BY l.id LIMIT 21`).bind(kind, after, policyVersion, new Date().toISOString()).all<{ id: string; group_hash: string; data: string }>();
  const page = rows.results.slice(0, 20);
  return { schemaVersion: "qed-grading-correction-v1", purpose: kind, next: rows.results.length > 20 ? page.at(-1)?.id : null,
    records: page.map(row => {
      const { schemaVersion, examType, problem, answer, correction, aiScores, teacherScores } = JSON.parse(row.data);
      return { schemaVersion, purpose: kind, group: row.group_hash, examType,
        problem: redactDirectIdentifiers(problem), answer: redactDirectIdentifiers(answer), correction: redactDirectIdentifiers(correction),
        aiScores, teacherScores };
    }) };
}

export async function removeLearningCandidate(db: D1Database, id: string) {
  checkEnabled();
  const removed = await db.prepare("DELETE FROM product_learning_candidates WHERE id=?").bind(id).run();
  if (!removed.meta.changes) throw new HttpError(404, "학습 후보를 찾을 수 없습니다.");
  return { removed: true };
}
