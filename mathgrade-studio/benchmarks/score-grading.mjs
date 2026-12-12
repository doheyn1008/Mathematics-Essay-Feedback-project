import { readFile } from 'node:fs/promises';

const path = process.argv[2];
if (!path) throw new Error('Usage: node benchmarks/score-grading.mjs OBSERVATIONS.jsonl');
const corpus = JSON.parse(await readFile(new URL('./synthetic-grading-v1.json', import.meta.url), 'utf8'));
const expected = new Map(corpus.problems.flatMap(problem => problem.cases.map(entry => [entry.id, { entry, criteria: problem.criteria }])));
const observations = (await readFile(path, 'utf8')).split(/\r?\n/u).filter(line => line.trim()).map(line => JSON.parse(line));
const seen = new Set();
const groups = new Map();
for (const row of observations) {
  const reference = expected.get(row?.id);
  if (!reference || seen.has(row.id)) throw new Error('Unknown or duplicate case ID in observations.');
  seen.add(row.id);
  const { entry, criteria } = reference;
  const scores = row.scores;
  if (!Array.isArray(scores) || scores.length !== criteria.length ||
      scores.some((score, i) => !Number.isFinite(score) || score < 0 || score > criteria[i].points)) {
    throw new Error(`Invalid criterion scores for ${entry.id}.`);
  }
  const totalDiff = scores.reduce((sum, score, i) => sum + score - entry.scores[i], 0);
  const criteriaDiff = scores.reduce((sum, score, i) => sum + Math.abs(score - entry.scores[i]), 0);
  for (const key of ['all', entry.kind]) {
    const group = groups.get(key) ?? { cases:0, exact:0, withinOne:0, absoluteTotalError:0, absoluteCriterionError:0, criteria:0, signedError:0 };
    group.cases++;
    if (criteriaDiff < 1e-9) group.exact++;
    if (Math.abs(totalDiff) <= 1) group.withinOne++;
    group.absoluteTotalError += Math.abs(totalDiff);
    group.absoluteCriterionError += criteriaDiff;
    group.criteria += scores.length;
    group.signedError += totalDiff;
    groups.set(key, group);
  }
}
if (seen.size !== expected.size) throw new Error(`Incomplete synthetic benchmark (${seen.size}/${expected.size} cases).`);
console.log(JSON.stringify(Object.fromEntries([...groups].map(([name, group]) => [name, {
  cases: group.cases, exactCriteria: group.exact, withinOnePoint: group.withinOne,
  totalMae: group.absoluteTotalError / group.cases, criterionMae: group.absoluteCriterionError / group.criteria,
  meanSignedError: group.signedError / group.cases,
}])), null, 2));
