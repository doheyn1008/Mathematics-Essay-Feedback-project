import assert from "node:assert/strict";
import test from "node:test";
import { sample } from "./sample.mjs";
import { validate } from "../validate.mjs";

function fixture() {
  const d = sample(Date.parse("2026-03-01T08:00:00Z"));
  const day = "2026-02-20";
  const account = {
    id: "XNYS-price", venue: "XNYS", mode: "price", currency: "USD",
    start: day, end: day, as_of: null, valuation_missing: false, excess_from: null,
    fills: 2, closed: 1, samples: 0, win_streak: null, loss_streak: null,
    equity: 100, return_pct: 0, day_pct: null, week_pct: null, excess_pp: null,
    mdd_pct: null, win_pct: null, volatility_pct: null, sharpe: null,
    points: [[day, 100, 0, 0, null]], months: [["2026-02", 1.5]],
  };
  d.accounts = [account, { ...structuredClone(account), id: "XKRX-shadow", venue: "XKRX",
    mode: "shadow", currency: "KRW", valuation_missing: true }];
  d.history = [
    { day, account: "XNYS-price", side: "SELL", realized_pct: 1, ticker: "TEST.A" },
    { day, account: "XKRX-shadow", side: "BUY", realized_pct: null, ticker: "000000.KQ" },
  ];
  const member = {
    number: 1, role: "dissent", scope: "research", family: "unknown", state: "waiting",
    last_at: null, proposals: 0, meetings: 0, samples: 0, score: null, ideas: 0,
  };
  d.organization.members = [member, {
    ...member, number: 2, role: "verified_paper_member", duties: ["discovery", "risk"],
  }];
  d.council.recent = [{
    at: d.generated_at, venue: "XNYS", hearing: false, kind: "screening", participants: null,
    proposals: 0, result: "submission_gap", tally: { ...d.council.tally }, debates: 0,
  }];
  d.research.fields.push({ field: "trend", count: 1 });
  d.research.strategies.push({ number: 1, venue: "XKRX", kind: "backtest",
    samples: 35, net_pct: -0.3, forward_pct: null });
  d.research.week.report = { at: null, venue: "XNYS", proposed: 1, completed: 0, rejected: 0 };
  return d;
}

function reject(...changes) {
  for (const change of changes) {
    const d = fixture();
    change(d);
    assert.throws(() => validate(d), /Invalid public snapshot/, String(change));
  }
}

test("PR50 empty and populated projections, exact UTC microseconds and leap years", () => {
  validate(sample());
  const d = fixture();
  validate(d);
  d.generated_at = "2028-02-29T21:00:00.000001+00:00";
  d.health.market.last_seen = "2028-02-29T21:00:00+00:00";
  validate(d);
  d.health.market.last_seen = "2028-02-29T21:00:00.000002+00:00";
  assert.throws(() => validate(d));
  reject(
    d => d.generated_at = "2026-02-29T10:00:00+00:00",
    d => d.generated_at = "2026-03-01T24:00:00+00:00",
    d => d.generated_at = "2026-03-01T09:00:00Z",
    d => d.generated_at = "2026-03-01T09:00:00.000000+00:00",
    d => d.health.market.last_seen = "2026-03-01T08:00:00.000001+00:00",
    d => d.research.last_at = "2025-02-29T23:01:00+00:00",
    d => d.accounts[0].as_of = "2026-03-01T08:20:00.123+00:00",
  );
});

test("every object rejects extra fields, missing fields and collisions with Object.prototype", () => {
  const d = fixture();
  function check(value) {
    if (!value || typeof value !== "object") return;
    if (!Array.isArray(value)) {
      value.owner = "private";
      assert.throws(() => validate(d));
      delete value.owner;
      const [key, old] = Object.entries(value)[0];
      delete value[key];
      assert.throws(() => validate(d));
      Object.defineProperty(value, "__proto__", { value: old, configurable: true, enumerable: true });
      assert.throws(() => validate(d));
      delete value.__proto__;
      value[key] = old;
    }
    for (const child of Object.values(value)) check(child);
  }
  check(d);
  validate(d);
});

test("reject invalid unit, enum, chart, account binding, or unapproved history", () => reject(
  d => d.version = true,
  d => d.markets.XKRX = 0,
  d => d.health.paper_worker.state = "private",
  d => d.delay_hours = 23,
  d => d.delay_hours = 8761,
  d => d.delay_hours = 24.5,
  d => d.history_enabled = false,
  d => d.accounts.push(d.accounts[0]),
  d => d.accounts[0].currency = "KRW",
  d => d.accounts[0].venue = "constructor",
  d => d.accounts[0].id = "XNYS-secret",
  d => d.accounts[0].mode = "live",
  d => d.accounts[0].points.push(d.accounts[0].points[0]),
  d => d.accounts[0].points[0][0] = "2100-02-29",
  d => d.accounts[0].points[0][1] = 0,
  d => d.accounts[0].points[0][3] = true,
  d => d.accounts[0].points[0].push("private"),
  d => d.accounts[0].months[0][0] = "2026-13",
  d => d.accounts[0].months[0][1] = Infinity,
  d => d.accounts[0].win_streak = -1,
  d => d.accounts[0].samples = 1e9 + 1,
  d => d.accounts[0].equity = 1e16,
  d => d.history[0].account = "XNYS-shadow",
  d => d.history[0].ticker = "SECRET",
  d => d.history[0].ticker = ["TEST"],
  d => d.history[0].ticker = "TEST\n",
  d => d.history[1].ticker = "000000.KR",
  d => d.history[1].ticker = "TEST",
  d => d.history[1].side = "EXIT",
  d => d.history[1].realized_pct = 0,
));

test("only aggregate council, personnel and research records are accepted", () => reject(
  d => d.organization.members[0].family = "private model",
  d => d.organization.members[0].role = "chair\n",
  d => d.organization.members[0].scope = "model",
  d => d.organization.members[0].score = 100.1,
  d => d.organization.members[0].duties = [],
  d => d.organization.members[1].duties = ["risk", "risk"],
  d => d.organization.members[1].duties = ["risk", "discovery"],
  d => d.organization.members[1].duties = ["model"],
  d => d.council.tally.yes = true,
  d => d.council.tally.no = 1e10 + 1,
  d => d.council.recent[0].result = "provider timeout",
  d => d.council.recent[0].participants = -1,
  d => d.research.progress = "100",
  d => d.research.week.report.venue = "other",
  d => d.research.fields[0].field = "private",
  d => d.research.strategies[0].kind = "live",
  d => d.research.strategies[0].net_pct = -1e7 - 1,
));

test("all variable-size collections have explicit limits", () => reject(
  d => d.accounts = Array(9).fill(d.accounts[0]),
  d => d.history = Array(201).fill(d.history[0]),
  d => d.accounts[0].points = Array(541).fill(d.accounts[0].points[0]),
  d => d.accounts[0].months = Array(61).fill(d.accounts[0].months[0]),
  d => d.organization.members = Array(257).fill(d.organization.members[0]),
  d => d.council.recent = Array(21).fill(d.council.recent[0]),
  d => d.research.fields = Array(5).fill(d.research.fields[0]),
  d => d.research.strategies = Array(41).fill(d.research.strategies[0]),
));
