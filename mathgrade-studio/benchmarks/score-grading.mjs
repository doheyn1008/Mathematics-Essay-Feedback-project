import { readFile } from 'node:fs/promises';
import { parseArgs } from 'node:util';
import { loadProblems, scoreObservations } from './grading-benchmark.mjs';

const { values, positionals } = parseArgs({
  options: { v2: { type: 'boolean' }, strict: { type: 'boolean' } },
  allowPositionals: true,
});
if (positionals.length !== 1) throw new Error('Usage: node benchmarks/score-grading.mjs [--v2] [--strict] OBSERVATIONS.jsonl');
const problems = await loadProblems(values.v2 ? 'v2' : 'v1');
const lines = (await readFile(positionals[0], 'utf8')).split(/\r?\n/u);
const observations = [];
for (const [index, line] of lines.entries()) {
  if (!line.trim()) continue;
  try { observations.push(JSON.parse(line)); }
  catch { throw new Error(`Invalid JSON on line ${index + 1}.`); }
}
const report = scoreObservations(problems, observations);
console.log(JSON.stringify(report, null, 2));
if (values.strict && report.differences.length) process.exitCode = 1;
