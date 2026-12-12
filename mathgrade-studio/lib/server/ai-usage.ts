import type { AiAdminState, AiProviderStatus } from "../admin-types";
import type { ExamSubmission } from "../product-types";
import type { AiUsage, GradingProvider } from "./ai-provider";
import { finiteNumber, HttpError, seoulDay } from "./validation";

type Policy = Omit<AiAdminState, keyof AiProviderStatus | "day" | "today" | "total">;
const microusd = 1_000_000;
const policyColumns = `paused, user_daily_limit AS userDailyLimit, global_daily_limit AS globalDailyLimit,
  daily_budget_microusd / 1000000.0 AS dailyBudgetUsd, total_budget_microusd / 1000000.0 AS totalBudgetUsd, revision`;

export async function aiPolicy(db: D1Database): Promise<Policy> {
  const row = await db.prepare(`SELECT ${policyColumns} FROM product_ai_policy WHERE id = 1`).first<Omit<Policy, "paused"> & { paused: number }>();
  if (!row) throw new HttpError(503, "AI 사용 정책을 준비 중입니다.", "AI_POLICY_UNAVAILABLE");
  return { ...row, paused: Boolean(row.paused) };
}

export async function aiAdminState(db: D1Database, provider: AiProviderStatus): Promise<AiAdminState> {
  const day = seoulDay();
  const totals = `COUNT(*) AS attempts,
    COUNT(CASE WHEN outcome = 'completed' THEN 1 END) AS completed,
    COALESCE(SUM(input_tokens), 0) AS inputTokens, COALESCE(SUM(cached_input_tokens), 0) AS cachedInputTokens,
    COALESCE(SUM(output_tokens), 0) AS outputTokens,
    COALESCE(SUM(estimated_cost_microusd), 0) / 1000000.0 AS estimatedUsd,
    COALESCE(SUM(CASE WHEN estimated_cost_microusd IS NULL THEN reserved_cost_microusd END), 0) / 1000000.0 AS reservedUsd
    FROM product_ai_attempts`;
  const [policy, usage] = await Promise.all([aiPolicy(db), db.prepare(`
    SELECT 'today' AS period, ${totals} WHERE day = ?
    UNION ALL SELECT 'total' AS period, ${totals}`).bind(day)
    .all<AiAdminState["today"] & { period: "today" | "total" }>()]);
  const [{ period: _today, ...today }, { period: _total, ...total }] = usage.results;
  return { ...policy, ...provider, day, today, total };
}

export async function updateAiPolicy(db: D1Database, actor: string, body: Record<string, unknown>): Promise<Policy> {
  const { paused, revision } = body;
  if (typeof paused !== "boolean" || !Number.isSafeInteger(revision)) throw new HttpError(400, "AI 중지 여부와 설정 버전을 확인하세요.");
  const userLimit = finiteNumber(body.userDailyLimit, "사용자별 일일 한도", 1, 100);
  const globalLimit = finiteNumber(body.globalDailyLimit, "전체 일일 한도", 1, 10000);
  if (!Number.isInteger(userLimit) || !Number.isInteger(globalLimit)) throw new HttpError(400, "채점 횟수 한도는 정수로 입력하세요.");
  const dailyBudget = Math.round(finiteNumber(body.dailyBudgetUsd, "일일 예산", 0.01, 100) * microusd);
  const totalBudget = Math.round(finiteNumber(body.totalBudgetUsd, "누적 예산", 0.01, 100) * microusd);
  if (dailyBudget > totalBudget) throw new HttpError(400, "일일 예산은 누적 예산 이하여야 합니다.");
  const write = await db.prepare(`UPDATE product_ai_policy SET paused = ?, user_daily_limit = ?, global_daily_limit = ?,
    daily_budget_microusd = ?, total_budget_microusd = ?, revision = revision + 1, updated_by = ?, updated_at = ?
    WHERE id = 1 AND revision = ? RETURNING ${policyColumns}`)
    .bind(Number(paused), userLimit, globalLimit, dailyBudget, totalBudget, actor, new Date().toISOString(), revision)
    .first<Omit<Policy, "paused"> & { paused: number }>();
  if (!write) throw new HttpError(409, "AI 설정이 변경되었습니다. 최신 설정을 불러오세요.", "REVISION_CONFLICT");
  return { ...write, paused: Boolean(write.paused) };
}

