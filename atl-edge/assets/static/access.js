(() => {
  "use strict";
  const {$, icon, navigate, notice, stamp} = window.atlPortal;
  const path = location.pathname, ownerOnly = document.body.dataset.ownerOnly === "true";
  if (document.body.dataset.view === "login") {
    $("public-link").hidden = ownerOnly;
    document.querySelector(".entry-icon").innerHTML = icon("lock");
    $("access-form").onsubmit = async e => {
      e.preventDefault();
      const submit = e.currentTarget.querySelector("button"), input = $("code");
      submit.disabled = true;
      try {
        const res = await fetch("/api/session", {method:"POST", headers:{"Content-Type":"application/json"},
          body:JSON.stringify({code:input.value})});
        if (res.ok) return location.replace(path);
        notice(res.status === 429 ? (Number(res.headers.get("Retry-After")) || 60) + "초 후 다시 시도하세요." :
          res.status === 401 ? "접근 코드가 일치하지 않습니다." : "접근을 확인할 수 없습니다.");
      } catch { notice("연결을 확인한 후 다시 시도하세요."); }
      finally {input.value = ""; submit.disabled = false; input.focus();}
    };
    return;
  }
  const section = path.split("/").pop() === "admin" ? "overview" : path.split("/").pop();
  const adminPages = {
    overview: ["종합", "관리자 대시보드"], portfolio: ["포트폴리오", "전체 포트폴리오"],
    council: ["투자 의회", "투자 의회 상세"], research: ["연구의회", "투자전략 연구의회"],
    strategies: ["퀀트 전략", "퀀트 전략 관리"], models: ["AI 인사", "AI 모델과 인사관리"],
    resources: ["자원", "서버와 API 자원"], workers: ["연구 워커", "연구 워커", "수집 시점의 기록입니다. 연구 설정과 중지는 각 컴퓨터에서 관리합니다."],
    logs: ["운영 기록", "운영 기록과 장애 분석"],
  };
  navigate(adminPages, section, key => "/admin" + (key === "overview" ? "" : "/" + key),
    "소유자 전용 · 조회 전용");
  const result = $("result"), actions = $("actions");
  if (!ownerOnly) actions.insertAdjacentHTML("beforeend", '<a href="/">공개 홈</a>');
  actions.insertAdjacentHTML("beforeend", '<button id="logout">로그아웃</button><button id="revoke">전체 로그아웃</button>');
  async function logout(all) {
    if (all && !confirm("모든 기기의 관리자 세션을 종료할까요?")) return;
    try {
      const response = await fetch("/api/session" + (all ? "/all" : ""), {method:"DELETE"});
      if (response.ok || response.status === 401) return location.replace(ownerOnly ? "/admin" : "/");
    } catch {}
    notice("로그아웃이 확인되지 않았습니다. 연결을 확인하고 다시 시도하세요.");
  }
  $("logout").onclick = () => logout(false);
  $("revoke").onclick = () => logout(true);
  addEventListener("pagehide", () => result.replaceChildren());
  addEventListener("pageshow", event => {if (event.persisted) location.reload();});
  let displayed = false, loading = false, changed;
  window.atlOwnerStamp = (response, data) => {
    clearTimeout(changed);
    const value = data.as_of;
    const warn = () => notice("갱신이 지연되어 마지막으로 받은 기록을 표시합니다.");
    const remaining = Date.parse(value) + 600000 - Date.now();
    if (response.headers.get("X-ATL-Stale") === "1" || !(remaining > 0)) warn();
    else { notice(""); changed = setTimeout(warn, remaining); }
    $("stamp").textContent = "기록 " + stamp(value) + " KST · 동기화 " +
      stamp(response.headers.get("X-ATL-Synced-At")) + " KST";
  };
  async function load() {
    if (loading) return;
    loading = true;
    $("refresh").disabled = true;
    try {
      const response = await fetch("/api/admin/" + section, {cache:"no-store", credentials:"same-origin"});
      if (response.status === 401) {result.replaceChildren(); return location.replace(path);}
      if (!response.ok) throw new Error();
      const data = await response.json();
      window.atlOwnerStamp(response, data);
      window.renderOwner(result, data, section);
      displayed = true;
    } catch {
      if (!displayed) result.replaceChildren();
      notice(displayed ? "갱신에 실패했습니다. 이전에 불러온 기록을 표시합니다." :
        "아직 기록을 불러올 수 없습니다. 잠시 후 새로고침해 주세요.");
    } finally {
      loading = false;
      $("refresh").disabled = false;
      result.ariaBusy = "false";
    }
  }
  $("refresh").onclick = load;
  if (section === "workers") setInterval(() => { if (!document.hidden) load(); }, 15000);
  load();
})();
