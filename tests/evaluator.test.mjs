import test from 'node:test';
import assert from 'node:assert/strict';
import { questions } from '../data/questions.mjs';
import { deterministicEvaluate, validateEvaluation } from '../lib/evaluator.mjs';

const get = (id) => questions.find((item) => item.id === id);

test('grades multiple choice deterministically', () => {
  assert.equal(deterministicEvaluate(get('voltage-unit'), 'Volt').result, 'correct');
});

test('accepts numerical answers inside tolerance with a unit', () => {
  assert.equal(deterministicEvaluate(get('ohms-law'), '3.01 A').result, 'correct');
});

test('marks a concept answer partially correct when concepts are missing', () => {
  const result = deterministicEvaluate(get('plc-ladder-logic'), 'The NC contact acts as a stop').result;
  assert.equal(result, 'partially_correct');
});

test('keeps open answers as needs review when no required concept matches', () => {
  const result = deterministicEvaluate(get('vfd-energy-saving'), 'It changes').result;
  assert.equal(result, 'needs_review');
});

test('grades matching answers deterministically', () => {
  const q = get('matching-units');
  assert.equal(deterministicEvaluate(q, { Voltage: 'Volt', Current: 'Ampere', Power: 'Watt', Frequency: 'Hertz' }).result, 'correct');
});

test('rejects malformed semantic evaluator output', () => {
  assert.equal(validateEvaluation({ result: 'correct', score: 130, confidence: 2 }), null);
});

test('generic multi-select grading never grants duplicate credit or an invalid score', () => {
  const q = { questionType: 'multiple_correct', correctAnswer: ['Alpha', 'Beta'] };
  assert.equal(deterministicEvaluate(q, ['Alpha', 'Beta']).score, 100);
  assert.equal(deterministicEvaluate(q, ['Alpha']).score, 50);
  for (const duplicate of [['Alpha', 'Alpha'], ['Alpha', 'Alpha', 'Alpha'], ['Alpha', 'Beta', 'Alpha']]) {
    const result = deterministicEvaluate(q, duplicate);
    assert.equal(result.result, 'needs_review');
    assert.equal(result.score, 0);
  }
  assert.equal(deterministicEvaluate({ ...q, correctAnswer: [] }, ['Alpha']).result, 'needs_review');
});

test('boolean false is a valid submitted answer, while blank responses require review', () => {
  const q = { questionType: 'true_false', correctAnswer: false };
  assert.equal(deterministicEvaluate(q, false).result, 'correct');
  assert.equal(deterministicEvaluate(q, true).result, 'incorrect');
  assert.equal(deterministicEvaluate(q, '   ').result, 'needs_review');
});

test('numerical practice validates one number and optional stated unit, without guessing', () => {
  const q = { questionType: 'numerical', correctAnswer: 3, unit: 'units', tolerance: 0.02 };
  assert.equal(deterministicEvaluate(q, '3').result, 'correct');
  assert.equal(deterministicEvaluate(q, '3.01 units').result, 'correct');
  assert.equal(deterministicEvaluate(q, '3,01 units').result, 'correct');
  for (const value of ['not 3', '3 different', '3 and 4', 'abc3', '3 units extra']) {
    assert.equal(deterministicEvaluate(q, value).result, 'needs_review');
  }
  assert.equal(deterministicEvaluate({ ...q, correctAnswer: null }, '3').result, 'needs_review');
});

test('generic structured answers cannot earn full credit with empty keys or extra entries', () => {
  for (const questionType of ['matching', 'classification']) {
    const expected = { A: 'One', B: 'Two' };
    const q = { questionType, correctAnswer: expected };
    assert.equal(deterministicEvaluate(q, { A: 'One', B: 'Two' }).result, 'correct');
    assert.equal(deterministicEvaluate(q, { A: 'One', B: '' }).score, 50);
    assert.equal(deterministicEvaluate(q, { A: 'One', B: 'Two', extra: 'Unexpected' }).result, 'needs_review');
    assert.equal(deterministicEvaluate({ ...q, correctAnswer: {} }, {}).result, 'needs_review');
    assert.notEqual(deterministicEvaluate(q, Object.create(expected)).result, 'correct');
  }
  const order = { questionType: 'ordering', correctAnswer: ['A', 'B'] };
  assert.equal(deterministicEvaluate(order, ['A', 'B', 'extra']).result, 'needs_review');
  assert.equal(deterministicEvaluate({ ...order, correctAnswer: [] }, ['A']).result, 'needs_review');
});
