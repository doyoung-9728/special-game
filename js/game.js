/* 게임 진행: 달리기, 문제, 대화, 결과. 학생 이름을 받지 않고, 결과를 저장하거나 보내지 않습니다. */
(function () {
  'use strict';
  const S = Scene3D, Q = window.문제모음, $ = id => document.getElementById(id);
  const LEVELS = ['', '초등 3~4학년', '초등 5~6학년', '중학 1~2학년'], AREAS = ['어휘', '맞춤법', '문장', '읽기'];
  const AREA_NAME = { 어휘: '어휘', 맞춤법: '맞춤법', 문장: '문장 완성', 읽기: '짧은 글 읽기' };
  const card = $('card'), screen = $('screen'), hud = $('hud'), pad = $('pad');
  const touch = matchMedia('(pointer:coarse)').matches || 'ontouchstart' in window;
  const shuffle = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.random() * (i + 1) | 0; [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));

  /* 화면 요소 만들기. 글자는 언제나 글자로만 넣는다 */
  function h(tag, at, ...kids) {
    const [t, ...cl] = tag.split('.'), e = document.createElement(t); if (cl.length) e.className = cl.join(' ');
    for (const k in at || {}) { if (k === 'on') e.addEventListener('click', ev => { e.blur(); Sound.fx('tap'); at.on(ev); }); else if (k === 'style') e.style.cssText = at.style; else if (at[k] === true) e.setAttribute(k, ''); else if (at[k] !== false && at[k] != null) e.setAttribute(k, at[k]); }
    kids.flat(9).forEach(c => c != null && c !== false && e.append(c)); return e;
  }

  /* ---------- 문제 파일 검사 ---------- */
  function checkData() {
    const bad = [], need = (c, m) => { if (!c) bad.push(m); };
    if (!Q) return ['data 폴더의 questions.js 파일을 읽지 못했습니다.'];
    const q3 = (q, where) => { need(q.문제, where + ': 문제가 비어 있습니다.'); need(Array.isArray(q.보기) && q.보기.length === 3, where + ': 보기는 3개여야 합니다.'); };
    ['어휘', '맞춤법', '문장', '끊어읽기', '읽기', '사회'].forEach(k => need(Array.isArray(Q[k]) && Q[k].length, `'${k}' 묶음이 비어 있습니다.`)); if (bad.length) return bad;
    ['어휘', '맞춤법', '문장'].forEach(k => Q[k].forEach((q, i) => { const w = `${k} ${i + 1}번째`; q3(q, w); need([1, 2, 3].includes(q.단계), w + ': 단계는 1, 2, 3 가운데 하나여야 합니다.'); }));
    Q.읽기.forEach((q, i) => { const w = `읽기 ${i + 1}번째`; need([1, 2, 3].includes(q.단계), w + ': 단계는 1, 2, 3 가운데 하나여야 합니다.'); need(Array.isArray(q.글) && q.글.length, w + ': 글이 비어 있습니다.'); need(Array.isArray(q.물음) && q.물음.length, w + ': 물음이 비어 있습니다.'); (q.물음 || []).forEach((m, k) => q3(m, `${w} 물음 ${k + 1}`)); });
    Q.끊어읽기.forEach((q, i) => { need(Array.isArray(q.토막) && q.토막.length >= 3, `끊어읽기 ${i + 1}번째: 토막은 3개 이상이어야 합니다.`); need([1, 2, 3].includes(q.단계), `끊어읽기 ${i + 1}번째: 단계는 1, 2, 3 가운데 하나여야 합니다.`); });
    Q.사회.forEach((q, i) => need(Array.isArray(q.선택) && q.선택.length >= 2, `사회 ${i + 1}번째: 선택이 부족합니다.`));
    return bad;
  }

  /* ---------- 설정(게임 설정만 이 컴퓨터에 기억) ---------- */
  const cfg = { level: '2', adapt: 'on', len: 'short', speed: 'mid', quality: 'auto', size: 'big', read: 'off', sound: 'all', calm: 'off' };
  try { const v = JSON.parse(localStorage.getItem('geulbit-settings')); for (const k in cfg) if (v && typeof v[k] === 'string') cfg[k] = v[k]; } catch (e) { /* 기억해 둔 설정이 없으면 기본값 */ }
  function applyCfg() {
    try { localStorage.setItem('geulbit-settings', JSON.stringify(cfg)); } catch (e) { /* 저장이 막힌 컴퓨터에서도 게임은 된다 */ }
    document.body.classList.toggle('big', cfg.size === 'big'); Sound.on = cfg.sound !== 'off'; Sound.music = cfg.sound === 'all'; S.calm = cfg.calm === 'on';
    S.setQuality(cfg.quality === 'auto' ? autoQ : cfg.quality);
  }
  let autoQ = 'mid', fpsT = 0, fpsN = 0, autoWait = 2;

  /* ---------- 상태 ---------- */
  let st = 'menu', paused = false, p, lane, off, seq, si, ents, rings, segEnd, base, cur, gateD, G, vy, glideHeld, padBoost, energy, boostKey = false, primary = null, toastT = 0;
  function reset() {
    (ents || []).forEach(e => S.free(e.type, e.mesh)); ents = []; rings = [];
    p = { d: 0, x: 0, y: 0, speed: 0, grounded: true, boost: false, glide: false, lean: 0, stun: 0, cheer: 0, faceCam: true, mode: 'menu' };
    lane = 1; off = [false, false, false]; vy = 0; glideHeld = false; padBoost = 0; energy = 40; boostKey = false;
    G = { rings: 0, hearts: 0, log: [], soc: [], flu: [], used: new Set(), lv: {}, streak: {} };
    AREAS.concat('끊어읽기').forEach(a => { G.lv[a] = +cfg.level; G.streak[a] = 0; });
    base = { slow: 18, mid: 25, fast: 33 }[cfg.speed]; S.hideGates(); S.hideNpc(); S.setTheme(0, 0);
  }
  function course() {
    const kinds = shuffle([...new Set(Q.사회.map(x => x.종류))]), s = [], q = a => { s.push(['run'], ['q', a]); }, soc = () => { s.push(['run'], ['soc', kinds.shift()]); }, flu = () => s.push(['run'], ['flu']), rd = () => s.push(['run'], ['read']), th = i => s.push(['theme', i]);
    if (cfg.len === 'short') { q('어휘'); soc(); q('맞춤법'); th(1); flu(); q('문장'); soc(); th(2); rd(); q('어휘'); th(3); q('문장'); soc(); q('맞춤법'); }
    else { q('어휘'); soc(); q('맞춤법'); flu(); q('문장'); th(1); soc(); rd(); q('어휘'); soc(); th(2); flu(); q('맞춤법'); soc(); rd(); q('문장'); th(3); soc(); q('어휘'); flu(); q('맞춤법'); soc(); q('문장'); }
    s.push(['run'], ['end']); return s;
  }
  function draw(area) {
    const want = G.lv[area], all = Q[area], free = all.filter(q => !G.used.has(q)), from = free.length ? free : all;
    let best = 9; from.forEach(q => best = Math.min(best, Math.abs(q.단계 - want)));
    const q = shuffle(from.filter(x => Math.abs(x.단계 - want) === best))[0]; G.used.add(q); return q;
  }
  function adapt(area, ok) {
    if (cfg.adapt !== 'on') return;
    if (ok) { if (++G.streak[area] >= 2 && G.lv[area] < 3) { G.lv[area]++; G.streak[area] = 0; } } else { G.streak[area] = 0; if (G.lv[area] > 1) G.lv[area]--; }
  }

  /* ---------- 카드 ---------- */
  function show(cls, ...kids) { card.className = cls; card.replaceChildren(...kids.flat(9).filter(Boolean)); card.hidden = false; card.scrollTop = 0; pad.hidden = !(touch && (st === 'run' || st === 'gate' || st === 'chain' || st === 'ask')); if (cls.includes('top') && !cls.includes('run')) pad.hidden = true; }
  function hide() { card.hidden = true; primary = null; }
  const main = (t, fn, key) => { primary = fn; return h('button.btn.main', { on: fn }, t, key !== false && !touch && h('small', 0, 'Enter')); };
  const btn = (t, fn) => h('button.btn', { on: fn }, t);
  const reader = (list, onItem, onEnd) => Sound.canRead() && btn('🔊 들어 보기', () => Sound.read(list, onItem, onEnd));
  function toast(t, ms) { const e = $('toast'); e.textContent = t; e.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => e.classList.remove('on'), ms || 1500); }
  function laneButtons(texts) {
    return h('div.choices', 0, texts.map((t, i) => h('button', { style: '--c:' + S.LANE_COLORS[i], 'data-lane': i, disabled: off[i], on: () => setLane(i) }, h('em', 0, String(i + 1)), h('span', 0, t))));
  }
  function markLane() { card.querySelectorAll('[data-lane]').forEach(b => { const on = +b.dataset.lane === lane; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); }); }

  /* ---------- 진행 ---------- */
  function next() {
    hide(); Sound.stopRead(); off = [false, false, false]; S.hideGates(); si++; const [k, v] = seq[si];
    if (k === 'run') startRun(); else if (k === 'theme') { portal(v); next(); } else if (k === 'q') startAsk(v, draw(v)); else if (k === 'read') startRead(); else if (k === 'flu') startFlu(); else if (k === 'soc') startSoc(v); else finish();
  }
  function portal(i) { const f = $('flash'); f.style.transition = 'none'; f.style.opacity = S.calm ? .5 : 1; void f.offsetWidth; f.style.transition = 'opacity .9s'; f.style.opacity = 0; S.setTheme(i, p.d); $('hZone').textContent = S.themeName(i); toast(S.themeName(i), 2200); }
  function add(type, l, d) { const x = (l - 1) * S.LANE; ents.push({ type, x, d, mesh: S.spawn(type, x, d) }); }
  function ringRow(l, d, n, arc, gap) { for (let i = 0; i < n; i++) rings.push({ x: (l - 1) * S.LANE, y: 1.05 + (arc ? Math.sin((i + .5) / n * Math.PI) * arc : 0), d: d + i * (gap || 2.6) }); }
  function startRun() {
    st = 'run'; p.mode = 'run'; pad.hidden = !touch; Sound.level(.42);
    const len = base * 11, gap = base * 1.25; segEnd = p.d + len; let last = -1;
    for (let d = p.d + 45; d < segEnd - 32; d += gap) {
      let k; do k = Math.random() * 7 | 0; while (k === last); last = k; const l = Math.random() * 3 | 0, m = (l + 1 + (Math.random() * 2 | 0)) % 3, o = 3 - l - m;
      if (k === 0) { ringRow(l, d - 6, 6); add('hurdle', m, d); }
      else if (k === 1) { add('hurdle', l, d); ringRow(l, d - base * .36, 6, 1.5, base * .13); add('block', m, d); }
      else if (k === 2) { add('block', l, d); add('block', m, d); ringRow(o, d - 5, 5); }
      else if (k === 3) { add('spring', l, d); const T = 1.25; for (let i = 0; i < 9; i++) { const t = .12 + i / 8 * T; rings.push({ x: (l - 1) * S.LANE, y: 1 + Math.max(0, 19 * t - 14 * t * t), d: d + t * base }); } add('block', m, d + 4); }
      else if (k === 4) { add('boost', l, d); ringRow(l, d + 6, 7, 0, 3); add('hurdle', m, d); add('hurdle', o, d + 2); }
      else if (k === 5) { [0, 1, 2].forEach(i => add('hurdle', i, d)); ringRow(l, d - base * .36, 6, 1.5, base * .13); }
      else { ringRow(l, d - 6, 4); ringRow(m, d + 6, 4); add('block', o, d); }
    }
  }
  function setLane(i) {
    if (off[i] && (st === 'ask' || st === 'gate' || st === 'chain')) return; if (i < 0 || i > 2) return;
    lane = i; markLane();
  }
  function step(v) { let i = lane + v; const q = st === 'ask' || st === 'gate' || st === 'chain'; while (q && i >= 0 && i <= 2 && off[i]) i += v; if (i >= 0 && i <= 2) setLane(i); }
  function jump() { if (st !== 'run' && st !== 'gate' && st !== 'chain') return; glideHeld = true; if (p.grounded) { vy = 11; p.grounded = false; Sound.fx('jump'); } }

  /* 문제: 읽는 동안에는 시간 제한이 없다. 준비되면 달린다 */
  function startAsk(area, q, passage, part) {
    st = 'ask'; p.mode = 'ask'; pad.hidden = true; Sound.level(.12);
    cur = { area, q, passage, part, order: shuffle([0, 1, 2]), tries: 0, level: (passage || q).단계 }; askCard(); if (cfg.read === 'on' && !passage) Sound.read(readList());
  }
  function readList() { return [cur.q.문제].concat(cur.order.filter((_, i) => !off[i]).map(i => cur.q.보기[i])); }
  function gatesOn() { S.setGates(cur.order.map((k, i) => ({ text: cur.q.보기[k], off: off[i] }))); if (off[lane]) lane = off.indexOf(false); gateD = p.d + 80; }
  function passageBox(hit) { return h('div.text.long', 0, h('h3', 0, cur.passage.제목), cur.passage.글.map((t, i) => h('span' + (i + 1 === hit ? '.hit' : ''), 0, t))); }
  function askCard() {
    gatesOn();
    show('top', h('div.tag', 0, h('span', 0, `${AREA_NAME[cur.area]} · ${LEVELS[cur.level]}`), h('span', 0, '천천히 읽어도 괜찮아요')), cur.passage && passageBox(), h('h2', 0, cur.q.문제), laneButtons(cur.order.map(k => cur.q.보기[k])),
      h('div.btns', 0, main('정했어요, 달리기!', go), reader(readList()), !touch && h('span.note', 0, '← → 또는 1·2·3으로 길 고르기'))); markLane();
  }
  function go() { Sound.stopRead(); st = 'gate'; p.mode = 'run'; gateD = p.d + 85; primary = null; card.className = 'top run'; pad.hidden = !touch; Sound.level(.42); Sound.fx('boost'); }
  function judge() {
    const pick = cur.order[lane], ok = pick === 0; st = 'fb'; p.mode = 'ask'; Sound.level(.12); S.hideGates();
    if (!cur.rec) { cur.rec = { area: cur.area, level: cur.level, q: cur.q, title: cur.passage && cur.passage.제목, chosen: cur.q.보기[pick], ok, ok2: ok }; G.log.push(cur.rec); adapt(cur.area, ok); }
    cur.tries++;
    if (ok) {
      cur.rec.ok2 = true; const n = cur.tries === 1 ? 10 : 5; G.rings += n; energy = Math.min(100, energy + 35); padBoost = 1.4; p.cheer = 1.2; Sound.fx('ok');
      S.burst(p.x, 2, p.d + 4, 90, ['#ffc928', '#3ff0cf', '#ff6b9a', '#ffffff'], 9); answer(true, `맞았어요! 고리 ${n}개를 얻었어요.`);
    } else if (cur.tries === 1) {
      Sound.fx('soft'); off[lane] = true;
      show('top', h('div.fb.no', 0, '아깝네요. 한 번 더 해 볼까요?'), h('p', 0, `고른 답: ${cur.q.보기[pick]}`), h('div.why', 0, h('b', 0, '힌트  '), cur.q.힌트 || '문제를 한 번 더 천천히 읽어 보세요.'),
        h('div.btns', 0, main('다시 도전하기', () => { st = 'ask'; askCard(); }), reader([cur.q.힌트 || '문제를 한 번 더 천천히 읽어 보세요.'])));
    } else { Sound.fx('soft'); answer(false, '괜찮아요. 함께 답을 확인해요.'); }
  }
  function answer(ok, t) {
    show('top', h('div.fb' + (ok ? '.ok' : '.no'), 0, t), h('p', 0, h('b', 0, '답: '), cur.q.보기[0]), cur.passage && cur.q.근거 && passageBox(cur.q.근거), h('div.why', 0, cur.q.해설 || ''),
      h('div.btns', 0, main('계속 달리기', () => { const n = cur.passage && cur.passage.물음[cur.part + 1]; if (n) { off = [false, false, false]; startAsk(cur.area, n, cur.passage, cur.part + 1); } else next(); }), reader([`답은 ${cur.q.보기[0]}.`, cur.q.해설 || ''])));
  }
  function light(box, i) { box.querySelectorAll('span').forEach((e, k) => e.classList.toggle(box.classList.contains('text') ? 'hit' : 'now', k === i)); }
  function startRead() {
    const t = draw('읽기'); st = 'read'; p.mode = 'ask'; pad.hidden = true; Sound.level(.08); cur = { passage: t };
    const box = passageBox(); show('top', h('div.tag', 0, h('span', 0, `짧은 글 읽기 · ${LEVELS[t.단계]}`), h('span', 0, '글은 문제를 풀 때 다시 볼 수 있어요')), box,
      h('div.btns', 0, main('다 읽었어요', () => { Sound.stopRead(); startAsk('읽기', t.물음[0], t, 0); }), reader(t.글, i => light(box, i), () => light(box, -1))));
  }

  /* 끊어 읽기: 보기 → 순서대로 달리며 잇기 → 소리 내어 읽기 */
  function startFlu() {
    const f = draw('끊어읽기'); st = 'read'; p.mode = 'ask'; pad.hidden = true; Sound.level(.08); cur = { f, at: 1, miss: 0 }; let tm;
    const box = h('div.chunks', 0, f.토막.map(t => h('span', 0, t)));
    const follow = () => { Sound.stopRead(); clearTimeout(tm); let i = 0; const run = () => { if (st !== 'read' || !box.isConnected) return; if (paused) { tm = setTimeout(run, 300); return; } light(box, i); if (i >= f.토막.length) return; tm = setTimeout(run, 500 + f.토막[i].length * 210); i++; }; run(); };
    show('top', h('div.tag', 0, h('span', 0, '끊어 읽기 · 문장 잇기'), h('span', 0, LEVELS[f.단계])), h('h2', 0, '덩어리마다 살짝 쉬면서 읽고, 순서를 기억해 보세요.'), box,
      h('div.btns', 0, main('달리며 문장 잇기', () => { clearTimeout(tm); Sound.stopRead(); chain(true); }), btn('노란 칸 따라 읽기', follow), reader(f.토막, i => light(box, i), () => light(box, -1))));
  }
  function chain(first) {
    const c = cur.f.토막; st = 'chain'; p.mode = 'run'; Sound.level(.3); primary = null; pad.hidden = !touch; off = [false, false, false];
    const later = c.map((_, i) => i).filter(i => i > cur.at), before = c.map((_, i) => i).filter(i => i < cur.at); cur.order = shuffle([cur.at].concat(shuffle(later).concat(shuffle(before)).slice(0, 2)));
    chainCard(first ? 105 : 78);
  }
  function chainCard(dist) {
    const c = cur.f.토막; if (off[lane]) lane = off.indexOf(false);
    S.setGates(cur.order.map((k, i) => ({ text: c[k], off: off[i] }))); gateD = p.d + dist;
    show('top run', h('div.chunks', 0, c.map((t, i) => h('span' + (i < cur.at ? '.done' : '.blank'), 0, i < cur.at ? t : '다음'))), laneButtons(cur.order.map(k => c[k]))); markLane();
  }
  function chainHit() {
    const c = cur.f.토막;
    if (cur.order[lane] === cur.at) { cur.at++; G.rings += 2; Sound.fx('ok'); S.burst(p.x, 2, p.d + 3, 40, ['#3ff0cf', '#ffc928'], 7); if (cur.at < c.length) chain(); else aloud(); }
    else { cur.miss++; Sound.fx('soft'); off[lane] = true; toast(`처음 본 문장에서는 "${c[cur.at]}"이(가) 먼저였어요`, 3200); chainCard(95); }
  }
  function aloud() {
    st = 'read'; p.mode = 'ask'; S.hideGates(); Sound.level(.04); p.cheer = 1; pad.hidden = true;
    const f = cur.f, full = f.토막.join(' '), syl = (full.match(/[가-힣]/g) || []).length, rec = { text: full, miss: cur.miss, spm: [] }; G.flu.push(rec);
    const page = (msg, ...b) => show('top', h('div.tag', 0, h('span', 0, '소리 내어 읽기'), h('span', 0, '녹음하지 않아요')), h('p', 0, msg), h('div.chunks', 0, f.토막.map(t => h('span.done', 0, t))), h('div.btns', 0, b));
    const read = () => { Sound.stopRead(); const t0 = performance.now(); page('덩어리마다 살짝 쉬면서 또박또박 읽어 보세요.', main('다 읽었어요', () => { const s = (performance.now() - t0) / 1000; if (s > 1.5) rec.spm.push(Math.round(syl / s * 60)); G.rings += 5; done(s); })); };
    const done = s => page(s > 1.5 ? `잘 읽었어요! ${s.toFixed(1)}초 걸렸어요. 빠르기보다 또박또박이 더 중요해요.` : '너무 빨리 눌렸어요. 한 번 더 천천히 읽어 볼까요?', main('계속 달리기', next), btn('한 번 더 읽기', read));
    page('문장을 완성했어요! 이제 소리 내어 읽어 볼까요?', main('읽기 시작', read), reader(f.토막), btn('건너뛰기', next));
  }

  /* 사회적 기술: 정답·오답 대신 상대의 반응을 보여 준다 */
  function startSoc(kind) {
    const pool = Q.사회.filter(x => x.종류 === kind); cur = { s: shuffle(pool)[0] }; cur.rec = { s: cur.s, first: null, tried: [] };
    st = 'meet'; p.mode = 'run'; lane = 1; pad.hidden = true; S.showNpc(p.d + 62, cur.s.이름, cur.s.표정 || '보통', cur.s.어른); cur.d = p.d + 62; toast(`${cur.s.이름}${cur.s.어른 ? '이 계세요' : josa(cur.s.이름) + ' 있어요'}`, 1800);
  }
  function josa(w) { return (w.charCodeAt(w.length - 1) - 44032) % 28 ? '이가' : '가'; }
  function talk() {
    st = 'talk'; p.mode = 'talk'; Sound.level(.1); const s = cur.s, order = cur.ord || (cur.ord = shuffle(s.선택)); S.npcFace(s.표정 || '보통');
    primary = null; show('bottom', h('div.tag', 0, h('span', 0, `마음 대화 · ${s.종류}`)), h('p', 0, s.상황), h('div.say', 0, h('small', 0, s.이름), s.말),
      h('div.choices.col', 0, order.map((c, i) => h('button', { style: '--c:' + S.LANE_COLORS[i % 3], disabled: cur.rec.tried.includes(c), 'data-pick': i, on: () => choose(c) }, h('em', 0, String(i + 1)), h('span', 0, c.말)))),
      h('div.btns', 0, reader([s.상황, s.말].concat(order.map(c => c.말)))));
    if (cfg.read === 'on') Sound.read([s.상황, s.말]);
  }
  function choose(c) {
    Sound.stopRead(); const r = cur.rec, s = cur.s; r.tried.push(c); if (!r.first) { r.first = c; G.soc.push(r); }
    S.npcFace(c.표정 || '보통'); if (c.점수 === 2) { if (!r.got) { r.got = true; G.hearts++; G.rings += 10; } Sound.fx('heart'); S.burst(1.7, 3, cur.d, 40, ['#ff8fab', '#ffd1dc', '#ffc928'], 4); } else Sound.fx('soft');
    const left = s.선택.length > r.tried.length, more = c.점수 < 2 && left, again = () => talk();
    const head = c.점수 === 2 ? '마음이 잘 전해졌어요' : c.점수 === 1 ? '괜찮은 방법이에요. 조금 더 좋은 말도 있어요' : '상대가 이렇게 느낄 수 있어요';
    show('bottom', h('p.note', 0, `나: ${c.말}`), h('div.say', 0, h('small', 0, s.이름), c.반응), h('div.why', 0, h('b', 0, head), h('p', 0, c.까닭)),
      h('div.btns', 0, more ? [main('다른 말도 해 보기', again), btn('계속 달리기', leave)] : [main('계속 달리기', leave), left && btn('다른 말의 반응도 보기', again)], reader([c.반응, c.까닭])));
    if (cfg.read === 'on') Sound.read([c.반응, c.까닭]);
  }
  function leave() { S.npcWave(); next(); }

  /* ---------- 결과 ---------- */
  function finish() {
    Sound.stopRead(); st = 'end'; paused = false; hide(); hud.hidden = pad.hidden = true; p.faceCam = true; p.mode = 'menu'; p.cheer = 0; p.y = 0; p.grounded = true; p.boost = p.glide = false; S.hideGates(); S.hideNpc(); ents.forEach(e => S.free(e.type, e.mesh)); ents = []; rings = []; Sound.level(.2); Sound.fx('end');
    const rows = AREAS.map(a => { const l = G.log.filter(x => x.area === a), ok = l.filter(x => x.ok).length, ok2 = l.filter(x => !x.ok && x.ok2).length; if (!l.length) return null;
      const lv = [1, 2, 3].map(n => { const m = l.filter(x => x.level === n); return m.length ? `${LEVELS[n]} ${m.filter(x => x.ok).length}/${m.length}` : null; }).filter(Boolean).join(', ');
      return h('tr', 0, h('td', 0, h('b', 0, AREA_NAME[a])), h('td', 0, `${l.length}문제 중 ${ok}문제`), h('td', 0, ok2 ? `${ok2}문제` : '-'), h('td', 0, lv), h('td', 0, h('div.bar', 0, h('i', { style: `width:${ok / l.length * 100}%` })))); });
    const miss = G.log.filter(x => !x.ok), low = AREAS.filter(a => miss.some(x => x.area === a)), tip = { 어휘: '모르는 낱말을 문장 속에서 짐작해 보기', 맞춤법: '줄어든 말을 원래대로 늘려 보기(돼 → 되어)', 문장: '짝이 되는 말 찾기(비록 ~지만)', 읽기: '답의 근거가 되는 문장에 밑줄 긋기' };
    screen.className = 'on'; screen.replaceChildren(h('div.panel.wide', 0,
      h('h1', 0, '끝까지 달렸어요!'), h('p', 0, `고리 ${G.rings}개, 마음 조각 ${G.hearts}개를 모았어요.`),
      h('div.notice', 0, '이 결과는 게임으로 해 본 연습 기록이며, 국어 수준이나 사회성을 판단하는 진단 검사가 아닙니다. 문제 수가 적으니 참고로만 보세요.'),
      h('h2', 0, '국어 영역별 결과'), G.log.length ? h('table', 0, h('thead', 0, h('tr', 0, ['영역', '처음에 맞힘', '힌트 보고 맞힘', '단계별(맞힘/문제)', ''].map(t => h('th', 0, t)))), h('tbody', 0, rows)) : h('p', 0, '이번에는 푼 문제가 없어요.'),
      low.length ? h('p', 0, h('b', 0, '다음에 해 볼 것: '), low.map(a => tip[a]).join(', ')) : null,
      G.flu.length ? [h('h2', 0, '끊어 읽기'), G.flu.map(f => h('div.miss', 0, h('b', 0, f.text), h('div', 0, `문장 잇기에서 다시 고른 횟수 ${f.miss}번` + (f.spm.length ? ` · 읽은 빠르기 1분에 약 ${f.spm.join(' → ')}글자` : ' · 소리 내어 읽기는 건너뜀')))), h('p.note', 0, '빠르기는 학생이 단추를 누른 시간으로 어림한 값입니다.')] : null,
      G.soc.length ? [h('h2', 0, '마음 대화'), G.soc.map(r => h('div.miss', 0, h('b', 0, `${r.s.종류} `), r.s.상황, h('div', 0, `처음 고른 말: ${r.first.말}`), r.first.점수 < 2 ? h('div', 0, `이런 말도 좋아요: ${r.s.선택.find(c => c.점수 === 2).말}`) : null, h('div.note', 0, r.first.까닭)))] : null,
      miss.length ? [h('h2', 0, '다시 볼 문제'), miss.map(x => h('div.miss', 0, h('div.note', 0, `${AREA_NAME[x.area]}${x.title ? ' · ' + x.title : ''}`), h('b', 0, x.q.문제), h('div', 0, `고른 답: ${x.chosen}`), h('div', 0, `맞는 답: ${x.q.보기[0]}`), h('div', 0, x.q.해설 || '')))] : null,
      h('div.btns.noprint', 0, h('button.btn.main', { on: begin }, '다시 달리기'), btn('처음 화면으로', menu), btn('결과 인쇄하기', () => window.print())), h('p.note.noprint', 0, '결과는 저장되지 않습니다. 남기고 싶으면 인쇄해 주세요.')));
    screen.scrollTop = 0;
  }

  /* ---------- 시작 화면과 멈춤 ---------- */
  function opts(key, title, list) { return h('fieldset', 0, h('legend', 0, title), h('div.opts', 0, list.map(([v, t]) => { const i = h('input', { type: 'radio', name: key, value: v }); i.checked = cfg[key] === v; i.addEventListener('change', () => { cfg[key] = v; applyCfg(); }); return h('label', 0, i, t); }))); }
  const comfort = () => [opts('speed', '달리는 빠르기', [['slow', '천천히'], ['mid', '보통'], ['fast', '빠르게']]), opts('size', '글자 크기', [['mid', '보통'], ['big', '크게']]), opts('sound', '소리', [['all', '음악과 효과음'], ['fx', '효과음만'], ['off', '끄기']]), Sound.canRead() ? opts('read', '문제 자동으로 읽어 주기', [['off', '끄기'], ['on', '켜기']]) : null, opts('calm', '화면 흔들림과 휘어짐', [['off', '보통'], ['on', '줄이기']]), opts('quality', '그래픽(느린 컴퓨터는 낮음)', [['auto', '자동'], ['low', '낮음'], ['mid', '보통'], ['high', '높음']])];
  function keys() { return h('dl.keys', 0, [['← →', '길 바꾸기'], ['Space 또는 ↑', '점프, 공중에서 누르고 있으면 활강'], ['Shift', '가속(고리를 모으면 차요). 상자도 부숴요'], ['1 2 3', '답이나 할 말 고르기'], ['Enter', '다음으로'], ['P', '잠깐 멈추기'], ['터치', '화면 단추나 밀기']].map(([a, b]) => [h('dt', 0, a), h('dd', 0, b)])); }
  function menu() {
    reset(); st = 'menu'; paused = false; hide(); hud.hidden = pad.hidden = true; screen.className = 'on'; Sound.level(.25);
    screen.replaceChildren(h('div.panel.menu', 0, h('h1', 0, '다온이의 글빛 질주'), h('p', 0, '하늘다람쥐 다온이와 달리며 국어 문제를 풀고, 친구들과 마음을 나눠요.'),
      opts('level', '시작 단계', [['1', LEVELS[1]], ['2', LEVELS[2]], ['3', LEVELS[3]]]), opts('adapt', '단계 바꾸기', [['on', '맞히는 대로 자동 조절'], ['off', '고른 단계만']]), opts('len', '길이', [['short', '짧게'], ['long', '길게']]),
      h('button.btn.main.start', { on: begin }, '달리기 시작'), h('a.btn.other', { href: 'sky/index.html' }, '새 게임: 하늘섬의 마지막 비행'), h('a.btn.other', { href: 'snowball/index.html' }, '다른 게임: 도깨비 눈싸움'), h('a.btn.other', { href: 'quiz/index.html' }, '다른 게임: 말그림 퀴즈'), h('a.btn.other', { href: 'year/index.html' }, '한 해 마무리: 마지막 등불'), h('details', 0, h('summary', 0, '조작 방법'), keys()), h('details', 0, h('summary', 0, '빠르기, 글자, 소리, 그래픽 설정'), comfort()),
      h('p.note', 0, '이름을 묻지 않고, 결과를 저장하거나 보내지 않아요.')));
    primary = begin;
  }
  function begin() { Sound.start(); applyCfg(); reset(); screen.className = ''; hud.hidden = false; seq = course(); si = -1; p.faceCam = false; $('hZone').textContent = S.themeName(0); primary = null; toast('출발! 고리를 모아 보세요', 2000); next(); }
  function pause(v) {
    if (st === 'menu' || st === 'end' || paused === v) return; paused = v; if (!v) { screen.className = ''; Sound.level(st === 'run' || st === 'gate' ? .42 : .12); return; }
    Sound.stopRead(); Sound.level(0); boostKey = glideHeld = false; screen.className = 'on dim';
    screen.replaceChildren(h('div.panel', 0, h('h1', 0, '잠깐 쉬는 중'), h('button.btn.main.start', { on: () => pause(false) }, '계속하기'), h('details', 0, h('summary', 0, '조작 방법'), keys()), h('details', 0, h('summary', 0, '설정'), comfort(), h('p.note', 0, '빠르기는 다음 판부터 바뀝니다.')), h('div.btns', 0, btn('여기서 마치고 결과 보기', finish), btn('처음 화면으로', menu))));
  }

  /* ---------- 조작 ---------- */
  addEventListener('keydown', e => {
    if (e.ctrlKey || e.altKey || e.metaKey) return; const k = e.key, f = document.activeElement, onCtl = f && f !== document.body && /^(A|BUTTON|INPUT|SUMMARY)$/.test(f.tagName);
    if (k === 'p' || k === 'P' || k === 'ㅔ' || k === 'Escape') { if (!e.repeat) pause(!paused); return; }
    if (screen.classList.contains('on')) { if (k === 'Enter' && !e.repeat && !onCtl) { if (paused) pause(false); else if (st === 'menu') begin(); } return; }
    if ((k === 'Enter' || k === ' ') && onCtl) return;
    if (k === 'ArrowLeft' || k === 'a' || k === 'A' || k === 'ㅁ') { step(-1); e.preventDefault(); }
    else if (k === 'ArrowRight' || k === 'd' || k === 'D' || k === 'ㅇ') { step(1); e.preventDefault(); }
    else if (k === ' ' || k === 'ArrowUp' || k === 'w' || k === 'W' || k === 'ㅈ') { if (k === 'ArrowUp' && !card.hidden && card.scrollHeight > card.clientHeight + 4 && primary) return; e.preventDefault(); if (!e.repeat) jump(); }
    else if (k === 'Shift') boostKey = true;
    else if (k >= '1' && k <= '3' && !e.repeat) { if (st === 'talk') { const b = card.querySelector(`[data-pick="${k - 1}"]`); if (b && !b.disabled) b.click(); } else setLane(k - 1); }
    else if (k === 'Enter' && primary && !e.repeat) { e.preventDefault(); const f2 = primary; Sound.fx('tap'); f2(); }
  });
  addEventListener('keyup', e => { if (e.key === ' ' || e.key === 'ArrowUp' || /^[wWㅈ]$/.test(e.key)) glideHeld = false; if (e.key === 'Shift') boostKey = false; });
  addEventListener('blur', () => { boostKey = glideHeld = false; if (st === 'run' || st === 'gate' || st === 'chain') pause(true); });
  $('bPause').addEventListener('click', e => { e.currentTarget.blur(); pause(true); });
  pad.querySelectorAll('button').forEach(b => {
    const k = b.dataset.k, dn = e => { e.preventDefault(); if (k === 'left') step(-1); else if (k === 'right') step(1); else if (k === 'jump') jump(); else boostKey = true; }, up = () => { if (k === 'jump') glideHeld = false; if (k === 'boost') boostKey = false; };
    b.addEventListener('pointerdown', dn); ['pointerup', 'pointercancel', 'pointerleave'].forEach(n => b.addEventListener(n, up)); b.addEventListener('contextmenu', e => e.preventDefault());
  });
  let sw = null; const view = $('view');
  view.addEventListener('pointerdown', e => { sw = { x: e.clientX, y: e.clientY }; });
  view.addEventListener('pointermove', e => { if (!sw) return; const x = e.clientX - sw.x, y = e.clientY - sw.y; if (Math.abs(x) > 42 && Math.abs(x) > Math.abs(y)) { step(x > 0 ? 1 : -1); sw = null; } else if (y < -42) { jump(); sw = null; } });
  ['pointerup', 'pointercancel'].forEach(n => addEventListener(n, () => { if (sw || st !== 'run') sw = null; if (!pad.matches(':active')) glideHeld = false; }));

  /* ---------- 매 화면 계산 ---------- */
  function hit(e) {
    if (e.type === 'spring') { vy = 19; p.grounded = false; Sound.fx('spring'); S.burst(p.x, .5, p.d, 16, ['#ff5c33', '#ffe066'], 5); e.done = true; return; }
    if (e.type === 'boost') { padBoost = 1.6; Sound.fx('boost'); e.done = true; return; }
    if (p.boost) { e.done = e.gone = true; G.rings += 1; Sound.fx('smash'); S.shake(.5); S.burst(e.x, 1, e.d, 34, ['#a8743f', '#ffd23f', '#ffffff'], 8); return; }
    if (p.stun > 0) return; e.done = true; const n = Math.min(5, G.rings); G.rings -= n; p.stun = 1.3; if (e.type === 'block') { e.gone = true; S.burst(e.x, 1, e.d, 20, ['#a8743f', '#6d4522'], 6); } p.speed *= .35; Sound.fx('hit'); S.shake(.8); S.burst(p.x, 1.4, p.d, 8 + n * 3, ['#ffc928', '#fff0b3'], 6);
  }
  function update(dt) {
    const running = st === 'run' || st === 'gate' || st === 'chain'; let want = 0;
    if (st === 'run') want = base; else if (st === 'gate') want = base * 1.15; else if (st === 'chain') want = base * .72; else if (st === 'ask' || st === 'fb' || st === 'read') want = 7;
    else if (st === 'meet') want = Math.min(base, Math.max(0, (cur.d - 3.3 - p.d) * 1.5));
    if (padBoost > 0) padBoost -= dt;
    const keyB = boostKey && energy > 0 && st === 'run'; if (keyB) energy = Math.max(0, energy - 26 * dt); const was = p.boost; p.boost = running && st !== 'chain' && (keyB || padBoost > 0); if (p.boost && !was && keyB) Sound.fx('boost'); if (p.boost) want *= 1.55;
    p.speed = st === 'meet' ? Math.min(damp(p.speed, want, 5, dt), Math.max(want, .0)) : damp(p.speed, want, p.boost ? 4 : 2.4, dt); if (want === 0 && p.speed < .05) p.speed = 0;
    p.d += p.speed * dt; const tx = (lane - 1) * S.LANE, px = p.x; p.x = damp(p.x, tx, 11, dt); p.lean = damp(p.lean, dt > 0 ? Math.max(-1, Math.min(1, (p.x - px) / dt / 18)) : 0, 12, dt);
    if (!p.grounded) { p.glide = glideHeld && vy < 0; vy -= 28 * dt; if (p.glide) vy = Math.max(vy, -2.6); p.y += vy * dt; if (p.y <= 0) { p.y = 0; vy = 0; p.grounded = true; p.glide = false; S.burst(p.x, .1, p.d, 6, ['#ffffff'], 2.5); } }
    p.stun = Math.max(0, p.stun - dt); p.cheer = Math.max(0, p.cheer - dt);
    ents = ents.filter(e => { const past = p.d - e.d; if (past > 1.2 && e.type !== 'boost') e.mesh.scale.setScalar(Math.max(.01, 1 - (past - 1.2) / 3)); if (e.gone || past > (e.type === 'boost' ? 12 : 4.2)) { S.free(e.type, e.mesh); return false; } if (!e.done && Math.abs(e.d - p.d) < (e.type === 'boost' ? 2.2 : .95) + p.speed * dt * .5 && Math.abs(e.x - p.x) < 1.5) { const top = { hurdle: .72, block: 1.75, spring: .7, boost: .5 }[e.type]; if (p.y < top) hit(e); } return true; });
    rings = rings.filter(r => { const dz = r.d - p.d; if (dz < -2.5) return false; const reach = p.boost ? 2.6 : 1.35; if (Math.abs(dz) < 1.1 + p.speed * dt && Math.abs(r.x - p.x) < reach && Math.abs(r.y - p.y - .95) < 1.55) { G.rings++; energy = Math.min(100, energy + 3.5); Sound.fx('ring'); S.burst(r.x, r.y, r.d, 5, ['#ffc928', '#fff3b0'], 3); return false; } return true; });
    if (st === 'ask') { gateD = p.d + 40; S.moveGates(gateD); } else if (st === 'gate' || st === 'chain') S.moveGates(gateD);
    if (st === 'run' && p.d >= segEnd) next(); else if (st === 'gate' && p.d >= gateD) judge(); else if (st === 'chain' && p.d >= gateD) chainHit(); else if (st === 'meet' && cur.d - 3.3 - p.d < .35) talk();
    $('hRing').textContent = G.rings; $('hHeart').textContent = G.hearts; $('hBoost').style.width = energy + '%'; if (seq) $('hProg').style.width = Math.min(100, si / (seq.length - 1) * 100) + '%';
  }
  function watchSpeed(raw) {
    if (cfg.quality !== 'auto' || document.hidden || raw > .3) return; if (autoWait > 0) { autoWait -= raw; return; }
    fpsT += raw; if (++fpsN < 100) return; const a = fpsT / fpsN; fpsT = fpsN = 0; const cur = autoQ; if (a > .03) autoQ = autoQ === 'high' ? 'mid' : 'low'; else if (a < .0175 && autoQ === 'mid' && !watchSpeed.fell) autoQ = 'high';
    if (cur !== autoQ) { if (a > .03) watchSpeed.fell = true; autoWait = 1.5; S.setQuality(autoQ); }
  }
  function frame(dt) { if (!paused && st !== 'menu' && st !== 'end') update(dt); S.drawRings(rings, p.d); S.update(paused ? 0 : dt, p); }
  let last = 0; function loop(t) { const raw = (t - last) / 1000; last = t; if (raw > 0) { watchSpeed(raw); frame(Math.min(raw, .05)); } requestAnimationFrame(loop); }

  /* ---------- 시작 ---------- */
  const bad = checkData();
  if (bad.length) { screen.className = 'on'; screen.replaceChildren(h('div.panel', 0, h('h2', 0, '문제 파일에 고칠 곳이 있어요'), bad.slice(0, 8).map(t => h('p', 0, t)))); window.gameReady = true; return; }
  try { S.init(view); } catch (e) { console.error(e); screen.className = 'on'; screen.replaceChildren(h('div.panel', 0, h('h2', 0, '3D 화면을 켤 수 없어요'), h('p', 0, '크롬이나 엣지 최신 버전에서 열고, 브라우저 설정의 "가능한 경우 그래픽 가속 사용"을 켜 주세요.'))); window.gameReady = true; return; }
  applyCfg(); menu(); window.gameReady = true; requestAnimationFrame(loop);
  if (location.hash === '#debug') window.DBG = { frame, get s() { return { st, paused, lane, si, seq, cur, G, p, gateD, off, ents: ents.length, rings: rings.length, autoQ, energy, draw: S.info() }; }, primary: () => primary && primary(), setLane, step, jump, ents: () => ents };
})();
