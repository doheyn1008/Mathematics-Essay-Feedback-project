import assert from 'node:assert/strict';
import { test } from 'node:test';
import { prepareGradingData } from '../scripts/prepare-grading-data.mjs';

const scores = [{ item: 1, score: 8, maxScore: 10 }];
const row = (purpose, values = {}) => ({
  schemaVersion: 'qed-grading-correction-v1', purpose, group: (purpose === 'training' ? 'a' : 'b').repeat(64),
  examType: 'essay', problem: purpose === 'training' ? '합성 문제 A' : '합성 문제 B',
  answer: '합성 답안', correction: '합성 기준에 따라 근거를 보강한다.', aiScores: scores, teacherScores: scores, ...values,
});
const lines = (...rows) => rows.map(entry => JSON.stringify(entry)).join('\n');

test('offline grading export converts each split, excludes provenance and removes duplicates', () => {
  const train = row('training');
  const result = prepareGradingData(lines(train, {...train, answer:'합성  답안'}), lines(row('evaluation')));
  assert.deepEqual(result.counts, { training: 1, evaluation: 1, duplicatesRemoved: 1 });
  assert.deepEqual(result.training[0].messages.map(message => message.role), ['system','user','assistant']);
  assert.deepEqual(JSON.parse(result.training[0].messages[2].content).scores, scores);
  assert.equal(result.evaluation[0].input.problem, '합성 문제 B');
  assert.doesNotMatch(JSON.stringify(result), /aiScores|group|schemaVersion/u);
});

test('offline grading export rejects cross-split overlap, wrong consent purpose, PII and conflicting scores', () => {
  const train = row('training'), evaluate = row('evaluation');
  const run = (training, evaluation) => prepareGradingData(lines(...training), lines(...evaluation));
  assert.throws(() => run([train], [{ ...evaluate, group:train.group }]), /overlap/u);
  assert.throws(() => run([train], [{ ...evaluate, problem:'합성  문제 A' }]), /overlap/u);
  assert.throws(() => run([train], [train]), /invalid/u);
  assert.throws(() => run([{ ...train, answer:'synthetic@example.test' }], [evaluate]), /unredacted/u);
  assert.throws(() => run([train], [{ ...evaluate, studentId:'synthetic-identifier' }]), /invalid/u);
  assert.throws(() => run([train, {...train, correction:'다른 수정 근거'}], [evaluate]), /Conflicting/u);
  assert.throws(() => run([{ ...train, teacherScores:[{item:1,score:10,maxScore:11}] }], [evaluate]), /invalid/u);
});
