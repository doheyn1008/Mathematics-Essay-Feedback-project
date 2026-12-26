/* Charts read only the projection. No time series is fetched on interaction. */
(() => {
  "use strict";
  const labels = {price: "독립 퀀트", council: "AI 투자 의회", shadow: "그림자 계좌",
    benchmark: "SPY 모의계좌"};
  const name = b => b.mode === "benchmark" && b.venue === "XKRX" ? "국내 벤치마크" : labels[b.mode];
  const metrics = {total: "누적 수익률", relative: "같은 날부터 수익률", equity: "평가자산",
    excess: "벤치마크 대비 초과수익률", drawdown: "고점 대비 낙폭"};
  const periods = {"1d": "1일", "1w": "1주", "1m": "1개월", "3m": "3개월",
    "6m": "6개월", "12m": "1년", all: "전체"};
  const number = value => value.toLocaleString("ko-KR", {maximumFractionDigits: 2});
  const pct = value => value == null ? "—" : (value > 0 ? "+" : "") + value.toFixed(2) + "%";
  const daily = day => Date.parse(day + "T00:00:00Z");
  const element = (tag, cls, text) => {
    const el = document.createElement(tag);
    if (cls) el.className = cls;
    if (text != null) el.textContent = text;
    return el;
  };
  function button(text, active, action) {
    const b = element("button", "", text);
    b.type = "button";
    b.setAttribute("aria-pressed", String(active));
    b.addEventListener("click", action);
    return b;
  }
  function select(caption, options, value, action) {
    const menu = element("select");
    menu.setAttribute("aria-label", caption);
    for (const [key, label] of Object.entries(options)) menu.add(new Option(label, key));
    menu.value = value;
    menu.addEventListener("change", () => action(menu.value));
    return menu;
  }
  function svg(parent, tag, attrs, text) {
    const node = document.createElementNS("http://www.w3.org/2000/svg", tag);
    for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, value);
    if (text != null) node.textContent = text;
    parent.append(node);
    return node;
  }
  function rangeStart(days, period) {
    if (period === "all") return days[0];
    if (period === "1d") return days.at(-2) || days.at(-1);
    const d = new Date(daily(days.at(-1)));
    if (period === "1w") d.setUTCDate(d.getUTCDate() - 7);
    else {
      const day = d.getUTCDate();
      d.setUTCMonth(d.getUTCMonth() - parseInt(period), 1);
      d.setUTCDate(Math.min(day, new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate()));
    }
    return d.toISOString().slice(0, 10);
  }

  // Relative / excess series require a common base AND end. No carried prices.
  function series(books, hidden, metric, period) {
    const chosen = books.filter(b => !hidden.has(b.id) && (metric !== "excess" || b.mode !== "benchmark"));
    const benchmark = books.find(b => b.mode === "benchmark");
    const relative = metric === "relative" || metric === "excess";
    const required = metric === "excess" ? [...chosen, benchmark] : chosen;
    if (!chosen.length || required.includes(undefined)) return {};
    const records = new Map(required.map(b => [b.id, new Map(b.points.map(p => [p[0], p]))]));
    let days = [...new Set(required.flatMap(b => b.points.map(p => p[0])))].sort();
    if (days.length === 0) return {};
    const begin = rangeStart(days, period);
    days = days.filter(d => d >= begin && (!relative || required.every(b => records.get(b.id).has(d))));
    if (period === "1d" && required.every(b => b.end !== days.at(-1) || b.day_pct == null))
      days = days.slice(-1);
    if (relative && days.length < 2) return {};
    const change = (b, day) => {
      const rows = records.get(b.id);
      return rows.get(day)[1] / rows.get(days[0])[1] - 1;
    };
    const lines = chosen.map(book => ({book, values: days.map(day => {
      const at = records.get(book.id).get(day);
      if (!at) return null;
      if (metric === "relative") return change(book, day) * 100;
      if (metric === "excess") return (change(book, day) - change(benchmark, day)) * 100;
      return at[{equity: 1, total: 2, drawdown: 3}[metric]];
    })}));
    return {days, lines};
  }

  function plot(host, result, metric, compact) {
    host.replaceChildren();
    const {days, lines} = result;
    if (!days?.length) {
      host.append(element("p", "perf-empty", ["relative", "excess"].includes(metric)
        ? "선택한 계좌의 공통 평가일이 두 번 이상 필요합니다." : "아직 공개된 평가 기록이 없습니다."));
      return;
    }
    const width = host.clientWidth;
    if (width < 100) return;
    const height = width < 520 ? 230 : compact ? 242 : 314;
    const money = metric === "equity", suffix = metric === "excess" ? "%p" : "%";
    const currency = lines[0].book.currency === "USD" ? "$" : "₩";
    const display = v => v == null ? "—" : money ? currency + number(v) : pct(v) + (metric === "excess" ? "p" : "");
    const all = lines.flatMap(l => l.values).filter(v => v != null);
    const low = Math.min(...all), high = Math.max(...all);
    const spread = high - low || Math.max(Math.abs(low) * 0.01, money ? 1 : 0.1);
    const min = low - spread * 0.12, max = high + spread * 0.12;
    const left = money ? 84 : 66, right = width - 9, top = 14, bottom = height - 28;
    const time = days.map(daily);
    const x = i => days.length === 1 ? (left + right) / 2
      : left + (right - left) * (time[i] - time[0]) / (time.at(-1) - time[0]);
    const y = v => bottom - (v - min) / (max - min) * (bottom - top);
    const chart = svg(host, "svg", {width: "100%", height, viewBox: [0, 0, width, height].join(" "),
      role: "img", "aria-label": metrics[metric] + " · 좌우 방향키로 평가일 이동", tabindex: 0});
    const rowCount = 4;
    for (let i = 0; i <= rowCount; i++) {
      const value = min + i * (max - min) / rowCount, at = y(value);
      svg(chart, "line", {x1: left, x2: right, y1: at, y2: at, class: "perf-grid"});
      const mark = money ? currency + value.toLocaleString("ko-KR", {maximumFractionDigits: spread < 5 ? 2 : 0})
        : value.toFixed(spread < 0.005 ? 4 : spread < 0.05 ? 3 : spread < 3 ? 2 : 1) + suffix;
      svg(chart, "text", {x: left - 9, y: at + 4, "text-anchor": "end"}, mark);
    }
    if (!money && min < 0 && max > 0)
      svg(chart, "line", {x1: left, x2: right, y1: y(0), y2: y(0), class: "perf-zero"});
    let lastX = -Infinity;
    days.forEach((day, i) => {
      const last = i === days.length - 1;
      if (!last && (x(i) - lastX < 80 || x(i) > right - 76)) return;
      const short = time.at(-1) - time[0] >= 31536000000 ? day.slice(2, 7) : day.slice(5);
      svg(chart, "text", {x: x(i), y: height - 4, "text-anchor": days.length === 1 ? "middle" :
        last ? "end" : i === 0 ? "start" : "middle"}, short.replace("-", "."));
      lastX = x(i);
    });
    for (const {book, values} of lines) {
      let path = "", active = false;
      const cls = "perf-" + book.mode;
      values.forEach((v, i) => {
        if (v == null) { active = false; return; }
        path += (active ? "L" : "M") + x(i).toFixed(2) + "," + y(v).toFixed(2);
        if (values[i + 1] == null) svg(chart, "circle", {class: cls, cx: x(i), cy: y(v), r: 3.2, fill: "currentColor"});
        active = true;
      });
      svg(chart, "path", {d: path, class: "perf-path " + cls, fill: "none", stroke: "currentColor"});
    }
    const guide = svg(chart, "g", {visibility: "hidden"});
    const tip = element("div", "perf-tip");
    tip.setAttribute("aria-live", "polite");
    tip.hidden = true;
    host.append(tip);
    let index = days.length - 1;
    const inspect = i => {
      index = i;
      guide.replaceChildren();
      guide.setAttribute("visibility", "visible");
      svg(guide, "line", {x1: x(i), x2: x(i), y1: top, y2: bottom, class: "perf-guide"});
      tip.replaceChildren(element("strong", "", days[i]));
      for (const {book, values} of lines) {
        const value = values[i], row = element("div");
        row.append(element("span", "perf-dot perf-" + book.mode), element("span", "", name(book)),
          element("b", "", display(value)));
        tip.append(row);
        if (value != null) svg(guide, "circle", {class: "perf-" + book.mode, cx: x(i), cy: y(value),
          r: 4, stroke: "var(--panel)", "stroke-width": 1.5, fill: "currentColor"});
      }
      tip.hidden = false;
      const pos = x(i) + 14 + tip.offsetWidth < width ? x(i) + 14 : x(i) - 14 - tip.offsetWidth;
      tip.style.left = Math.max(0, Math.min(width - tip.offsetWidth, pos)) + "px";
    };
    const point = e => {
      const at = e.clientX - chart.getBoundingClientRect().left;
      let i = 0;
      while (i < days.length - 1 && at > (x(i) + x(i + 1)) / 2) i++;
      if (i !== index || tip.hidden) inspect(i);
    };
    const reset = () => {tip.hidden = true; guide.setAttribute("visibility", "hidden");};
    chart.addEventListener("pointermove", point);
    chart.addEventListener("pointerdown", point);
    chart.addEventListener("pointerleave", e => {if (e.pointerType === "mouse") reset();});
    chart.addEventListener("blur", reset);
    chart.addEventListener("keydown", e => {
      const i = {ArrowLeft: index - 1, ArrowRight: index + 1, Home: 0, End: days.length - 1}[e.key];
      if (e.key === "Escape") reset();
      if (typeof i !== "number") return;
      e.preventDefault();
      inspect(Math.max(0, Math.min(days.length - 1, i)));
    });
  }

  function analysis(books, host) {
    host.replaceChildren();
    if (!books.length) return;
    const stats = element("section", "panel");
    stats.append(element("h2", "", "계좌별 거래와 위험 지표 · 전체 기간"));
    const items = element("div", "perf-stats");
    for (const book of books) {
      const card = element("article");
      const title = element("h3");
      title.append(element("span", "perf-dot perf-" + book.mode), document.createTextNode(name(book)));
      const dates = element("p", "perf-note", book.start ? book.start + " ~ " + book.end : "평가 시작 전");
      const observed = element("p", "perf-note", book.as_of
        ? new Date(book.as_of).toLocaleString("ko-KR", {timeZone: "Asia/Seoul", hour12: false}) + " KST"
        : "평가 시각 미확인");
      const list = element("dl");
      for (const [description, value] of [
        ["누적 수익률", pct(book.return_pct)], ["최대 낙폭", pct(book.mdd_pct)],
        ["모의체결 / 완전 청산", number(book.fills) + " / " + number(book.closed)],
        ["승률", pct(book.win_pct)], ["최장 연속 수익 / 손실", book.win_streak == null
          ? "—" : book.win_streak + " / " + book.loss_streak],
        ["연환산 변동성", pct(book.volatility_pct)], ["샤프 비율", book.sharpe == null ? "—" : number(book.sharpe)],
        ["연속 일간 표본", number(book.samples) + "개"],
      ]) list.append(element("dt", "", description), element("dd", "", value));
      card.append(title, dates, observed, list);
      if (book.valuation_missing) card.append(element("p", "perf-note", "최근 평가 시각·시세 확인 필요"));
      items.append(card);
    }
    stats.append(items, element("p", "perf-note",
      "승률과 연속 기록은 지연 기간이 지난 전량 청산 5건부터 수수료·세금 차감 후 산출합니다. 연환산 변동성과 샤프 비율은 연 252거래일과 무위험 수익률 0%를 가정합니다. 연속 일간 수익률 60개 미만, 표본 부족 또는 산출 불가는 —로 표시합니다."));
    const heat = element("section", "panel"), header = element("div", "perf-row"), grid = element("div", "perf-months");
    const show = id => {
      grid.replaceChildren();
      const entries = books.find(b => b.id === id).months;
      if (!entries.length) {
        grid.append(element("p", "perf-note", "연속된 두 달의 월말 평가액이 있어야 월간 수익률이 표시됩니다."));
        return;
      }
      const values = new Map(entries);
      for (const year of [...new Set(entries.map(([date]) => date.slice(0, 4)))].reverse()) {
        grid.append(element("h3", "", year + "년"));
        const row = element("div", "perf-month-row");
        for (let m = 1; m <= 12; m++) {
          const v = values.get(year + "-" + String(m).padStart(2, "0"));
          const cell = element("div", "perf-month" + (v == null || v === 0 ? "" : v > 0 ? " up" : " down"));
          cell.append(element("span", "", m + "월"), element("strong", "", pct(v)));
          if (v) cell.style.setProperty("--heat", Math.min(28, Math.round(6 + Math.abs(v) * 3)) + "%");
          row.append(cell);
        }
        grid.append(row);
      }
    };
    header.append(element("h2", "", "월별 수익률"), select("월별 수익률 계좌",
      Object.fromEntries(books.map(b => [b.id, name(b)])), books[0].id, show));
    heat.append(header, grid);
    show(books[0].id);
    host.append(stats, heat);
  }

  window.renderPerformance = (container, data, compact = false) => {
    container.perfObserver?.disconnect();
    container.replaceChildren();
    const books = data.accounts;
    const marketNames = {XNYS: "미국", XKRX: "한국"};
    const saved = container.perfSelection || {};
    let venue = saved.venue || books[0]?.venue || "XNYS";
    let metric = saved.metric || "total", period = saved.period || "all";
    const hidden = saved.hidden || new Set(), shell = element("div", "perf-layout");
    const panel = element("section", "panel perf-panel"), header = element("div", "perf-row"),
      menu = element("div", "perf-menu"), periodsBar = element("div", "perf-periods"),
      bars = element("div", "perf-row perf-bars"), legend = element("div", "perf-legend"),
      chart = element("div", "perf-chart"), note = element("p", "perf-note"),
      details = element("div", "perf-layout");
    const current = () => books.filter(b => b.venue === venue);
    let plotData;
    function draw() {plot(chart, plotData, metric, compact);}
    function update() {
      const market = current();
      const eligible = market.filter(b => metric !== "excess" || b.mode !== "benchmark");
      if (eligible.length && eligible.every(b => hidden.has(b.id))) hidden.delete(eligible[0].id);
      container.perfSelection = {venue, metric, period, hidden};
      plotData = series(market, hidden, metric, period);
      legend.replaceChildren();
      const visible = eligible.filter(b => !hidden.has(b.id));
      for (const book of eligible) {
        const toggle = button("", !hidden.has(book.id), () => {
          if (hidden.has(book.id)) hidden.delete(book.id); else hidden.add(book.id);
          update();
          legend.children[eligible.indexOf(book)]?.focus({preventScroll: true});
        });
        toggle.disabled = visible.length === 1 && visible[0] === book;
        toggle.append(element("span", "perf-dot perf-" + book.mode), document.createTextNode(name(book)));
        legend.append(toggle);
      }
      const days = plotData.days;
      const span = days?.length ? days[0] + " ~ " + days.at(-1) + " · " : "";
      const descriptions = {
        total: "각 계좌의 최초 원금 기준입니다. 시작일이 다르면 같은 날부터 수익률을 선택하세요.",
        relative: "모든 선택 계좌에 평가액이 있는 첫날을 0%로 맞춰 공통 평가일만 비교합니다.",
        equity: "독립 계좌별 평가액입니다. 합산하지 않습니다.",
        excess: "공통 첫 평가일부터 각 계좌 수익률에서 위험 한도가 적용된 모의 벤치마크 수익률을 뺀 값입니다.",
        drawdown: "계좌 시작 이후 직전 최고 평가액 대비 하락률입니다.",
      };
      note.textContent = span + (days?.length === 1 ? "평가일 1개 · " : "") + "원장에 기록된 일별 평가액 기준입니다. " + descriptions[metric];
      draw();
    }
    const marketSelect = select("시장", marketNames, venue, v => {
      venue = v;
      update();
      if (!compact) analysis(current(), details);
    });
    const metricSelect = select("성과 지표", metrics, metric, v => {metric = v; update();});
    menu.append(marketSelect, metricSelect);
    header.append(element("h2", "", "계좌별 성과 비교"), menu);
    for (const [key, label] of Object.entries(periods)) {
      const control = button(label, key === period, () => {
        period = key;
        for (const child of periodsBar.children) child.setAttribute("aria-pressed", String(child === control));
        update();
      });
      periodsBar.append(control);
    }
    bars.append(legend, periodsBar);
    panel.append(header, bars, chart, note);
    shell.append(panel);
    if (!compact) {
      panel.append(element("p", "perf-note",
        "거래소 현지 날짜를 사용합니다. 1일은 직전 거래일 대비이며 1년 이전 구간은 일부 평가일만 표시합니다. ETF 자체 가격수익률은 재배포 권한 확인 전까지 제공하지 않습니다."));
      shell.append(details);
      analysis(current(), details);
    }
    container.append(shell);
    update();
    const observer = new ResizeObserver(() => {
      if (!container.isConnected) observer.disconnect(); else draw();
    });
    observer.observe(chart);
    container.perfObserver = observer;
  };
})();
