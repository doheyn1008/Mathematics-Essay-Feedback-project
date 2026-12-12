import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { redactDirectIdentifiers } from '../lib/server/learning-privacy.ts';

const schema = 'qed-grading-correction-v1';
const fields = new Set(['schemaVersion', 'purpose', 'group', 'examType', 'problem', 'answer', 'correction', 'aiScores', 'teacherScores']);
const canonical = text => text.normalize('NFC').trim().replace(/\s+/gu, ' ');

function validateScores(scores) {
  return Array.isArray(scores) && scores.length > 0 && scores.length <= 100 && scores.every((row, index) =>
    row && Object.keys(row).length === 3 && row.item === index + 1 &&
    typeof row.maxScore === 'number' && row.maxScore >= 0.01 && row.maxScore <= 1000 &&
    typeof row.score === 'number' && row.score >= 0 && row.score <= row.maxScore
  );
}

function readSplit(jsonl, purpose) {
  return jsonl.split(/\r?\n/u).flatMap((line, index) => {
    if (!line.trim()) return [];
    const error = () => new Error(`${purpose} line ${index + 1}: invalid or unredacted export record`);
    let record;
    try { record = JSON.parse(line); } catch { throw error(); }
    if (!record || Object.keys(record).length !== fields.size || Object.keys(record).some(key => !fields.has(key)) ||
        record.schemaVersion !== schema || record.purpose !== purpose || !/^[a-f0-9]{64}$/u.test(record.group) ||
        (record.examType !== null && (typeof record.examType !== 'string' || !/^[a-z_]{1,40}$/u.test(record.examType))) ||
        !validateScores(record.aiScores) || !validateScores(record.teacherScores) ||
        record.aiScores.length !== record.teacherScores.length ||
        record.aiScores.some((row, i) => row.maxScore !== record.teacherScores[i].maxScore)) throw error();
    for (const [key, limit] of [['problem', 16000], ['answer', 16000], ['correction', 12000]]) {
      const value = record[key];
      if (typeof value !== 'string' || !value.trim() || value.length > limit || redactDirectIdentifiers(value) !== value.normalize('NFC')) throw error();
    }
    return [record];
  });
}

export function prepareGradingData(trainingJsonl, evaluationJsonl) {
  const training = readSplit(trainingJsonl, 'training');
  const evaluation = readSplit(evaluationJsonl, 'evaluation');
  if (!training.length || !evaluation.length) throw new Error('Provide a nonempty reviewed export for both splits.');
  const groups = new Set(training.map(row => row.group));
  const problems = new Set(training.map(row => canonical(row.problem)));
  if (evaluation.some(row => groups.has(row.group) || problems.has(canonical(row.problem)))) {
    throw new Error('Training and evaluation overlap by problem family or normalized problem text.');
  }
  function convert(records) {
    const seen = new Map();
    for (const row of records) {
      const key = JSON.stringify([canonical(row.problem), canonical(row.answer)]);
      const output = JSON.stringify({ scores: row.teacherScores, correction: canonical(row.correction) });
      if (seen.has(key) && seen.get(key).output !== output) throw new Error('Conflicting teacher corrections for the same problem and answer.');
      if (!seen.has(key)) seen.set(key, { output, row });
    }
    return [...seen.values()].map(({ row }) => ({
      input: { examType: row.examType, problem: row.problem, answer: row.answer,
        items: row.teacherScores.map(({ item, maxScore }) => ({ item, maxScore })) },
      expected: { scores: row.teacherScores, correction: row.correction },
    }));
  }
  const trainingRows = convert(training);
  const evaluationRows = convert(evaluation);
  return {
    training: trainingRows.map(({ input, expected }) => ({ messages: [
      { role: 'system', content: '제시된 수리논술 문제와 답안을 문항별로 채점하고 점수와 수정 근거를 JSON으로 제시하세요.' },
      { role: 'user', content: JSON.stringify(input) },
      { role: 'assistant', content: JSON.stringify(expected) },
    ] })),
    evaluation: evaluationRows,
    counts: { training: trainingRows.length, evaluation: evaluationRows.length,
      duplicatesRemoved: training.length + evaluation.length - trainingRows.length - evaluationRows.length },
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  try {
    const [trainPath, evalPath, outDir] = process.argv.slice(2);
    if (!trainPath || !evalPath || !outDir) throw new Error('Usage: node --experimental-strip-types scripts/prepare-grading-data.mjs TRAIN.jsonl EVAL.jsonl NEW_OUTPUT_DIRECTORY');
    const [train, evaluate] = await Promise.all([readFile(trainPath, 'utf8'), readFile(evalPath, 'utf8')]);
    const result = prepareGradingData(train, evaluate);
    await mkdir(outDir, { mode: 0o700 });
    const encode = rows => rows.map(row => JSON.stringify(row)).join('\n') + '\n';
    await Promise.all([
      writeFile(join(outDir, 'training.jsonl'), encode(result.training), { mode: 0o600, flag: 'wx' }),
      writeFile(join(outDir, 'evaluation.jsonl'), encode(result.evaluation), { mode: 0o600, flag: 'wx' }),
    ]);
    console.log(JSON.stringify(result.counts));
  } catch (error) {
    console.error(error instanceof Error && !('code' in error) ? error.message : 'Unable to read exports or write the new output directory.');
    process.exitCode = 1;
  }
}
