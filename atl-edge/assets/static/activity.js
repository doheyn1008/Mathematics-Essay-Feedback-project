// Public snapshot only. All copy lives here; no private API, links or narrative fields.
(() => {
  "use strict";
  const scope = {
    council: "투자 의회", research: "투자전략 연구", strategy: "전략 운용",
    risk: "위험관리", governance: "운영 관리", audit: "성과 검증·감사", engineering: "기술 개발"
  };
  const role = {
    strategy_researcher: "전략 연구 책임자", quant_researcher: "퀀트 연구 설계자",
    major_motion_reviewer: "주요 안건 검토자", governance_auditor: "조직·위험 감사자",
    independent_analyst: "독립 투자 분석가", argument_reviewer: "반론 검토자",
    statistical_researcher: "통계 연구원", performance_reviewer: "성과 검증자",
    quant_developer: "퀀트 알고리즘 개발자", backtest_reviewer: "코드·백테스트 검토자",
    data_auditor: "데이터·성과 감사관", motion_proposer: "투자 안건 발의자",
    argument_analyst: "찬반 논거 분석가", independent_reviewer: "독립 심의위원",
    structured_extractor: "구조화 자료 분석가", repeated_analyst: "반복 가설 분석가",
    market_analyst: "시장 분석가", evidence_analyst: "근거 검토자", discovery: "안건 발의",
    debate: "토론 및 반론", judgment: "독립 심의", risk: "위험 검토", other: "세부 직무 미확인",
    verified_paper_member: "검증된 모의투자 의회 위원",
    chair: "연구의회 의장", quant: "퀀트 연구원", macro: "거시경제 연구원",
    fundamental: "기업 분석 연구원", behavioral: "행동경제학 연구원",
    statistics: "통계 검증관", dissent: "연구 반론 검토자"
  };
  const states = {
    working: "근무 중", analysis: "분석 중", meeting: "회의 중", waiting: "대기 중",
    closed: "휴장", unavailable: "일시적 참여 불가", planned: "준비 중"
  };
  const decision = {
    approved: "가결", rejected: "부결", held: "투자 보류", unavailable: "AI 참여 불가 · 사유 미확인",
    screening_panel: "독립 발의진 구성 불가", review_panel: "독립 심의진 구성 불가",
    submission_gap: "독립 발의 응답 미완료", ineligible: "조건을 충족한 후보 없음",
    incomplete: "심의 중단", no_motion: "상정 안건 없음", unknown: "결과 미확인",
    limited: "위험 한도 적용", missing: "시세 자료 부족", ongoing: "안건 심의 중"
  };
  const ballot = {yes:"찬성", no:"반대", abstain:"기권", hold:"보류", amend:"수정"};
  const market = {XNYS:"미국", XKRX:"한국"};
  const fields = {trend:"추세 분석", risk:"위험관리", review:"성과 검증", research:"기타 전략 연구"};
  const family = {gpt:"GPT", claude:"Claude", deepseek:"DeepSeek", gemma:"Gemma", gemini:"Gemini",
    grok:"Grok", llama:"Llama", qwen:"Qwen", mistral:"Mistral", ernie:"ERNIE", kimi:"Kimi",
    glm:"GLM", minimax:"MiniMax", recursive:"Recursive", nemotron:"Nemotron", unknown:"계열 미확인"};
  const num = n => Number.isFinite(n) ? n.toLocaleString("ko-KR") : "—";
  const stamp = s => s ? new Date(s).toLocaleString("ko-KR", {
    year:"numeric", month:"2-digit", day:"2-digit", hour:"2-digit", minute:"2-digit",
    hourCycle:"h23", timeZone:"Asia/Seoul"
  }) : "기록 없음";
  const percent = n => n == null ? "—" : `<b class="${n>0?'up':n<0?'down':''}">${n>0?'+':''}${n.toFixed(2)}%</b>`;
  const id = n => String(n).padStart(3, "0");
  const stats = pairs => `<dl class="act-kpi">${pairs.map(([label,value]) =>
    `<div><dt>${label}</dt><dd>${value}</dd></div>`).join("")}</dl>`;
  const panel = (heading, content) => `<section class="panel act-box"><h2>${heading}</h2>${content}</section>`;
  const note = s => `<p class="act-note">${s}</p>`;
  const tag = (label, active=false) => `<span class="act-tag${active?" act-live":""}">${label}</span>`;
  const busy = row => ["working","analysis","meeting"].includes(row.state);
  const name = row => `AI ${id(row.number)}`;

  function organization(container, data) {
    const {active, members} = data;
    const ranked = members.filter(x => x.score != null).sort((a,b) => b.score - a.score);
    const groups = Object.keys(scope).filter(k => members.some(m => m.scope === k));
    const planned = members.filter(m => m.state === "planned").length;
    const hierarchy = `<div class="act-tree">
      <button type="button" aria-pressed="true" data-group="all">ATL · 전체 역할 ${members.length}</button>
      <div>${groups.map(k => {
        const group = members.filter(m => m.scope === k);
        const count = group.filter(m => m.state !== "planned").length;
        return `<button type="button" aria-pressed="false" data-group="${k}">${scope[k]}
          <small>${count ? '등록 ' + count : '준비 중'} · ${group.length}개 역할</small></button>`;
      }).join("")}</div></div>`;
    const board = ranked.length ? ranked.map((row, i) =>
      `<div class="act-row"><b>${i+1}위　${name(row)}</b><span>${role[row.role]}</span>
        <span>${row.samples}건</span><strong>${row.score.toFixed(1)}점</strong></div>`).join("")
      : note("평가 기준을 충족한 AI가 아직 없습니다.");
    container.innerHTML = `<div class="act">
      ${panel("부서별 역할", hierarchy+note(`활동 중 ${active} · 준비 중 ${planned} · 부서를 선택하면 소속 AI를 볼 수 있습니다. 같은 모델이 여러 역할을 맡을 수 있습니다.`))}
      ${panel("모의투자 판단 순위",board+note("같은 시장과 업무에서 겹치지 않는 정산 표본 20건 이상, 관측 기간 60일 이상, 시장 국면 2개 이상을 충족해야 합니다. 표본이 가장 많은 업무를 기준으로 초과수익 30%, 위험조정 성과 25%, 판단 정확도와 확신도 20%, 낙폭 15%, 비용 효율 10%를 반영합니다."))}
      <section><h2 class="act-subtitle" aria-live="polite"></h2>
      ${note("최근 15분의 공개 가능한 활동과 진행 중인 발의를 기준으로 표시합니다. 무기명 표결은 개인별 활동에서 제외합니다. 시각은 한국 기준입니다.")}
      <div class="act-members"></div></section>
    </div>`;
    function show(key) {
      const rows = members.filter(r => key === "all" || key === r.scope)
        .sort((a,b) => Number(a.state === "planned") - Number(b.state === "planned") || Number(busy(b)) - Number(busy(a)));
      container.querySelector(".act-subtitle").textContent = `${scope[key] || "전체 AI"} · ${rows.length}`;
      container.querySelector(".act-members").innerHTML = rows.map(row =>
        `<article class="panel act-person">
          <div class="act-line"><strong>${name(row)} · ${family[row.family]}</strong>${tag(states[row.state],busy(row))}</div>
          <div class="act-line"><b>${role[row.role]}</b><small>${scope[row.scope]}</small></div>
          ${row.duties?.length ? note("담당 가능 업무　" + row.duties.map(d => role[d]).join(" · ")) : ""}
          ${row.state === "planned" ? "" : stats([["투자 발의",num(row.proposals)],["회의 참여",num(row.meetings)],["연구 기여",num(row.ideas)]])
            +note(`정산 ${row.samples}건 · ${row.score == null ? "평가 표본 부족" : row.score.toFixed(1)+"점"}<br>최근 활동　${stamp(row.last_at)}`)}
        </article>`).join("") || note("공개 가능한 명단이 없습니다.");
    }
    container.querySelectorAll("[data-group]").forEach(button => button.addEventListener("click", () => {
      container.querySelectorAll("[data-group]").forEach(b => b.setAttribute("aria-pressed", String(b === button)));
      show(button.dataset.group);
    }));
    show("all");
  }

  function tally(counts) {
    const total = Object.values(counts).reduce((a,b) => a+b, 0);
    if (!total) return note("기록된 최종 표가 없습니다.");
    let start = 0;
    const keys = Object.keys(ballot);
    const bars = keys.map(k => {
      const width = counts[k] / total * 100;
      const rect = `<rect class="act-${k}" x="${start}" width="${width}" height="1"/>`;
      start += width;
      return rect;
    }).join("");
    return `<svg class="act-votes" viewBox="0 0 100 1" preserveAspectRatio="none" aria-hidden="true">${bars}</svg>
      <div class="act-legend">${keys.map(k => `<span class="act-${k}">${ballot[k]} <b>${num(counts[k])}</b></span>`).join("")}</div>`;
  }

  function council(d) {
    if (d.state === "unknown") {
      d = {...d, recent:d.recent.map(item =>
        item.result === "ongoing" ? {...item, result:"unknown"} : item)};
    }
    const last = d.recent[0];
    const n = value => d.state === "unknown" ? "—" : num(value);
    const stage = {idle:"현재 미개최", open:"안건 심의 중", unavailable:"최근 회의 미개최", unknown:"개최 정보 없음"};
    const missed = new Map();
    for (const item of d.recent) {
      if (item.hearing || ["ongoing","held","unknown"].includes(item.result)) continue;
      const reason = ["screening_panel","review_panel"].includes(item.result)
        ? "독립 AI 구성 불가" : decision[item.result];
      missed.set(reason, (missed.get(reason) || 0) + 1);
    }
    const summary = item => {
      const count = Object.values(item.tally).reduce((a,b) => a+b, 0);
      const phases = [
        ["상정",item.proposals>0],["토론",item.debates>0],["표결",count>0],
        ["결론",["approved","rejected","held"].includes(item.result)]
      ];
      return `<div class="act-line"><strong>${market[item.venue]} · ${item.kind === 'screening' ? '안건 검토' : '투자 심의'}</strong>
        ${tag(decision[item.result],item.result==="ongoing")}</div>
        ${note(stamp(item.at)+" KST")}
        <ol class="act-phases" aria-label="진행 기록">${phases.map(([label,recorded]) =>
          `<li class="${recorded?'act-done':''}">${recorded?'✓':'–'} ${label}</li>`).join("")}</ol>
        ${stats([["참여 AI",num(item.participants)],["제출 안건",num(item.proposals)],["토론 발언",num(item.debates)],["최종 표",num(count)]])}
        ${item.result === "ongoing" ? note("투자 대상을 비공개로 심의하고 있습니다.") :
          item.result === "unknown" && !item.hearing ? note("마지막 기록 이후 진행 여부를 확인할 수 없습니다.") :
          item.hearing ? tally(item.tally) : note("실제 토론·표결 기록이 없어 개최 수에서 제외했습니다.")}`;
    };
    return `<div class="act"><div class="act-split">
      ${panel(stage[d.state],last ? summary(last) : note("공개할 심의 기록이 없습니다."))}
      ${panel("누적 심의 현황",stats([["개최",n(d.meetings)],["제출 안건",n(d.proposals)],["최종 표",n(d.votes)]])
        +tally(d.tally)+stats([["가결",n(d.approved)],["부결",n(d.rejected)],["보류",n(d.held)]])
        +note("보류에는 발의 단계의 투자 보류도 포함합니다. 참여 불가나 시세 부족으로 열리지 않은 회의는 보류에서 제외합니다."))}
      </div>
      ${panel("최근 의회 기록",(missed.size ? note("최근 기록의 미개최 사유　" +
        [...missed].map(([reason,count]) => reason + " " + num(count) + "건").join("　·　")) : "") +
        (d.recent.length ? d.recent.map(item =>
        `<details class="act-record"><summary><span>${stamp(item.at)} KST</span><b>${market[item.venue]}</b>
          <span>${item.hearing?"개최":item.result==="ongoing"?"진행":item.result==="unknown"?"미확인":"미개최"}</span>${tag(decision[item.result])}</summary>
          <div>${summary(item)}</div></details>`).join("") : note("저장된 회의가 없습니다.")))}
      ${note("✓는 해당 단계에 기록이 있다는 뜻입니다. 제출 안건은 심의 목록에 오른 후보 수입니다. 최종 표결만 집계하며, 개별 의견과 거래 대상은 비공개입니다.")}
    </div>`;
  }

  function research(d) {
    const week = d.week, report = week.report;
    const n = x => d.available ? num(x) : "—";
    const alpha = d.strategies.filter(s => s.kind === "alpha");
    const results = d.strategies.filter(s => s.kind === "backtest");
    const table = (items, title, historical) => !items.length ? "" : panel(title,items.map(item =>
      `<div class="act-result"><strong>${market[item.venue]} · ${historical?"Alpha":"Strategy"} #${id(item.number)}</strong>
      <span>${num(item.samples)}${historical?"개 구간":"거래일"}</span>
      <span>${historical?"구간 평균":"백테스트"} ${percent(item.net_pct)}</span>
      ${historical?"":`<span>전향 모의 ${percent(item.forward_pct)}</span>`}</div>`).join("")+
      note(historical ? "과거 검증 구간별 평균 수익률입니다. 30개 구간 미만은 표본 부족으로 표시하지 않습니다." :
        "과거 자료로 검증한 결과와 이후 모의운용 결과를 구분합니다. 기간이 서로 달라 수익률 순위는 매기지 않습니다."));
    const bars = d.fields.map(item => `<div class="act-field"><span>${fields[item.field]}</span>
      <progress aria-label="${fields[item.field]}" value="${item.count}" max="${d.hypotheses}"></progress>
      <b>${item.count}건</b></div>`).join("");
    return `<div class="act">
      ${panel("전략 연구 현황",stats([["등록 가설",n(d.hypotheses)],["실험 중",n(d.running)],
          ["백테스트 완료",n(d.completed)],["모의 채택",n(d.adopted)],["기각·폐기",n(d.rejected)]])+
        (d.available ? note("중복 가설을 제외합니다. 모의 채택은 전향 모의운용 또는 검증 단계에 진입한 연구입니다.") :
          note("전략 연구 원장이 아직 연결되지 않았습니다. 아래에는 확인된 연구 기록만 표시합니다.")))}
      <div class="act-split">
        ${panel("연구 분야",bars || note("집계된 연구 분야가 없습니다."))}
        ${panel("검증 진행률", d.progress == null ? note("진행률을 계산할 실험이 없습니다.") :
          `<strong class="act-large">${d.progress}%</strong><progress aria-label="검증 진행률" max="100" value="${d.progress}"></progress>`
          +note("대기·진행·일시 중지·완료된 실험에서 검증을 마친 조합의 비율입니다."))}
      </div>
      <div class="act-split">
        ${panel("연구의회",`<div class="act-row">최근 참여 기록<b>${stamp(d.last_at)}</b></div>
          <div class="act-row">다음 예정<b>${d.next_at ? stamp(d.next_at) : "일정 미정"}</b></div>
          <div class="act-row">장외 연구 아이디어<b>${num(d.ideas)}건</b></div>`+note("한국 시각 기준 · 등록 가설과 장외 아이디어는 별도로 집계합니다."))}
        ${panel("주간 연구 요약",(report ? `<b>${market[report.venue]} · ${stamp(report.at)} 발행</b>`
          +stats([["신규 가설",report.proposed],["검증 완료",report.completed],["기각",report.rejected]]) :
          note("발행된 보고서가 없습니다."))+note(`최근 7일간 연구 참여 기록 ${num(week.meetings)}건 · 장외 아이디어 ${num(week.ideas)}건`
            +(d.available ? ` · 신규 가설 ${num(week.hypotheses)}건 · 최종 검증 ${num(week.completed)}건` : "")))}
      </div>
      ${table(results,"익명 전략별 성과", false)}
      ${table(alpha,"기존 가설의 과거 검증 결과", true)}
      ${d.strategies.length ? "" : panel("익명 전략별 성과",note("공개 가능한 검증 결과가 아직 없습니다."))}
    </div>`;
  }
  window.renderActivity = (container, data, section) => {
    if (section === "organization") organization(container, data.organization);
    if (section === "council") container.innerHTML = council(data.council);
    if (section === "research") container.innerHTML = research(data.research);
  };
})();
