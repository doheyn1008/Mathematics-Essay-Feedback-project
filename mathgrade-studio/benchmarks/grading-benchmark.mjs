import { readFile } from 'node:fs/promises';

export async function loadProblems(version = 'v2') {
  if (!['v1', 'v2'].includes(version)) throw new Error('Unknown benchmark version.');
  const files = ['synthetic-grading-v1.json'];
  if (version === 'v2') files.push('synthetic-grading-v2-additions.json');
  const problems = [];
  for (const file of files) {
    const corpus = JSON.parse(await readFile(new URL(file, import.meta.url), 'utf8'));
    if (corpus.origin !== 'synthetic' || corpus.schemaVersion !== 1) throw new Error(`Invalid source: ${file}`);
    problems.push(...corpus.problems);
  }
  return problems;
}

const sum = scores => scores.reduce((total, score) => total + score, 0);
const equal = (a, b) => Math.abs(a - b) < 1e-9;

function validateScores(scores, criteria, id) {
  if (!Array.isArray(scores) || scores.length !== criteria.length ||
      scores.some((score, i) => !Number.isFinite(score) || score < 0 || score > criteria[i].points)) {
    throw new Error(`Invalid criterion scores for ${id}.`);
  }
  return scores;
}

// Use the saved API result directly so an ID/order or aggregation regression cannot
// be hidden by manually copying a total. Do not echo the rest of the submission.
function savedScores(result, criteria, id) {
  const maximum = sum(criteria.map(criterion => criterion.points));
  const item = result?.items?.[0];
  const awards = item?.criteriaAwards;
  if (result?.items?.length !== 1 || item?.itemId !== 'q1' ||
      result.maximum !== maximum || item.maxScore !== maximum ||
      !Array.isArray(awards) || awards.length !== criteria.length) {
    throw new Error(`Invalid result shape for ${id}.`);
  }
  const scores = validateScores(criteria.map(criterion => {
    const award = awards.find(candidate => candidate?.criterionId === criterion.id);
    if (award?.maximum !== criterion.points) throw new Error(`Invalid criterion for ${id}: ${criterion.id}.`);
    return award.score;
  }), criteria, id);
  const total = Number(sum(scores).toFixed(4));
  if (result.total !== total || item.score !== total) throw new Error(`Inconsistent total for ${id}.`);
  return scores;
}

function summarize(rows) {
  return {
    cases: rows.length,
    exactCriteria: rows.filter(row => equal(row.criterionError, 0)).length,
    withinOnePoint: rows.filter(row => Math.abs(row.delta) <= 1 + 1e-9).length,
    totalMae: sum(rows.map(row => Math.abs(row.delta))) / rows.length,
    criterionMae: sum(rows.map(row => row.criterionError)) / sum(rows.map(row => row.scores.length)),
    meanSignedError: sum(rows.map(row => row.delta)) / rows.length,
    falseFullCredit: rows.filter(row => row.falseFullCredit).length,
    missedFullCredit: rows.filter(row => row.missedFullCredit).length,
  };
}

function grouped(rows, field) {
  const groups = new Map();
  for (const row of rows) {
    if (!groups.has(row[field])) groups.set(row[field], []);
    groups.get(row[field]).push(row);
  }
  return Object.fromEntries([...groups].map(([name, records]) => [name, summarize(records)]));
}

export function scoreObservations(problems, observations) {
  const pending = new Map();
  for (const problem of problems) {
    for (const entry of problem.cases) {
      if (pending.has(entry.id)) throw new Error(`Duplicate reference ID: ${entry.id}.`);
      validateScores(entry.scores, problem.criteria, entry.id);
      pending.set(entry.id, { problem, entry });
    }
  }
  if (!pending.size) throw new Error('Empty benchmark.');
  const rows = [];
  for (const observation of observations) {
    const id = observation?.id;
    if (!pending.has(id)) throw new Error('Unknown or duplicate case ID in observations.');
    const { entry, problem } = pending.get(id);
    pending.delete(id);
    if (Object.hasOwn(observation, 'scores') === Object.hasOwn(observation, 'result')) {
      throw new Error(`Supply either scores or result for ${id}.`);
    }
    const scores = Object.hasOwn(observation, 'result')
      ? savedScores(observation.result, problem.criteria, id)
      : validateScores(observation.scores, problem.criteria, id);
    const maximum = sum(problem.criteria.map(criterion => criterion.points));
    const expected = sum(entry.scores);
    const observed = sum(scores);
    rows.push({
      id, problem: problem.id, kind: entry.kind, scores, expectedScores: entry.scores,
      delta: observed - expected,
      criterionError: sum(scores.map((score, index) => Math.abs(score - entry.scores[index]))),
      falseFullCredit: equal(observed, maximum) && !equal(expected, maximum),
      missedFullCredit: !equal(observed, maximum) && equal(expected, maximum),
    });
  }
  if (pending.size) throw new Error(`Incomplete synthetic benchmark. Missing: ${[...pending.keys()].join(', ')}.`);
  return {
    all: summarize(rows),
    ...grouped(rows, 'kind'),
    byProblem: grouped(rows, 'problem'),
    differences: rows.filter(row => !equal(row.criterionError, 0)),
  };
}
