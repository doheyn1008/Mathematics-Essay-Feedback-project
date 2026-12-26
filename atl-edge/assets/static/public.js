(() => {
  "use strict";
  const {$, icon, navigate, notice, stamp} = window.atlPortal;
  const section = location.pathname.slice(1), result = $("result");
  const publicPages = {
    "": ["홈", "모의투자 현황", "AI 투자 의회와 독립 퀀트가 같은 시장에서 어떤 성과를 내는지 비교합니다. 실제 자금은 사용하지 않습니다."],
    performance: ["투자 성과", "투자 성과", "거래소별 평가일을 기준으로 각 계좌의 수익과 위험을 비교합니다."],
    organization: ["조직도", "AI 투자회사 조직도", "의사결정과 연구에 참여하는 AI의 배정 역할과 활동 기록입니다."],
    council: ["투자 의회", "AI 투자 의회", "투자 안건이 심의와 표결을 거쳐 어떤 결론에 이르렀는지 살펴보세요."],
    research: ["연구소", "투자전략 연구소", "연구의회에서 제안한 가설과 검증 결과를 살펴보세요."],
    history: ["투자 기록", "모의체결 기록", "청산이 끝난 거래의 이력입니다. 날짜는 거래소 현지 기준입니다."],
    about: ["소개", "AI Trading Lab", "AI의 투자 판단을 독립적인 실험 계좌로 검증하는 모의투자 연구 프로젝트입니다."],
  };
  navigate(publicPages, section, key => "/" + key);
  const modes = {
    price: ["독립 퀀트", "정해진 규칙으로 종목을 고르고 위험 한도를 적용합니다."],
    council: ["AI 투자 의회", "AI가 안건을 심의하고 위험 심사를 통과한 결정만 모의로 집행합니다."],
    shadow: ["그림자 계좌", "같은 안건을 별도 규칙으로 처리해 의회 결정의 영향을 비교합니다."],
    benchmark: ["SPY 모의계좌", "위험 한도를 적용한 시장 비교용 계좌입니다. ETF 자체 가격수익률과 다릅니다."],
  };
  const label = b => b.venue === "XKRX" && b.mode === "benchmark" ? "국내 벤치마크" : modes[b.mode][0];
  const venue = b => b.venue === "XKRX" ? "한국" : "미국";
  const money = b => b.equity == null ? "—" : new Intl.NumberFormat("ko-KR", {
    style:"currency", currency:b.currency, maximumFractionDigits:b.currency === "KRW" ? 0 : 2,
  }).format(b.equity);
  const pct = (v, unit = "%") => v == null ? '<span class="muted">—</span>' :
    '<span class="' + (v > 0 ? "up" : v < 0 ? "down" : "") + '">' + (v > 0 ? "+" : "") + v.toFixed(2) + unit + "</span>";
  const n = x => x == null ? "—" : x.toLocaleString("ko-KR");
  const market = (name, state) => '<span class="market" data-open="' + state + '">' + name +
    (state == null ? " 확인 중" : state ? " 개장" : " 휴장") + "</span>";
  const fact = (img, name, text, link) => '<a href="/' + link + '"><i>' + icon(img) +
    "</i><div>" + name + "<b>" + text + "</b></div>" + icon("arrow") + "</a>";
  function focusBook(b) {
    const metrics = [["누적 수익률", pct(b.return_pct)], ["평가자산", money(b)],
      ["일간 · 1거래일", pct(b.day_pct)], ["주간 · 5거래일", pct(b.week_pct)],
      ["초과수익률", pct(b.excess_pp, "%p")], ["최대낙폭", pct(b.mdd_pct)],
      ["누적 모의체결", n(b.fills) + "건"]];
    $("metrics").innerHTML = '<div class="headline">' + metrics[0][1] + "</div><small>" + metrics[0][0] + "</small>" +
      metrics.slice(1).map(([key, val]) => "<div><span>" + key + "</span><b>" + val + "</b></div>").join("") +
      '<p class="muted">' + modes[b.mode][1] + '</p><small>평가 ' + (b.as_of ? stamp(b.as_of) + " KST" : b.end || "기록 없음") +
      (b.valuation_missing ? " · 갱신 확인 중" : "") + "</small>";
  }
  function books(rows) {
    const headers = ["실험 계좌","시장","평가자산","누적 수익률","일간","주간","초과수익률","최대낙폭","체결 수","평가일"];
    return '<div class="panel comparison"><div class="split"><h2>계좌별 운용 현황</h2><a href="/performance">성과 분석 ' + icon("arrow") +
      '</a></div><table><thead><tr>' + headers.map(h => "<th>" + h + "</th>").join("") + "</tr></thead><tbody>" +
      rows.map(b => {
        const cells = ['<details><summary title="' + modes[b.mode][1] + '"><i class="dot ' + b.mode + '"></i>' + label(b) +
          ' <span>ⓘ</span></summary><p>' + modes[b.mode][1] + "<br>시작 " + (b.start || "미확인") +
          (b.excess_from ? "<br>벤치마크 비교 시작 " + b.excess_from : "") + "</p></details>",
          venue(b),money(b),pct(b.return_pct),pct(b.day_pct),pct(b.week_pct),pct(b.excess_pp,"%p"),pct(b.mdd_pct),
          n(b.fills), (b.end || "—") + (b.valuation_missing ? " *" : "")];
        return "<tr>" + cells.map((v,i) => '<td data-label="' + headers[i] + '">' + v + "</td>").join("") + "</tr>";
      }).join("") + '</tbody></table><p class="muted">각 계좌는 별개의 실험입니다. 초과수익률은 해당 시장의 모의 벤치마크와 공통 평가일부터 비교합니다. — 는 자료 부족, * 는 평가 시각 또는 최신 시세 확인이 필요한 기록입니다.</p></div>';
  }
  function home(data) {
    const rows = data.accounts, c = data.council, r = data.research, o = data.organization;
    const marketState = {open:"심의 중", idle:"대기 중", unavailable:"미개최", unknown:"확인 대기"};
    result.innerHTML = '<div class="panel facts">' +
      fact("book","실험 계좌",n(rows.length) + "개","performance") +
      fact("swaps","누적 모의체결",rows.length ? n(rows.reduce((x,b) => x + b.fills,0)) + "건" : "기록 대기","history") +
      fact("org","최근 15분 활동 AI",o.members.length ? n(o.active) + "명" : "확인 대기","organization") +
      fact("vote","AI 투자 의회",marketState[c.state],"council") +
      fact("flask","실험 진행 중",r.available ? n(r.running) + "건" : "기록 대기","research") + '</div>' +
      (rows.length ? '<div class="primary-grid"><div id="plot"></div><aside class="panel focus"><div class="split"><h2>계좌 요약</h2><select id="focus" aria-label="요약 계좌"></select></div><div id="metrics"></div></aside></div>' + books(rows) :
        '<div class="panel empty">아직 공개할 모의계좌 평가 기록이 없습니다.</div>') +
      '<div class="health">' + Object.entries(data.health).map(([key,item]) =>
        (key === "market" ? "시세 수집" : "퀀트·의회 워커") + " · " +
        ({running:"정상",stale:"갱신 지연",paused:"일시 정지",unknown:"확인 대기"})[item.state] +
        (item.last_seen ? " (" + stamp(item.last_seen) + " KST)" : "")).join("　 /　 ") + "</div>";
    if (!rows.length) return;
    const selector = $("focus");
    for (const b of rows) selector.add(new Option(venue(b) + " · " + label(b), b.id));
    selector.onchange = () => focusBook(rows[selector.selectedIndex]);
    selector.onchange();
    window.renderPerformance($("plot"), data, true);
  }
  function historyPage(data, stale) {
    if (stale) {
      result.innerHTML = '<p class="panel empty">갱신이 지연되어 거래 기록을 잠시 숨겼습니다.</p>';
      return;
    }
    const byId = new Map(data.accounts.map(b => [b.id, b]));
    result.innerHTML = '<section class="panel"><div class="split"><h2>청산 완료 거래</h2><select aria-label="계좌 선택" id="filter"><option value="">전체 계좌</option></select></div>' +
      '<p class="muted">마지막 체결 후 최소 ' + data.delay_hours +
      '시간이 지나고 다른 비교 계좌에도 보유하지 않은 종목만 최근 200건까지 표시합니다. 손익률은 최종 청산일에 거래 비용을 반영해 표시합니다.</p><div id="records"></div></section>';
    for (const b of data.accounts) $("filter").add(new Option(venue(b) + " · " + label(b), b.id));
    ($("filter").onchange = () => {
      const rows = data.history.filter(h => !$("filter").value || $("filter").value === h.account);
      $("records").innerHTML = rows.length ? rows.map(h => {
        const b = byId.get(h.account);
        return '<div class="trade"><time>' + h.day + "</time><span>" + venue(b) + " · " + label(b) +
          "</span><b>" + h.ticker + "</b><strong>" + (h.side === "BUY" ? "매수" : "매도") +
          "</strong><span>실현 " + pct(h.realized_pct) + "</span></div>";
      }).join("") : '<p class="empty">' + (data.history_enabled ? "공개 조건을 충족한 체결이 없습니다." : "체결 기록 공개가 중지되었습니다.") + "</p>";
    })();
  }
  function about() {
    result.innerHTML = '<div class="panel prose"><h2>무엇을 비교하나요?</h2>' +
      Object.values(modes).map(([name, desc]) => "<h3>" + name + "</h3><p>" + desc + "</p>").join("") +
      '<h2>결과를 해석할 때</h2><p>각 실험은 별도의 가상 자본에서 출발합니다. 누적 수익률은 계좌별 초기 자본을 기준으로 계산하고, 서로 다른 통화와 원금은 합산하지 않습니다. 동일 기간을 보려면 성과 화면에서 같은 날부터 수익률을 선택하세요.</p>' +
      '<p>과거 자료에 적용한 백테스트와 이후에 기록한 모의운용 결과를 구분합니다. 실험 결과는 투자 권유나 향후 성과 보장이 아닙니다.</p><a href="/performance">성과 비교 열기 →</a></div>';
  }
  if (section === "about") {
    about();
    result.ariaBusy = "false";
    $("refresh").hidden = true;
    return;
  }

  const pollMs = 180000, lifetimeMs = 600000;
  const clock = new Intl.DateTimeFormat("sv-SE", {
    dateStyle:"short", timeStyle:"medium", timeZone:"Asia/Seoul"
  });
  const delayed = "갱신이 지연되어 마지막 정상 기록을 표시합니다. AI 활동과 연구 현황은 집계 당시 기준입니다.";
  let last, loading = false, expiryTimer, pollTimer, nextPoll = 0;

  function display(snapshot) {
    const {data, synced, stale} = snapshot;
    if (stale) {
      // A tab or browser cache can outlive a successful response.
      data.history = [];
      data.markets = {XNYS:null, XKRX:null};
      data.council.state = "unknown";
      for (const hearing of data.council.recent || []) {
        if (hearing.result === "ongoing") hearing.result = "unknown";
      }
      for (const worker of Object.values(data.health)) {
        worker.state = worker.last_seen ? "stale" : "unknown";
      }
    }
    $("plot")?.perfObserver?.disconnect();
    if (!section) home(data);
    else if (section === "performance") window.renderPerformance(result, data);
    else if (section === "history") historyPage(data, stale);
    else window.renderActivity(result, data, section);
    const times = synced == null ? "<time>갱신 " + stamp(data.generated_at) + " KST</time>" :
      '<span class="timestamps"><time>동기화 ' + clock.format(synced) + " KST</time>" +
      "<time>집계 " + clock.format(snapshot.generated) + " KST</time></span>";
    $("stamp").innerHTML = market("미국",data.markets.XNYS) + market("한국",data.markets.XKRX) + times;
    notice(stale ? delayed : "");
  }

  function checkAge() {
    clearTimeout(expiryTimer);
    if (!last || last.stale) return;
    const remaining = last.expires - Date.now();
    if (remaining > 0) {
      expiryTimer = setTimeout(checkAge, remaining);
    } else {
      last.stale = true;
      display(last);
    }
  }

  async function load(manual = false) {
    if (loading) return;
    loading = true;
    clearTimeout(pollTimer);
    nextPoll = Date.now() + pollMs;
    pollTimer = setTimeout(() => {
      if (!document.hidden) load();
    }, pollMs);
    $("refresh").disabled = true;
    try {
      const response = await fetch("/api/public/snapshot", {
        credentials:"omit", mode:"same-origin", redirect:"error",
        cache:manual ? "no-store" : "default", signal:AbortSignal.timeout(15000)
      });
      if (!response.ok) throw new Error();
      const data = await response.json();
      const generated = Date.parse(data.generated_at), header = response.headers.get("X-ATL-Synced-At");
      const synced = header == null ? null : Date.parse(header);
      if (!Number.isFinite(generated) || !data.health || !data.council || !data.markets ||
          (synced !== null && !Number.isFinite(synced)) ||
          (last && generated < last.generated)) throw new Error();
      const expires = Math.min(generated, Date.now()) + lifetimeMs;
      const stale = response.headers.get("X-ATL-Stale") === "1" || Date.now() >= expires;
      if (last?.generated === generated && last.synced === synced && last.stale === stale && !manual) {
        notice(stale ? delayed : "");
        return;
      }
      const current = {data, generated, synced, expires, stale};
      display(current);
      last = current;
    } catch {
      if (!last) {
        result.replaceChildren();
        notice("아직 기록을 불러올 수 없습니다. 잠시 후 새로고침해 주세요.");
      } else {
        notice(last.stale ? delayed : "갱신에 실패했습니다. 이전에 불러온 기록을 표시합니다.");
      }
    } finally {
      loading = false;
      $("refresh").disabled = false;
      result.ariaBusy = "false";
      checkAge();
    }
  }

  function resume() {
    checkAge();
    if (!document.hidden && Date.now() >= nextPoll) load();
  }
  $("refresh").onclick = () => load(true);
  document.addEventListener("visibilitychange", resume);
  addEventListener("pageshow", resume);
  resume();
})();
