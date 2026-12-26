// Second release boundary after Azure. Keep in sync with src/public_snapshot.py,
// src/public_accounts.py and src/public_activity.py. Only parsed JSON reaches here.
function record(schema) {
  const keys = Object.keys(schema);
  return value => {
    if (!value || typeof value !== "object" || Array.isArray(value) ||
        Object.keys(value).length !== keys.length) return false;
    for (const key of keys) {
      if (!Object.hasOwn(value, key) || !schema[key](value[key])) return false;
    }
    return true;
  };
}

function list(limit, check) {
  return items => {
    if (!Array.isArray(items) || items.length > limit) return false;
    for (let i = 0; i < items.length; i++) {
      if (!check(items[i], i, items)) return false;
    }
    return true;
  };
}

function choices(words) {
  const allowed = new Set(words.split(/\s+/));
  return x => allowed.has(x);
}

const bool = x => typeof x === "boolean";
const optional = check => x => x === null || check(x);
const integer = (min, max) => x => Number.isInteger(x) && min <= x && x <= max;
const venue = choices("XNYS XKRX");
const days = [0, 31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

function day(x) {
  if (typeof x !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(x)) return false;
  const year = Number(x.slice(0, 4)), month = Number(x.slice(5, 7)), date = Number(x.slice(8));
  const leap = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
  return year > 0 && date >= 1 && date <= (month === 2 && leap ? 29 : days[month]);
}

// datetime.astimezone(UTC).isoformat() omits zero microseconds. Canonical UTC
// strings sort chronologically, including fractions smaller than one millisecond.
const stamp = x => typeof x === "string" &&
  /^\d{4}-\d{2}-\d{2}T(?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d(?:\.(?!000000)\d{6})?\+00:00$/.test(x) &&
  day(x.slice(0, 10));
const time = optional(stamp);
const health = record({ state: choices("unknown running paused stale"), last_seen: time });

const metric = x => Number.isFinite(x) && Math.abs(x) < 1e16;
const nullableMetric = optional(metric);
const bookCount = integer(0, 1e9);
const ticker = { XNYS: /^[A-Z]{1,5}(?:[.-][A-Z])?$/, XKRX: /^\d{6}\.(?:KS|KQ)$/ };
const book = record({
  id: x => typeof x === "string",
  venue, mode: choices("price council shadow benchmark"), currency: choices("USD KRW"),
  start: optional(day), end: optional(day), excess_from: optional(day),
  as_of: time, valuation_missing: bool,
  fills: bookCount, closed: bookCount, samples: bookCount,
  win_streak: optional(bookCount), loss_streak: optional(bookCount),
  equity: nullableMetric, return_pct: nullableMetric, day_pct: nullableMetric, week_pct: nullableMetric,
  excess_pp: nullableMetric, mdd_pct: nullableMetric, win_pct: nullableMetric,
  volatility_pct: nullableMetric, sharpe: nullableMetric,
  points: list(540, (p, i, all) =>
    Array.isArray(p) && p.length === 5 && day(p[0]) && (!i || all[i - 1][0] < p[0]) &&
    metric(p[1]) && p[1] > 0 && metric(p[2]) && metric(p[3]) && nullableMetric(p[4])),
  months: list(60, m => Array.isArray(m) && m.length === 2 &&
    typeof m[0] === "string" && day(m[0] + "-01") && metric(m[1])),
});
const trade = record({
  day, account: x => typeof x === "string", ticker: x => typeof x === "string",
  side: choices("BUY SELL"), realized_pct: nullableMetric,
});

function accounts(data) {
  const ids = new Map();
  for (const row of data.accounts) {
    if (row.id !== row.venue + "-" + row.mode || ids.has(row.id) ||
        row.currency !== (row.venue === "XNYS" ? "USD" : "KRW")) return false;
    ids.set(row.id, row.venue);
  }
  for (const item of data.history) {
    const market = ids.get(item.account);
    if (!market || !ticker[market].test(item.ticker) ||
        (item.realized_pct !== null && item.side !== "SELL")) return false;
  }
  return true;
}

const count = integer(0, 1e10);
const pct = optional(x => Number.isFinite(x) && x >= 0 && x <= 100);
const gain = optional(x => Number.isFinite(x) && Math.abs(x) <= 1e7);
const tally = record({ yes: count, no: count, abstain: count, hold: count, amend: count });
const duties = ["discovery", "debate", "judgment", "risk"];
const memberFields = {
  number: count,
  role: choices(`strategy_researcher quant_researcher major_motion_reviewer governance_auditor
    independent_analyst argument_reviewer statistical_researcher performance_reviewer
    quant_developer backtest_reviewer data_auditor motion_proposer argument_analyst
    independent_reviewer structured_extractor repeated_analyst market_analyst evidence_analyst
    discovery debate judgment risk verified_paper_member other chair quant macro fundamental
    behavioral statistics dissent`),
  scope: choices("strategy council risk governance research engineering audit"),
  family: choices("gpt claude deepseek gemma gemini grok llama qwen mistral ernie kimi glm minimax recursive nemotron unknown"),
  state: choices("working analysis meeting waiting closed unavailable planned"),
  last_at: time, proposals: count, meetings: count, samples: count, score: pct, ideas: count,
};
const regular = record(memberFields);
const verified = record({
  ...memberFields,
  duties: list(duties.length, (d, i, all) =>
    duties.indexOf(d) > (i ? duties.indexOf(all[i - 1]) : -1)),
});
const member = x => x?.role === "verified_paper_member" ? verified(x) : regular(x);
const session = record({
  at: time, venue, hearing: bool, kind: choices("investment screening"),
  participants: optional(count), proposals: count, tally, debates: count,
  result: choices(`unavailable screening_panel review_panel submission_gap approved rejected held
    no_motion limited missing unknown incomplete ongoing ineligible`),
});
const strategy = record({
  number: count, venue, kind: choices("alpha backtest"), net_pct: gain, samples: count, forward_pct: gain,
});
const weekly = record({ at: time, venue, proposed: count, completed: count, rejected: count });

const snapshot = record({
  version: x => x === 1, generated_at: stamp, delay_hours: integer(24, 8760), history_enabled: bool,
  markets: record({ XNYS: optional(bool), XKRX: optional(bool) }),
  health: record({ market: health, paper_worker: health }),
  accounts: list(8, book), history: list(200, trade),
  organization: record({ active: count, members: list(256, member) }),
  council: record({
    meetings: count, votes: count, proposals: count, approved: count, rejected: count, held: count,
    tally, last_at: time, state: choices("open idle unknown unavailable"), recent: list(20, session),
  }),
  research: record({
    available: bool, hypotheses: count, running: count, completed: count, adopted: optional(count),
    rejected: count, progress: pct, last_at: time, next_at: time, ideas: count,
    fields: list(4, record({ field: choices("trend risk review research"), count })),
    strategies: list(40, strategy),
    week: record({ hypotheses: count, completed: count, ideas: count, meetings: count, report: optional(weekly) }),
  }),
});

export function validate(data) {
  if (!snapshot(data) || (!data.history_enabled && data.history.length) || !accounts(data) ||
      Object.values(data.health).some(x => x.last_seen !== null && x.last_seen > data.generated_at)) {
    throw new Error("Invalid public snapshot");
  }
}
