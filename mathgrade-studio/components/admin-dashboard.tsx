"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { ArrowLeft, ArrowUpRight, ChevronLeft, ChevronRight, LockKeyhole, RefreshCw, Search, Users } from "lucide-react";
import type { AdminCustomerCounts, AdminCustomerDetail, AdminCustomerList, AiAdminState, CustomerRole } from "@/lib/admin-types";

const roleLabels: Record<CustomerRole, string> = {
  teacher: "선생님",
  academy_student: "학원 학생",
  personal: "개인 학습자",
};

const plans: Record<string, string> = {
  teacher: "선생님",
  personal_basic: "개인 기본",
  personal_premium: "개인 프리미엄",
};

const numbers = new Intl.NumberFormat("ko-KR");
const dates = new Intl.DateTimeFormat("ko-KR", { dateStyle: "medium", timeZone: "Asia/Seoul" });

type Filters = { query: string; role: CustomerRole | "unassigned" | ""; page: number };
const initialFilters: Filters = { query: "", role: "", page: 1 };

class AdminApiError extends Error {
  constructor(message: string, readonly status: number, readonly code?: string) {
    super(message);
    this.name = "AdminApiError";
  }
}

async function adminRequest<T>(path: string, options: RequestInit = {}): Promise<T> {
  const response = await fetch(path, { ...options, credentials: "same-origin", cache: "no-store" });
  const body = await response.json().catch(() => null);
  if (!response.ok) {
    const errorBody = body && typeof body === "object" ? body : {};
    const message = "error" in errorBody && typeof errorBody.error === "string"
      ? errorBody.error : "요청을 처리하지 못했습니다.";
    const code = "code" in errorBody && typeof errorBody.code === "string" ? errorBody.code : undefined;
    throw new AdminApiError(message, response.status, code);
  }
  if (body === null) throw new AdminApiError("관리자 서버의 응답을 확인하지 못했습니다.", 502);
  return body as T;
}

function isAccessError(error: AdminApiError | null): error is AdminApiError {
  return error?.status === 401 || error?.status === 403;
}

type QueryResult<T> = { data: T | null; lastData: T | null; error: AdminApiError | null; loading: boolean };

function useAdminQuery<T>(path: string, refresh: number, onAuthError: (error: AdminApiError) => void): QueryResult<T> {
  const key = `${path}:${refresh}`;
  const [result, setResult] = useState<{ key: string; data: T | null; error: AdminApiError | null } | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    adminRequest<T>(path, { signal: controller.signal }).then(
      (data) => {
        if (!controller.signal.aborted) setResult({ key, data, error: null });
      },
      (cause: unknown) => {
        if (controller.signal.aborted) return;
        const error = cause instanceof AdminApiError
          ? cause : new AdminApiError("연결 상태를 확인하고 다시 시도해 주세요.", 0);
        if (isAccessError(error)) onAuthError(error);
        setResult({ key, data: null, error });
      },
    );
    return () => controller.abort();
  }, [path, key, onAuthError]);

  if (result?.key !== key) return { data: null, lastData: result?.data ?? null, error: null, loading: true };
  return { data: result.data, lastData: result.data, error: result.error, loading: false };
}

function formatDate(value: string | null): string {
  if (!value) return "—";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "—" : dates.format(date);
}

function formatRole(role: CustomerRole | null): string {
  return role ? roleLabels[role] : "유형 미등록";
}

function Initial({ name, large = false }: { name: string; large?: boolean }) {
  return <span className={`mg-admin-initial${large ? " large" : ""}`} aria-hidden="true">{Array.from(name.trim())[0] || "회원"}</span>;
}

function QueryState({ loading, error, onRetry }: { loading: boolean; error: AdminApiError | null; onRetry(): void }) {
  if (loading) return <div className="mg-admin-state" role="status">불러오는 중…</div>;
  if (!error) return null;
  return (
    <div className="mg-admin-state">
      <p role="alert">{error.message}</p>
      <button type="button" className="mg-admin-button" onClick={onRetry}>
        <RefreshCw size={15} aria-hidden="true" />다시 시도
      </button>
    </div>
  );
}

