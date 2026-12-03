import { z } from "zod";
import { isExamType, type ExamType } from "../exam-type";
import { rubricItems, type RubricItem } from "./grading-contract";
import { tokenHash } from "./product-login";
import { HttpError, optionalText, requireText, sourceUrl } from "./validation";

type BankDocument = { title: string; university: string; academicYear: number | null; track: string; examKey: string;
  problemText: string; sourceUrl: string; sourceVersion: string; examType: ExamType; items: RubricItem[]; rightsEvidence: string;
  figures: { itemId: string; sourcePage: number; description: string }[]; originalPdfSha256?: string };
type BankRow = { id: string; series_id: string; revision: number; data: string; rights_until: string | null };
export type BankMatch = { match: "EXACT"; row: BankRow; document: BankDocument }
  | { match: "CANDIDATE"; hints: { title: string; problemExcerpt: string }[] } | { match: "UNKNOWN" };
const live = "status = 'verified' AND (rights_until IS NULL OR rights_until > ?)";

export async function matchOriginalPdf(db: D1Database, sha256: string): Promise<Extract<BankMatch, { match: "EXACT" }> | null> {
  const rows = await db.prepare(`SELECT id,series_id,revision,data,rights_until FROM product_problem_bank
    WHERE json_extract(data,'$.originalPdfSha256')=? AND ${live} LIMIT 2`).bind(sha256, new Date().toISOString()).all<BankRow>();
  return rows.results.length === 1 ? { match: "EXACT", row: rows.results[0], document: JSON.parse(rows.results[0].data) as BankDocument } : null;
}

export function canonicalProblem(text: string) {
  // Preserve signs, case, order, mathematical whitespace and all internal punctuation.
  return text.normalize("NFC").replace(/\r\n?/g, "\n").trim();
}

export async function matchProblem(db: D1Database, text: string, exactAllowed: boolean): Promise<BankMatch> {
  const canonical = canonicalProblem(text);
  const now = new Date().toISOString();
  const matches = await db.prepare(`SELECT id,series_id,revision,data,rights_until FROM product_problem_bank
    WHERE canonical_hash = ? AND ${live} LIMIT 2`).bind(await tokenHash(canonical), now).all<BankRow>();
  if (matches.results.length === 1 && exactAllowed) {
    const row = matches.results[0], document = JSON.parse(row.data) as BankDocument;
    if (document.problemText === canonical) return { match: "EXACT", row, document };
  }
  if (matches.results.length) return { match: "CANDIDATE", hints: [] };
  const terms = [...new Set(canonical.match(/[\p{L}\p{N}]{2,40}/gu) ?? [])].slice(0, 12);
  if (!terms.length) return { match: "UNKNOWN" };
  const candidates = await db.prepare(`SELECT json_extract(b.data,'$.title') AS title, substr(json_extract(b.data,'$.problemText'),1,400) AS problemExcerpt
    FROM product_problem_fts f JOIN product_problem_bank b ON b.id = f.document_id
    WHERE product_problem_fts MATCH ? AND ${live} ORDER BY bm25(product_problem_fts) LIMIT 3`)
    .bind(terms.map(term => `"${term}"`).join(" OR "), now).all<{ title: string; problemExcerpt: string }>();
  return candidates.results.length ? { match: "CANDIDATE", hints: candidates.results } : { match: "UNKNOWN" };
}

export function problemBankActive(db: D1Database, id: string) {
  return db.prepare(`SELECT id FROM product_problem_bank WHERE id = ? AND ${live}`).bind(id, new Date().toISOString()).first();
}

export async function problemBankList(db: D1Database) {
  const rows = await db.prepare(`SELECT id,series_id,revision,status,rights_until,created_at,
    json_extract(data,'$.title') AS title, json_extract(data,'$.sourceUrl') AS sourceUrl
    FROM product_problem_bank ORDER BY created_at DESC, revision DESC LIMIT 100`).all();
  return { entries: rows.results };
}

const year = z.number().int().min(1900).max(2200).nullish();
const figureSchema = z.array(z.object({ itemId: z.string().trim().min(1).max(100), sourcePage: z.number().int().min(1).max(1000),
  description: z.string().trim().min(1).max(1000) }).strict()).max(100);
