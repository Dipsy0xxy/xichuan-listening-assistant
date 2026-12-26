// ==UserScript==
// @name         习传听力助手（参考答案 + 全自动作业）
// @namespace    local.xichuan-listening-assistant
// @version      2.2.0
// @description  在习传英语听力展示参考答案；作业列表可逐篇选题型自动提交；新增 OpenAI 兼容大模型 API 设置窗口。
// @match        https://ting.xichuanwh.com/*
// @run-at       document-idle
// @noframes
// @grant        GM_getValue
// @grant        GM_setValue
// @grant        GM_xmlhttpRequest
// @connect      *
// ==/UserScript==

(function () {
  'use strict';

  const ROOT_ID = 'xlr-assistant-root';
  const API_ORIGIN = 'https://hearing.xichuanwh.com';
  const COLOR = { ink: '#13212b', muted: '#5f6b76', line: '#dce4e8', bg: '#ffffff', soft: '#f3f7f8', accent: '#0f766e', good: '#087443', goodBg: '#e8f6ee', warn: '#9a5b00', warnBg: '#fff4dd' };
  const TYPE_OPTIONS = [[0, '选择题'], [1, '填缝题'], [3, '听写题']];
  const API_STORE_KEY = 'xlr-api-settings-v1';
  const API_PRESETS = [
    { id: 'deepseek', label: 'DeepSeek', baseUrl: 'https://api.deepseek.com/v1', model: 'deepseek-chat' },
    { id: 'openai', label: 'OpenAI', baseUrl: 'https://api.openai.com/v1', model: 'gpt-4o-mini' },
    { id: 'siliconflow', label: '硅基流动 SiliconFlow', baseUrl: 'https://api.siliconflow.cn/v1', model: '' },
    { id: 'dashscope', label: '阿里云百炼 DashScope', baseUrl: 'https://dashscope.aliyuncs.com/compatible-mode/v1', model: '' },
    { id: 'openrouter', label: 'OpenRouter', baseUrl: 'https://openrouter.ai/api/v1', model: '' },
    { id: 'custom', label: '自定义（OpenAI 兼容）', baseUrl: '', model: '' }
  ];
  const apiCfg = {
    open: false, loaded: false, preset: 'deepseek', baseUrl: 'https://api.deepseek.com/v1', model: 'deepseek-chat',
    apiKey: '', showKey: false, testing: false, message: '', error: '', models: []
  };

  let state = { open: false, loading: false, error: '', detail: null, test: null, questionTypes: null, active: '0', requestId: 0, submitting: false, submitMessage: '', submitError: '' };
  const batch = {
    taskId: '', tasks: [], loading: false, error: '', selected: new Set(),
    running: false, stopRequested: false, currentKey: '', results: {}, logs: [],
    summary: null, runQueue: [], fetchSeq: 0, chosenTypes: {}
  };

  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const norm = (s) => String(s || '').replace(/\u00a0/g, ' ').trim();

  function gradeInfo(detail) {
    return [detail && detail.grade_text, detail && detail.tid_text].filter(Boolean).join(' · ') || '习传英语听力';
  }

  function getHashQuery() {
    const hash = location.hash || '';
    const at = hash.indexOf('?');
    return new URLSearchParams(at >= 0 ? hash.slice(at + 1) : '');
  }

  function isDetailPage() {
    return location.hash.startsWith('#/articldetail') && !!getHashQuery().get('id');
  }

  function isWorklistPage() {
    return location.hash.startsWith('#/worklist') && !!getHashQuery().get('task_id');
  }

  function htmlToText(html) {
    try {
      const doc = new DOMParser().parseFromString(String(html || ''), 'text/html');
      return norm(doc.body ? doc.body.textContent : '');
    } catch (e) {
      return norm(String(html || '').replace(/<[^>]+>/g, ' '));
    }
  }

  function el(tag, cls, text) {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text !== undefined) n.textContent = text;
    return n;
  }

  function makeRoot() {
    let old = document.getElementById(ROOT_ID);
    if (old) old.remove();
    const host = document.createElement('div');
    host.id = ROOT_ID;
    const shadow = host.attachShadow({ mode: 'open' });
    const style = document.createElement('style');
    style.textContent = `
      :host { all: initial; }
      * { box-sizing: border-box; }
      .wrap { position: fixed; right: 18px; bottom: 20px; z-index: 2147483600; font: 13px/1.5 "Microsoft YaHei UI", "Segoe UI", "PingFang SC", Arial, sans-serif; color: ${COLOR.ink}; }
      .open-btn { display: none; align-items: center; gap: 8px; border: 0; border-radius: 999px; padding: 11px 16px; background: ${COLOR.accent}; color: #fff; font-size: 14px; font-weight: 700; cursor: pointer; box-shadow: 0 8px 26px rgba(15, 118, 110, .32); }
      .wrap.closed .open-btn { display: inline-flex; }
      .panel { width: 430px; max-width: calc(100vw - 36px); max-height: calc(100vh - 40px); display: flex; flex-direction: column; overflow: hidden; border-radius: 16px; border: 1px solid #c9ddd9; background: ${COLOR.bg}; box-shadow: 0 18px 56px rgba(14, 44, 51, .24); }
      .wrap.closed .panel { display: none; }
      .head { padding: 12px 14px 10px; background: linear-gradient(135deg, #0b6b63, #149186); color: #fff; }
      .head-row { display: flex; align-items: center; gap: 8px; }
      .head h2 { margin: 0; flex: 1; font-size: 15px; line-height: 22px; font-weight: 800; letter-spacing: .2px; }
      .icon-btn { border: 0; border-radius: 7px; width: 28px; height: 26px; background: rgba(255,255,255,.18); color: #fff; font-size: 16px; line-height: 24px; cursor: pointer; }
      .icon-btn:hover { background: rgba(255,255,255,.32); }
      .badge { display: inline-block; margin-top: 7px; padding: 2px 8px; border-radius: 999px; background: rgba(7, 46, 44, .28); font-size: 11px; }
      .head .sub { margin-top: 6px; font-size: 12px; opacity: .9; overflow-wrap: anywhere; }
      .body { overflow: auto; padding: 12px 14px 14px; }
      .tabs { display: flex; gap: 6px; margin-bottom: 10px; }
      .tab { flex: 1; border: 1px solid ${COLOR.line}; border-radius: 9px; padding: 7px 4px; background: #fff; color: ${COLOR.muted}; font-size: 12px; font-weight: 700; cursor: pointer; white-space: nowrap; }
      .tab.active { border-color: ${COLOR.accent}; background: ${COLOR.accent}; color: #fff; }
      .tab:disabled { opacity: .45; cursor: default; }
      .notice { border-radius: 9px; padding: 8px 10px; margin-bottom: 10px; font-size: 12px; color: ${COLOR.muted}; background: ${COLOR.soft}; }
      .notice.warn { color: ${COLOR.warn}; background: ${COLOR.warnBg}; }
      .notice.err { color: #a12727; background: #fdecec; }
      .card { border: 1px solid ${COLOR.line}; border-radius: 11px; padding: 10px 11px; margin-bottom: 9px; background: #fff; }
      .qtitle { margin: 0 0 6px; font-size: 13px; font-weight: 650; white-space: pre-wrap; overflow-wrap: anywhere; }
      .qnum { display: inline-block; min-width: 20px; color: ${COLOR.accent}; font-weight: 800; }
      .opt { display: flex; gap: 7px; align-items: flex-start; margin: 3px 0; padding: 3px 6px; border-radius: 6px; color: #2d3b45; }
      .opt .letter { font-weight: 750; min-width: 15px; }
      .opt.correct { background: ${COLOR.goodBg}; color: ${COLOR.good}; font-weight: 750; }
      .opt .mark { margin-left: auto; font-size: 11px; white-space: nowrap; }
      .answerbar { display: flex; align-items: center; flex-wrap: wrap; gap: 8px; margin: 7px 0 2px; }
      .answer { background: ${COLOR.goodBg}; color: ${COLOR.good}; border-radius: 7px; padding: 3px 9px; font-weight: 800; font-size: 13px; }
      .meta { color: ${COLOR.muted}; font-size: 12px; }
      details { margin-top: 6px; font-size: 12px; color: ${COLOR.muted}; }
      summary { cursor: pointer; user-select: none; color: ${COLOR.accent}; }
      .analysis { margin: 6px 0 0; white-space: pre-wrap; overflow-wrap: anywhere; color: #3e4b55; }
      .fill-list { margin: 4px 0 0; padding-left: 22px; }
      .fill-list li { margin: 3px 0; font-weight: 650; overflow-wrap: anywhere; }
      .pre { margin: 6px 0 0; white-space: pre-wrap; overflow-wrap: anywhere; font: 13px/1.65 "Microsoft YaHei UI", "Segoe UI", Arial, sans-serif; color: #20323d; }
      .row-actions { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 8px; }
      .small-btn { border: 1px solid ${COLOR.line}; border-radius: 7px; background: #fff; color: ${COLOR.accent}; padding: 4px 8px; font-size: 12px; cursor: pointer; }
      .small-btn:hover { background: ${COLOR.soft}; }
      .loading { color: ${COLOR.muted}; font-size: 13px; padding: 8px 2px; }
      .foot { margin-top: 8px; padding-top: 8px; border-top: 1px dashed ${COLOR.line}; font-size: 11px; color: ${COLOR.muted}; }
      .hidden { display: none !important; }
      .batch-actions { display: flex; flex-wrap: wrap; gap: 6px; margin: 8px 0; }
      .btn { border: 1px solid ${COLOR.line}; border-radius: 8px; background: #fff; color: ${COLOR.accent}; padding: 6px 9px; font-size: 12px; font-family: inherit; cursor: pointer; }
      .btn:hover:not(:disabled) { background: ${COLOR.soft}; }
      .btn:disabled { opacity: .45; cursor: default; }
      .btn.primary { border-color: ${COLOR.accent}; background: ${COLOR.accent}; color: #fff; font-weight: 750; }
      .btn.primary:hover:not(:disabled) { background: #0b645d; }
      .btn.danger { border-color: #e5b0aa; background: #fff2f0; color: #a12727; }
      .notice.ok { color: ${COLOR.good}; background: ${COLOR.goodBg}; }
      .task-list { border: 1px solid ${COLOR.line}; border-radius: 10px; overflow: hidden; margin-top: 8px; }
      .task-row { display: flex; align-items: flex-start; gap: 8px; padding: 8px 9px; border-bottom: 1px solid #e7eef0; }
      .task-row:last-child { border-bottom: 0; }
      .task-row:hover { background: ${COLOR.soft}; }
      .task-row.is-done { opacity: .62; }
      .task-row.is-running { background: #eff8ff; }
      .task-row input[type="checkbox"] { flex: none; margin: 3px 0 0; width: 16px; height: 16px; accent-color: ${COLOR.accent}; cursor: pointer; }
      .type-select { flex: none; margin-top: 1px; max-width: 78px; padding: 3px 4px; border: 1px solid ${COLOR.line}; border-radius: 7px; background: #fff; color: ${COLOR.ink}; font-family: inherit; font-size: 11.5px; cursor: pointer; }
      .type-select:disabled { opacity: .62; cursor: default; }
      .task-main { flex: 1; min-width: 0; }
      .task-title { font-size: 12.5px; line-height: 1.45; font-weight: 650; overflow-wrap: anywhere; }
      .task-meta { margin-top: 2px; font-size: 11px; color: ${COLOR.muted}; }
      .task-status { flex: none; margin-left: 2px; padding: 1px 6px; border-radius: 999px; font-size: 11px; white-space: nowrap; }
      .task-status.todo { color: ${COLOR.muted}; background: #f1f4f6; }
      .task-status.ok { color: ${COLOR.good}; background: ${COLOR.goodBg}; }
      .task-status.run { color: #165dff; background: #e6f0ff; }
      .task-status.err { color: #a12727; background: #fdecec; }
      .progress-outer { height: 8px; border-radius: 999px; background: #e6eef0; overflow: hidden; margin: 6px 0; }
      .progress-inner { height: 100%; background: linear-gradient(90deg, #0f766e, #11a394); transition: width .2s; }
      .progress-text { font-size: 12px; color: ${COLOR.muted}; margin-bottom: 2px; }
      .log { margin-top: 8px; padding: 6px 8px; max-height: 115px; overflow: auto; border-radius: 8px; background: #f5f8fa; color: #314550; font: 11.5px/1.5 Consolas, monospace; white-space: pre-wrap; overflow-wrap: anywhere; }
      .api-btn { width: auto; padding: 0 8px; font-size: 11px; font-weight: 750; letter-spacing: .3px; }
      .api-form { display: flex; flex-direction: column; gap: 9px; }
      .api-field { display: flex; flex-direction: column; gap: 3px; color: ${COLOR.ink}; font-size: 12px; font-weight: 650; }
      .api-input { width: 100%; border: 1px solid ${COLOR.line}; border-radius: 8px; padding: 7px 8px; background: #fff; color: ${COLOR.ink}; font-family: inherit; font-size: 12.5px; }
      .api-input:focus { outline: 2px solid #9ad5ce; outline-offset: 0; border-color: ${COLOR.accent}; }
      .api-input:disabled { background: ${COLOR.soft}; color: ${COLOR.muted}; }
      .api-key-row { display: flex; gap: 6px; }
      .api-key-row .api-input { flex: 1; min-width: 0; }
      .api-hint { font-size: 11px; line-height: 1.55; color: ${COLOR.muted}; font-weight: 400; }
      .api-status { white-space: pre-wrap; overflow-wrap: anywhere; }
      .api-actions { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 2px; }
      @media (max-width: 520px) { .wrap { right: 8px; bottom: 8px; } .panel { width: calc(100vw - 16px); max-height: 80vh; } }
    `;
    shadow.appendChild(style);
    const wrap = el('div', 'wrap closed');
    const openBtn = el('button', 'open-btn', '🎧 习传听力参考');
    openBtn.type = 'button';
    openBtn.title = '展开习传听力助手面板';
    const panel = el('section', 'panel');
    panel.setAttribute('aria-label', '习传听力助手');
    const head = el('div', 'head');
    const headRow = el('div', 'head-row');
    const h2 = el('h2', '', '🎧 习传听力 · 参考答案');
    const apiBtn = el('button', 'icon-btn api-btn', 'API'); apiBtn.type = 'button'; apiBtn.title = '大模型 API 设置';
    const refreshBtn = el('button', 'icon-btn', '↻'); refreshBtn.type = 'button'; refreshBtn.title = '重新读取当前页答案';
    const minBtn = el('button', 'icon-btn', '—'); minBtn.type = 'button'; minBtn.title = '收起面板';
    headRow.append(h2, apiBtn, refreshBtn, minBtn);
    const badge = el('div', 'badge', '参考答案 · 自动作答 · 作业批量提交');
    const sub = el('div', 'sub', '');
    head.append(headRow, badge, sub);
    const body = el('div', 'body');
    panel.append(head, body);
    wrap.append(openBtn, panel);
    shadow.appendChild(wrap);

    const ui = { wrap, openBtn, panel, head, h2, apiBtn, refreshBtn, minBtn, sub, badge, body };
    openBtn.addEventListener('click', () => {
      state.open = true; ui.wrap.classList.remove('closed');
      if (isWorklistPage()) { if (!batch.tasks.length && !batch.loading) loadWorklist(); else render(); }
      else if (isDetailPage()) { if (!state.detail && !state.loading) refresh(); else render(); }
    });
    minBtn.addEventListener('click', () => { state.open = false; ui.wrap.classList.add('closed'); });
    apiBtn.addEventListener('click', () => {
      if (!apiCfg.loaded) loadApiSettings();
      apiCfg.open = true; state.open = true; ui.wrap.classList.remove('closed'); render();
    });
    refreshBtn.addEventListener('click', () => {
      if (apiCfg.open) { loadApiSettings(); render(); }
      else if (isWorklistPage()) loadWorklist();
      else if (isDetailPage()) refresh(true);
    });
    document.documentElement.appendChild(host);
    return ui;
  }

  let ui = null;
  let scheduled = 0;
  let scheduledWork = 0;

  function ensureUi() {
    if (ui) return ui;
    ui = makeRoot();
    return ui;
  }

  function defaultTab(test) {
    const activeSite = document.querySelector('.article_question_type_active');
    const label = norm(activeSite && activeSite.textContent);
    if (label.includes('填缝') || label.includes('填空')) return '1';
    if (label.includes('听写')) return '3';
    if (test && test['0']) return '0';
    return test ? Object.keys(test)[0] || '0' : '0';
  }

  function copyText(text) {
    if (!text) return;
    const fallback = () => {
      try {
        const ta = document.createElement('textarea');
        ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0';
        document.body.appendChild(ta); ta.select(); document.execCommand('copy'); ta.remove();
      } catch (e) {}
    };
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).catch(fallback);
      else fallback();
    } catch (e) { fallback(); }
  }

  // ---- 站点接口（只发送页面本身使用的请求） ----
  async function apiJson(path, method, body) {
    const token = localStorage.getItem('token') || '';
    if (!token) throw new Error('当前页面没有登录 token，请先登录。');
    const opts = {
      method: method || 'GET',
      headers: { token: token, Accept: 'application/json' },
      credentials: 'omit', cache: 'no-store'
    };
    if (body !== undefined) { opts.headers['Content-Type'] = 'application/json'; opts.body = JSON.stringify(body); }
    let r;
    try { r = await fetch(API_ORIGIN + path, opts); }
    catch (e) { throw new Error('网络请求失败：' + (e && e.message ? e.message : String(e))); }
    const text = await r.text();
    let j = null;
    try { j = JSON.parse(text); } catch (e) {}
    if (!r.ok) throw new Error('接口请求失败（HTTP ' + r.status + '）' + (j && j.msg ? '：' + j.msg : ''));
    if (!j) throw new Error('接口返回不是 JSON');
    if (j.code === 401) throw new Error(j.msg || '登录已过期');
    return j;
  }

  function answersForChoice(test) {
    const list = Array.isArray(test && test['0']) ? test['0'] : [];
    if (!list.length) throw new Error('接口没有返回选择题答案。');
    const body = {};
    list.forEach((q, i) => {
      const a = norm(q.answer).toUpperCase().replace(/[^A-Z]/g, '');
      if (a.length !== 1) throw new Error('第 ' + (i + 1) + ' 题没有唯一的标准答案字母。');
      body[String(q.id)] = a;
    });
    return body;
  }

  function answersForFill(test) {
    const f = test && test['1'];
    const arr = f && f.answer ? String(f.answer).split(/[,，]/).map((s) => s.trim()).filter(Boolean) : [];
    if (!arr.length) throw new Error('接口没有返回填缝题答案。');
    return arr;
  }

  function answerForDictation(test) {
    const d = test && test['3'];
    const s = norm(d && (d.body || d.content));
    if (!s) throw new Error('接口没有返回听写原文。');
    return s;
  }

  function buildSubmitPayload(detail, test, type, meta) {
    let body;
    if (type === 0) body = answersForChoice(test);
    else if (type === 1) body = answersForFill(test);
    else if (type === 3) body = answerForDictation(test);
    else throw new Error('暂不支持这个题型：' + type);
    return {
      body: body,
      w_id: detail.id,
      type: type,
      level: detail.grade,
      // The site computes 用时 as (server time - this timestamp). A value from the
      // exact submit instant can go slightly negative because of clock skew; use a
      // realistic session start a couple of minutes earlier instead.
      time: Math.floor(Date.now() / 1000) - 120,
      category: meta.category,
      is_task: meta.is_task,
      task_id: meta.task_id
    };
  }

  function siteQuestionType() {
    const a = document.querySelector('.article_question_type_active');
    const t = norm(a && a.textContent);
    if (t.includes('填缝') || t.includes('填空')) return 1;
    if (t.includes('听写')) return 3;
    if (t.includes('选择')) return 0;
    const v = getHashQuery().get('type');
    return v === '1' ? 1 : v === '3' ? 3 : 0;
  }

  function typeName(type) {
    return type === 0 ? '选择题' : type === 1 ? '填缝题' : type === 3 ? '听写题' : '题型 ' + type;
  }

  async function submitCurrentDetail() {
    if (state.submitting || !state.detail || !state.test) return;
    const q = getHashQuery();
    const type = siteQuestionType();
    state.active = String(type);
    let payload;
    try {
      payload = buildSubmitPayload(state.detail, state.test, type, {
        category: q.get('category') || '2', is_task: q.get('is_task') || '0', task_id: q.get('task_id') || '0'
      });
    } catch (e) {
      state.submitError = (e && e.message) ? e.message : String(e); render(); return;
    }
    state.submitting = true; state.submitMessage = ''; state.submitError = ''; render();
    try {
      const res = await apiJson('/api/listen/submit', 'POST', payload);
      if (!res.code) throw new Error(res.msg || '提交失败');
      state.submitting = false; state.submitMessage = '已提交' + typeName(type) + '：' + (res.msg || '提交成功'); render();
      await refresh();
    } catch (e) {
      state.submitting = false;
      state.submitError = '提交失败（' + typeName(type) + '）：' + ((e && e.message) ? e.message : String(e));
      render();
    }
  }

  function chosenTypeFor(task) {
    const chosen = Number(batch.chosenTypes[String(task.id)]);
    if (TYPE_OPTIONS.some(([value]) => value === chosen)) return chosen;
    const original = Number(task.type);
    return TYPE_OPTIONS.some(([value]) => value === original) ? original : 0;
  }

  async function submitWorkItem(task, typeOverride) {
    const taskId = batch.taskId || getHashQuery().get('task_id') || '';
    const detailPath = '/api/listen/detail?id=' + encodeURIComponent(task.wid) + '&student_id=0';
    const detailResp = await apiJson(detailPath);
    if (!detailResp || !detailResp.code || !detailResp.data || !detailResp.data.data) throw new Error((detailResp && detailResp.msg) || '详情读取失败');
    const type = typeOverride == null ? chosenTypeFor(task) : Number(typeOverride);
    if (!TYPE_OPTIONS.some(([value]) => value === type)) throw new Error('不支持这个题型：' + type);
    const payload = buildSubmitPayload(detailResp.data.data, detailResp.data.test || {}, type, { category: '2', is_task: '1', task_id: String(taskId) });
    const res = await apiJson('/api/listen/submit', 'POST', payload);
    if (!res.code) throw new Error(res.msg || '提交失败');
    return res;
  }

  async function loadWorklist() {
    ensureUi();
    state.open = true; ui.wrap.classList.remove('closed');
    const taskId = getHashQuery().get('task_id') || '';
    if (!taskId) { batch.error = '当前页面没有作业任务 id。'; render(); return; }
    if (batch.running) { render(); return; }
    if (batch.taskId !== taskId) {
      batch.taskId = taskId; batch.tasks = []; batch.selected.clear(); batch.results = {}; batch.logs = [];
      batch.summary = null; batch.runQueue = []; batch.currentKey = ''; batch.chosenTypes = {};
    }
    const my = ++batch.fetchSeq;
    batch.loading = true; batch.error = ''; render();
    try {
      const j = await apiJson('/api/student/workList?page=1&pageSize=100&task_id=' + encodeURIComponent(taskId));
      if (my !== batch.fetchSeq) return;
      if (!j.code || !j.data || !Array.isArray(j.data.list)) throw new Error((j && j.msg) || '作业列表返回异常');
      batch.tasks = j.data.list.map((raw) => Object.assign({}, raw));
      for (const t of batch.tasks) {
        const key = String(t.id);
        if (!Object.prototype.hasOwnProperty.call(batch.chosenTypes, key)) {
          const original = Number(t.type);
          batch.chosenTypes[key] = TYPE_OPTIONS.some(([value]) => value === original) ? original : 0;
        }
      }
      const stillOpen = new Set(batch.tasks.filter((t) => Number(t.status) !== 1).map((t) => String(t.id)));
      for (const key of Array.from(batch.selected)) if (!stillOpen.has(key)) batch.selected.delete(key);
      batch.loading = false; render();
    } catch (e) {
      if (my !== batch.fetchSeq) return;
      batch.loading = false;
      batch.error = '读取作业列表失败：' + ((e && e.message) ? e.message : String(e));
      render();
    }
  }

  async function startBatch() {
    if (batch.running || batch.loading) return;
    const runQueue = batch.tasks
      .filter((t) => batch.selected.has(String(t.id)) && Number(t.status) !== 1)
      .map((t) => String(t.id));
    if (!runQueue.length) return;
    batch.running = true; batch.stopRequested = false; batch.runQueue = runQueue;
    batch.results = {}; batch.logs = []; batch.summary = null; batch.currentKey = '';
    runQueue.forEach((key) => { batch.results[key] = { state: 'pending' }; });
    render();
    let ok = 0, fail = 0;
    const typeCounts = { 0: 0, 1: 0, 3: 0 };
    for (let i = 0; i < runQueue.length; i++) {
      if (batch.stopRequested) break;
      if (!isWorklistPage()) { batch.logs.push('页面已离开作业列表，已停止。'); break; }
      const key = runQueue[i];
      const task = batch.tasks.find((t) => String(t.id) === key);
      if (!task) { batch.logs.push('跳过找不到的作业项：' + key); continue; }
      const chosenType = chosenTypeFor(task);
      batch.currentKey = key;
      batch.results[key] = { state: 'running', type: chosenType };
      render();
      try {
        const res = await submitWorkItem(task, chosenType);
        ok++;
        typeCounts[chosenType]++;
        batch.results[key] = { state: 'ok', type: chosenType, msg: res.msg || '提交成功' };
        task.status = 1;
        batch.selected.delete(key);
        batch.logs.push('✓ ' + (i + 1) + '/' + runQueue.length + ' [' + typeName(chosenType) + '] ' + task.title + ' — ' + (res.msg || '提交成功'));
      } catch (e) {
        fail++;
        const msg = (e && e.message) ? e.message : String(e);
        batch.results[key] = { state: 'error', type: chosenType, msg: msg };
        batch.logs.push('✗ ' + (i + 1) + '/' + runQueue.length + ' [' + typeName(chosenType) + '] ' + task.title + ' — ' + msg);
      }
      if (isWorklistPage()) render(); else break;
      await sleep(300);
    }
    batch.running = false; batch.stopRequested = false; batch.currentKey = '';
    batch.summary = { total: runQueue.length, ok: ok, fail: fail, stopped: (ok + fail) < runQueue.length, typeCounts: typeCounts };
    render();
    if (isWorklistPage()) await loadWorklist();
  }

  function renderWorklist() {
    if (!ui) return;
    const keepScroll = ui.body.scrollTop;
    ui.h2.textContent = '🎧 习传听力 · 全自动作业';
    ui.badge.textContent = '勾选 → 自动作答 → 自动提交 → 更新进度';
    const taskId = getHashQuery().get('task_id') || batch.taskId || '';
    ui.sub.textContent = '作业任务 ' + taskId + (batch.tasks.length ? ' · 共 ' + batch.tasks.length + ' 篇' : '');
    ui.body.textContent = '';
    if (batch.error) ui.body.append(el('div', 'notice err', batch.error));
    if (batch.loading) ui.body.append(el('div', 'loading', '正在读取作业列表…'));
    if (!batch.tasks.length) {
      if (!batch.loading && !batch.error) ui.body.append(el('div', 'notice warn', '这个任务暂时没有作业篇目。'));
      return;
    }
    const openTasks = batch.tasks.filter((t) => Number(t.status) !== 1);
    const doneCount = batch.tasks.length - openTasks.length;
    let selectedTypes = '';
    if (batch.selected.size) {
      const counts = { 0: 0, 1: 0, 3: 0 };
      for (const key of batch.selected) {
        const t = batch.tasks.find((x) => String(x.id) === key);
        if (t) counts[chosenTypeFor(t)]++;
      }
      selectedTypes = '（选择题 ' + counts[0] + ' · 填缝题 ' + counts[1] + ' · 听写题 ' + counts[3] + '）';
    }
    ui.body.append(el('div', 'notice', '未完成 ' + openTasks.length + ' 篇 · 已完成 ' + doneCount + ' 篇 · 已勾选 ' + batch.selected.size + ' 篇' + selectedTypes));
    if (!openTasks.length) ui.body.append(el('div', 'notice ok', '这个任务的篇目已经全部完成，已完成项不能重复提交。'));
    ui.body.append(el('div', 'meta', '每篇右侧可选择要做的题型：选择题 / 填缝题 / 听写题。默认沿用原作业题型，可逐篇修改。'));

    const controls = el('div', 'batch-actions');
    const selectButton = (label, predicate) => {
      const b = el('button', 'btn', label);
      b.type = 'button'; b.disabled = batch.running || batch.loading;
      b.onclick = () => {
        for (const t of batch.tasks) {
          if (Number(t.status) !== 1 && (!predicate || predicate(t))) batch.selected.add(String(t.id));
        }
        render();
      };
      controls.append(b);
    };
    selectButton('全选未完成 (' + openTasks.length + ')', null);
    const level1 = openTasks.filter((t) => String(t.grade).includes('一级')).length;
    const level2 = openTasks.filter((t) => String(t.grade).includes('二级')).length;
    if (level1) selectButton('一级未完成 (' + level1 + ')', (t) => String(t.grade).includes('一级'));
    if (level2) selectButton('二级未完成 (' + level2 + ')', (t) => String(t.grade).includes('二级'));
    const clearBtn = el('button', 'btn', '清空选择'); clearBtn.type = 'button';
    clearBtn.disabled = batch.running || batch.loading || !batch.selected.size;
    clearBtn.onclick = () => { batch.selected.clear(); render(); };
    controls.append(clearBtn);
    const startBtn = el('button', 'btn primary', batch.running ? '⏳ 正在自动完成…' : '▶ 开始全自动（' + batch.selected.size + ' 篇）');
    startBtn.type = 'button'; startBtn.disabled = batch.running || batch.loading || !batch.selected.size;
    startBtn.onclick = startBatch;
    controls.append(startBtn);
    if (batch.running) {
      const stopBtn = el('button', 'btn danger', batch.stopRequested ? '正在停止（当前篇完成后停）' : '■ 停止');
      stopBtn.type = 'button'; stopBtn.disabled = batch.stopRequested;
      stopBtn.onclick = () => { batch.stopRequested = true; render(); };
      controls.append(stopBtn);
    }
    ui.body.append(controls);

    if (batch.running) {
      const total = batch.runQueue.length;
      const finished = batch.runQueue.filter((k) => { const r = batch.results[k]; return r && (r.state === 'ok' || r.state === 'error'); }).length;
      const cur = batch.tasks.find((t) => String(t.id) === batch.currentKey);
      const card = el('div', 'card');
      card.append(el('div', 'progress-text', '进度 ' + finished + ' / ' + total + (cur ? ' · 正在提交：[' + typeName(chosenTypeFor(cur)) + '] ' + cur.title : batch.stopRequested ? ' · 等待当前篇结束' : ' · 准备中…')));
      const outer = el('div', 'progress-outer'), inner = el('div', 'progress-inner'); inner.style.width = (total ? Math.round(finished / total * 100) : 0) + '%';
      outer.append(inner); card.append(outer);
      ui.body.append(card);
    }
    if (batch.summary && !batch.running) {
      const s = batch.summary;
      let typeText = '';
      if (s.typeCounts) {
        const parts = TYPE_OPTIONS.filter(([value]) => s.typeCounts[value] > 0).map(([value, label]) => label + ' ' + s.typeCounts[value]);
        if (parts.length) typeText = ' · ' + parts.join(' / ');
      }
      const txt = (s.stopped ? '已停止：' : '全自动完成：') + '成功 ' + s.ok + ' / 共 ' + s.total + (s.fail ? '，失败 ' + s.fail : '') + typeText;
      ui.body.append(el('div', 'notice ' + (s.fail ? 'warn' : 'ok'), txt));
    }

    const list = el('div', 'task-list');
    batch.tasks.forEach((t) => {
      const key = String(t.id);
      const r = batch.results[key];
      const isDone = Number(t.status) === 1;
      let stateName = isDone ? '已完成' : '未完成', stateCls = isDone ? 'ok' : 'todo';
      if (r && r.state === 'pending') { stateName = '排队中'; stateCls = 'todo'; }
      else if (r && r.state === 'running') { stateName = '提交中…'; stateCls = 'run'; }
      else if (r && r.state === 'ok') { stateName = '提交成功'; stateCls = 'ok'; }
      else if (r && r.state === 'error') { stateName = '失败'; stateCls = 'err'; }
      const row = el('div', 'task-row' + (isDone ? ' is-done' : '') + (r && r.state === 'running' ? ' is-running' : ''));
      const cb = el('input'); cb.type = 'checkbox'; cb.checked = batch.selected.has(key);
      cb.disabled = batch.running || batch.loading || isDone;
      cb.setAttribute('aria-label', '选择 ' + (t.title || ''));
      cb.addEventListener('change', () => {
        if (cb.checked) batch.selected.add(key); else batch.selected.delete(key);
        render();
      });
      const main = el('div', 'task-main');
      main.append(el('div', 'task-title', t.title || '未命名'));
      let meta = (t.grade || '') + ' · 原作业：' + (t.question_type || typeName(Number(t.type)));
      if (r && r.state === 'error' && r.msg) meta += ' · ' + r.msg.slice(0, 120);
      main.append(el('div', 'task-meta', meta));
      const sel = el('select', 'type-select');
      sel.setAttribute('aria-label', '题型：' + (t.title || ''));
      sel.title = '本篇要做的题型';
      for (const [value, label] of TYPE_OPTIONS) {
        const o = el('option', '', label); o.value = String(value); sel.append(o);
      }
      sel.value = String(chosenTypeFor(t));
      sel.disabled = batch.running || batch.loading || isDone;
      sel.addEventListener('change', () => { batch.chosenTypes[key] = Number(sel.value); render(); });
      row.append(cb, main, sel, el('span', 'task-status ' + stateCls, stateName));
      list.append(row);
    });
    ui.body.append(list);
    if (batch.logs.length) {
      const d = el('details'); d.append(el('summary', '', '运行日志（' + batch.logs.length + '）'));
      d.append(el('div', 'log', batch.logs.join('\n'))); ui.body.append(d);
    }
    ui.body.append(el('div', 'foot', '点击「开始全自动」后会逐篇读取标准答案并提交到习传，结果会写入账号的作业进度。可随时停止；停止前已提交的篇目不会撤销。'));
    ui.body.scrollTop = keepScroll;
  }

  // ---- 大模型 API 设置窗口（仅保存配置与连接测试；不参与官方答案自动提交） ----
  function apiPreset(id) {
    return API_PRESETS.find((p) => p.id === id) || API_PRESETS[API_PRESETS.length - 1];
  }

  function loadApiSettings() {
    apiCfg.loaded = true; apiCfg.error = '';
    try {
      const raw = (typeof GM_getValue === 'function') ? GM_getValue(API_STORE_KEY, '') : '';
      if (raw) {
        const s = JSON.parse(raw);
        if (s && typeof s === 'object') {
          apiCfg.preset = API_PRESETS.some((p) => p.id === s.preset) ? s.preset : 'custom';
          apiCfg.baseUrl = typeof s.baseUrl === 'string' ? s.baseUrl : '';
          apiCfg.model = typeof s.model === 'string' ? s.model : '';
          apiCfg.apiKey = typeof s.apiKey === 'string' ? s.apiKey : '';
        }
      }
      apiCfg.showKey = false; apiCfg.models = []; apiCfg.message = '';
    } catch (e) {
      apiCfg.error = '读取已保存的 API 配置失败：' + ((e && e.message) ? e.message : String(e));
    }
  }

  function saveApiSettings() {
    const base = String(apiCfg.baseUrl || '').trim().replace(/\/+$/, '');
    if (!/^https?:\/\//i.test(base)) {
      apiCfg.error = '接口地址需以 http:// 或 https:// 开头。'; apiCfg.message = ''; render(); return;
    }
    try { new URL(base); } catch (e) { apiCfg.error = '接口地址格式不正确。'; apiCfg.message = ''; render(); return; }
    const data = { preset: apiCfg.preset, baseUrl: base, apiKey: String(apiCfg.apiKey || '').trim(), model: String(apiCfg.model || '').trim() };
    try {
      if (typeof GM_setValue !== 'function') throw new Error('Tampermonkey 存储不可用');
      GM_setValue(API_STORE_KEY, JSON.stringify(data));
      apiCfg.baseUrl = data.baseUrl; apiCfg.apiKey = data.apiKey; apiCfg.model = data.model;
      apiCfg.message = '已保存配置' + (data.apiKey ? '（API Key 已保存到 Tampermonkey 存储）' : '（尚未填写 API Key）') + '。';
      apiCfg.error = '';
    } catch (e) {
      apiCfg.error = '保存失败：' + ((e && e.message) ? e.message : String(e)); apiCfg.message = '';
    }
    render();
  }

  function clearApiSettings() {
    try { if (typeof GM_setValue === 'function') GM_setValue(API_STORE_KEY, ''); } catch (e) {}
    apiCfg.preset = 'deepseek'; apiCfg.baseUrl = 'https://api.deepseek.com/v1'; apiCfg.model = 'deepseek-chat';
    apiCfg.apiKey = ''; apiCfg.showKey = false; apiCfg.models = []; apiCfg.message = '已清除保存的 API 配置。'; apiCfg.error = '';
    render();
  }

  function apiErrorText(js, text) {
    try {
      let v = js;
      if (v && typeof v === 'object') {
        if (v.error && typeof v.error === 'object') v = v.error.message || v.error.code || v.error;
        else if (typeof v.error === 'string') v = v.error;
        else if (v.message) v = v.message;
        else if (v.msg) v = v.msg;
        else if (v.detail) v = v.detail;
      }
      if (v && typeof v === 'object') v = JSON.stringify(v);
      if (typeof v === 'string' && v.trim()) return v.replace(/\s+/g, ' ').slice(0, 400);
    } catch (e) {}
    return String(text || '').replace(/\s+/g, ' ').slice(0, 300);
  }

  function gmApiRequest(method, url, key, body) {
    return new Promise((resolve, reject) => {
      if (typeof GM_xmlhttpRequest !== 'function') { reject(new Error('GM_xmlhttpRequest 不可用')); return; }
      const headers = { Authorization: 'Bearer ' + key, Accept: 'application/json' };
      const req = {
        method: method, url: url, headers: headers, timeout: 25000,
        onload: (resp) => {
          let js = null;
          try { js = JSON.parse(resp.responseText); } catch (e) {}
          resolve({ status: resp.status, json: js, text: String(resp.responseText || '') });
        },
        onerror: () => reject(new Error('网络请求失败（请检查接口地址或网络）')),
        ontimeout: () => reject(new Error('请求超时（25 秒）')),
        onabort: () => reject(new Error('请求被取消'))
      };
      if (body !== undefined) { headers['Content-Type'] = 'application/json'; req.data = JSON.stringify(body); }
      GM_xmlhttpRequest(req);
    });
  }

  async function testApiConnection() {
    if (apiCfg.testing) return;
    const base = String(apiCfg.baseUrl || '').trim().replace(/\/+$/, '');
    const key = String(apiCfg.apiKey || '').trim();
    if (!/^https?:\/\//i.test(base)) { apiCfg.error = '接口地址需以 http:// 或 https:// 开头。'; apiCfg.message = ''; render(); return; }
    if (!key) { apiCfg.error = '请先填写 API Key。'; apiCfg.message = ''; render(); return; }
    let u;
    try { u = new URL(base + '/models'); } catch (e) { apiCfg.error = '接口地址格式不正确。'; render(); return; }
    apiCfg.testing = true; apiCfg.error = ''; apiCfg.message = '正在测试 ' + u.host + ' …'; render();
    try {
      const res = await gmApiRequest('GET', base + '/models', key);
      if (res.status < 200 || res.status >= 300) throw new Error('HTTP ' + res.status + '：' + apiErrorText(res.json, res.text));
      let list = [];
      if (Array.isArray(res.json)) list = res.json;
      else if (res.json && Array.isArray(res.json.data)) list = res.json.data;
      else if (res.json && Array.isArray(res.json.models)) list = res.json.models;
      const ids = list.map((x) => (typeof x === 'string' ? x : (x && (x.id || x.name)))).filter(Boolean).slice(0, 200);
      apiCfg.models = ids;
      if (!apiCfg.model && ids.length) apiCfg.model = ids[0];
      apiCfg.message = '连接成功：' + u.host + (ids.length ? ' · 检测到 ' + ids.length + ' 个模型' : ' · HTTP ' + res.status);
    } catch (e) {
      apiCfg.models = [];
      apiCfg.error = '连接失败：' + ((e && e.message) ? e.message : String(e));
      apiCfg.message = '';
    }
    apiCfg.testing = false; render();
  }

  function renderApiSettings() {
    if (!ui) return;
    ui.h2.textContent = '🔑 大模型 API 设置';
    ui.badge.textContent = 'OpenAI 兼容 · Key 只存在 Tampermonkey 存储';
    ui.sub.textContent = '当前仅做连接测试与保存，不参与官方答案自动提交。';
    ui.body.textContent = '';
    const form = el('div', 'api-form');
    form.append(el('div', 'notice', '支持 OpenAI 兼容接口的 GET /models（测试连接/拉取模型）。API Key 只保存在本脚本的 Tampermonkey 存储中，不写入仓库、不显示在日志里。测试连接会访问你填写的接口地址。'));
    const field = (labelText, input) => {
      const lab = el('label', 'api-field');
      lab.append(el('span', '', labelText), input);
      return lab;
    };

    const presetSel = el('select', 'api-input');
    presetSel.setAttribute('aria-label', '预设接口');
    for (const p of API_PRESETS) { const o = el('option', '', p.label); o.value = p.id; presetSel.append(o); }
    presetSel.value = apiCfg.preset;
    presetSel.disabled = apiCfg.testing;
    presetSel.addEventListener('change', () => {
      const p = apiPreset(presetSel.value);
      apiCfg.preset = p.id; apiCfg.message = ''; apiCfg.error = ''; apiCfg.models = [];
      if (p.baseUrl) { apiCfg.baseUrl = p.baseUrl; if (p.model) apiCfg.model = p.model; }
      renderApiSettings();
    });
    form.append(field('预设接口', presetSel));

    const base = el('input', 'api-input'); base.type = 'text'; base.placeholder = 'https://api.deepseek.com/v1';
    base.value = apiCfg.baseUrl; base.spellcheck = false; base.autocomplete = 'off'; base.disabled = apiCfg.testing;
    base.setAttribute('aria-label', '接口地址');
    base.addEventListener('input', () => { apiCfg.baseUrl = base.value; });
    form.append(field('接口地址（OpenAI 兼容 Base URL）', base));
    form.append(el('div', 'api-hint', '填到 /v1 为止，不要带 /chat/completions。预设只是快捷填入，也可以改。'));

    const key = el('input', 'api-input'); key.type = apiCfg.showKey ? 'text' : 'password';
    key.placeholder = '粘贴 API Key'; key.value = apiCfg.apiKey; key.autocomplete = 'off'; key.spellcheck = false; key.disabled = apiCfg.testing;
    key.setAttribute('aria-label', 'API Key');
    key.addEventListener('input', () => { apiCfg.apiKey = key.value; });
    const show = el('button', 'btn', apiCfg.showKey ? '隐藏' : '显示'); show.type = 'button'; show.disabled = apiCfg.testing;
    show.addEventListener('click', () => { apiCfg.showKey = !apiCfg.showKey; renderApiSettings(); });
    const keyRow = el('div', 'api-key-row'); keyRow.append(key, show);
    form.append(field('API Key', keyRow));
    form.append(el('div', 'api-hint', '仅保存在本脚本的 Tampermonkey 存储；默认密码框显示，日志不会打印 Key。'));

    const model = el('input', 'api-input'); model.type = 'text'; model.placeholder = '例如 deepseek-chat';
    model.value = apiCfg.model; model.spellcheck = false; model.autocomplete = 'off'; model.disabled = apiCfg.testing;
    model.setAttribute('aria-label', '模型名称');
    model.addEventListener('input', () => { apiCfg.model = model.value; });
    form.append(field('模型名称', model));
    if (apiCfg.models.length) {
      const dl = el('datalist'); dl.id = 'xlr-api-model-list';
      for (const id of apiCfg.models.slice(0, 100)) { const o = el('option'); o.value = id; dl.append(o); }
      form.append(dl); model.setAttribute('list', 'xlr-api-model-list');
      form.append(el('div', 'api-hint', '检测到 ' + apiCfg.models.length + ' 个模型，可在模型名称框中选择或自己填写。'));
    } else {
      form.append(el('div', 'api-hint', '点「测试连接 / 拉取模型」可检测 /models 返回的模型列表。'));
    }

    if (apiCfg.message) form.append(el('div', 'notice ok api-status', apiCfg.message));
    if (apiCfg.error) form.append(el('div', 'notice err api-status', apiCfg.error));
    const actions = el('div', 'api-actions');
    const save = el('button', 'btn primary', '保存配置'); save.type = 'button'; save.disabled = apiCfg.testing; save.onclick = saveApiSettings;
    const test = el('button', 'btn', apiCfg.testing ? '正在测试…' : '测试连接 / 拉取模型'); test.type = 'button'; test.disabled = apiCfg.testing; test.onclick = testApiConnection;
    const clear = el('button', 'btn danger', '清除保存的配置'); clear.type = 'button'; clear.disabled = apiCfg.testing; clear.onclick = clearApiSettings;
    const close = el('button', 'btn', '关闭'); close.type = 'button'; close.onclick = () => { apiCfg.open = false; render(); };
    actions.append(save, test, clear, close); form.append(actions);
    form.append(el('div', 'foot', '配置保存在本脚本的 Tampermonkey 存储（GM_setValue），不会同步到仓库或其它电脑。本窗口不会自动调用大模型。'));
    ui.body.append(form);
  }

  function letterOf(i) { return String.fromCharCode(65 + i); }

  function choiceView(test) {
    const box = el('div', '');
    const list = Array.isArray(test['0']) ? test['0'] : (test['0'] ? [test['0']] : []);
    if (!list.length) { box.append(el('div', 'notice warn', '这一页没有返回选择题数据。')); return box; }
    let summary = [];
    list.forEach((q, i) => {
      const card = el('div', 'card');
      const title = el('div', 'qtitle');
      title.append(el('span', 'qnum', String(i + 1) + '.'), document.createTextNode(' ' + norm(q.title)));
      card.append(title);
      const opts = Array.isArray(q.content) ? q.content : (typeof q.content === 'string' ? [q.content] : []);
      const answer = norm(q.answer).toUpperCase();
      (Array.isArray(answer) ? answer : [answer]).join('').replace(/[^A-Z]/g, '').split('').forEach((ch) => { summary.push((i + 1) + '.' + ch); });
      opts.forEach((o, oi) => {
        const letter = letterOf(oi);
        const row = el('div', 'opt' + (answer.includes(letter) ? ' correct' : ''));
        row.append(el('span', 'letter', letter + '.'), el('span', 'otext', norm(o)));
        if (answer.includes(letter)) row.append(el('span', 'mark', '✔ 正确答案'));
        card.append(row);
      });
      const bar = el('div', 'answerbar');
      bar.append(el('span', 'answer', '正确答案：' + (answer || '—')));
      bar.append(el('span', 'meta', '题号 ' + (i + 1)));
      card.append(bar);
      const ana = norm(q.analysis);
      if (ana) {
        const d = el('details'); d.append(el('summary', '', '查看解析')); d.append(el('div', 'analysis', ana)); card.append(d);
      }
      box.append(card);
    });
    if (summary.length) {
      const card = el('div', 'notice');
      card.append(el('div', '', '选择题速览：' + summary.join('  ')));
      const a = el('div', 'row-actions'); const b = el('button', 'small-btn', '复制选择题答案'); b.type = 'button'; b.onclick = () => copyText(summary.join(' ')); a.append(b); card.append(a); box.append(card);
    }
    return box;
  }

  function fillView(test) {
    const box = el('div', '');
    const f = test['1'];
    if (!f) { box.append(el('div', 'notice warn', '这一页没有返回填缝题数据。')); return box; }
    const card = el('div', 'card');
    card.append(el('div', 'qtitle', '填缝题参考答案'));
    const raw = norm(f.answer);
    const answers = raw ? raw.split(/[,，]/).map((s) => s.trim()).filter(Boolean) : [];
    if (answers.length) {
      const ol = el('ol', 'fill-list');
      answers.forEach((a) => {
        const li = el('li', ''); li.textContent = a;
        const b = el('button', 'small-btn', '复制'); b.type = 'button'; b.style.marginLeft = '8px'; b.onclick = () => copyText(a); li.append(b); ol.append(li);
      });
      card.append(ol);
      const row = el('div', 'row-actions');
      const b = el('button', 'small-btn', '复制全部填缝答案'); b.type = 'button'; b.onclick = () => copyText(answers.map((a, i) => (i + 1) + '. ' + a).join('\n')); row.append(b); card.append(row);
    } else {
      card.append(el('div', 'notice warn', '接口没有返回填缝题答案字段。'));
    }
    const ana = Array.isArray(f.analysis) ? f.analysis.map((x) => htmlToText(x)).filter(Boolean) : (norm(f.analysis) ? [norm(f.analysis)] : []);
    if (ana.length) {
      const d = el('details'); d.append(el('summary', '', '查看逐空解析'));
      const p = el('div', 'analysis', ana.join('\n')); d.append(p); card.append(d);
    }
    if (f.body) {
      const d = el('details'); d.append(el('summary', '', '查看完整原文（已填答案）'));
      d.append(el('pre', 'pre', htmlToText(f.body))); card.append(d);
    }
    box.append(card);
    return box;
  }

  function dictationView(test) {
    const box = el('div', '');
    const dct = test['3'];
    if (!dct) { box.append(el('div', 'notice warn', '这一页没有返回听写数据。')); return box; }
    const card = el('div', 'card');
    card.append(el('div', 'qtitle', '听写原文（参考稿）'));
    const txt = norm(dct.body) || norm(dct.content);
    if (txt) {
      const pre = el('div', 'pre', txt); pre.id = 'xlr-dictation-text'; card.append(pre);
      const row = el('div', 'row-actions');
      const b = el('button', 'small-btn', '复制听写原文'); b.type = 'button'; b.onclick = () => copyText(txt); row.append(b); card.append(row);
    } else card.append(el('div', 'notice warn', '接口没有返回听写原文。'));
    const ana = norm(dct.analysis);
    if (ana) { const d = el('details'); d.append(el('summary', '', '查看提示')); d.append(el('div', 'analysis', ana)); card.append(d); }
    box.append(card);
    return box;
  }

  function render() {
    if (!ui) return;
    if (apiCfg.open) { renderApiSettings(); return; }
    if (isWorklistPage()) { renderWorklist(); return; }
    ui.h2.textContent = '🎧 习传听力 · 参考答案 + 自动作答';
    ui.badge.textContent = '参考解析 / 自动填入答案并提交 / 仅点击按钮后执行';
    ui.sub.textContent = state.detail ? ((state.detail.snum || '未命名材料') + '  ·  ' + gradeInfo(state.detail)) : '';
    ui.body.textContent = '';
    if (state.loading) { ui.body.append(el('div', 'loading', '正在读取当前页面数据…')); return; }
    if (state.error) { const e = el('div', 'notice err', state.error); ui.body.append(e); return; }
    if (!state.test) { ui.body.append(el('div', 'notice', '当前不是听力题目详细页，或尚未读取数据。')); return; }
    const tabsDef = [['0', '选择题'], ['1', '填缝题'], ['3', '听写题']];
    const tabs = el('div', 'tabs');
    tabsDef.forEach(([k, label]) => {
      let count = 0;
      if (state.test[k]) count = Array.isArray(state.test[k]) ? state.test[k].length : 1;
      const b = el('button', 'tab' + (state.active === k ? ' active' : ''), label + (state.test[k] ? ' (' + count + ')' : ''));
      b.type = 'button'; b.disabled = !state.test[k]; b.setAttribute('data-key', k);
      b.onclick = () => { state.active = k; render(); };
      tabs.append(b);
    });
    ui.body.append(tabs);
    if (state.test[state.active]) {
      ui.body.append(state.active === '0' ? choiceView(state.test) : state.active === '1' ? fillView(state.test) : dictationView(state.test));
    }
    const submitRow = el('div', 'row-actions');
    const submitBtn = el('button', 'btn primary', state.submitting ? '⏳ 正在提交…' : '⚡ 自动作答并提交当前题型');
    submitBtn.type = 'button'; submitBtn.disabled = state.submitting;
    submitBtn.addEventListener('click', submitCurrentDetail);
    submitRow.append(submitBtn, el('span', 'meta', '按网页当前选中的题型提交'));
    ui.body.append(submitRow);
    if (state.submitMessage) ui.body.append(el('div', 'notice ok', state.submitMessage));
    if (state.submitError) ui.body.append(el('div', 'notice err', state.submitError));
    const foot = el('div', 'foot', '答案来自当前文章详情接口的 answer / analysis / body。上面的按钮会调用本站提交接口并真实记录成绩；不点击时只展示。批量自动完成请到「任务管理 → 作业列表」勾选篇目。');
    ui.body.append(foot);
  }

  async function refresh(force) {
    const q = getHashQuery();
    const id = q.get('id');
    if (!id) { state.error = '没有在当前页面找到题目 id。'; render(); return; }
    ensureUi();
    state.open = true; ui.wrap.classList.remove('closed');
    const my = ++state.requestId;
    state.loading = true; state.error = ''; state.detail = null; state.test = null; render();
    try {
      const token = localStorage.getItem('token') || '';
      if (!token) throw new Error('当前页面没有登录 token，请先登录习传英语听力。');
      const url = API_ORIGIN + '/api/listen/detail?id=' + encodeURIComponent(id) + '&student_id=0';
      const r = await fetch(url, { headers: { token: token, Accept: 'application/json' }, credentials: 'omit', cache: 'no-store' });
      if (!r.ok) throw new Error('接口请求失败（HTTP ' + r.status + '）');
      const j = await r.json();
      if (!j || !j.data) throw new Error('接口未返回页面数据：' + (j && j.msg ? j.msg : '未知错误'));
      if (my !== state.requestId) return;
      state.detail = j.data.data || {};
      state.test = j.data.test || {};
      state.active = defaultTab(state.test);
      state.loading = false;
      render();
    } catch (e) {
      if (my !== state.requestId) return;
      state.loading = false; state.error = '读取失败：' + (e && e.message ? e.message : String(e));
      render();
    }
  }

  function closePanel() {
    state.open = false;
    if (ui) ui.wrap.classList.add('closed');
  }

  function scheduleRefresh(delay) {
    clearTimeout(scheduledWork);
    clearTimeout(scheduled);
    scheduled = setTimeout(() => { if (isDetailPage()) refresh(); else if (ui) { state.detail = null; state.test = null; closePanel(); } }, delay);
  }

  function scheduleWorklist(delay) {
    clearTimeout(scheduled);
    clearTimeout(scheduledWork);
    scheduledWork = setTimeout(() => { if (isWorklistPage()) loadWorklist(); }, delay);
  }

  let lastHref = location.href;

  // The site uses Vue Router (hash history) and may update the URL via pushState,
  // which does not fire hashchange. Poll location.href as the reliable common path.
  function onRouteChange() {
    lastHref = location.href;
    if (location.hostname !== 'ting.xichuanwh.com') return;
    if (isDetailPage()) {
      state.submitMessage = ''; state.submitError = '';
      scheduleRefresh(350);
    } else if (isWorklistPage()) {
      state.submitMessage = ''; state.submitError = '';
      scheduleWorklist(350);
    } else if (ui) {
      clearTimeout(scheduled); clearTimeout(scheduledWork);
      state.detail = null; state.test = null; state.error = ''; state.loading = false;
      closePanel();
    }
  }

  function pollRoute() {
    if (location.href !== lastHref) { lastHref = location.href; onRouteChange(); }
  }

  function boot() {
    if (location.hostname !== 'ting.xichuanwh.com') return;
    if (isDetailPage()) scheduleRefresh(500);
    else if (isWorklistPage()) scheduleWorklist(500);
  }

  window.addEventListener('hashchange', onRouteChange);
  window.addEventListener('popstate', () => { lastHref = location.href; onRouteChange(); });
  setInterval(pollRoute, 500);
  boot();
})();
