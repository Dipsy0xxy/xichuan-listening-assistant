#!/usr/bin/env node
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const scriptRel = 'userscript/xichuan-listening-assistant.user.js';
const scriptPath = join(root, scriptRel);
const source = readFileSync(scriptPath, 'utf8');
const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));

const metaMatch = source.match(/\/\/ ==UserScript==([\s\S]*?)\/\/ ==\/UserScript==/);
assert.ok(metaMatch, 'userscript metadata block is missing');
const meta = metaMatch[1];
const field = (name) => {
  const m = meta.match(new RegExp('^// @' + name + '\\s+(.+?)\\s*$', 'm'));
  return m && m[1];
};

assert.equal(field('name'), '习传听力助手（参考答案 + 全自动作业）');
assert.equal(field('namespace'), 'local.xichuan-listening-assistant');
assert.equal(field('version'), pkg.version, 'package.json version must match @version');
const grants = [...meta.matchAll(/^\/\/ @grant\s+(\S+)/gm)].map((m) => m[1]).sort();
assert.deepEqual(grants, ['GM_getValue', 'GM_setValue', 'GM_xmlhttpRequest'].sort(), 'expected Tampermonkey storage + HTTP grants only');
assert.equal(field('connect'), '*', 'API test endpoint is user-configured');
assert.equal(field('match'), 'https://ting.xichuanwh.com/*');
assert.ok(field('description'), '@description is required');
assert.equal(field('run-at'), 'document-idle');
assert.ok(field('noframes'), '@noframes is required');
assert.equal((meta.match(/^\/\/ @match /gm) || []).length, 1, 'only one @match is allowed');
assert.ok(!/^\/\/ @(require|resource|updateURL|downloadURL)\b/m.test(meta), 'no remote code or update URLs');

const allowedHosts = new Set(['ting.xichuanwh.com', 'hearing.xichuanwh.com', 'api.deepseek.com', 'api.openai.com', 'api.siliconflow.cn', 'dashscope.aliyuncs.com', 'openrouter.ai']);
const urls = [...source.matchAll(/https?:\/\/[^\s'"`)]+/g)].map((m) => m[0].replace(/[;,]+$/, ''));
for (const u of urls) {
  const host = new URL(u).hostname;
  assert.ok(allowedHosts.has(host), 'unexpected external URL: ' + u);
}

for (const marker of ['async function startBatch()', 'async function submitWorkItem(task, typeOverride)', 'async function loadWorklist()', 'function renderWorklist()', 'async function submitCurrentDetail()', 'function chosenTypeFor(task)', 'function renderApiSettings()', 'async function testApiConnection()', 'function loadApiSettings()']) {
  assert.ok(source.includes(marker), 'missing expected code entry: ' + marker);
}

for (const marker of ["const TYPE_OPTIONS = [[0, '选择题'], [1, '填缝题'], [3, '听写题']];", "el('select', 'type-select')", 'batch.chosenTypes[key] = Number(sel.value)', 'await submitWorkItem(task, chosenType)']) {
  assert.ok(source.includes(marker), 'missing per-task question type feature: ' + marker);
}

for (const marker of ['GM_getValue(API_STORE_KEY', 'GM_setValue(API_STORE_KEY', "gmApiRequest('GET', base + '/models', key)"]) {
  assert.ok(source.includes(marker), 'missing API settings feature: ' + marker);
}

assert.ok(!/\blocalStorage\.setItem\s*\(\s*['"](?:token|userInfo|rememberMe)['"]/.test(source), 'userscript must not persist credentials');
assert.ok(!/\beval\s*\(|\bnew Function\s*\(/.test(source), 'dynamic code execution is not allowed');
assert.ok(!/\b(?:fetch|XMLHttpRequest)\s*\(\s*['"]https?:/.test(source), 'use the API_ORIGIN constant for requests');

execFileSync(process.execPath, ['--check', scriptPath], { stdio: 'inherit' });

for (const rel of ['README.md', 'LICENSE', 'CHANGELOG.md', 'docs/USAGE.md', 'docs/VERIFICATION.md', 'docs/images/worklist-checked.png', 'docs/images/worklist-progress.png', 'docs/images/worklist-types.png', 'docs/images/api-settings.png']) {
  assert.ok(existsSync(join(root, rel)), 'missing public repository file: ' + rel);
}

console.log(`OK ${scriptRel} v${pkg.version}: metadata, syntax, scope and public files verified`);
