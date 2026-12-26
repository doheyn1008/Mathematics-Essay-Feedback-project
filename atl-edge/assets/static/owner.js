(() => {
  'use strict';
  const words = {
    XNYS: '미국', XKRX: '한국', BUY: '매수', SELL: '매도', HOLD: '보류', filled: '체결',
    rejected: '거부', approved: '가결', reject: '부결', hold: '보류', unavailable: '참여 불가',
    investment_hold: '투자 보류', no_candidate: '후보 없음', awaiting_quote: '시세 대기',
    protective_exit: '보호 매도', signal_entry: '신호 진입', signal_exit: '신호 청산',
    outside_entry: '진입 범위 초과', insufficient_size: '수량 부족', active: '활동',
    planned: '계획', paper_active: '모의 운용', gate_not_met: '기준 미달', research: '연구',
    independent_models_unavailable: '독립 모델 부족', model_unavailable: '모델 이용 불가',
    market_data_unavailable: '시세 부족', debate_unavailable: '토론 불성립',
    invalid_or_unavailable_vote: '표결 미완료', recorded: '기록', completed: '완료',
    stance: '입장', reason: '근거', round: '차수', support: '찬성', oppose: '반대',
    status: '상태', heard: '발언', model: '모델', source: '출처', ticker: '종목',
    fill_price: '체결가', quantity: '수량', fee: '수수료', sell_tax: '매도세', currency: '통화',
    price_source: '가격 출처', stop_bps: '손절 bp', weight_bps: '비중 bp', entry_gap_bps: '진입 폭 bp',
    volatility_bps: '변동성 bp', trend_bps: '추세 bp', momentum_bps: '모멘텀 bp', score_bps: '점수 bp',
    net_return_pct: '순수익률 %', excess_return_pct: '초과수익 %p', mdd_pct: '최대낙폭 %',
    stamp: '시각', side: '구분', observed_at: '관측 시각', resets_at: '초기화 시각',
    action: '판단', samples: '표본', sharpe: '샤프', trades: '거래', closed_trades: '청산',
    eligible: '참여 가능', cooldown: '일시 중지', unverified: '미확인', pending: '검토 대기',
    further_research: '추가 연구', insufficient: '자료 부족', duplicate: '중복', running: '진행 중',
    quota_exhausted: '한도 소진', requests: '요청', tokens: '토큰', account_pct: '계정 %'
  };
  const collator = new Intl.Collator('ko', {numeric:true});
  const number = new Intl.NumberFormat('ko-KR', {maximumFractionDigits: 6});
  const date = new Intl.DateTimeFormat('sv-SE', {timeZone:'Asia/Seoul', dateStyle:'short', timeStyle:'medium'});
  const node = (tag, cls, text) => {
    const el = document.createElement(tag);
    if (cls) el.className = cls;
    if (text != null) el.textContent = text;
    return el;
  };
  function show(value) {
    if (value == null || value === '') return '—';
    if (typeof value === 'boolean') return value ? '예' : '아니요';
    if (typeof value === 'number') return number.format(value);
    if (typeof value === 'string' && /^\d{4}-\d\d-\d\dT/.test(value) && Number.isFinite(Date.parse(value))) {
      return date.format(new Date(value));
    }
    return Object.hasOwn(words, value) ? words[value] : String(value);
  }
  function button(text, fn) {
    const el = node('button', 'ow-btn', text);
    el.type = 'button';
    el.onclick = fn;
    return el;
  }
  function field(parent, key, value) {
    const block = node('div', 'ow-field');
    const body = node('div');
    block.append(node('span','ow-label',show(key)), body);
    if (value && typeof value === 'object') {
      if (Array.isArray(value) && value.every(v => typeof v !== 'object')) {
        body.textContent = value.map(show).join(' · ') || '—';
      } else {
        for (const [k,v] of Object.entries(value)) {
          if (v == null || (typeof v === 'object' && !Object.keys(v).length)) continue;
          field(body, Array.isArray(value) ? Number(k)+1 : k, v);
        }
        if (!body.childElementCount) body.textContent = '—';
      }
    } else body.textContent = show(value);
    parent.append(block);
  }
  function cell(key, value) {
    const el = node('td', '', show(value));
    el.dataset.key = key;
    if (typeof value === 'number') {
      el.classList.add('ow-num');
      if (/손익|수익|낙폭|초과/.test(key) && value) el.classList.add(value > 0 ? 'up' : 'down');
    }
    if (key === '계좌') el.textContent = show(value).replace(/^XNYS/, '미국').replace(/^XKRX/, '한국');
    return el;
  }
  function group(block, parent) {
    const box = node('section', 'panel ow-section');
    const header = node('div','ow-row');
    const count = node('span','ow-tag');
    const heading = node('h2','',block.title);
    heading.append(count);
    header.append(heading);
    box.append(header);
    if (block.note) box.append(node('p','muted ow-note',block.note));
    parent.append(box);
    const rows = block.rows;
    const columns = Object.keys(rows[0] || {}).filter(k => k !== '상세');
    const body = node('div','ow-table');
    const pick = new Set();
    let sorted, direction = 1, query = '', category = '', limit = 20, compare = false;
    const searchable = rows.map(row => JSON.stringify(row)+' '+Object.values(row).map(show).join(' '));
    const selector = columns.find(k => ['상태','단계','시장','결과','판정','구분','공급자','계좌','신호 판정'].includes(k)
      && new Set(rows.map(r => r[k])).size > 1);
    if (selector) {
      const filter = node('select','ow-filter');
      filter.setAttribute('aria-label', block.title+' '+selector+' 필터');
      filter.append(new Option(selector + ' 전체',''));
      for (const item of new Set(rows.map(r => r[selector]).filter(v => v != null))) filter.append(new Option(show(item),item));
      filter.onchange = () => {category=filter.value; limit=20; render();};
      header.append(filter);
    }
    const compareBtn = button('선택 비교', () => {compare=!compare; render();});
    if (rows.length > 1) header.append(compareBtn);
    const sortMenu=node('select','ow-filter ow-sort');
    if (rows.length>1) {
      sortMenu.setAttribute('aria-label',block.title+' 정렬');
      sortMenu.append(new Option('정렬 기준',''));
      columns.forEach((key,index)=>{
        sortMenu.append(new Option(key+' ↑',String(index+1)),new Option(key+' ↓',String(-index-1)));
      });
      sortMenu.onchange=()=>{
        const order=Number(sortMenu.value);
        sorted=columns[Math.abs(order)-1];
        direction=order<0?-1:1;
        render();
      };
      header.insertBefore(sortMenu,compareBtn);
    }
    box.append(body);
    function render() {
      body.replaceChildren();
      const matches = rows.filter((r,i) => (!query || searchable[i].toLowerCase().includes(query)) &&
          (!category || String(r[selector])===category));
      const list = compare ? [...pick] : matches;
      compareBtn.textContent = compare ? '전체 보기' : '선택 비교 ('+pick.size+')';
      compareBtn.disabled = !compare && pick.size<2;
      count.textContent = list.length.toLocaleString('ko-KR');
      box.hidden = Boolean(query && !list.length);
      if (!list.length) {
        body.append(node('p','ow-empty',rows.length ? '조건에 맞는 기록이 없습니다.' : '표시할 기록이 없습니다.'));
        return;
      }
      if (sorted) list.sort((a,b) => {
        const x=a[sorted], y=b[sorted];
        if (x==null || y==null) return Number(x==null)-Number(y==null);
        return direction*(typeof x==='number' && typeof y==='number' ? x-y : collator.compare(show(x),show(y)));
      });
      const table = node('table');
      const head = table.createTHead().insertRow();
      if (rows.length>1) head.append(node('th','ow-check','비교'));
      for (const key of columns) {
        const th = node('th');
        const sort = button(key + (sorted === key ? (direction===1 ? ' ↑' : ' ↓') : ''), () => {
          direction = sorted===key ? -direction : 1;
          sorted = key;
          sortMenu.value=String(direction*(columns.indexOf(key)+1));
          render();
        });
        th.setAttribute('aria-sort',sorted === key ? (direction===1 ? 'ascending' : 'descending') : 'none');
        th.append(sort);
        head.append(th);
      }
      head.append(node('th','ow-more','상세'));
      const tbody=table.createTBody();
      for (const row of list.slice(0,limit)) {
        const tr=tbody.insertRow();
        if (rows.length>1) {
          const box=tr.insertCell();
          box.className='ow-check';
          const input = node('input');
          input.type='checkbox';
          input.checked=pick.has(row);
          input.setAttribute('aria-label',show(row[columns[0]])+' 비교 선택');
          input.onchange=()=>{
            if(input.checked) pick.add(row); else pick.delete(row);
            if(compare && pick.size<2) compare=false;
            render();
          };
          box.append(input);
        }
        for(const k of columns) tr.append(cell(k,row[k]));
        const expand=tr.insertCell();
        expand.className='ow-more';
        const detail=tbody.insertRow();
        detail.hidden=true;
        detail.className='ow-detail';
        const td=detail.insertCell();
        td.colSpan=head.cells.length;
        const toggle=button('펼치기',()=>{
          if(!td.childElementCount) {
            const fields=node('div','ow-grid');
            for(const [k,v] of Object.entries({...row,...row['상세']})) {
              if(k==='상세' || (typeof v==='object' && v && !Object.keys(v).length)) continue;
              field(fields,k,v);
            }
            td.append(fields);
          }
          detail.hidden=!detail.hidden;
          toggle.textContent=detail.hidden?'펼치기':'접기';
          toggle.setAttribute('aria-expanded',String(!detail.hidden));
        });
        toggle.setAttribute('aria-expanded','false');
        expand.append(toggle);
      }
      body.append(table);
      if (list.length>limit) body.append(button('20건 더 보기',()=>{limit+=20;render();}));
    }
    render();
    return q => {query=q;limit=20;render();return !box.hidden;};
  }

  const workerStates = {
    ready:'준비 완료', owner_off:'소유자가 중지함', paused:'일시 정지', disabled:'연구 꺼짐',
    sensor_stale:'센서 갱신 지연', cpu_sensor:'CPU 온도 미확인', gpu_sensor:'GPU 온도 미확인',
    sensor_stuck:'센서 값 고정', thermal_limit:'발열 제한', emergency:'비상 정지',
    sensor_starting:'센서 시작 중', sensor_session:'센서 실행 확인 필요',
    qualification_required:'실측 보호 검증 필요', outside_night:'야간 연구 시간 외',
    session_stopped:'세션 종료', cooldown:'냉각 대기', battery:'배터리 사용 중',
    battery_warning:'배터리 경고', power_limit:'전력 제한', disk:'디스크 여유 부족',
    memory:'메모리 여유 부족', heavy_work:'고부하 작업 감지', gaming:'게임 보호 중',
    game_consent:'게임 중 연구 미동의', game_telemetry:'게임 성능 미확인',
    game_headroom:'게임 성능 보호', user_active:'사용자 작업 중', gpu_busy:'GPU 사용 중',
    no_models:'모델 없음', backtest:'백테스트', review:'결과 검토', cross_review:'교차 검토',
    verify:'독립 검증', final:'최종 평가', verify_final:'최종 평가 재현', time_limit:'오늘 연구 시간 소진',
  };
  const thermalStages = {
    normal:'정상', warm:'주의', reduce:'부하 감축', no_new:'신규 금지',
    suspend:'중단', emergency:'비상 정지',
  };
  const workerLabel = key => Object.hasOwn(workerStates,key) ? workerStates[key] : key;
  const quantity = (n, unit) => Number.isFinite(n) ? show(Math.round(n*100)/100)+unit : '—';
  const gib = mb => Number.isFinite(mb) ? quantity(mb/1024,' GiB') : '—';
  function duration(s) {
    if (!Number.isFinite(s) || s<0) return '—';
    if (s<60) return Math.floor(s)+'초';
    return (s>=3600 ? Math.floor(s/3600)+'시간 ' : '')+Math.floor((s%3600)/60)+'분';
  }
  function metrics(items, cls='ow-grid') {
    const grid=node('div',cls);
    for (const [label,value] of Object.entries(items)) field(grid,label,value);
    return grid;
  }
  function loadMeter(device, pct, temp, watts, free, total) {
    const row=node('div','fleet-load');
    const meter=node('progress');
    meter.setAttribute('aria-label',device+' 사용률');
    meter.max=100;
    if (Number.isFinite(pct)) meter.value=pct;
    else meter.hidden=true;
    const header=node('div','split');
    header.append(node('strong','',device+'  '+quantity(pct,'%')),
      node('span','muted',quantity(temp,'℃')+' · '+quantity(watts,' W')));
    const used=Number.isFinite(total) && Number.isFinite(free) ? total-free : null;
    row.append(header,meter,node('p','muted',(device==='CPU' ? 'RAM' : 'VRAM')+
      ' 사용 '+gib(used)+' / '+gib(total)+' · 여유 '+gib(free)));
    return row;
  }
  function workerCard(w) {
    const s=w.snapshot || {}, stats=w.stats || {}, running=w.running || [];
    const card=node('section','panel fleet-card');
    const online=w.online && !w.revoked;
    const header=node('div','split');
    header.append(node('h2','',w.worker_id),
      node('strong',online ? 'market fleet-on' : 'market',w.revoked?'등록 해제':online?'온라인':'오프라인'));
    const last=w.last_seen ? date.format(new Date(w.last_seen*1000))+' KST' : '기록 없음';
    card.append(header,node('p','ow-label','마지막 수신 '+last));
    if (online) {
      const status=node('div','fleet-state');
      const heat=Object.hasOwn(thermalStages,s.thermal_stage) && thermalStages[s.thermal_stage];
      status.append(node('b','ow-tag',s.profile || '—'));
      if (!heat || !['thermal_limit','emergency'].includes(s.reason)) {
        status.append(node('span','',workerLabel(s.reason)));
      }
      if (heat) status.append(node('span','','열 보호 '+heat));
      status.append(node('span','muted','남은 시간 '+duration(s.remaining_s)));
      const active=running.map(job=>workerLabel(job.kind)+' #'+job.id.slice(0,10));
      card.append(status,
        loadMeter('CPU',s.cpu_pct,s.cpu_c,s.cpu_w,s.ram_free_mb,s.ram_mb),
        loadMeter('GPU',s.gpu_pct,s.gpu_c,s.gpu_w,s.vram_free_mb,s.vram_mb),
        node('p','fleet-jobs',active.length?'수행 중  '+active.join(' · '):'진행 중인 연구가 없습니다.'));
    }
    card.append(metrics({
      '오늘 CPU':duration(stats.today_cpu_s), '오늘 GPU':duration(stats.today_gpu_s),
      '추정 전력량':quantity(stats.wh,' Wh'), '백테스트':quantity(stats.backtests??0,'건'),
      '모델 검토':quantity(stats.reviews??0,'건'), '신규 가설':quantity(stats.hypotheses??0,'건'),
    },'fleet-summary'));
    if (stats.partial || stats.unknown_s) {
      card.append(node('p','ow-label','일부 전력 기록이 없어 실제 사용량과 차이가 날 수 있습니다.'));
    }
    const details=node('details');
    details.dataset.worker=w.worker_id;
    details.append(node('summary','','장치와 누적 통계'));
    if (online) details.append(metrics({
      '전원':s.ac==null ? '—' : s.ac?'외부 전원':'배터리',
      '배터리 잔량':quantity(s.battery_pct,'%'), 'CPU 작업 한도':quantity(s.cpu_slots,'개'),
      'GPU 허용':s.gpu_allowed, '연구 CPU 사용률':quantity(s.research_cpu_pct,'%'),
      '게임 감지':s.game,
    }));
    details.append(metrics({
      'CPU':s.cpu_name, '논리 프로세서':s.cpu_count, 'GPU':s.gpu_name, 'Ollama 모델':s.models,
      '누적 CPU':duration(stats.cpu_s), '누적 GPU':duration(stats.gpu_s),
      '유망 전략':quantity(stats.promising??0,'건'), '생성 토큰':stats.tokens??0,
      '평균 전력':quantity(stats.avg_w,' W'), '예상 전기요금':quantity(stats.cost_krw,'원'),
      'CPU 연구 시간당 완료':quantity(stats.backtests_per_hour,'건'),
      'CPU 추정 Wh당 완료':quantity(stats.backtests_per_wh,'건'),
      '최근 초당 생성 토큰':quantity(stats.last_tokens_per_second,'개'),
      'GPU 추정 Wh당 토큰':quantity(stats.tokens_per_wh,'개'),
      'CPU·GPU 동시 연구':duration(stats.both_s),
      'CPU 평균 / 최고':quantity(stats.avg_cpu_c,'℃')+' / '+quantity(stats.max_cpu_c,'℃'),
      'GPU 평균 / 최고':quantity(stats.avg_gpu_c,'℃')+' / '+quantity(stats.max_gpu_c,'℃'),
      '발열 제한':quantity(stats.throttles??0,'회'), '비상 정지':quantity(stats.emergencies??0,'회'),
      '발열 제한 시간':duration(stats.throttled_s), '연구 정지 시간':duration(stats.paused_s),
    }));
    if (stats.battery_history?.length) {
      const log=node('div','fleet-history');
      log.append(node('h3','','배터리 기록 · 완충 / 설계 용량'));
      for (const b of stats.battery_history) {
        log.append(node('p','',b.date+' · '+quantity(b.full_mwh,' mWh')+' / '+
          quantity(b.design_mwh,' mWh')+' · 충전 주기 '+show(b.cycles)));
      }
      details.append(log);
    }
    card.append(details);
    return card;
  }
  function renderFleet(container, {workers,jobs,initialized}) {
    if (initialized===false) {
      container.replaceChildren(node('p','panel muted','중앙 연구 서버의 워커 데이터베이스가 연결되지 않았습니다.'));
      return;
    }
    const expanded=new Set([...container.querySelectorAll('details[open]')].map(d=>d.dataset.worker));
    const focused=document.activeElement?.closest('details')?.dataset.worker;
    const root=node('div','ow');
    const enrolled=workers.filter(w=>!w.revoked);
    const online=enrolled.filter(w=>w.online);
    const cards=node('div','fleet');
    let focus;
    root.append(metrics({
      '온라인 / 등록':online.length+' / '+enrolled.length,
      '진행 중':quantity(jobs.leased??0,'건'), '대기':quantity(jobs.queued??0,'건'),
      '보류':quantity(jobs.blocked??0,'건'), '완료':quantity(jobs.done??0,'건'), '실패':quantity(jobs.failed??0,'건'),
    },'panel fleet-jobs-grid'));
    for (const worker of workers) {
      const card=workerCard(worker);
      card.querySelector('details').open=expanded.has(worker.worker_id);
      if (worker.worker_id===focused) focus=card.querySelector('summary');
      cards.append(card);
    }
    if (!workers.length) root.append(node('p','panel muted','중앙 서버에 등록된 연구 워커가 없습니다.'));
    else root.append(cards,node('p','ow-label',
      '전력량과 요금은 장치 센서로 추정합니다. 콘센트에서 측정한 값과 다를 수 있습니다. — 표시는 측정 기록이 없다는 뜻입니다.'));
    container.replaceChildren(root);
    focus?.focus({preventScroll:true});
  }

  window.renderOwner = (container, data, section, venue='') => {
    if (section==='workers') return renderFleet(container,data);
    const root=node('div','ow');
    container.replaceChildren(root);
    const controls=node('div','ow-controls');
    const search=node('input','ow-search');
    search.type='search';
    search.placeholder='현재 페이지에서 검색';
    search.setAttribute('aria-label',search.placeholder);
    const markets=node('select','ow-filter');
    markets.setAttribute('aria-label','조회 시장');
    for(const [code,title] of [['','전체 시장'],['XNYS','미국'],['XKRX','한국']]) markets.append(new Option(title,code));
    markets.value=venue;
    markets.onchange=()=>load(1,markets.value);
    if (['overview','portfolio','council','strategies','research'].includes(section)) controls.append(markets);
    controls.append(search,node('span','ow-zone muted','한국 시간 기준'));
    const status=node('p','ow-status');
    status.setAttribute('role','status');
    async function load(page, chosen=venue) {
      const params=new URLSearchParams({page:String(page)});
      if(chosen)params.set('venue',chosen);
      markets.disabled=true;
      controls.querySelectorAll('button').forEach(b=>{b.disabled=true;});
      status.textContent='조회 중…';
      try {
        const res=await fetch('/api/admin/'+section+'?'+params,{cache:'no-store'});
        if(!root.isConnected)return;
        if(res.status===401){container.replaceChildren(); location.reload(); return;}
        if(!res.ok) throw new Error();
        const next=await res.json();
        if(root.isConnected) {
          window.atlOwnerStamp(res,next);
          window.renderOwner(container,next,section,chosen);
        }
      } catch {
        markets.value=venue;
        markets.disabled=false;
        status.textContent='조회를 완료하지 못했습니다. 새로고침 후 다시 시도해 주세요.';
      }
    }
    if(data.page>1 || data.more) {
      if(data.page>1) controls.append(button('이전',()=>load(data.page-1)));
      controls.append(node('span','muted',data.page+'쪽'));
      if(data.more) controls.append(button('다음',()=>load(data.page+1)));
    }
    if(Object.keys(data.kpis).length){
      const ribbon=node('div','panel ow-metrics');
      for(const [key,value] of Object.entries(data.kpis)){
        const metric=node('div');
        metric.append(node('span','ow-label',key),node('strong','',show(value)));
        ribbon.append(metric);
      }
      root.append(ribbon);
    }
    root.append(controls,status);
    for(const note of data.warnings) root.append(node('p','ow-warning',note));
    const filters=data.groups.map(g=>group(g,root));
    search.oninput=()=>{
      const q=search.value.trim().toLowerCase();
      const results=filters.map(f=>f(q));
      status.textContent=results.some(Boolean)?'':'일치하는 기록이 없습니다.';
    };
  };
})();