export async function registerProblem(db: D1Database, body: Record<string, unknown>, actorId: string) {
  if (body.confirmOfficial !== true || body.confirmAiRights !== true || !isExamType(body.examType)) {
    throw new HttpError(400, "공식 원문·채점기준 검증, 검색·AI 처리 이용권과 시험 유형을 확인하세요.");
  }
  const source = sourceUrl(body.sourceUrl, true);
  if (new URL(source).protocol !== "https:") throw new HttpError(400, "공식 자료의 HTTPS 주소를 입력하세요.");
  const items = rubricItems.safeParse(body.items);
  const academicYear = year.safeParse(body.academicYear);
  const figures = figureSchema.safeParse(body.figures ?? []);
  const originalPdfSha256 = optionalText(body.originalPdfSha256, "공식 PDF의 SHA-256", 64).toLowerCase();
  if (originalPdfSha256 && !/^[0-9a-f]{64}$/.test(originalPdfSha256)) throw new HttpError(400, "원본 PDF의 SHA-256 해시를 확인하세요.");
  if (!items.success || items.data.some(item => item.maxScore === null) || !academicYear.success) throw new HttpError(400, "공식 문항 ID, 배점, 부분점수 기준과 학년도를 확인하세요.");
  if (!figures.success || figures.data.some(figure => !items.data.some(item => item.itemId === figure.itemId))) throw new HttpError(400, "도형 참조의 문항과 원본 페이지를 확인하세요.");
  const rightsDate = optionalText(body.rightsUntil, "이용 종료일", 10);
  const rightsUntil = rightsDate ? new Date(`${rightsDate}T23:59:59.999+09:00`) : null;
  if (rightsUntil && (!/^\d{4}-\d{2}-\d{2}$/.test(rightsDate) || !Number.isFinite(+rightsUntil) || rightsUntil.getTime() <= Date.now()
    || new Date(`${rightsDate}T00:00:00Z`).toISOString().slice(0, 10) !== rightsDate)) throw new HttpError(400, "아직 지나지 않은 유효한 이용 종료일을 입력하세요.");
  const document: BankDocument = {
    title: requireText(body.title, "시험명", 200), university: optionalText(body.university, "학교", 120), academicYear: academicYear.data ?? null,
    track: optionalText(body.track, "전형·계열", 200), examKey: optionalText(body.examKey, "시험 식별자", 120),
    problemText: canonicalProblem(requireText(body.problemText, "공식 문제 원문", 24000)), sourceUrl: source,
    sourceVersion: requireText(body.sourceVersion, "공식 자료 버전", 150), examType: body.examType, items: items.data,
    rightsEvidence: requireText(body.rightsEvidence, "이용 허락 내부 근거", 2000), figures: figures.data,
    ...(originalPdfSha256 ? { originalPdfSha256 } : {}),
  };
  const previousId = optionalText(body.previousId, "이전 자료 ID", 100);
  const previous = previousId ? await db.prepare("SELECT series_id,revision FROM product_problem_bank WHERE id = ? AND status = 'verified'")
    .bind(previousId).first<{ series_id: string; revision: number }>() : null;
  if (previousId && !previous) throw new HttpError(409, "현재 검증 버전을 확인하세요.", "REVISION_CONFLICT");
  const id = crypto.randomUUID(), seriesId = previous?.series_id ?? id, revision = (previous?.revision ?? 0) + 1;
  const hash = await tokenHash(document.problemText);
  const now = new Date().toISOString();
  const write = await db.batch([
    db.prepare(`INSERT INTO product_problem_bank (id,series_id,revision,canonical_hash,status,data,created_by,created_at,rights_until)
      SELECT ?,?,?,?,'verified',?,?,?,? WHERE (? = '' OR EXISTS (SELECT 1 FROM product_problem_bank WHERE id = ? AND status = 'verified'))
      AND NOT EXISTS (SELECT 1 FROM product_problem_bank WHERE id <> ? AND ${live}
        AND (canonical_hash = ? OR json_extract(data,'$.originalPdfSha256') = ?))`)
      .bind(id, seriesId, revision, hash, JSON.stringify(document), actorId, now, rightsUntil?.toISOString() ?? null,
        previousId, previousId, previousId, now, hash, originalPdfSha256 || null),
    db.prepare(`UPDATE product_problem_bank SET status='retired',retired_at=? WHERE id=? AND EXISTS (SELECT 1 FROM product_problem_bank WHERE id=?)`).bind(now, previousId, id),
  ]);
  if (!write[0].meta.changes) throw new HttpError(409, "같은 문제 원문이나 원본 PDF가 이미 등록되어 있는지, 수정 대상이 최신 검증 버전인지 확인하세요.",
    previousId ? "REVISION_CONFLICT" : "PROBLEM_BANK_DUPLICATE");
  return { id, seriesId, revision };
}

export async function retireProblem(db: D1Database, id: string) {
  const write = await db.prepare("UPDATE product_problem_bank SET status='retired',retired_at=? WHERE id=? AND status='verified'")
    .bind(new Date().toISOString(), id).run();
  if (!write.meta.changes) throw new HttpError(404, "제공 중인 문제은행 버전을 찾을 수 없습니다.");
  return { retired: true };
}
