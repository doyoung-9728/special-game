'use strict';
/* 말그림 퀴즈: 방을 만든 기기가 진행을 맡고, 다른 기기는 그 상태를 받아 보여 준다 */
(function () {
  const $ = i => document.getElementById(i), app = $('app');
  function h(tag, o, ...kids) {
    const [t, ...c] = tag.split('.'), e = document.createElement(t); if (c.length) e.className = c.join(' ');
    for (const k in o || {}) { if (k === 'on') e.onclick = o[k]; else if (k in e && k !== 'list') e[k] = o[k]; else e.setAttribute(k, o[k]); }
    e.append(...kids.flat().filter(x => x != null && x !== false)); return e;
  }
  const AV = [['🐰', '토끼'], ['🐻', '곰'], ['🦊', '여우'], ['🐸', '개구리'], ['🐧', '펭귄'], ['🐯', '호랑이'], ['🐼', '판다'], ['🦉', '부엉이']];
  const COL = ['#1b1b1b', '#e03131', '#f08c00', '#ffd43b', '#2f9e44', '#1c7ed6', '#9c36b5', '#8d5a2b', '#ffffff'], CN = ['검정', '빨강', '주황', '노랑', '초록', '파랑', '보라', '갈색', '지우개'], SZ = [5, 12, 26];
  const TALK = ['힌트 부탁해요!', '그림 멋져요!', '아깝다, 비슷했어요!', '천천히 해도 괜찮아요', '고마워요!'];
  const now = () => performance.now(), rid = () => Math.random().toString(36).slice(2, 12), pick = a => a[Math.floor(Math.random() * a.length)];
  const shuffle = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const store = (k, v) => { try { if (v === undefined) return sessionStorage.getItem(k); sessionStorage.setItem(k, v); } catch (e) { return null; } };
  const LIVE = 9000;

  let net = null, host = false, code = '', id = '', nick = '', av = 0, V = null, S = null, dirty = true, sentAt = 0, heard = 0, hostId = '', full = false;
  let L = { r: -1, ans: null, pick: null, hint: 0 }, outbox = [], gn = Date.now(), I = { r: -1, ops: [] };

  /* ---------- 소리 ---------- */
  let ac = null, mute = false;
  function beep(ns) {
    if (mute || !ac) return;
    ns.forEach((f, i) => { const o = ac.createOscillator(), g = ac.createGain(), t = ac.currentTime + i * .11; o.type = 'triangle'; o.frequency.value = f; g.gain.setValueAtTime(.12, t); g.gain.exponentialRampToValueAtTime(.001, t + .2); o.connect(g).connect(ac.destination); o.start(t); o.stop(t + .22); });
  }
  addEventListener('pointerdown', () => { if (!ac) try { ac = new (window.AudioContext || webkitAudioContext)(); } catch (e) { } if (ac && ac.state === 'suspended') ac.resume(); });
  $('snd').onclick = () => { mute = !mute; $('snd').textContent = mute ? '소리 켜기' : '소리 끄기'; if (mute && syn) syn.cancel(); };
  const syn = window.speechSynthesis; let voice = null;
  const voices = () => { voice = syn ? syn.getVoices().find(v => /^ko/i.test(v.lang) && v.localService) || null : null; };
  voices(); if (syn && syn.addEventListener) syn.addEventListener('voiceschanged', voices);
  function speak(t) { if (!voice) return; syn.cancel(); const u = new SpeechSynthesisUtterance(t); u.voice = voice; u.lang = 'ko-KR'; u.rate = .9; syn.speak(u); }
  let sayT; function say(t) { $('say').textContent = t; $('say').classList.add('on'); clearTimeout(sayT); sayT = setTimeout(() => $('say').classList.remove('on'), 2200); }

  /* ---------- 낱말 ---------- */
  const norm = s => String(s).normalize('NFC').replace(/[^0-9A-Za-z가-힣ㄱ-ㅎㅏ-ㅣ]/g, '').toLowerCase();
  const CHO = [...'ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ'];
  const cho = c => { const n = c.charCodeAt(0) - 0xac00; return n >= 0 && n < 11172 ? CHO[Math.floor(n / 588)] : c; };
  const mask = (w, lv) => [...w].map((c, i) => c === ' ' ? ' ' : lv > 1 && i === 0 ? c : lv > 0 ? cho(c) : '○').join('');
  function near(a, b) { a = [...norm(a)]; b = [...norm(b)]; if (b.length < 2 || Math.abs(a.length - b.length) > 1) return false; const left = b.slice(); let k = 0; a.forEach(c => { const i = left.indexOf(c); if (i >= 0) { left.splice(i, 1); k++; } }); return k >= Math.max(1, Math.ceil(b.length / 2)); }

  /* ================= 진행(방을 만든 기기) ================= */
  const live = p => p.id === id || now() - p.last < LIVE, by = i => S.pl.find(p => p.id === i), alive = () => S.pl.filter(live);
  function newRoom() {
    S = { ph: 'lobby', mode: 'draw', lv: '쉬움', step: 0, kind: '섞어서', total: 6, time: 0, r: Date.now() % 1e8, no: 0, turn: -1, pl: [{ id, nick, av, s: 0, last: 0, gn: 0 }], log: [], ops: [], learn: [], used: new Set(), hint: 0 };
  }
  const note = o => { S.log.push(o); if (S.log.length > 12) S.log.shift(); dirty = true; };
  function begin() {
    if (S.ph !== 'lobby' || alive().length < 2) return;
    S.no = 0; S.learn = []; S.pl = alive(); S.pl.forEach(p => p.s = 0); S.turn = Math.floor(Math.random() * S.pl.length); next();
  }
  function next() {
    S.r++; S.no++; S.log = []; S.ops = []; S.hint = 0; S.q = null; S.word = null; S.end = 0; S.pl.forEach(p => { p.ok = false; p.k = 0; p.ans = null; }); dirty = true;
    if (S.no > S.total) { S.ph = 'end'; return; }
    if (S.mode === 'draw') {
      for (let i = 0; i < S.pl.length; i++) { S.turn = (S.turn + 1) % S.pl.length; if (live(S.pl[S.turn])) break; }
      S.dr = S.pl[S.turn].id; const all = window.낱말모음[S.lv]; let rest = all.filter(w => !S.used.has(w[0])); if (rest.length < 3) { all.forEach(w => S.used.delete(w[0])); rest = all; }
      S.ch = shuffle(rest).slice(0, 3); S.ph = 'pick';
    } else {
      S.dr = null; const all = bank(); let rest = all.filter(q => !S.used.has(q.key)); if (!rest.length) { all.forEach(q => S.used.delete(q.key)); rest = all; }
      const kinds = [...new Set(rest.map(q => q.kind))], k = pick(kinds), q = pick(rest.filter(x => x.kind === k)); S.used.add(q.key);
      const o = shuffle([0, 1, 2]); S.q = { ...q, opts: o.map(i => q.opts[i]), right: o.indexOf(0) }; S.ph = 'quiz'; clock();
    }
  }
  const clock = () => { S.end = S.time ? now() + S.time * 1000 : 0; };
  function bank() {
    const M = window.문제모음, out = [];
    for (const k of ['어휘', '맞춤법', '문장']) for (const q of M[k] || []) out.push({ kind: k, st: q.단계, key: k + q.문제, text: q.문제, opts: q.보기, hint: q.힌트, why: q.해설 });
    for (const g of M.읽기 || []) for (const q of g.물음) out.push({ kind: '읽기', st: g.단계, key: g.제목 + q.문제, title: g.제목, pas: g.글, text: q.문제, opts: q.보기, hint: q.힌트, why: q.해설 });
    const a = out.filter(q => (S.kind === '섞어서' || q.kind === S.kind) && (!S.step || q.st === S.step)); return a.length ? a : out;
  }
  function doPick(who, i) { if (S.ph !== 'pick' || who !== S.dr || !S.ch[i]) return; S.word = S.ch[i]; S.used.add(S.word[0]); S.ph = 'draw'; clock(); dirty = true; }
  function doHint(who, lv) { if (S.ph === 'draw' && who === S.dr && lv > S.hint && lv <= 2) { S.hint = lv; note({ k: 'info', t: lv === 1 ? '첫소리 힌트가 나왔어요.' : '첫 글자 힌트가 나왔어요.' }); } }
  function doSay(who, g) {
    const p = by(who); if (!p) return;
    if (Number.isInteger(g.q)) { if (TALK[g.q]) note({ k: 'talk', id: who, t: TALK[g.q] }); return; }
    if (g.r !== S.r || S.ph !== 'draw' || who === S.dr || p.ok) return;
    const t = String(g.t || '').trim().slice(0, 24); if (!t) return;
    if (norm(t) === norm(S.word[0])) {
      const first = !S.pl.some(q => q.ok); p.ok = true; p.s += S.hint ? 2 : 3; const d = by(S.dr); if (first && d) d.s += 2; note({ k: 'ok', id: who, t: '정답!' });
    } else note({ k: near(t, S.word[0]) ? 'near' : 'try', id: who, t });
  }
  function doAns(who, v) { const p = by(who); if (S.ph !== 'quiz' || !p || p.ans != null || ![0, 1, 2].includes(v)) return; p.ans = v; dirty = true; }
  function finish() {
    if (S.ph === 'draw') { S.ph = 'show'; S.learn.push([S.word[0], S.word[1], S.pl.some(p => p.ok)]); }
    else if (S.ph === 'quiz') {
      S.pl.forEach(p => { p.ok = p.ans === S.q.right; if (p.ok) p.s += 2; }); const a = S.pl.filter(p => p.ans != null);
      S.all = a.length > 1 && a.every(p => p.ok); if (S.all) a.forEach(p => p.s++); S.ph = 'show'; S.learn.push([S.q.opts[S.q.right], S.q.why, S.all]);
    }
    S.end = 0; dirty = true;
  }
  const goodOp = o => o === 'x' || o === 'u' || Array.isArray(o) && o.length >= 5 && o.length < 200 && o.every(Number.isFinite) && COL[o[0]] && SZ[o[1]];
  function fromGuest(m) {
    let p = by(m.i);
    if (!p) { if (S.pl.length >= 8) { const i = S.pl.findIndex(q => !live(q)); if (i < 0 || S.ph !== 'lobby') { S.full = m.i; dirty = true; return; } S.pl.splice(i, 1); } p = { id: m.i, s: 0, gn: 0, k: 0 }; S.pl.push(p); dirty = true; beep([520, 780]); }
    if (!live(p)) dirty = true;
    p.last = now(); p.nick = String(m.nick || '').slice(0, 8); p.av = AV[m.av] ? m.av : 0;
    if (m.r === S.r) {
      if (Number.isInteger(m.pick)) doPick(p.id, m.pick); if (m.hint) doHint(p.id, m.hint); if (Number.isInteger(m.ans)) doAns(p.id, m.ans);
      p.k = Number.isInteger(m.k) ? m.k : 0;
      if (p.id === S.dr && S.ph === 'draw' && m.ink && Array.isArray(m.ink.o)) m.ink.o.forEach((o, i) => { if (m.ink.f + i === S.ops.length && S.ops.length < 6000 && goodOp(o)) { S.ops.push(o); addOp(o); dirty = true; } });
    }
    if (Array.isArray(m.g)) for (const g of m.g) if (g && g.n > p.gn) { p.gn = g.n; doSay(p.id, g); dirty = true; }
  }
  function pub() {
    const s = { ph: S.ph, mode: S.mode, r: S.r, no: S.no, total: S.total, dr: S.dr, hint: S.hint, left: S.end ? Math.max(0, Math.ceil((S.end - now()) / 1000)) : -1, log: S.log, full: S.full, ik: S.ops.length, set: [S.mode, S.lv, S.kind, S.step, S.total, S.time], pl: S.pl.map(p => ({ id: p.id, nick: p.nick, av: p.av, s: p.s, on: live(p), ok: !!p.ok, did: p.ans != null, gn: p.gn, ans: S.ph === 'show' ? p.ans : null })) };
    if (S.ph === 'pick') s.ch = S.ch.map(w => w[0]);
    if (S.word) { s.mask = mask(S.word[0], S.hint); s.w = S.word[0]; if (S.ph === 'show') s.mean = S.word[1]; }
    if (S.q) { const { kind, title, pas, text, opts, hint, why, right } = S.q; s.q = { kind, title, pas, text, opts, hint }; if (S.ph === 'show') { s.q.why = why; s.q.right = right; s.all = S.all; } }
    if (S.ph === 'end') s.learn = S.learn; return s;
  }
  function part(ops, f) { const o = []; let n = 0; for (let i = f; i < ops.length; i++) { n += JSON.stringify(ops[i]).length; if (n > 5000 && o.length) break; o.push(ops[i]); } return { f, o }; }

  /* ================= 그림판 ================= */
  let cv = null, cx = null, tool = { c: 0, s: 1 }, pts = null, fresh = false;
  function seg(o) {
    cx.strokeStyle = cx.fillStyle = COL[o[0]]; cx.lineWidth = SZ[o[1]] * (o[0] === 8 ? 2 : 1); cx.lineCap = cx.lineJoin = 'round';
    if (o.length === 5) { cx.beginPath(); cx.arc(o[3], o[4], cx.lineWidth / 2, 0, 7); cx.fill(); return; }
    cx.beginPath(); cx.moveTo(o[3], o[4]); for (let i = 5; i + 1 < o.length; i += 2) cx.lineTo(o[i], o[i + 1]); cx.stroke();
  }
  function redraw() {
    if (!cx) return; cx.fillStyle = '#fff'; cx.fillRect(0, 0, 1000, 700); let st = [];
    for (const o of I.ops) { if (o === 'x') st = []; else if (o === 'u') st.pop(); else if (o[2] || !st.length) st.push([o]); else st[st.length - 1].push(o); }
    st.flat().forEach(seg);
  }
  function addOp(o) { if (I.r !== curR()) I = { r: curR(), ops: [] }; I.ops.push(o); if (!cx) return; if (typeof o === 'string') redraw(); else seg(o); }
  const curR = () => host ? S.r : V.r;
  function put(o) { if (host) S.ops.push(o); addOp(o); dirty = true; }
  function flush() { if (!pts || pts.length < (fresh ? 2 : 4)) return; const q = pts; const o = [tool.c, tool.s, fresh ? 1 : 0, ...q]; pts = q.slice(-2); fresh = false; if (host) S.ops.push(o); I.ops.push(o); dirty = true; }
  function board(canDraw) {
    if (I.r !== V.r) I = { r: V.r, ops: host ? S.ops.slice() : [] };
    cv = h('canvas' + (canDraw ? '.pen' : ''), { id: 'cv', width: 1000, height: 700 }); cv.setAttribute('aria-label', '그림판'); cx = cv.getContext('2d'); redraw(); pts = null;
    if (!canDraw) return cv;
    const at = e => { const b = cv.getBoundingClientRect(); return [Math.round(Math.max(0, Math.min(1, (e.clientX - b.left) / b.width)) * 1000), Math.round(Math.max(0, Math.min(1, (e.clientY - b.top) / b.height)) * 700)]; };
    let pid = null;
    cv.onpointerdown = e => { if (pid !== null || e.button) return; e.preventDefault(); pid = e.pointerId; try { cv.setPointerCapture(pid); } catch (x) { } if (I.r !== curR()) I = { r: curR(), ops: [] }; pts = at(e); fresh = true; seg([tool.c, tool.s, 1, ...pts]); };
    cv.onpointermove = e => { if (e.pointerId !== pid || !pts) return; for (const q of e.getCoalescedEvents && e.getCoalescedEvents().length ? e.getCoalescedEvents() : [e]) { const p = at(q), n = pts.length, x = pts[n - 2], y = pts[n - 1]; if (Math.abs(p[0] - x) + Math.abs(p[1] - y) < 4) continue; seg([tool.c, tool.s, 0, x, y, ...p]); pts.push(...p); if (pts.length > 80) flush(); } };
    cv.onpointerup = cv.onpointercancel = e => { if (e.pointerId !== pid) return; pid = null; flush(); pts = null; };
    return cv;
  }
  function tools() {
    const box = h('div.tools'), cs = COL.map((c, i) => { const b = h(i === 8 ? 'button' : 'button.c', { on: () => { flush(); tool.c = i; mark(); }, title: CN[i] }, i === 8 ? '지우개' : ''); b.setAttribute('aria-label', CN[i]); if (i !== 8) { b.style.background = c; b.style.setProperty('--c', c); } return b; });
    const ss = ['가늘게', '보통', '굵게'].map((t, i) => h('button', { on: () => { flush(); tool.s = i; mark(); } }, t));
    const mark = () => { cs.forEach((b, i) => b.setAttribute('aria-pressed', i === tool.c)); ss.forEach((b, i) => b.setAttribute('aria-pressed', i === tool.s)); };
    box.append(...cs, ...ss, h('button', { on: () => { flush(); pts = null; put('u'); } }, '되돌리기'), h('button', { on: () => { flush(); pts = null; put('x'); } }, '모두 지우기')); mark(); return box;
  }

  /* ================= 주고받기 ================= */
  function onMsg(m) {
    if (host) return fromGuest(m);
    if (!m.s || hostId && m.i !== hostId) return; hostId = m.i; heard = now();
    if (m.s.full === id && !m.s.pl.some(p => p.id === id)) full = true;
    V = m.s; if (L.r !== V.r) L = { r: V.r, ans: null, pick: null, hint: 0 };
    const mine = V.pl.find(p => p.id === id); if (mine) { full = false; outbox = outbox.filter(g => g.n > mine.gn); }
    if (m.ink && (V.ph === 'draw' || V.ph === 'show')) { if (I.r !== V.r) { I = { r: V.r, ops: [] }; redraw(); } m.ink.o.forEach((o, i) => { if (m.ink.f + i === I.ops.length) { addOp(o); dirty = true; } }); }
    render();
  }
  function loop() {
    if (!net) return; const t = now(); flush();
    if (host) {
      if (S.ph === 'draw') { const g = alive().filter(p => p.id !== S.dr); if (S.end && t > S.end || g.length && g.every(p => p.ok)) finish(); }
      if (S.ph === 'quiz' && (S.end && t > S.end || alive().every(p => p.ans != null))) finish();
      V = pub(); render(); const ink = S.ph === 'draw' || S.ph === 'show', g = alive().filter(p => p.id !== id), f = ink && g.length ? Math.min(...g.map(p => p.k || 0)) : S.ops.length;
      if (t - sentAt < (dirty ? 120 : f < S.ops.length ? 220 : 900)) return; sentAt = t; dirty = false; const m = { i: id, s: V }; if (f < S.ops.length) m.ink = part(S.ops, f); net.send(m).catch(() => { });
    } else {
      const d = V && V.dr === id && V.ph === 'draw' && I.r === V.r, f = d ? V.ik : 0, more = outbox.length || d && f < I.ops.length || V && (L.pick != null && V.ph === 'pick' || L.ans != null && V.ph === 'quiz' && !(V.pl.find(p => p.id === id) || {}).did);
      status(); if (t - sentAt < (dirty ? 120 : more ? 220 : 900)) return; sentAt = t; dirty = false;
      const m = { i: id, nick, av, r: L.r, g: outbox.slice(0, 5), k: I.r === L.r ? I.ops.length : 0 }; if (L.pick != null) m.pick = L.pick; if (L.ans != null) m.ans = L.ans; if (L.hint) m.hint = L.hint; if (d && f < I.ops.length) m.ink = part(I.ops, f); net.send(m).catch(() => { });
    }
  }
  function send(g) { g.n = ++gn; g.r = V.r; if (host) doSay(id, g); else { outbox.push(g); if (outbox.length > 5) outbox.shift(); } dirty = true; }
  let since = 0;
  function status() {
    let t = ''; const w = now() - since;
    if (!host && full) t = '방이 가득 찼어요. (8명까지)';
    else if (!net.up() && w > 5000) t = '인터넷 연결이 막혔거나 느려요. 다시 시도하는 중…';
    else if (!host && !V && w > 7000) t = '아직 방을 찾지 못했어요. 방 번호가 맞는지, 방을 만든 화면이 켜져 있는지 봐 주세요.';
    else if (!host && V && now() - heard > 6000) t = '방을 만든 기기와 연결이 끊겼어요. 그 화면이 켜져 있는지 봐 주세요.';
    if ($('net').textContent !== t) $('net').textContent = t; $('net').hidden = !t;
  }

  /* ================= 화면 ================= */
  let key = '', upd = null, lastLog = '';
  const name = i => { const p = V.pl.find(q => q.id === i); return p ? AV[p.av][0] + ' ' + p.nick : '나간 사람'; };
  const chips = () => V.pl.map(p => h('div.p' + (p.on ? '' : '.off') + (p.ok && V.ph !== 'end' ? '.ok' : ''), 0, h('i', 0, AV[p.av][0]), h('b', 0, p.nick), h('small', 0, !p.on ? '연결 끊김' : V.ph === 'lobby' ? '들어왔어요' : '별 ' + p.s + (V.ph === 'draw' && p.id === V.dr ? ' · 그리는 중' : V.ph === 'quiz' && p.did ? ' · 골랐어요' : ''))));
  function people() { const b = h('div.pl'); let k = ''; b.upd = () => { const n = JSON.stringify([V.ph, V.dr, V.pl]); if (n !== k) { k = n; b.replaceChildren(...chips()); } }; b.upd(); return b; }
  function render() {
    status(); const drawer = V.dr === id, k = V.ph + V.r + (V.ph === 'lobby' ? '' : drawer);
    $('info').textContent = V.ph === 'lobby' || V.ph === 'end' ? '방 ' + code : `${V.no} / ${V.total}` + (V.left >= 0 ? `  ·  ${V.left}초` : '');
    if (k !== key) { const old = key; key = k; lastLog = ''; cx = cv = null; if (syn) syn.cancel(); const f = { lobby, pick: pickView, draw: drawView, show: showView, quiz: quizView, end: endView }[V.ph]; if (f) { app.replaceChildren(f(drawer)); scrollTo(0, 0); } if (V.ph === 'show') beep(V.pl.some(p => p.ok) ? [523, 659, 784] : [440, 392]); else if (V.ph === 'end') beep([523, 659, 784, 1047]); else if (old) beep([600]); }
    if (upd) upd();
  }
  const hostBtns = (...b) => host ? h('div.row', 0, ...b) : h('p.soft', 0, '방을 만든 사람이 넘기면 다음으로 가요.');

  function lobby() {
    const box = h('div.col'), who = people(), setBox = h('div.card'), go = h('button.main', { on: begin }, '시작하기'), wait = h('p.soft');
    const url = (/^https?:$/.test(location.protocol) ? location.origin + location.pathname : 'https://doyoung-9728.github.io/special-game/quiz/') + '?room=' + code;
    const cp = h('button.mini', { on: async () => { try { await navigator.clipboard.writeText(url); cp.textContent = '복사했어요!'; } catch (e) { say('아래 주소를 길게 눌러 복사해 주세요.'); } setTimeout(() => cp.textContent = '초대 주소 복사', 2000); } }, '초대 주소 복사');
    box.append(h('div.card', 0, h('h3', 0, '방 번호'), h('div.no', 0, code.slice(0, 3) + ' ' + code.slice(3)), h('p', 0, '다른 기기에서 말그림 퀴즈를 열고 이 번호를 넣으면 들어와요.'), h('div.row', 0, cp), h('p.soft', 0, url)), h('div.card', 0, h('h3', 0, '모인 사람'), who, wait), setBox);
    const lists = { mode: [['draw', '그림 퀴즈'], ['quiz', '국어 문제 퀴즈']], lv: [['쉬움', '쉬운 낱말'], ['보통', '생각하는 낱말'], ['어려움', '관용 표현과 속담']], kind: ['섞어서', '어휘', '맞춤법', '문장', '읽기'].map(x => [x, x]), step: [[0, '모두'], [1, '초등 3~4학년'], [2, '초등 5~6학년'], [3, '중학 1~2학년']], total: [[4, '4번'], [6, '6번'], [10, '10번']], time: [[0, '없음'], [120, '2분'], [60, '1분']] };
    const lab = { mode: '놀이', lv: '낱말', kind: '문제 종류', step: '문제 단계', total: '몇 번 할까요', time: '시간 제한' };
    let sk = ''; const drawSet = () => {
      const n = JSON.stringify(V.set); if (n === sk) return; sk = n; const cur = { mode: V.set[0], lv: V.set[1], kind: V.set[2], step: V.set[3], total: V.set[4], time: V.set[5] };
      const ks = cur.mode === 'draw' ? ['mode', 'lv', 'total', 'time'] : ['mode', 'kind', 'step', 'total', 'time'];
      if (!host) { setBox.replaceChildren(h('h3', 0, lists.mode.find(x => x[0] === cur.mode)[1]), h('p', 0, cur.mode === 'draw' ? '한 사람이 그림을 그리면 다른 사람이 낱말을 맞혀요. 차례는 돌아가요.' : '모두 같은 문제를 풀고, 다 고르면 함께 답을 확인해요.'), h('p.soft', 0, '방을 만든 사람이 시작하면 바로 시작돼요.')); return; }
      setBox.replaceChildren(...ks.map(x => h('div.opt', 0, h('h3', 0, lab[x]), h('div.row', 0, lists[x].map(([v, t]) => { const b = h('button', { on: () => { S[x] = v; dirty = true; } }, t); b.setAttribute('aria-pressed', cur[x] === v); return b; })))), h('div.row', 0, go));
    };
    upd = () => { who.upd(); drawSet(); const n = V.pl.filter(p => p.on).length; go.disabled = n < 2; wait.textContent = n < 2 ? '친구를 기다리는 중… 두 명부터 시작할 수 있어요.' : ''; }; return box;
  }
  function pickView(me) {
    const who = people(), skip = h('button.mini', { on: next }, '이 차례 넘기기'); upd = () => { who.upd(); btns.forEach(b => b.disabled = !host && L.pick != null); }; let btns = [];
    if (me) btns = V.ch.map((w, i) => h('button.main', { on: () => { if (host) doPick(id, i); else { L.pick = i; dirty = true; } } }, w));
    return h('div.col', 0, h('div.card', 0, me ? [h('h2', 0, '내가 그릴 차례예요!'), h('p', 0, '그리고 싶은 낱말을 하나 고르세요.'), h('div.row', 0, btns), h('p.soft', 0, '글자나 숫자는 쓰지 않고 그림으로만 알려 주세요.')] : [h('h2', 0, name(V.dr) + ' 차례예요'), h('p', 0, '무엇을 그릴지 고르고 있어요. 조금만 기다려요.')], host && !me ? h('div.row', 0, skip) : null), who);
  }
  function logBox() {
    const b = h('div.log', { role: 'log' }); b.upd = () => {
      const n = JSON.stringify(V.log); if (n === lastLog) return; const was = lastLog ? JSON.parse(lastLog) : []; lastLog = n;
      b.replaceChildren(...V.log.map(g => h('p.' + g.k, 0, g.id ? name(g.id) + ': ' : '', g.k === 'near' ? g.t + '  (거의 맞았어요!)' : g.t))); b.scrollTop = 1e6;
      const last = V.log[V.log.length - 1]; if (last && was.length) beep(last.k === 'ok' ? [660, 880] : [420]);
    }; return b;
  }
  const talks = l => h('div.row', 0, l.map(i => h('button.mini', { on: () => send({ q: i }) }, TALK[i])));
  function drawView(me) {
    const who = people(), log = logBox(), c = board(me), m = h('div.mask'), end = h('button.mini', { on: finish }, '정답 보고 넘어가기'); let mk = '';
    const side = h('div.card', 0, who), hintB = h('button', { on: () => { const lv = Math.min(2, Math.max(V.hint, host ? 0 : L.hint) + 1); if (host) doHint(id, lv); else { L.hint = lv; dirty = true; } } }, '첫소리 힌트 주기');
    let inp;
    if (!me) { inp = h('input', { type: 'text', maxLength: 24, placeholder: '무엇일까요?', autocomplete: 'off', enterKeyHint: 'send' }); inp.setAttribute('aria-label', '정답 쓰기'); const f = h('form', 0, inp, h('button.main', { type: 'submit' }, '보내기')); f.onsubmit = e => { e.preventDefault(); const t = inp.value.trim(); if (!t) return; send({ t }); inp.value = ''; inp.focus(); }; side.append(f); inp.form0 = f; }
    side.append(log, talks(me ? [2, 3, 4] : [0, 1, 4])); if (host) side.append(h('div.row', 0, end));
    upd = () => {
      who.upd(); log.upd(); if (V.mask !== mk) { mk = V.mask; m.replaceChildren(...[...mk].map(x => h(x === ' ' ? 'span.sp' : 'span', 0, x === '○' ? '' : x))); m.setAttribute('aria-label', [...mk].filter(x => x !== ' ').length + '글자'); }
      hintB.disabled = V.hint > 1; hintB.textContent = V.hint > 1 ? '힌트를 모두 줬어요' : V.hint ? '첫 글자 힌트 주기' : '첫소리 힌트 주기';
      if (inp) { const p = V.pl.find(q => q.id === id), d = !!(p && p.ok); if (inp.disabled !== d) { inp.disabled = d; inp.placeholder = d ? '맞혔어요! 다른 사람을 기다려요' : '무엇일까요?'; } }
    };
    return h('div.play', 0, h('div.board', 0, me ? h('div.word', 0, V.w) : null, m, c, me ? [tools(), h('div.row', 0, hintB, h('span.soft', 0, '글자는 쓰지 말고 그림으로 알려 주세요.'))] : null), side);
  }
  const last = () => V.no >= V.total;
  function showView() {
    const who = people(), log = logBox(), nx = h('button.main', { on: next }, last() ? '결과 보기' : '다음');
    if (V.mode === 'quiz') return quizView(false, true, nx);
    const ok = V.pl.filter(p => p.ok); upd = () => { who.upd(); log.upd(); };
    return h('div.play', 0, h('div.board', 0, board(false)), h('div.card', 0, h('p', 0, ok.length ? ok.map(p => p.nick).join(', ') + ' 정답!' : '이번에는 아쉬웠어요. 정답은'), h('h2', 0, V.w), h('p.why', 0, '뜻: ' + V.mean), who, log, talks([1, 4]), hostBtns(nx)));
  }
  function quizView(_, shown, nx) {
    const q = V.q, who = people(), log = logBox(), wait = h('p.soft'), hint = h('p.why', { hidden: true }, '힌트: ' + q.hint);
    const bs = q.opts.map((t, i) => h('button', { on: () => { if (host) doAns(id, i); else { L.ans = i; dirty = true; } } }, `${i + 1}. ${t}`));
    upd = () => {
      who.upd(); const p = V.pl.find(x => x.id === id) || {}, a = host ? S.pl[0].ans : L.ans;
      bs.forEach((b, i) => { b.disabled = shown || a != null; b.setAttribute('aria-pressed', !shown && a === i); }); if (shown) { log.upd(); return; }
      wait.textContent = a == null ? '천천히 읽고 하나를 고르세요.' : '골랐어요! 다른 사람을 기다리는 중…';
    };
    if (shown) bs.forEach((b, i) => { const w = V.pl.filter(p => p.ans === i).map(p => p.nick); if (i === q.right) b.classList.add('right'); else if (w.length) b.classList.add('wrong'); if (i === q.right || w.length) b.append(h('small', 0, (i === q.right ? '정답' : '') + (i === q.right && w.length ? ' · ' : '') + (w.length ? w.join(', ') + ' 고름' : ''))); });
    const full = [...(q.pas || []), q.text, ...q.opts].join(' ');
    return h('div.col', 0, h('div.card', 0, h('p.soft', 0, q.kind), q.pas ? [h('h3', 0, q.title), h('div.pas', 0, q.pas.join(' '))] : null, h('h2', 0, q.text), h('div.ans', 0, bs),
      shown ? [V.all ? h('h3', 0, '모두 정답! 별을 하나씩 더 받았어요.') : null, h('p.why', 0, q.why)] : [hint, wait],
      h('div.row', 0, !shown ? h('button.mini', { on: () => hint.hidden = !hint.hidden }, '힌트 보기') : null, voice ? h('button.mini', { on: () => speak(full) }, '읽어 주기') : null, host && !shown ? h('button.mini', { on: finish }, '정답 보기') : null),
      shown ? hostBtns(nx) : null), h('div.card', 0, who, shown ? [log, talks([3, 4])] : null));
  }
  function endView() {
    const sum = V.pl.reduce((a, p) => a + p.s, 0), pl = V.pl.slice().sort((a, b) => b.s - a.s); upd = null;
    return h('div.col', 0, h('div.card', 0, h('h1', 0, `함께 모은 별 ${sum}개`), h('div.pl', 0, pl.map(p => h('div.p', 0, h('i', 0, AV[p.av][0]), h('b', 0, p.nick), h('small', 0, '별 ' + p.s)))), host ? h('div.row', 0, h('button.main', { on: () => { S.ph = 'lobby'; S.r++; S.log = []; dirty = true; } }, '한 번 더 하기')) : h('p.soft', 0, '방을 만든 사람이 누르면 한 번 더 할 수 있어요.')),
      h('div.card', 0, h('h2', 0, V.mode === 'draw' ? '오늘 만난 말' : '오늘 푼 문제'), h('ul.learn', 0, V.learn.map(w => h('li', 0, h('b', 0, w[0]), h('br'), w[1])))));
  }

  /* ---------- 첫 화면 ---------- */
  const asked = (new URLSearchParams(location.search).get('room') || '').replace(/\D/g, '').slice(0, 6);
  async function enter(asHost) {
    nick = $('nick').value.trim().slice(0, 8) || AV[av][1]; host = asHost; since = now();
    if (host) { code = String(100000 + crypto.getRandomValues(new Uint32Array(1))[0] % 900000); id = rid(); newRoom(); }
    else { code = $('code').value.replace(/\D/g, ''); if (code.length !== 6) { $('err').textContent = '방 번호는 숫자 여섯 자리예요.'; return; } id = store('mq' + code) || rid(); store('mq' + code, id); app.replaceChildren(h('div.col', 0, h('div.card', 0, h('h2', 0, '방에 들어가는 중…'), h('p', 0, '방 번호 ' + code.slice(0, 3) + ' ' + code.slice(3))))); }
    $('out').hidden = false;
    try { net = await openRoom(host, code, onMsg); } catch (e) { app.textContent = '이 브라우저에서는 연결할 수 없어요. 크롬이나 엣지 최신 버전으로 열어 주세요.'; return; }
    setInterval(loop, 50); loop();
  }
  $('out').onclick = () => { if (host && S.pl.length > 1 && !confirm('나가면 방이 없어져요. 나갈까요?')) return; leaving = true; location.href = location.pathname; };
  let leaving = false; addEventListener('beforeunload', e => { if (host && S && S.pl.length > 1 && !leaving) { e.preventDefault(); e.returnValue = ''; } });
  function home() {
    const avs = h('div.avs', 0, AV.map((a, i) => { const b = h('button', { on: () => { av = i; mark(); }, title: a[1] }, a[0]); b.setAttribute('aria-label', a[1]); return b; })), mark = () => [...avs.children].forEach((b, i) => b.setAttribute('aria-pressed', i === av)); av = Math.floor(Math.random() * AV.length); mark();
    const nk = h('input', { type: 'text', id: 'nick', maxLength: 8, placeholder: '별명 (8글자까지)', autocomplete: 'off' }); nk.setAttribute('aria-label', '별명');
    const cd = h('input', { type: 'text', id: 'code', maxLength: 7, inputMode: 'numeric', placeholder: '방 번호', autocomplete: 'off', value: asked }); cd.setAttribute('aria-label', '방 번호');
    const f = h('form', 0, cd, h('button.main', { type: 'submit' }, '들어가기')); f.onsubmit = e => { e.preventDefault(); enter(false); };
    const join = h('div.card', 0, h('h2', 0, asked ? '초대받은 방에 들어가기' : '방 번호로 들어가기'), f, h('p.err', { id: 'err' })), make = h('div.card', 0, h('h2', 0, '새 방 만들기'), h('p', 0, '방 번호가 나와요. 다른 사람에게 알려 주세요.'), h('div.row', 0, h('button' + (asked ? '' : '.main'), { on: () => enter(true) }, '방 만들기')));
    app.replaceChildren(h('div.col', 0, h('h1', 0, '말그림 퀴즈'), h('p', 0, '그림으로 말하고, 말로 맞혀요. 2명부터 8명까지 각자 기기로 함께해요.'), h('div.card', 0, h('h3', 0, '별명과 캐릭터'), nk, avs, h('p.soft', 0, '진짜 이름 대신 별명을 써 주세요.')), ...(asked ? [join, make] : [make, join]), h('p', 0, h('a', { href: '../index.html' }, '다른 놀이 보러 가기'))));
  }
  home(); window.quizReady = true;
})();