export async function stopAi(db: D1Database, actor: string): Promise<Policy> {
  const write = await db.prepare(`UPDATE product_ai_policy SET paused = 1, revision = revision + 1, updated_by = ?, updated_at = ? WHERE id = 1 RETURNING ${policyColumns}`)
    .bind(actor, new Date().toISOString()).first<Omit<Policy, "paused"> & { paused: number }>();
  if (!write) throw new HttpError(503, "AI 사용 정책을 준비 중입니다.", "AI_POLICY_UNAVAILABLE");
  return { ...write, paused: Boolean(write.paused) };
}

export function aiPaused(): HttpError {
  return new HttpError(503, "관리자가 AI 첨삭을 일시 중지했습니다.", "AI_PAUSED");
}

type Funding = "trial" | "owner" | "entitlement";

export async function reserveAiAttempt(db: D1Database, item: ExamSubmission, actor: string, provider: GradingProvider, funding: Funding, calls = 1): Promise<string> {
  const id = crypto.randomUUID();
  const now = new Date();
  const started = now.toISOString();
  const lease = new Date(now.getTime() + Math.max(120_000, calls * 45_000 + 60_000)).toISOString();
  // The insert and every budget/eligibility check share one SQLite statement.
  const gate = `WITH request(id, submission, student, actor, payer, day, started, lease, provider, deployment, cost, revision, funding) AS
    (VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)),
  admission AS (SELECT r.*, CASE
    WHEN p.paused = 1 THEN 'AI_PAUSED'
    WHEN EXISTS (SELECT 1 FROM product_closed_accounts WHERE user_id IN (r.actor,r.student,r.payer)) THEN 'REVISION_CONFLICT'
    WHEN NOT EXISTS (SELECT 1 FROM product_submissions s WHERE s.id = r.submission AND s.revision = r.revision
      AND (s.class_id IS NULL OR EXISTS (SELECT 1 FROM product_classes c JOIN product_members m ON m.class_id = c.id
        WHERE c.id = s.class_id AND m.user_id = r.actor AND json_extract(c.data, '$.archivedAt') IS NULL
        AND (m.role='teacher' OR (m.role='student' AND r.actor=r.student))
        AND json_extract(c.data, '$.billingTeacherId') = r.payer))
      AND (s.assignment_id IS NULL OR EXISTS (SELECT 1 FROM product_assignments a WHERE a.id = s.assignment_id
        AND json_extract(a.data, '$.cancelledAt') IS NULL))) THEN 'REVISION_CONFLICT'
    WHEN EXISTS (SELECT 1 FROM product_usage WHERE submission_id = r.submission) THEN 'ANALYSIS_ALREADY_COMPLETED'
    WHEN EXISTS (SELECT 1 FROM product_ai_attempts WHERE submission_id = r.submission AND outcome IS NULL AND lease_until > r.started) THEN 'AI_IN_PROGRESS'
    WHEN r.funding = 'trial' AND (NOT EXISTS (SELECT 1 FROM product_phone_trials WHERE user_id = r.payer AND used_submission_id IS NULL)
      OR EXISTS (SELECT 1 FROM product_ai_attempts WHERE payer_id = r.payer AND funding = 'trial' AND outcome IS NULL AND lease_until > r.started)) THEN 'USAGE_LIMIT_REACHED'
    WHEN r.funding = 'entitlement' AND NOT EXISTS (SELECT 1 FROM product_entitlements WHERE user_id = r.payer AND status = 'active'
      AND CASE WHEN EXISTS (SELECT 1 FROM product_submissions s WHERE s.id=r.submission AND s.class_id IS NOT NULL)
        THEN plan='teacher' ELSE plan IN ('personal_basic','personal_premium') END
      AND (expires_at IS NULL OR expires_at > r.started) AND used + (SELECT COUNT(*) FROM product_ai_attempts
        WHERE payer_id = r.payer AND funding = 'entitlement' AND outcome IS NULL AND lease_until > r.started) < analysis_limit) THEN 'USAGE_LIMIT_REACHED'
    WHEN (SELECT COUNT(*) FROM product_ai_attempts WHERE day = r.day AND (student_id = r.student OR actor_id = r.student)) >= p.user_daily_limit
      OR (SELECT COUNT(*) FROM product_ai_attempts WHERE day = r.day AND (student_id = r.actor OR actor_id = r.actor)) >= p.user_daily_limit THEN 'AI_USER_DAILY_LIMIT'
    WHEN (SELECT COUNT(*) FROM product_ai_attempts WHERE day = r.day) >= p.global_daily_limit THEN 'AI_GLOBAL_DAILY_LIMIT'
    WHEN (SELECT COALESCE(SUM(COALESCE(estimated_cost_microusd, reserved_cost_microusd)), 0) FROM product_ai_attempts WHERE day = r.day) + r.cost > p.daily_budget_microusd
      OR (SELECT COALESCE(SUM(COALESCE(estimated_cost_microusd, reserved_cost_microusd)), 0) FROM product_ai_attempts) + r.cost > p.total_budget_microusd THEN 'AI_BUDGET_LIMIT'
    ELSE NULL END AS code FROM request r CROSS JOIN product_ai_policy p WHERE p.id = 1)`;
  const args = [id, item.id, item.studentId, actor, item.billingUserId, seoulDay(now), started, lease, provider.name, provider.deployment, provider.reserveCost * calls, item.revision, funding];
  const write = await db.prepare(`${gate} INSERT INTO product_ai_attempts
    (id, submission_id, student_id, actor_id, payer_id, day, started_at, lease_until, provider, deployment, reserved_cost_microusd, funding)
    SELECT id, submission, student, actor, payer, day, started, lease, provider, deployment, cost, funding FROM admission WHERE code IS NULL`).bind(...args).run();
  if (write.meta.changes) return id;

  // The limit may have changed since admission was denied. Do not retry the insert automatically.
  const rejection = await db.prepare(`${gate} SELECT code FROM admission`).bind(...args).first<{ code: string | null }>();
  const code = rejection?.code;
  if (code === "AI_PAUSED") throw aiPaused();
  if (code === "AI_USER_DAILY_LIMIT") throw new HttpError(429, "오늘의 사용자별 AI 첨삭 한도에 도달했습니다. 한국 시간 자정 이후 다시 시도하세요.", code);
  if (code === "AI_GLOBAL_DAILY_LIMIT" || code === "AI_BUDGET_LIMIT") throw new HttpError(429, "사이트의 AI 첨삭 한도 또는 예산에 도달했습니다.", code);
  if (code === "USAGE_LIMIT_REACHED") throw new HttpError(429, "이용권의 남은 첨삭 횟수를 확인하세요.", code);
  if (code === "ANALYSIS_ALREADY_COMPLETED") throw new HttpError(409, "이미 완료된 AI 요청입니다.", code);
  if (code === "AI_IN_PROGRESS") throw new HttpError(409, "이 답안은 AI가 첨삭 중입니다.", code);
  if (!rejection) throw new HttpError(503, "AI 사용 정책을 준비 중입니다.", "AI_POLICY_UNAVAILABLE");
  throw new HttpError(409, "요청 상태가 바뀌었습니다. 최신 기록을 확인하세요.", code ?? "REVISION_CONFLICT");
}

export function finishAiAttemptWrite(db: D1Database, id: string, provider: GradingProvider, outcome: string, usage: AiUsage | null, rejected = false, usageId: string | null = null, usageComplete = true, stages?: readonly AiUsage[]) {
  return db.prepare(`UPDATE product_ai_attempts SET outcome = ?, finished_at = ?, input_tokens = ?, cached_input_tokens = ?,
    output_tokens = ?, estimated_cost_microusd = ? WHERE id = ? AND outcome IS NULL
    AND (? IS NULL OR EXISTS (SELECT 1 FROM product_usage WHERE id = ?))`).bind(outcome, new Date().toISOString(),
    usage?.input_tokens ?? null, usage ? usage.input_tokens_details?.cached_tokens ?? 0 : null, usage?.output_tokens ?? null,
    usageComplete && usage ? provider.estimateCost(usage, stages) : usageComplete && rejected ? 0 : null, id, usageId, usageId);
}
