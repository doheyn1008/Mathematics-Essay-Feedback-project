// Synthetic example for tests only. Never placed in dist.
export function sample(at = Date.now()) {
  const generated_at = new Date(at).toISOString().replace(".000Z", "+00:00").replace("Z", "000+00:00");
  const health = {state: "running", last_seen: generated_at};
  return {
    version: 1, generated_at, markets: {XNYS: true, XKRX: false},
    health: {market: {...health}, paper_worker: {...health}},
    delay_hours: 24, history_enabled: true, accounts: [], history: [],
    organization: {active: 0, members: []},
    council: {
      meetings: 0, votes: 0, proposals: 0, approved: 0, rejected: 0, held: 0,
      tally: {yes: 0, no: 0, abstain: 0, hold: 0, amend: 0},
      last_at: null, state: "idle", recent: []
    },
    research: {
      available: false, hypotheses: 0, running: 0, completed: 0, adopted: null,
      rejected: 0, progress: null, fields: [], strategies: [],
      week: {hypotheses: 0, completed: 0, ideas: 0, meetings: 0, report: null},
      last_at: null, next_at: null, ideas: 0
    }
  };
}
