"use client";

import { useEffect, useRef, useState } from "react";
import type { ProductAction } from "./product-forms";

const labels = { training: "AI 채점 성능 개선용 학습", evaluation: "AI 채점 품질 평가" } as const;
type Purpose = keyof typeof labels;
type ChoiceState = { policyVersion: string; accepting: boolean; choices: Record<Purpose, boolean>; canWithdraw: Record<Purpose, boolean>;
  history: { purpose: Purpose; sequence: number; allowed: boolean; policyVersion: string; at: string }[] };
const date = new Intl.DateTimeFormat("ko-KR", { timeZone: "Asia/Seoul", dateStyle: "medium", timeStyle: "short" });

export function LearningChoices({ submissionId, action }: { submissionId: string; action: ProductAction }) {
  const path = `submissions/${encodeURIComponent(submissionId)}/learning-consent`;
  const [show, setShow] = useState(false);
  const [state, setState] = useState<ChoiceState | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const loading = useRef<AbortController | null>(null);
  const saving = useRef(false);
  useEffect(() => {
    if (!show || saving.current) return;
    const controller = new AbortController();
    loading.current = controller;
    void fetch(`/api/product/${path}`, { signal: controller.signal, cache: "no-store" }).then(async response => {
      const body = await response.json() as ChoiceState & { error?: string };
      if (!response.ok) throw new Error(body.error ?? "동의 설정을 불러오지 못했습니다.");
      if (!controller.signal.aborted) setState(body);
    }).catch(failure => {
      if (!controller.signal.aborted) setError(failure instanceof Error ? failure.message : "동의 설정을 불러오지 못했습니다.");
    });
    return () => {
      controller.abort();
      if (loading.current === controller) loading.current = null;
    };
  }, [path, show]);

  async function save(purpose: Purpose, allowed: boolean) {
    if (!state || saving.current) return;
    saving.current = true;
    loading.current?.abort();
    setBusy(true);
    setError("");
    try { setState(await action(path, { purpose, allowed, policyVersion: state.policyVersion }) as ChoiceState); }
    catch (failure) { setError(failure instanceof Error ? failure.message : "선택을 저장하지 못했습니다."); }
    finally { saving.current = false; setBusy(false); }
  }

  return <details className="p-card p-learning-choices" onToggle={event => setShow(event.currentTarget.open)}>
    <summary>AI 성능 개선 동의 설정 (선택)</summary>
    <p>일반 채점은 동의 여부와 관계없이 이용할 수 있습니다. 목적별로 동의하면 이 제출의 문제·답안과 선생님 수정 내용을 권한 확인 및 개인 식별정보 검토를 거쳐 해당 목적의 후보로 사용할 수 있습니다. 여기서 철회하면 이후 내보내기에서 제외됩니다.</p>
    {error && <p className="p-error" role="alert">{error}</p>}
    {!state && !error && show && <p role="status">동의 설정을 불러오는 중입니다.</p>}
    {state && <>
      <p className="p-help">안내 버전 · {state.policyVersion}</p>
      {(Object.keys(labels) as Purpose[]).map(purpose => <div key={purpose} className="p-section-line">
        <strong>{labels[purpose]}</strong><span>{state.choices[purpose] ? "동의함" : state.canWithdraw[purpose] ? "이전 안내에 동의함" : "미동의"}</span>
        {state.canWithdraw[purpose] && <button type="button" className="button secondary small" disabled={busy} onClick={() => void save(purpose, false)}>
          {labels[purpose]} 동의 철회
        </button>}
        {state.accepting && !state.choices[purpose] && <button type="button" className="button secondary small" disabled={busy} onClick={() => void save(purpose, true)}>
          {labels[purpose]} {state.canWithdraw[purpose] ? "현재 안내에 동의" : "동의"}
        </button>}
      </div>)}
      {!!state.history.length && <details><summary>동의 변경 이력</summary><ul>{state.history.map(entry =>
        <li key={`${entry.purpose}:${entry.sequence}`}>{date.format(new Date(entry.at))} · {labels[entry.purpose]} · {entry.allowed ? "동의" : "철회"} · {entry.policyVersion}</li>)}</ul></details>}
    </>}
  </details>;
}