function AccessView({ error, signInUrl }: { error: AdminApiError; signInUrl: string }) {
  const needsLogin = error.status === 401;
  const sitesLogin = signInUrl.startsWith("/signin-with-chatgpt");
  return (
    <div className="mg-admin-state access">
      <section className="mg-admin-access-card" aria-labelledby="admin-access-title">
        <LockKeyhole size={28} aria-hidden="true" />
        <h1 id="admin-access-title">{needsLogin ? "관리자 로그인이 필요합니다" : "관리자 권한이 필요합니다"}</h1>
        <p>{needsLogin ? (sitesLogin ? "Q.E.D. 사이트를 소유한 ChatGPT 계정으로 로그인해 주세요." : "관리자로 지정된 Q.E.D. 계정으로 로그인해 주세요.") : error.code === "ADMIN_NOT_CONFIGURED" ? error.message : "이 계정으로는 Q.E.D. 관리자 센터에 접근할 수 없습니다."}</p>
        <div className="mg-admin-actions">
          <a className="mg-admin-button" href="/">Q.E.D.로 이동</a>
          {needsLogin && <a className="mg-admin-button primary" href={signInUrl} target="_top">{sitesLogin ? "ChatGPT로 로그인" : "Q.E.D. 로그인"}</a>}
        </div>
      </section>
    </div>
  );
}

function CustomerCounts({ counts }: { counts: AdminCustomerCounts }) {
  const metrics = [
    { label: "전체 회원", count: counts.total },
    { label: "학원용 선생님", count: counts.teacher },
    { label: "학원 학생", count: counts.academyStudent },
    { label: "개인 학습자", count: counts.personal },
    { label: "유형 미등록", count: counts.unassigned },
  ];

  return (
    <dl className="mg-admin-counts" aria-label="계정 유형별 전체 회원 수">
      {metrics.map(({ label, count }) => (
        <div key={label}>
          <dt>{label}</dt>
          <dd>{numbers.format(count)}<span>명</span></dd>
        </div>
      ))}
    </dl>
  );
}

