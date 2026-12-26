#!/usr/bin/env node
// Unit tests for the pure answer/payload helpers inside the userscript.
// No network, no real account data: all values below are synthetic fixtures.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const source = readFileSync(join(root, 'userscript/xichuan-listening-assistant.user.js'), 'utf8');
const norm = (s) => String(s || '').replace(/\u00a0/g, ' ').trim();
const TYPE_OPTIONS = [[0, '选择题'], [1, '填缝题'], [3, '听写题']];
const batch = { chosenTypes: {} };

const start = source.indexOf('  function answersForChoice(test) {');
const end = source.indexOf('  async function submitCurrentDetail() {');
assert.ok(start >= 0 && end > start, 'pure helper block not found');
const chosenStart = source.indexOf('  function chosenTypeFor(task) {');
const chosenEnd = source.indexOf('  async function submitWorkItem(task, typeOverride) {');
assert.ok(chosenStart >= 0 && chosenEnd > chosenStart, 'chosenTypeFor helper not found');
const helperCode = source.slice(start, end) + '\n' + source.slice(chosenStart, chosenEnd);
const helpers = new Function('norm', 'TYPE_OPTIONS', 'batch', helperCode + '\nreturn { answersForChoice, answersForFill, answerForDictation, buildSubmitPayload, typeName, chosenTypeFor };')(norm, TYPE_OPTIONS, batch);

const detail = { id: '999', grade: '2' };
const test = {
  '0': [{ id: '100', answer: 'C' }, { id: '101', answer: 'a' }, { id: '102', answer: 'D' }],
  '1': { answer: 'repetitive manual labour,engaging,education-based' },
  '3': { body: 'Hello\u00a0world\r\nSecond line  ' }
};
const meta = { category: '2', is_task: '1', task_id: '443' };

const choice = helpers.buildSubmitPayload(detail, test, 0, meta);
assert.deepEqual(choice.body, { '100': 'C', '101': 'A', '102': 'D' });
assert.equal(choice.type, 0);
assert.equal(choice.w_id, '999');
assert.equal(choice.level, '2');
assert.equal(choice.category, '2');
assert.equal(choice.is_task, '1');
assert.equal(choice.task_id, '443');

const fill = helpers.buildSubmitPayload(detail, test, 1, meta);
assert.deepEqual(fill.body, ['repetitive manual labour', 'engaging', 'education-based']);
assert.equal(fill.type, 1);

const dictation = helpers.buildSubmitPayload(detail, test, 3, meta);
assert.equal(dictation.body, 'Hello world\r\nSecond line');
assert.equal(dictation.type, 3);

assert.equal(helpers.typeName(0), '选择题');
assert.equal(helpers.typeName(1), '填缝题');
assert.equal(helpers.typeName(3), '听写题');
assert.throws(() => helpers.buildSubmitPayload(detail, test, 2, meta), /暂不支持/);
assert.ok(choice.time < Math.floor(Date.now() / 1000), 'time should be in the past to avoid negative 用时');

// Each row keeps its own type. Unknown/empty selection falls back to the original task type.
batch.chosenTypes = { '77': 3, '78': 1 };
assert.equal(helpers.chosenTypeFor({ id: 77, type: 0 }), 3);
assert.equal(helpers.chosenTypeFor({ id: 78, type: 0 }), 1);
assert.equal(helpers.chosenTypeFor({ id: 79, type: 0 }), 0);
assert.equal(helpers.chosenTypeFor({ id: 80, type: 1 }), 1);
assert.equal(helpers.chosenTypeFor({ id: 81, type: 3 }), 3);
assert.equal(helpers.chosenTypeFor({ id: 82, type: 0 }), 0);

console.log('OK payload helpers: choice object, fill array, dictation text, and per-task type lookup');
