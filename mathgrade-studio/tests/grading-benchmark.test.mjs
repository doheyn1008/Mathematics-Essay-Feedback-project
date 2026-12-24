import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { loadProblems, scoreObservations } from '../benchmarks/grading-benchmark.mjs';

const problems = await loadProblems();
const cases = problems.flatMap(problem => problem.cases);
function observations(changes = {}) {
  return cases.map(({ id, scores }) => ({ id, scores: changes[id] ?? scores }));
}

test('each original problem has a ten-point rubric, full solutions and graded distractors', () => {
  assert.equal(problems.length, 6);
  assert.equal(new Set(problems.map(problem => problem.id)).size, 6);
  assert.equal(cases.length, 40);
  assert.equal(new Set(cases.map(entry => entry.id)).size, 40);
  assert.equal(new Set(cases.map(entry => entry.answer)).size, 40);
  for (const problem of problems) {
    assert.ok(problem.problem.trim() && problem.solution.trim() && problem.alternatives.length);
    const maxima = problem.criteria.map(criterion => criterion.points);
    assert.equal(maxima.reduce((sum, points) => sum + points, 0), 10);
    const kinds = new Set(problem.cases.map(entry => entry.kind));
    for (const kind of ['correct', 'partial', 'logic', 'calculation']) assert.ok(kinds.has(kind), problem.id);
    for (const entry of problem.cases) {
      assert.ok(entry.answer.trim() && entry.rationale.trim(), entry.id);
      if (['correct', 'alternative', 'counterexample'].includes(entry.kind)) {
        assert.deepEqual(entry.scores, maxima, entry.id);
      } else {
        assert.notDeepEqual(entry.scores, maxima, entry.id);
      }
    }
  }
  const report = scoreObservations(problems, observations());
  assert.equal(report.counterexample.cases, 3);
  assert.equal(report['invalid-counterexample'].cases, 2);
  assert.equal(report.all.exactCriteria, 40);
});

test('equal totals can mask incorrect criteria, and opposing errors can cancel in the bias', () => {
  const report = scoreObservations(problems, observations({
    'r-gap': [4, 2, 0],        // 6 → 6, two incorrect awards
    'd-invalid': [2, 3, 5],    // 5 → 10, invalid example promoted
    'd-counter': [2, 3, 0],    // 10 → 5, valid example penalized
    'p-calc': [3, 5, 1],       // 8 → 9, within one point
  }).reverse());
  assert.deepEqual(report.all, {
    cases: 40, exactCriteria: 36, withinOnePoint: 38,
    totalMae: 11 / 40, criterionMae: 15 / 120, meanSignedError: 1 / 40,
    falseFullCredit: 1, missedFullCredit: 1,
  });
  assert.equal(report.byProblem['stationary-point'].meanSignedError, 0);
  assert.equal(report.byProblem['stationary-point'].totalMae, 10 / 7);
  assert.equal(report.logic.totalMae, 0);
  assert.equal(report['invalid-counterexample'].falseFullCredit, 1);
  assert.equal(report.counterexample.missedFullCredit, 1);
  assert.equal(report.differences.length, 4);
  assert.equal(report.differences.find(row => row.id === 'r-gap').criterionError, 4);
});

test('partial datasets, unknown or duplicate IDs, and malformed criterion scores fail closed', () => {
  const rows = observations();
  assert.throws(() => scoreObservations(problems, rows.slice(1)), /Missing: q-correct/);
  assert.throws(() => scoreObservations(problems, [...rows, rows[0]]), /duplicate/);
  assert.throws(() => scoreObservations(problems, [{ id: 'extra', scores: [] }]), /Unknown/);
  for (const scores of [[], [4, 3], [4, 3, 4], [4, 3, -1], [NaN, 3, 3], [4, '3', 3], null]) {
    assert.throws(() => scoreObservations(problems, [{ id: 'q-correct', scores }]), /Invalid criterion/);
  }
  assert.throws(() => scoreObservations(problems, [{ ...rows[0], result: null }]), /either/);
});

test('saved scores are matched by criterion ID and cannot hide a broken aggregation', () => {
  const criteriaAwards = [
    { criterionId: 'answer', score: 0, maximum: 3 },
    { criterionId: 'bound', score: 0, maximum: 3 },
    { criterionId: 'method', score: 4, maximum: 4 },
  ];
  const item = { itemId: 'q1', score: 4, maxScore: 10, criteriaAwards };
  const result = { total: 4, maximum: 10, items: [item], summary: 'private-text' };
  const run = value => scoreObservations(problems,
    observations().map(row => row.id === 'q-partial' ? { id: row.id, result: value } : row));
  assert.equal(run(result).all.exactCriteria, 40);
  assert.ok(!JSON.stringify(run(result)).includes('private-text'));
  assert.throws(() => run({ ...result, total: 10 }), /Inconsistent total/);
  assert.throws(() => run({ ...result, items: [item, item] }), /shape/);
  for (const replacement of [{ maximum: 5 }, { criterionId: 'bound' }, { score: 5 }]) {
    const awards = structuredClone(criteriaAwards);
    Object.assign(awards[2], replacement);
    assert.throws(() => run({ ...result, items: [{ ...item, criteriaAwards: awards }] }), /Invalid criterion/);
  }
});

test('CLI accepts the original v1 JSONL, v2 strict mode flags deviations, and parse errors stay private', async t => {
  const directory = await mkdtemp(join(tmpdir(), 'qed-benchmark-'));
  t.after(() => rm(directory, { recursive: true, force: true }));
  const input = join(directory, 'scores.jsonl');
  const cli = fileURLToPath(new URL('../benchmarks/score-grading.mjs', import.meta.url));
  const run = (...flags) => spawnSync(process.execPath, [cli, ...flags, input], { encoding: 'utf8' });
  const save = rows => writeFile(input, rows.map(row => JSON.stringify(row)).join('\r\n') + '\r\n');
  await save(observations().slice(0, 12));
  const legacy = run();
  assert.equal(legacy.status, 0, legacy.stderr);
  assert.equal(JSON.parse(legacy.stdout).all.cases, 12);
  await save(observations({ 'a-invalid': [2, 4, 4] }));
  assert.equal(run('--v2').status, 0);
  const strict = run('--v2', '--strict');
  assert.equal(strict.status, 1);
  assert.equal(JSON.parse(strict.stdout).differences[0].id, 'a-invalid');
  await writeFile(input, '\nprivate-malformed-observation');
  const error = run('--v2');
  assert.equal(error.status, 1);
  assert.match(error.stderr, /line 2/);
  assert.doesNotMatch(error.stderr, /private-malformed-observation/);
});