function CustomerDirectory({ filters, updateFilters, onSelect, onAuthError }: {
  filters: Filters;
  updateFilters(filters: Filters): void;
  onSelect(id: string): void;
  onAuthError(error: AdminApiError): void;
}) {
  const [query, setQuery] = useState(filters.query);
  const [refresh, setRefresh] = useState(0);
  const params = new URLSearchParams({ query: filters.query, role: filters.role, page: String(filters.page) });
  const { data, lastData, error, loading } = useAdminQuery<AdminCustomerList>(`/api/admin/customers?${params}`, refresh, onAuthError);
  const pageCount = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1;

  function search(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    updateFilters({ ...filters, query: query.trim(), page: 1 });
  }

  return (
    <>
      <h1 className="mg-admin-page-title">회원 관리</h1>
      {lastData?.counts && <CustomerCounts counts={lastData.counts} />}
      <section className="mg-admin-card" aria-label="회원 목록">
        <form className="mg-admin-filter" onSubmit={search}>
          <label className="mg-admin-field search">
            <span>회원 검색</span>
            <span className="mg-admin-search-wrap">
              <Search size={16} aria-hidden="true" />
              <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="이름 또는 아이디" maxLength={100} />
            </span>
          </label>
          <label className="mg-admin-field">
            <span>계정 유형</span>
            <select value={filters.role} onChange={(event) => updateFilters({ ...filters, query: query.trim(), role: event.target.value as Filters["role"], page: 1 })}>
              <option value="">전체 유형</option>
              {Object.entries(roleLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
              <option value="unassigned">유형 미등록</option>
            </select>
          </label>
          <button type="submit" className="mg-admin-button primary">검색</button>
        </form>
        {data ? (
          <>
            {data.items.length ? (
              <div className="mg-admin-table-wrap">
                <table className="mg-admin-table">
                  <caption className="mg-admin-screenreader">Q.E.D. 회원 검색 결과</caption>
                  <thead><tr><th scope="col">회원</th><th scope="col">계정 유형</th><th scope="col">가입일</th><th scope="col">상세</th></tr></thead>
                  <tbody>
                    {data.items.map((customer) => (
                      <tr key={customer.id}>
                        <td>
                          <div className="mg-admin-customer-cell">
                            <Initial name={customer.name} />
                            <div><strong>{customer.name}</strong>{customer.username && <span className="mg-admin-cell-sub">{customer.username}</span>}</div>
                          </div>
                        </td>
                        <td>{formatRole(customer.role)}{customer.isAdmin && <span className="mg-admin-cell-sub">{customer.isOwner ? "소유자 · 관리자" : "관리자"}</span>}</td>
                        <td>{formatDate(customer.createdAt)}</td>
                        <td>
                          <button type="button" className="mg-admin-button plain small" aria-label={`${customer.name} 회원 상세`} onClick={() => onSelect(customer.id)}>
                            <ChevronRight size={17} aria-hidden="true" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="mg-admin-state"><Users size={22} aria-hidden="true" /><p>{filters.query || filters.role ? "조건에 맞는 회원이 없습니다." : "아직 가입한 회원이 없습니다."}</p></div>
            )}
            <div className="mg-admin-pager">
              {(filters.query || filters.role) && <span role="status">검색 결과 {numbers.format(data.total)}명</span>}
              <div className="mg-admin-pager-buttons">
                <button type="button" className="mg-admin-button small" aria-label="이전 페이지" disabled={data.page <= 1} onClick={() => updateFilters({ ...filters, page: data.page - 1 })}><ChevronLeft size={15} aria-hidden="true" /></button>
                <span>{numbers.format(data.page)} / {numbers.format(pageCount)}</span>
                <button type="button" className="mg-admin-button small" aria-label="다음 페이지" disabled={data.page >= pageCount} onClick={() => updateFilters({ ...filters, page: data.page + 1 })}><ChevronRight size={15} aria-hidden="true" /></button>
              </div>
            </div>
          </>
        ) : <QueryState loading={loading} error={error} onRetry={() => setRefresh((value) => value + 1)} />}
      </section>
    </>
  );
}

function EntitlementDescription({ entitlement }: { entitlement: AdminCustomerDetail["customer"]["entitlement"] }) {
  if (!entitlement) return <span>이용권 없음</span>;
  return (
    <>
      <span>{plans[entitlement.plan] || entitlement.plan} · {entitlement.status === "active" ? "활성" : "비활성"}</span>
      {entitlement.expiresAt && <span className="mg-admin-cell-sub">만료 {formatDate(entitlement.expiresAt)}</span>}
    </>
  );
}

function RoleForm({ customer, onSaved, onReload, onAuthError }: {
  customer: AdminCustomerDetail["customer"];
  onSaved(data: AdminCustomerDetail): void;
  onReload(): void;
  onAuthError(error: AdminApiError): void;
}) {
  const [role, setRole] = useState(customer.role);
  const [saving, setSaving] = useState(false);
  const [conflict, setConflict] = useState(false);
  const [error, setError] = useState("");
  const savingRef = useRef(false);
  const changed = role !== null && role !== customer.role;

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!changed || conflict || savingRef.current) return;
    savingRef.current = true;
    setSaving(true);
    setError("");
    try {
      const data = await adminRequest<AdminCustomerDetail>(`/api/admin/customers/${encodeURIComponent(customer.id)}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ role, revision: customer.revision }),
      });
      onSaved(data);
    } catch (cause) {
      if (cause instanceof AdminApiError) {
        if (isAccessError(cause)) onAuthError(cause);
        if (cause.code === "CUSTOMER_REVISION_CONFLICT") setConflict(true);
        setError(cause.message);
      } else {
        setError("연결 상태를 확인하고 저장을 다시 시도해 주세요.");
      }
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  }

  return (
    <form className="mg-admin-role-form" onSubmit={save}>
      <h2>계정 유형 변경</h2>
      <label className="mg-admin-field">
        <span>계정 유형</span>
        <select value={role ?? ""} disabled={saving || conflict} onChange={(event) => {
          setRole((event.target.value || null) as CustomerRole | null);
          setError("");
        }} aria-describedby="mg-admin-role-hint">
          {customer.role === null && <option value="">유형 미등록</option>}
          {Object.entries(roleLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select>
      </label>
      <p id="mg-admin-role-hint" className="mg-admin-hint">계정 유형에 따라 이용할 수 있는 기능이 달라집니다. 유료 이용권은 별도로 관리합니다.</p>
      {changed && <p className="mg-admin-notice" role="status"><strong>저장할 변경</strong> · {formatRole(customer.role)} → {formatRole(role)}</p>}
      {error && <p className="mg-admin-notice error" role="alert">{error}</p>}
      <div className="mg-admin-actions">
        {conflict && <button type="button" className="mg-admin-button" onClick={onReload}>최신 정보 불러오기</button>}
        <button type="submit" className="mg-admin-button primary" disabled={!changed || saving || conflict}>{saving ? "저장 중…" : "계정 유형 변경 저장"}</button>
      </div>
    </form>
  );
}

function AdminPermissionForm({ customer, onSaved, onReload, onAuthError }: {
  customer: AdminCustomerDetail["customer"];
  onSaved(data: AdminCustomerDetail): void;
  onReload(): void;
  onAuthError(error: AdminApiError): void;
}) {
  const [isAdmin, setIsAdmin] = useState(customer.isAdmin);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [conflict, setConflict] = useState(false);
  const inFlight = useRef(false);
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (inFlight.current || conflict || isAdmin === customer.isAdmin) return;
    inFlight.current = true; setSaving(true); setError("");
    try {
      onSaved(await adminRequest<AdminCustomerDetail>(`/api/admin/customers/${encodeURIComponent(customer.id)}/admin`, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isAdmin, revision: customer.revision }),
      }));
    } catch (cause) {
      if (cause instanceof AdminApiError) {
        if (isAccessError(cause) && cause.code !== "ADMIN_PERMISSION_PROTECTED") onAuthError(cause);
        if (cause.code === "CUSTOMER_REVISION_CONFLICT") setConflict(true);
        setError(cause.message);
      } else setError("연결 상태를 확인하고 다시 시도해 주세요.");
    } finally { inFlight.current = false; setSaving(false); }
  }
  return <form className="mg-admin-role-form" onSubmit={save}>
    <h2>관리자 권한 관리</h2>
    {customer.isOwner ? <p className="mg-admin-hint">소유자의 관리자 권한은 서버 설정에서 관리합니다.</p> : <>
      <label className="mg-admin-field"><span>관리자 권한</span>
        <select value={String(isAdmin)} disabled={saving || conflict} onChange={event => { setIsAdmin(event.target.value === "true"); setError(""); }}>
          <option value="false">일반 회원</option><option value="true">관리자</option>
        </select>
      </label>
      <p className="mg-admin-hint">관리자는 회원 정보를 관리하고 다른 계정에 관리자 권한을 부여하거나 해제할 수 있습니다. 계정 유형·이용권과는 별도입니다.</p>
      {isAdmin !== customer.isAdmin && <p className="mg-admin-notice" role="status">저장할 변경 · 관리자 권한 {isAdmin ? "부여" : "해제"}</p>}
      {error && <p className="mg-admin-notice error" role="alert">{error}</p>}
      <div className="mg-admin-actions">
        {conflict && <button type="button" className="mg-admin-button" onClick={onReload}>최신 정보 불러오기</button>}
        <button type="submit" className="mg-admin-button primary" disabled={saving || conflict || isAdmin === customer.isAdmin}>{saving ? "저장 중…" : "관리자 권한 저장"}</button>
      </div>
    </>}
  </form>;
}

function CustomerDetail({ id, onBack, onAuthError }: { id: string; onBack(): void; onAuthError(error: AdminApiError): void }) {
  const reloadGeneration = useRef(0);
  const generation = reloadGeneration.current;
  const [refresh, setRefresh] = useState(0);
  const [roleReset, setRoleReset] = useState(0);
  const [permissionReset, setPermissionReset] = useState(0);
  const [saved, setSaved] = useState<AdminCustomerDetail | null>(null);
  const query = useAdminQuery<AdminCustomerDetail>(`/api/admin/customers/${encodeURIComponent(id)}`, refresh, onAuthError);
  const customer = (saved ?? query.data)?.customer;

  function reload() {
    reloadGeneration.current += 1;
    setSaved(null);
    setRefresh((value) => value + 1);
  }

  return (
    <>
      <button className="mg-admin-button plain" onClick={onBack} type="button"><ArrowLeft size={15} aria-hidden="true" /> 회원 목록</button>
      <section className="mg-admin-card mg-admin-detail" aria-label="회원 상세">
        {customer ? (
          <>
            <div className="mg-admin-detail-head">
              <Initial name={customer.name} large />
              <div><h1>{customer.name}</h1><p>{formatRole(customer.role)}{customer.username && ` · ${customer.username}`}</p></div>
            </div>
            {saved && <p className="mg-admin-notice success" role="status">회원 정보를 변경했습니다.</p>}
            <dl className="mg-admin-definition">
              <div><dt>아이디</dt><dd>{customer.username || "—"}</dd></div>
              <div><dt>가입일</dt><dd>{formatDate(customer.createdAt)}</dd></div>
              <div><dt>관리자 권한</dt><dd>{customer.isOwner ? "소유자 · 관리자" : customer.isAdmin ? "관리자" : "일반 회원"}</dd></div>
              <div><dt>전화번호 인증</dt><dd>{customer.phoneVerified ? "인증 완료" : "미인증"}</dd></div>
              <div><dt>이용권</dt><dd><EntitlementDescription entitlement={customer.entitlement} /></dd></div>
            </dl>
            <RoleForm key={`role:${customer.id}:${refresh}:${roleReset}`} customer={customer} onSaved={data => { if (generation !== reloadGeneration.current) return; setSaved(data); setRoleReset(value => value + 1); }} onReload={reload} onAuthError={onAuthError} />
            <AdminPermissionForm key={`admin:${customer.id}:${refresh}:${permissionReset}`} customer={customer} onSaved={data => { if (generation !== reloadGeneration.current) return; setSaved(data); setPermissionReset(value => value + 1); }} onReload={reload} onAuthError={onAuthError} />
          </>
        ) : <QueryState loading={query.loading} error={query.error} onRetry={reload} />}
      </section>
    </>
  );
}

const usd = new Intl.NumberFormat("ko-KR", { style: "currency", currency: "USD", maximumFractionDigits: 6 });
const aiProviderLabels = { openai: "OpenAI API", "azure-openai": "Azure OpenAI" } as const;

function AiPolicyForm({ initial, refresh, onAuthError }: { initial: AiAdminState; refresh: () => void; onAuthError: (error: AdminApiError) => void }) {
  const [state, setState] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");

  async function save(stop: boolean, values?: FormData) {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const next = await adminRequest<Pick<AiAdminState, "paused" | "userDailyLimit" | "globalDailyLimit" | "dailyBudgetUsd" | "totalBudgetUsd" | "revision">>(stop ? "/api/admin/ai/stop" : "/api/admin/ai", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: stop ? undefined : JSON.stringify({ revision: state.revision, paused: values?.get("paused") === "on",
          userDailyLimit: Number(values?.get("userDailyLimit")), globalDailyLimit: Number(values?.get("globalDailyLimit")),
          dailyBudgetUsd: Number(values?.get("dailyBudgetUsd")), totalBudgetUsd: Number(values?.get("totalBudgetUsd")) }),
      });
      setState(current => ({ ...current, ...next }));
      setNotice(stop ? "새 AI 첨삭 요청을 중지했습니다." : "AI 사용 설정을 저장했습니다.");
      try {
        const usage = await adminRequest<AiAdminState>("/api/admin/ai");
        setState(current => ({ ...current, configured: usage.configured, provider: usage.provider, model: usage.model,
          day: usage.day, today: usage.today, total: usage.total }));
      } catch (cause) {
        if (cause instanceof AdminApiError && isAccessError(cause)) onAuthError(cause);
        else setError("설정은 저장되었습니다. 사용량을 불러오지 못했으니 새로고침해 주세요.");
      }
    } catch (cause) {
      if (cause instanceof AdminApiError && isAccessError(cause)) onAuthError(cause);
      else setError(cause instanceof Error ? cause.message : "AI 설정을 저장하지 못했습니다.");
    } finally { setBusy(false); }
  }

  return <>
    <section className="mg-admin-card mg-admin-detail" aria-label="AI 채점 설정">
      <div className="mg-admin-detail-head">
        <div><h2>AI 채점 설정</h2><p>{state.configured ? state.paused ? "관리자 중지 중" : "요청 허용 중" : "공급자 환경변수 설정 필요"}</p></div>
        <button type="button" className="mg-admin-button" onClick={() => void save(true)} disabled={busy}>AI 긴급 중지</button>
      </div>
      <dl className="mg-admin-definition">
        <div><dt>공급자</dt><dd>{state.provider ? aiProviderLabels[state.provider] : "설정 필요"}</dd></div>
        <div><dt>{state.provider === "azure-openai" ? "모델 배포 이름" : "모델"}</dt><dd>{state.model ?? "설정 필요"}</dd></div>
      </dl>
      <p className="mg-admin-hint">긴급 중지는 새 호출과 아직 저장되지 않은 첨삭 결과에 적용됩니다. 이미 공급자에 보낸 요청에는 비용이 발생할 수 있습니다.</p>
      <form key={state.revision} className="mg-admin-role-form" onSubmit={event => { event.preventDefault(); void save(false, new FormData(event.currentTarget)); }}>
        <label><input type="checkbox" name="paused" defaultChecked={state.paused} disabled={busy} /> AI 첨삭 중지</label>
        <label className="mg-admin-field">사용자별 일일 횟수<input name="userDailyLimit" type="number" min={1} max={100} required defaultValue={state.userDailyLimit} disabled={busy} /></label>
        <label className="mg-admin-field">사이트 전체 일일 횟수<input name="globalDailyLimit" type="number" min={1} max={10000} required defaultValue={state.globalDailyLimit} disabled={busy} /></label>
        <label className="mg-admin-field">일일 예산 (USD)<input name="dailyBudgetUsd" type="number" min="0.01" max={100} step="0.000001" required defaultValue={state.dailyBudgetUsd} disabled={busy} /></label>
        <label className="mg-admin-field">누적 예산 (USD)<input name="totalBudgetUsd" type="number" min="0.01" max={100} step="0.000001" required defaultValue={state.totalBudgetUsd} disabled={busy} /></label>
        <div className="mg-admin-actions">
          <button type="submit" className="mg-admin-button primary" disabled={busy}>설정 저장</button>
          <button type="button" className="mg-admin-button" disabled={busy} onClick={refresh}>새로고침</button>
        </div>
      </form>
      {notice && <p className="mg-admin-notice success" role="status">{notice}</p>}
      {error && <p className="mg-admin-notice error" role="alert">{error}</p>}
    </section>
    <section className="mg-admin-card mg-admin-detail" aria-label="AI 사용량">
      <h2>AI 사용량</h2>
      <p className="mg-admin-hint">일일 한도는 한국 시간 자정에 갱신됩니다. 고도화 채점은 한 요청에서 여러 모델 호출의 토큰을 합산합니다. 사용량을 확인할 수 없는 요청은 예약액으로 집계합니다.</p>
      <div className="mg-admin-table-wrap"><table className="mg-admin-table">
        <thead><tr>{["기간", "채점 요청 / 완료", "입력 토큰 (캐시)", "출력 토큰", "예상 비용", "예약액"].map(label => <th key={label} scope="col">{label}</th>)}</tr></thead>
        <tbody>{([[state.day, state.today], ["누적", state.total]] as const).map(([label, total]) => <tr key={label}>
          <th scope="row">{label}</th><td>{numbers.format(total.attempts)} / {numbers.format(total.completed)}</td>
          <td>{numbers.format(total.inputTokens)} ({numbers.format(total.cachedInputTokens)})</td><td>{numbers.format(total.outputTokens)}</td>
          <td>{usd.format(total.estimatedUsd)}</td><td>{usd.format(total.reservedUsd)}</td>
        </tr>)}</tbody>
      </table></div>
    </section>
  </>;
}

function AiAdministration({ onAuthError }: { onAuthError: (error: AdminApiError) => void }) {
  const [refresh, setRefresh] = useState(0);
  const query = useAdminQuery<AiAdminState>("/api/admin/ai", refresh, onAuthError);
  const reload = () => setRefresh(value => value + 1);
  return <><h1 className="mg-admin-page-title">AI 사용 관리</h1>
    {query.data ? <AiPolicyForm key={refresh} initial={query.data} refresh={reload} onAuthError={onAuthError} /> : <QueryState loading={query.loading} error={query.error} onRetry={reload} />}
    <GradingDataAdministration onAuthError={onAuthError} />
  </>;
}

type OfficialEntry = { id: string; title: string; revision: number; status: string; rights_until: string | null };
function GradingDataAdministration({ onAuthError }: { onAuthError: (error: AdminApiError) => void }) {
  const query = useAdminQuery<{ owner: boolean; learning: boolean; exportEnabled: boolean }>("/api/admin/grading-data", 0, onAuthError);
  const [entries, setEntries] = useState<OfficialEntry[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  async function run(operation: () => Promise<void>) {
    setError("");
    setNotice("");
    setBusy(true);
    try { await operation(); }
    catch (failure) {
      if (failure instanceof AdminApiError && isAccessError(failure)) onAuthError(failure);
      else setError(failure instanceof Error ? failure.message : "채점 자료를 처리하지 못했습니다.");
    } finally { setBusy(false); }
  }

  const list = async () => setEntries((await adminRequest<{ entries: OfficialEntry[] }>("/api/admin/problem-bank")).entries);
  if (!query.data?.owner) return null;
  return <section className="mg-admin-card mg-admin-detail" aria-label="채점 자료 관리">
    <h2>공식 문제은행 및 학습 후보</h2>
    <button className="mg-admin-button" type="button" disabled={busy} onClick={() => void run(list)}>공식 문제 목록 불러오기</button>
    {entries && <ul>{entries.map(entry => <li key={entry.id}>{entry.title} · v{entry.revision} · {entry.status === "verified" ? "등록" : "종료"} · <code>{entry.id}</code></li>)}</ul>}
    <form className="mg-admin-role-form" onSubmit={event => {
      event.preventDefault();
      const values = new FormData(event.currentTarget);
      void run(async () => {
        const route = String(values.get("route"));
        const response = await adminRequest<{ id?: string; next?: string; records?: unknown[] }>(`/api/admin/${route}`, {
          method: "POST", headers: { "Content-Type": "application/json" }, body: String(values.get("payload")),
        });
        if (response.records) {
          const file = new Blob([response.records.map(record => JSON.stringify(record)).join("\n")], { type: "application/x-ndjson" });
          const url = URL.createObjectURL(file);
          const link = document.createElement("a");
          link.href = url;
          link.download = "qed-grading-corrections.jsonl";
          document.body.appendChild(link);
          link.click();
          link.remove();
          setTimeout(() => URL.revokeObjectURL(url), 60_000);
          setNotice(`${response.records.length}건을 저장했습니다.${response.next ? ` 다음 요청의 after 값 ${response.next}` : ""}`);
        } else {
          setNotice(response.id ? `저장했습니다. 자료 ID ${response.id}` : "처리했습니다.");
          if (route.startsWith("problem-bank")) await list();
        }
      });
    }}>
      <label className="mg-admin-field">작업<select name="route" disabled={busy}>
        <option value="problem-bank">검증된 공식 문제와 기준 등록</option>
        <option value="problem-bank/retire">공식 문제 이용 종료</option>
        {query.data.learning && <><option value="learning-data/candidates">검토된 학습·평가 후보 등록</option><option value="learning-data/remove">학습·평가 후보 제거</option></>}
        {query.data.learning && query.data.exportEnabled && <option value="learning-data/export">승인된 학습·평가 자료 내려받기</option>}
      </select></label>
      <label className="mg-admin-field">요청 JSON<textarea name="payload" rows={7} required disabled={busy} spellCheck={false} /></label>
      <p className="mg-admin-hint">등록 전에 운영 문서의 요청 형식과 목적별 이용 권한을 확인하세요. 학습 후보에는 개인 식별정보를 검토한 텍스트만 입력하세요.</p>
      <button className="mg-admin-button primary" disabled={busy}>선택한 작업 실행</button>
    </form>
    {notice && <p className="mg-admin-notice success" role="status">{notice}</p>}
    {error && <p className="mg-admin-notice error" role="alert">{error}</p>}
  </section>;
}

export function AdminDashboard({ signInUrl }: { signInUrl: string }) {
  const [customerId, setCustomerId] = useState<string | null>(null);
  const [showAi, setShowAi] = useState(false);
  const [filters, setFilters] = useState<Filters>(initialFilters);
  const [authError, setAuthError] = useState<AdminApiError | null>(null);
  const main = useRef<HTMLElement>(null);

  function showCustomer(id: string | null) {
    setCustomerId(id);
    window.scrollTo(0, 0);
    main.current?.focus({ preventScroll: true });
  }

  return (
    <div className="mg-admin">
      {authError ? <AccessView error={authError} signInUrl={signInUrl} /> : (
        <>
          <header className="mg-admin-topbar">
            <div className="mg-admin-topbar-inner">
              <a className="mg-admin-brand" href="/admin">
                <span className="mg-admin-mark" aria-hidden="true">∑</span>
                <span><strong>Q.E.D.</strong><small>관리자 센터</small></span>
              </a>
              <a className="mg-admin-button" href="/">Q.E.D.로 이동 <ArrowUpRight size={16} aria-hidden="true" /></a>
            </div>
          </header>
          <main className="mg-admin-content" tabIndex={-1} ref={main}>
            <nav aria-label="관리자 메뉴" className="mg-admin-actions">
              <button type="button" className={`mg-admin-button${showAi ? "" : " primary"}`} aria-pressed={!showAi} onClick={() => { setShowAi(false); showCustomer(null); }}>회원 관리</button>
              <button type="button" className={`mg-admin-button${showAi ? " primary" : ""}`} aria-pressed={showAi} onClick={() => setShowAi(true)}>AI 사용 관리</button>
            </nav>
            {showAi ? <AiAdministration onAuthError={setAuthError} /> : customerId ? (
              <CustomerDetail key={customerId} id={customerId} onBack={() => showCustomer(null)} onAuthError={setAuthError} />
            ) : <CustomerDirectory filters={filters} updateFilters={setFilters} onSelect={showCustomer} onAuthError={setAuthError} />}
          </main>
        </>
      )}
    </div>
  );
}
