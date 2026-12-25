/* =========================================================
   Ôn tập Triết học Mác – Lênin
   - Trắc nghiệm (1 / nhiều đáp án) + Đúng/Sai
   - Điền từ (chọn từ hoặc tự gõ)
   - Gán nhãn (kéo thả hoặc chạm để chọn)
   Dữ liệu nằm trong data.js (window.QUESTIONS)
   ========================================================= */
(function () {
  'use strict';

  const ALL = window.QUESTIONS || [];
  const LS_KEY = 'onTapTriet.v1';
  const CHAPTERS = [1, 2, 3, 4, 5, 6, 7, 8, 9];
  const GROUPS = {
    quiz:  { name: 'Trắc nghiệm', desc: 'Chọn đáp án đúng, câu nhiều đáp án và Đúng / Sai', types: ['mcq', 'tf'] },
    fill:  { name: 'Điền từ',     desc: 'Chọn hoặc gõ từ vào chỗ trống',                      types: ['fill'] },
    label: { name: 'Gán nhãn',    desc: 'Ghép cặp / xếp nội dung vào đúng cột',               types: ['label'] },
  };
  const TYPE_NAME = { mcq: 'Trắc nghiệm', tf: 'Đúng / Sai', fill: 'Điền từ', label: 'Gán nhãn' };
  const LETTERS = 'ABCDEFGH';

  /* ---------- tiện ích ---------- */
  const app = document.getElementById('app');
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const shuffle = (arr) => { const a = arr.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const norm = (s) => String(s).toLowerCase().normalize('NFC').replace(/[“”"'‘’.,;:!?()\[\]]/g, '').replace(/[-–—]/g, ' ').replace(/\s+/g, ' ').trim();
  const sameSet = (a, b) => a.length === b.length && a.every((x) => b.includes(x));

  let toastTimer = null;
  function toast(msg) {
    const el = document.getElementById('toast');
    el.textContent = msg; el.classList.add('show');
    clearTimeout(toastTimer); toastTimer = setTimeout(() => el.classList.remove('show'), 1800);
  }

  /* ---------- lưu trữ cục bộ ---------- */
  function loadStore() { try { return JSON.parse(localStorage.getItem(LS_KEY)) || {}; } catch (e) { return {}; } }
  function saveStore() { try { localStorage.setItem(LS_KEY, JSON.stringify(store)); } catch (e) { /* bỏ qua */ } }
  const store = Object.assign({ wrong: {}, history: [], settings: null, theme: null }, loadStore());

  const DEFAULTS = { chapters: CHAPTERS.slice(), groups: { quiz: true, fill: true, label: true }, count: 0, shuffleQ: true, shuffleOpt: true, mode: 'practice' };
  const cfg = Object.assign({}, DEFAULTS, store.settings || {});
  cfg.groups = Object.assign({}, DEFAULTS.groups, cfg.groups || {});
  cfg.chapters = (cfg.chapters || []).filter((n) => CHAPTERS.includes(n));

  /* ---------- giao diện sáng / tối ---------- */
  function applyTheme() { if (store.theme) document.documentElement.dataset.theme = store.theme; else delete document.documentElement.dataset.theme; }
  function isDark() {
    if (store.theme) return store.theme === 'dark';
    return !!(window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches);
  }
  document.getElementById('themeBtn').addEventListener('click', () => { store.theme = isDark() ? 'light' : 'dark'; applyTheme(); saveStore(); });
  applyTheme();

  /* ---------- trạng thái ---------- */
  let view = 'home';
  let S = null;            // phiên làm bài hiện tại
  let selChip = null;      // chip đang chọn (gán nhãn)
  let reviewFilter = 'all';
  let lastRun = null;      // để "làm lại"

  const fillPool = ALL.filter((q) => q.type === 'fill').map((q) => ({ bai: q.bai, t: q.answer }));

  /* ---------- chọn câu hỏi ---------- */
  function activeTypes() {
    const t = new Set();
    Object.keys(GROUPS).forEach((g) => { if (cfg.groups[g]) GROUPS[g].types.forEach((x) => t.add(x)); });
    return t;
  }
  function poolFor() { const t = activeTypes(); return ALL.filter((q) => cfg.chapters.includes(q.bai) && t.has(q.type)); }
  function persistCfg() { store.settings = cfg; saveStore(); }

  /* ---------- chuẩn bị câu hỏi cho phiên ---------- */
  function fillBank(q) {
    if (q.options && q.options.length) return shuffle(q.options);
    const seen = new Set([norm(q.answer)]);
    const pick = [];
    const same = shuffle(fillPool.filter((a) => a.bai === q.bai));
    const other = shuffle(fillPool.filter((a) => a.bai !== q.bai));
    for (const a of same.concat(other)) {
      const k = norm(a.t);
      if (!seen.has(k)) { seen.add(k); pick.push(a.t); if (pick.length >= 4) break; }
    }
    return shuffle([q.answer].concat(pick));
  }

  function prepare(q) {
    const o = { id: q.id, bai: q.bai, num: q.num, type: q.type, q: q.q };
    if (q.type === 'mcq') {
      let idx = q.options.map((_, i) => i);
      if (cfg.shuffleOpt && !q.noShuffle) idx = shuffle(idx);
      o.options = idx.map((i) => q.options[i]);
      o.answers = q.answers.map((a) => idx.indexOf(a));
    } else if (q.type === 'tf') {
      o.items = q.items;
    } else if (q.type === 'fill') {
      o.text = q.text; o.answer = q.answer; o.bank = fillBank(q);
    } else if (q.type === 'label') {
      const chips = [];
      q.targets.forEach((t, ti) => t.items.forEach((text) => chips.push({ text, target: ti })));
      (q.extra || []).forEach((text) => chips.push({ text, target: -1 }));
      o.chips = shuffle(chips);
      o.targets = q.targets.map((t) => ({ label: t.label, n: t.items.length, items: t.items }));
      o.mode = q.mode;
      const how = 'Kéo thả, hoặc chạm vào nội dung rồi chạm vào ô cần đặt.';
      o.prompt = /^Kéo/i.test(q.q)
        ? (q.mode === 'match' ? 'Ghép mỗi mục với nội dung đúng. ' : 'Xếp các nội dung vào đúng cột. ') + how
        : q.q + ' ' + how;
    }
    return o;
  }

  function initState(q) {
    let answer;
    if (q.type === 'mcq') answer = [];
    else if (q.type === 'tf') answer = q.items.map(() => null);
    else if (q.type === 'fill') answer = { val: '', typing: false };
    else answer = q.chips.map(() => -1);
    return { answer, checked: false, correct: null, skipped: false };
  }

  function isAnswered(q, st) {
    const a = st.answer;
    if (q.type === 'mcq') return a.length > 0;
    if (q.type === 'tf') return a.some((v) => v !== null);
    if (q.type === 'fill') return a.val.trim() !== '';
    return a.some((v) => v !== -1);
  }

  function grade(q, a) {
    if (q.type === 'mcq') return sameSet(a, q.answers);
    if (q.type === 'tf') return q.items.every((it, i) => a[i] === it.a);
    if (q.type === 'fill') return norm(a.val) === norm(q.answer);
    return q.chips.every((c, i) => a[i] === c.target);
  }

  function startSession(list, opts) {
    opts = opts || {};
    lastRun = { list, mode: opts.mode || cfg.mode, label: opts.label || '' };
    let qs = cfg.shuffleQ || opts.forceShuffle ? shuffle(list) : list.slice();
    if (!opts.all && cfg.count > 0) qs = qs.slice(0, cfg.count);
    const prepared = qs.map(prepare);
    S = { qs: prepared, st: prepared.map(initState), i: 0, mode: lastRun.mode, label: lastRun.label, source: qs };
    selChip = null; reviewFilter = 'all';
    renderQuiz(); window.scrollTo(0, 0);
  }

  /* =========================================================
     TRANG CHỦ
     ========================================================= */
  function renderHome() {
    view = 'home'; S = null;
    const types = activeTypes();
    const pool = poolFor();
    const groupCount = (g) => ALL.filter((q) => cfg.chapters.includes(q.bai) && GROUPS[g].types.includes(q.type)).length;
    const chapCount = (n) => ALL.filter((q) => q.bai === n && types.has(q.type)).length;
    const wrongIds = Object.keys(store.wrong).filter((id) => ALL.some((q) => q.id === id));
    const last = store.history[store.history.length - 1];
    const total = cfg.count > 0 ? Math.min(cfg.count, pool.length) : pool.length;

    app.innerHTML = `
      <section class="hero">
        <span class="tag">${ALL.length} câu hỏi · ${CHAPTERS.length} bài</span>
        <h1>Ôn tập Triết học Mác – Lênin</h1>
        <p>Luyện trắc nghiệm, điền từ và gán nhãn từ chính bộ câu hỏi trong file của bạn.</p>
      </section>
      <div class="card">
        <div class="section" style="margin-top:0">
          <h2>1. Dạng bài</h2>
          <div class="modes">
            ${Object.keys(GROUPS).map((g) => `
              <button type="button" class="mode" data-act="home-group" data-g="${g}" aria-pressed="${cfg.groups[g]}">
                <div class="m-title">${esc(GROUPS[g].name)}<span class="m-check">✓</span></div>
                <div class="m-desc">${esc(GROUPS[g].desc)}</div>
                <div class="m-count">${groupCount(g)} câu</div>
              </button>`).join('')}
          </div>
        </div>

        <div class="section">
          <h2>2. Chọn bài</h2>
          <div class="chaps">
            ${CHAPTERS.map((n) => `<button type="button" class="chap" data-act="home-chap" data-n="${n}" aria-pressed="${cfg.chapters.includes(n)}">Bài ${n}<small>${chapCount(n)}</small></button>`).join('')}
            <button type="button" class="chap util" data-act="home-allchap">Chọn tất cả</button>
            <button type="button" class="chap util" data-act="home-nonechap">Bỏ chọn</button>
          </div>
        </div>

        <div class="section">
          <h2>3. Tuỳ chọn</h2>
          <div class="opts-grid">
            <div class="field">
              <label>Chế độ làm bài</label>
              <div class="seg" role="group">
                <button type="button" data-act="home-mode" data-v="practice" aria-pressed="${cfg.mode === 'practice'}">Luyện tập</button>
                <button type="button" data-act="home-mode" data-v="exam" aria-pressed="${cfg.mode === 'exam'}">Thi thử</button>
              </div>
              <span class="muted" style="font-size:13px">${cfg.mode === 'practice' ? 'Kiểm tra và xem đáp án ngay sau mỗi câu.' : 'Làm hết rồi nộp bài mới chấm điểm.'}</span>
            </div>
            <div class="field">
              <label for="countSel">Số câu mỗi lượt</label>
              <select id="countSel" data-set="count">
                ${[[0, 'Tất cả'], [10, '10 câu'], [20, '20 câu'], [30, '30 câu'], [50, '50 câu'], [100, '100 câu']].map(([v, t]) => `<option value="${v}" ${cfg.count === v ? 'selected' : ''}>${t}</option>`).join('')}
              </select>
            </div>
            <label class="switch"><input type="checkbox" data-set="shuffleQ" ${cfg.shuffleQ ? 'checked' : ''}> Xáo trộn thứ tự câu hỏi</label>
            <label class="switch"><input type="checkbox" data-set="shuffleOpt" ${cfg.shuffleOpt ? 'checked' : ''}> Xáo trộn thứ tự đáp án</label>
          </div>
        </div>

        <div class="start-row">
          <button type="button" class="btn primary big" data-act="home-start" ${pool.length ? '' : 'disabled'}>Bắt đầu · ${total} câu</button>
          ${wrongIds.length ? `<button type="button" class="btn big" data-act="home-wrong">Ôn lại câu sai (${wrongIds.length})</button>` : ''}
          ${pool.length ? '' : '<span class="note">Hãy chọn ít nhất một dạng bài và một bài học.</span>'}
        </div>

        <div class="stats">
          <span>Số lượt đã làm: <b>${store.history.length}</b></span>
          ${last ? `<span>Lần gần nhất: <b>${last.correct}/${last.total}</b> (${last.pct}%)</span>` : ''}
          <span>Câu sai đang lưu: <b>${wrongIds.length}</b>${wrongIds.length ? ` · <button type="button" class="link" data-act="home-clearwrong">Xoá danh sách</button>` : ''}</span>
        </div>
      </div>`;
  }

  /* =========================================================
     HIỂN THỊ CÂU HỎI
     ========================================================= */
  function bodyMcq(q, st) {
    const locked = st.checked, multi = q.answers.length > 1;
    return `
      <p class="qtext">${esc(q.q)}</p>
      ${multi ? `<span class="hint">Chọn ${q.answers.length} đáp án</span>` : ''}
      <div class="opts">
        ${q.options.map((o, i) => {
          const sel = st.answer.includes(i), isAns = q.answers.includes(i);
          let cls = 'opt';
          if (sel) cls += ' sel';
          if (locked) { if (isAns) cls += sel ? ' right' : ' right missed'; else if (sel) cls += ' wrong'; }
          return `<button type="button" class="${cls}" data-act="opt" data-i="${i}" aria-pressed="${sel}" ${locked ? 'disabled' : ''}>
            <span class="letter">${LETTERS[i]}</span><span class="otext">${esc(o)}</span></button>`;
        }).join('')}
      </div>`;
  }

  function bodyTf(q, st) {
    const locked = st.checked;
    return `
      <p class="qtext">${esc(q.q)}</p>
      <div class="tf-list">
        ${q.items.map((it, i) => {
          const v = st.answer[i];
          const rowCls = locked ? (v === it.a ? 'ok' : 'bad') : '';
          const btn = (val, label) => {
            let c = '';
            if (locked) { if (it.a === val) c = 'right'; else if (v === val) c = 'wrong'; }
            else if (v === val) c = 'sel';
            return `<button type="button" class="${c}" data-act="tf" data-i="${i}" data-v="${val}" ${locked ? 'disabled' : ''}>${label}</button>`;
          };
          return `<div class="tf-row ${rowCls}"><div class="stmt">${esc(it.t)}</div><div class="tf-btns">${btn(true, 'Đúng')}${btn(false, 'Sai')}</div></div>`;
        }).join('')}
      </div>`;
  }

  function bodyFill(q, st) {
    const locked = st.checked, a = st.answer;
    const k = q.text.indexOf('___');
    const pre = k >= 0 ? q.text.slice(0, k) : q.text;
    const post = k >= 0 ? q.text.slice(k + 3) : '';
    const state = locked ? (st.correct ? 'ok' : 'bad') : '';
    const blank = a.typing
      ? `<input class="blank-input ${state}" data-fill-input type="text" autocomplete="off" spellcheck="false" placeholder="gõ đáp án" value="${esc(a.val)}" ${locked ? 'disabled' : ''}>`
      : `<button type="button" class="blank ${a.val ? 'filled' : ''} ${state}" data-act="fill-clear" title="${locked ? '' : 'Bấm để xoá'}" ${locked ? 'disabled' : ''}>${a.val ? esc(a.val) : '&nbsp;'}</button>`;
    const bank = a.typing ? '' : `
      <div class="bank-title"><span>Chọn từ thích hợp</span>${locked ? '' : '<button type="button" class="link" data-act="fill-typing">⌨ Tự gõ đáp án</button>'}</div>
      <div class="bank">
        ${q.bank.map((w, i) => `<button type="button" class="chip ${a.val === w ? 'used' : ''}" data-act="fill-word" data-i="${i}" ${locked ? 'disabled' : ''}>${esc(w)}</button>`).join('')}
      </div>`;
    const typingNote = a.typing && !locked ? '<div class="bank-title"><span>Gõ từ còn thiếu rồi bấm Kiểm tra</span><button type="button" class="link" data-act="fill-typing">🧩 Quay lại chọn từ</button></div>' : '';
    return `
      <p class="qtext">${esc(q.q)}</p>
      <p class="cloze">${esc(pre)}${blank}${esc(post)}</p>
      ${bank}${typingNote}`;
  }

  function bodyLabel(q, st) {
    const locked = st.checked, a = st.answer;
    const chipHtml = (ci) => {
      const c = q.chips[ci];
      let cls = 'chip lab';
      if (!locked && selChip === ci) cls += ' selected';
      if (locked) { if (a[ci] !== -1) cls += a[ci] === c.target ? ' ok' : ' bad'; else if (c.target !== -1) cls += ' missed'; }
      return `<div class="${cls}" role="button" data-act="chip" data-c="${ci}" ${locked ? 'aria-disabled="true"' : 'tabindex="0" draggable="true"'}>${esc(c.text)}</div>`;
    };
    const armed = !locked && selChip !== null ? 'armed' : '';
    const targets = q.targets.map((t, ti) => {
      const placed = q.chips.map((_, ci) => ci).filter((ci) => a[ci] === ti);
      let extra = '';
      if (locked) {
        const ok = placed.length === t.n && placed.every((ci) => q.chips[ci].target === ti);
        if (!ok) extra = `<div class="answer-line"><b>Đáp án đúng:</b> ${t.items.map(esc).join(' • ')}</div>`;
      }
      return `<div class="target"><div class="tlabel">${esc(t.label)}</div><div><div class="zone ${armed}" data-act="zone" data-t="${ti}">${placed.map(chipHtml).join('')}</div>${extra}</div></div>`;
    }).join('');
    const rest = q.chips.map((_, ci) => ci).filter((ci) => a[ci] === -1);
    return `
      <p class="qtext">${esc(q.prompt)}</p>
      <div class="targets ${q.mode}">${targets}</div>
      <div class="pool-wrap">
        <div class="bank-title"><span>${locked ? 'Nội dung chưa được xếp' : 'Kho nội dung'}</span></div>
        <div class="pool ${armed}" data-act="zone" data-t="-1">${rest.map(chipHtml).join('')}</div>
      </div>`;
  }

  function questionBody(q, st) {
    if (q.type === 'mcq') return bodyMcq(q, st);
    if (q.type === 'tf') return bodyTf(q, st);
    if (q.type === 'fill') return bodyFill(q, st);
    return bodyLabel(q, st);
  }

  function correctText(q) {
    if (q.type === 'mcq') return q.answers.slice().sort((x, y) => x - y).map((i) => `${LETTERS[i]}. ${esc(q.options[i])}`).join(' &nbsp;|&nbsp; ');
    if (q.type === 'fill') return esc(q.answer);
    return '';
  }

  function feedback(q, st) {
    if (!st.checked) return '';
    if (st.skipped) {
      const t = correctText(q);
      return `<div class="fb skip">Bạn chưa trả lời câu này.${t ? ` <b>Đáp án đúng:</b> ${t}` : ' Xem đáp án đúng ở trên.'}</div>`;
    }
    if (st.correct) return '<div class="fb ok">✓ <b>Chính xác!</b></div>';
    if (q.type === 'tf') {
      const n = q.items.filter((it, i) => st.answer[i] === it.a).length;
      return `<div class="fb bad">✗ <b>Chưa đúng</b> — đúng ${n}/${q.items.length} ý. Các ý sai được tô đỏ, đáp án đúng được tô xanh.</div>`;
    }
    if (q.type === 'label') return '<div class="fb bad">✗ <b>Chưa đúng.</b> Đáp án đúng được hiển thị dưới từng ô.</div>';
    return `<div class="fb bad">✗ <b>Chưa đúng.</b> <b>Đáp án đúng:</b> ${correctText(q)}</div>`;
  }

  /* =========================================================
     MÀN HÌNH LÀM BÀI
     ========================================================= */
  const cur = () => S.qs[S.i];
  const curSt = () => S.st[S.i];

  function primaryInfo() {
    const st = curSt(), last = S.i === S.qs.length - 1;
    if (S.mode === 'practice' && !st.checked) return { act: 'quiz-check', label: 'Kiểm tra' };
    if (last) return { act: 'quiz-finish', label: S.mode === 'exam' ? 'Nộp bài' : 'Xem kết quả' };
    return { act: 'quiz-next', label: 'Câu tiếp →' };
  }

  function renderQuiz() {
    view = 'quiz';
    const q = cur(), st = curSt(), total = S.qs.length;
    const done = S.st.filter((s, i) => s.checked || isAnswered(S.qs[i], s)).length;
    const p = primaryInfo();
    app.innerHTML = `
      <div class="qhead">
        <button type="button" class="btn ghost" data-act="quiz-exit">← Thoát</button>
        <div class="progress" aria-hidden="true"><div class="bar" style="width:${Math.round(done * 100 / total)}%"></div></div>
        <span class="count">${S.i + 1}/${total}</span>
        <button type="button" class="btn" data-act="quiz-finish">${S.mode === 'exam' ? 'Nộp bài' : 'Kết thúc'}</button>
      </div>
      <nav class="navgrid" aria-label="Danh sách câu hỏi">
        ${S.qs.map((qq, i) => {
          const s = S.st[i]; let c = '';
          if (s.checked) c = s.correct ? 'ok' : 'bad'; else if (isAnswered(qq, s)) c = 'answered';
          if (i === S.i) c += ' current';
          return `<button type="button" class="${c}" data-act="quiz-go" data-i="${i}" title="Câu ${i + 1}">${i + 1}</button>`;
        }).join('')}
      </nav>
      <article class="card" id="qcard">
        <div class="qmeta"><span class="tag">Bài ${q.bai} · Câu ${q.num}</span><span class="tag type">${TYPE_NAME[q.type]}</span></div>
        ${questionBody(q, st)}
        ${feedback(q, st)}
      </article>
      <div class="actions">
        <button type="button" class="btn" data-act="quiz-prev" ${S.i === 0 ? 'disabled' : ''}>← Câu trước</button>
        <div class="right">
          <button type="button" class="btn primary" data-act="${p.act}">${p.label}</button>
        </div>
      </div>`;
    scrollNav();
  }

  function scrollNav() {
    const nav = app.querySelector('.navgrid'), c = nav && nav.querySelector('.current');
    if (nav && c) nav.scrollTop = Math.max(0, c.offsetTop - nav.clientHeight / 2);
  }

  function checkCurrent() {
    const q = cur(), st = curSt();
    if (st.checked) return;
    if (!isAnswered(q, st)) { toast('Hãy chọn hoặc điền đáp án trước khi kiểm tra'); return; }
    st.checked = true; st.correct = grade(q, st.answer);
    renderQuiz();
  }

  function go(i) {
    if (i < 0 || i >= S.qs.length) return;
    S.i = i; selChip = null; renderQuiz(); window.scrollTo(0, 0);
  }

  function primaryAction() {
    const p = primaryInfo();
    if (p.act === 'quiz-check') checkCurrent();
    else if (p.act === 'quiz-finish') finish();
    else go(S.i + 1);
  }

  function pickOption(i) {
    const q = cur(), st = curSt();
    if (q.type !== 'mcq' || st.checked || i >= q.options.length) return;
    if (q.answers.length > 1) {
      const k = st.answer.indexOf(i);
      if (k >= 0) st.answer.splice(k, 1); else st.answer.push(i);
      renderQuiz();
    } else {
      st.answer = [i];
      if (S.mode === 'practice') checkCurrent(); else renderQuiz();
    }
  }

  /* ----- gán nhãn: đặt chip vào ô ----- */
  function placeChip(ci, t) {
    const q = cur(), st = curSt();
    if (st.checked) return;
    if (q.mode === 'match' && t >= 0) {
      q.chips.forEach((_, k) => { if (k !== ci && st.answer[k] === t) st.answer[k] = -1; });
    }
    st.answer[ci] = t;
    selChip = null;
    renderQuiz();
  }

  /* =========================================================
     KẾT THÚC & KẾT QUẢ
     ========================================================= */
  function finish(force) {
    const unanswered = S.qs.filter((q, i) => !S.st[i].checked && !isAnswered(q, S.st[i])).length;
    if (unanswered > 0 && !force && !window.confirm(`Bạn còn ${unanswered} câu chưa làm. Vẫn muốn kết thúc?`)) return;
    S.qs.forEach((q, i) => {
      const st = S.st[i];
      if (st.checked) return;
      if (isAnswered(q, st)) st.correct = grade(q, st.answer); else { st.correct = false; st.skipped = true; }
      st.checked = true;
    });
    const total = S.qs.length, correct = S.st.filter((s) => s.correct).length;
    S.qs.forEach((q, i) => {
      const st = S.st[i];
      if (st.skipped) return;
      if (st.correct) delete store.wrong[q.id]; else store.wrong[q.id] = (store.wrong[q.id] || 0) + 1;
    });
    store.history.push({ at: Date.now(), total, correct, pct: Math.round(correct * 100 / total) });
    if (store.history.length > 200) store.history.shift();
    saveStore();
    S.finished = true;
    renderResult(); window.scrollTo(0, 0);
  }

  function renderResult() {
    view = 'result'; selChip = null;
    const total = S.qs.length, correct = S.st.filter((s) => s.correct).length;
    const skipped = S.st.filter((s) => s.skipped).length;
    const pct = Math.round(correct * 100 / total);
    const verdict = pct >= 90 ? 'Xuất sắc! 🎉' : pct >= 75 ? 'Rất tốt!' : pct >= 50 ? 'Khá ổn — ôn thêm một chút nữa.' : 'Cần ôn lại — bạn làm được!';
    const wrongList = S.qs.map((q, i) => i).filter((i) => !S.st[i].correct);

    const rows = (keyFn, labels) => {
      const m = {};
      S.qs.forEach((q, i) => { const k = keyFn(q); (m[k] = m[k] || { t: 0, c: 0 }).t++; if (S.st[i].correct) m[k].c++; });
      return labels.filter((k) => m[k]).map((k) => {
        const r = m[k], pp = Math.round(r.c * 100 / r.t);
        return `<div class="brow"><span>${esc(labelOf(k))}</span><div class="track"><div class="fill" style="width:${pp}%"></div></div><span class="val">${r.c}/${r.t}</span></div>`;
      }).join('');
    };
    const labelOf = (k) => (typeof k === 'number' ? 'Bài ' + k : TYPE_NAME[k]);

    const items = S.qs.map((q, i) => i).filter((i) => reviewFilter === 'all' || (reviewFilter === 'bad' && !S.st[i].correct && !S.st[i].skipped) || (reviewFilter === 'skip' && S.st[i].skipped));
    const reviewHtml = items.map((i) => {
      const q = S.qs[i], st = S.st[i];
      const status = st.skipped ? '<span class="status skip">Bỏ qua</span>' : st.correct ? '<span class="status ok">✓ Đúng</span>' : '<span class="status bad">✗ Sai</span>';
      return `<article class="card review-item">
        <div class="qmeta"><span class="tag">Câu ${i + 1}</span><span class="tag">Bài ${q.bai} · Câu ${q.num}</span><span class="tag type">${TYPE_NAME[q.type]}</span>${status}</div>
        ${questionBody(q, st)}${feedback(q, st)}
      </article>`;
    }).join('') || '<p class="muted">Không có câu nào trong mục này. 👏</p>';

    app.innerHTML = `
      <div class="card">
        <div class="result-top">
          <div class="ring" style="--p:${pct}"><span>${pct}%</span></div>
          <div>
            <h2>${verdict}</h2>
            <p>Đúng <b>${correct}</b>/${total} câu${skipped ? ` · bỏ qua ${skipped} câu` : ''}${S.label ? ` · ${esc(S.label)}` : ''}</p>
          </div>
        </div>
        <div class="breakdown">
          ${rows((q) => q.type, ['mcq', 'tf', 'fill', 'label'])}
          ${rows((q) => q.bai, CHAPTERS)}
        </div>
        <div class="start-row">
          <button type="button" class="btn primary" data-act="res-retry">Làm lại bộ này</button>
          ${wrongList.length ? `<button type="button" class="btn" data-act="res-wrong">Làm lại ${wrongList.length} câu sai</button>` : ''}
          <button type="button" class="btn ghost" data-act="res-home">Về trang chủ</button>
        </div>
      </div>
      <div class="review-head">
        <h2>Xem lại đáp án</h2>
        <div class="seg" role="group">
          <button type="button" data-act="rv-filter" data-v="all" aria-pressed="${reviewFilter === 'all'}">Tất cả</button>
          <button type="button" data-act="rv-filter" data-v="bad" aria-pressed="${reviewFilter === 'bad'}">Câu sai</button>
          ${skipped ? `<button type="button" data-act="rv-filter" data-v="skip" aria-pressed="${reviewFilter === 'skip'}">Bỏ qua</button>` : ''}
        </div>
      </div>
      ${reviewHtml}`;
  }

  /* =========================================================
     SỰ KIỆN
     ========================================================= */
  app.addEventListener('click', (e) => {
    const el = e.target.closest('[data-act]');
    if (!el) return;
    const act = el.dataset.act;

    /* --- trang chủ --- */
    if (view === 'home') {
      if (act === 'home-group') { cfg.groups[el.dataset.g] = !cfg.groups[el.dataset.g]; persistCfg(); renderHome(); }
      else if (act === 'home-chap') {
        const n = +el.dataset.n, k = cfg.chapters.indexOf(n);
        if (k >= 0) cfg.chapters.splice(k, 1); else cfg.chapters.push(n);
        cfg.chapters.sort((a, b) => a - b); persistCfg(); renderHome();
      }
      else if (act === 'home-allchap') { cfg.chapters = CHAPTERS.slice(); persistCfg(); renderHome(); }
      else if (act === 'home-nonechap') { cfg.chapters = []; persistCfg(); renderHome(); }
      else if (act === 'home-mode') { cfg.mode = el.dataset.v; persistCfg(); renderHome(); }
      else if (act === 'home-start') {
        const pool = poolFor(); if (!pool.length) return;
        const label = Object.keys(GROUPS).filter((g) => cfg.groups[g]).map((g) => GROUPS[g].name).join(' + ');
        startSession(pool, { label });
      }
      else if (act === 'home-wrong') {
        const list = ALL.filter((q) => store.wrong[q.id]);
        if (list.length) startSession(list, { mode: 'practice', label: 'Ôn câu sai', all: true, forceShuffle: true });
      }
      else if (act === 'home-clearwrong') { if (window.confirm('Xoá toàn bộ danh sách câu sai đã lưu?')) { store.wrong = {}; saveStore(); renderHome(); } }
      return;
    }

    /* --- kết quả --- */
    if (view === 'result') {
      if (act === 'res-home') renderHome();
      else if (act === 'res-retry') startSession(lastRun.list, { mode: lastRun.mode, label: lastRun.label, all: true });
      else if (act === 'res-wrong') {
        const list = S.source.filter((q, i) => !S.st[i].correct);
        startSession(list, { mode: lastRun.mode, label: 'Làm lại câu sai', all: true });
      }
      else if (act === 'rv-filter') { reviewFilter = el.dataset.v; renderResult(); }
      return;
    }

    /* --- làm bài --- */
    if (view !== 'quiz') return;
    const q = cur(), st = curSt();
    switch (act) {
      case 'quiz-exit':
        if (S.st.some((s, i) => s.checked || isAnswered(S.qs[i], s)) && !window.confirm('Thoát khỏi lượt làm bài này? Kết quả sẽ không được lưu.')) return;
        renderHome(); break;
      case 'quiz-finish': finish(); break;
      case 'quiz-prev': go(S.i - 1); break;
      case 'quiz-next': go(S.i + 1); break;
      case 'quiz-go': go(+el.dataset.i); break;
      case 'quiz-check': checkCurrent(); break;
      case 'opt': pickOption(+el.dataset.i); break;
      case 'tf':
        if (st.checked) return;
        st.answer[+el.dataset.i] = el.dataset.v === 'true';
        renderQuiz(); break;
      case 'fill-word':
        if (st.checked) return;
        st.answer.val = q.bank[+el.dataset.i]; renderQuiz(); break;
      case 'fill-clear':
        if (st.checked) return;
        st.answer.val = ''; renderQuiz(); break;
      case 'fill-typing':
        if (st.checked) return;
        st.answer.typing = !st.answer.typing; st.answer.val = ''; renderQuiz();
        { const inp = app.querySelector('[data-fill-input]'); if (inp) inp.focus(); }
        break;
      case 'chip':
      case 'zone': {
        if (st.checked) return;
        const chipEl = e.target.closest('.chip.lab');
        const zoneEl = e.target.closest('.zone, .pool');
        if (chipEl) {
          const ci = +chipEl.dataset.c;
          if (st.answer[ci] === -1) { selChip = selChip === ci ? null : ci; renderQuiz(); }
          else if (selChip !== null) placeChip(selChip, st.answer[ci]);
          else { st.answer[ci] = -1; renderQuiz(); }
        } else if (zoneEl && selChip !== null) {
          placeChip(selChip, +zoneEl.dataset.t);
        }
        break;
      }
      default: break;
    }
  });

  /* thay đổi tuỳ chọn ở trang chủ */
  app.addEventListener('change', (e) => {
    const el = e.target.closest('[data-set]');
    if (!el || view !== 'home') return;
    const key = el.dataset.set;
    if (key === 'count') cfg.count = +el.value;
    else cfg[key] = el.checked;
    persistCfg(); renderHome();
  });

  /* gõ đáp án điền từ */
  app.addEventListener('input', (e) => {
    if (view === 'quiz' && e.target.matches('[data-fill-input]')) curSt().answer.val = e.target.value;
  });

  /* kéo thả (gán nhãn) */
  let dragChip = null;
  app.addEventListener('dragstart', (e) => {
    const chip = e.target.closest && e.target.closest('.chip.lab');
    if (!chip || view !== 'quiz' || curSt().checked) return;
    dragChip = +chip.dataset.c;
    e.dataTransfer.effectAllowed = 'move';
    try { e.dataTransfer.setData('text/plain', String(dragChip)); } catch (err) { /* IE */ }
  });
  app.addEventListener('dragover', (e) => {
    const zone = e.target.closest && e.target.closest('.zone, .pool');
    if (!zone || dragChip === null) return;
    e.preventDefault(); e.dataTransfer.dropEffect = 'move';
    zone.classList.add('over');
  });
  app.addEventListener('dragleave', (e) => {
    const zone = e.target.closest && e.target.closest('.zone, .pool');
    if (zone && !zone.contains(e.relatedTarget)) zone.classList.remove('over');
  });
  app.addEventListener('drop', (e) => {
    const zone = e.target.closest && e.target.closest('.zone, .pool');
    if (!zone || dragChip === null) return;
    e.preventDefault();
    const ci = dragChip; dragChip = null;
    placeChip(ci, +zone.dataset.t);
  });
  app.addEventListener('dragend', () => { dragChip = null; app.querySelectorAll('.over').forEach((n) => n.classList.remove('over')); });

  /* phím tắt */
  document.addEventListener('keydown', (e) => {
    if (view !== 'quiz' || e.ctrlKey || e.metaKey || e.altKey) return;
    const tag = e.target.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') {
      if (e.key === 'Enter' && e.target.matches('[data-fill-input]')) { e.preventDefault(); primaryAction(); }
      return;
    }
    if (e.key === 'Enter') { e.preventDefault(); primaryAction(); return; }
    if (e.key === 'ArrowRight') { go(S.i + 1); return; }
    if (e.key === 'ArrowLeft') { go(S.i - 1); return; }
    const q = cur();
    if (q.type === 'mcq') {
      const k = e.key.toLowerCase();
      let i = -1;
      if (/^[1-8]$/.test(k)) i = +k - 1; else if (/^[a-h]$/.test(k)) i = LETTERS.toLowerCase().indexOf(k);
      if (i >= 0) pickOption(i);
    }
  });

  document.getElementById('brand').addEventListener('click', (e) => {
    e.preventDefault();
    if (view === 'quiz' && S.st.some((s, i) => s.checked || isAnswered(S.qs[i], s)) && !window.confirm('Thoát khỏi lượt làm bài này? Kết quả sẽ không được lưu.')) return;
    renderHome();
  });

  renderHome();
})();
