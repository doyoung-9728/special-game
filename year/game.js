/* 이야기 진행, 화면, 조작, 두 기기 연결 */
(function () {
  'use strict';
  const $ = i => document.getElementById(i), ST = window.이야기, CH = ST.장, W = window.World, now = () => performance.now();
  function h(tag, o, ...kids) { const [t, ...c] = tag.split('.'), e = document.createElement(t); if (c.length) e.className = c.join(' '); for (const k in o || {}) { if (k === 'on') e.onclick = o[k]; else if (k in e) e[k] = o[k]; else e.setAttribute(k, o[k]); } e.append(...kids.flat(3).filter(x => x != null && x !== false)); return e; }
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), hyp = Math.hypot;

  /* ---------- 상태 ---------- */
  let G = null, me = 0, net = null, host = true, code = '', id = '', paused = false, started = false;
  let P = [{}, {}], peerAt = -1e9, peerId = '', outbox = [], sn = Date.now(), dirty = true, sentS = 0, sentP = 0, sentAt = 0, since = 0;
  const fresh = () => ({ v: 1, ch: 0, st: 0, sub: {}, names: ['별이', '달이'], kinds: ['cat', 'bear'], ans: {}, stars: {}, el: 0 });
  const step = () => CH[G.ch].걸음[G.st], uid = () => G.ch * 100 + G.st;
  const solo = () => !net || now() - peerAt > 7000;   // 상대가 없으면 한 기기에서 둘 다 쓴다
  const save = () => { if (!host || !G || !started) return; try { localStorage.setItem('year-save', JSON.stringify(G)); } catch (e) { } };
  const load = () => { try { const g = JSON.parse(localStorage.getItem('year-save')); return g && g.v === 1 && CH[g.ch] && CH[g.ch].걸음[g.st] ? g : null; } catch (e) { return null; } };
  const wipe = () => { try { localStorage.removeItem('year-save'); } catch (e) { } };
  /* 지금 걸음까지 오면서 정해진 장소와 효과 */
  function back(f) { for (let i = G.st; i >= 0; i--) { const s = CH[G.ch].걸음[i]; if (f(s, i)) return s; } return null; }
  const fxOn = n => !!back(s => s.fx === n);
  const lit = () => { if (G.ch < 4) return Math.max(0, G.ch - 1); if (G.ch === 4) return 3; const i = CH[5].걸음.findIndex(s => s.등불); return G.st > i ? 4 : G.st === i ? 3 : 3; };

  /* ---------- 글자 바꾸기 ---------- */
  function josa(w, pair) { const [a, b] = pair.split('/'), c = w.charCodeAt(w.length - 1) - 0xac00, f = c >= 0 && c < 11172 ? c % 28 : 0; return w + (pair === '으로/로' ? (f && f !== 8 ? a : b) : f ? a : b); }
  const T = s => String(s).replace(/\{([st])([^}]*)\}/g, (_, w, j) => { const n = G.names[w === 's' ? 0 : 1]; return j ? josa(n, j) : n; });
  const who = w => w === 's' ? G.names[0] : w === 't' ? G.names[1] : w === 'na' ? '이야기' : ST.사람[w] || '';

  /* ================= 진행 규칙 (방을 만든 기기에서만 계산) ================= */
  function act(a) { a.u = uid(); if (host) apply(a, me); else { a.n = ++sn; outbox.push(a); if (outbox.length > 8) outbox.shift(); dirty = true; sentAt = 0; } }
  function done() {
    G.sub = {}; G.st++; if (G.st >= CH[G.ch].걸음.length) { if (G.ch + 1 >= CH.length) { G.st--; return; } G.ch++; G.st = 0; }
    if (step().t === 'world') { G.at = step().at; done(); return; } save(); dirty = true;
  }
  function jump(ch) { G.ch = ch; G.st = 0; G.sub = {}; if (step().t === 'world') done(); save(); dirty = true; }
  function apply(a, w) {
    if (a.k === 'star') { const n = a.w; if (!G.stars[n]) G.stars[n] = []; if (!G.stars[n].includes(a.i)) { G.stars[n].push(a.i); save(); } dirty = true; return; }
    if (a.u !== uid()) return; const s = step(), b = G.sub; dirty = true;
    const quiz = (right, last) => { if (a.k === 'pick' && b.o == null) { b.o = a.o; if (!right(a.o)) (b.tr = b.tr || []).push(a.o); } else if (a.k === 'next' && b.o != null) { if (right(b.o)) last(); else b.o = null; } };
    switch (s.t) {
      case 'say': if (a.k === 'next' && a.i === (b.i || 0)) { b.i = a.i + 1; if (b.i >= s.줄.length) done(); } break;
      case 'go': if (a.k === 'visit') done(); break;
      case 'collect': b.g = b.g || []; if (a.k === 'get' && !b.g.includes(a.i)) { b.g.push(a.i); if (b.g.length >= s.수) done(); } break;
      case 'choice': quiz(o => s.고르기[o].좋음, done); break;
      case 'read': if (b.q == null) { if (a.k === 'start') b.q = 0; } else if (a.q === b.q) quiz(o => o === 0, () => { b.q++; b.o = null; b.tr = []; if (b.q >= s.물음.length) done(); }); break;
      case 'find': if (a.k === 'visit') { const p = s.곳.find(q => q.at === a.at); if (p.맞음) done(); else { b.msg = p.힌트; b.mi = (b.mi || 0) + 1; } } break;
      case 'clues': b.v = b.v || []; if (a.k === 'visit' && !b.open) { b.open = a.at; if (!b.v.includes(a.at)) b.v.push(a.at); } if (a.k === 'next' && b.open === a.at) { b.open = null; if (b.v.length >= s.곳.length) done(); } break;
      case 'seq': if (b.n == null) { if (a.k === 'start') b.n = 0; break; } if (a.k === 'visit') { const i = s.곳.findIndex(q => q.at === a.at); if (i === b.n) { b.n++; if (b.n >= s.곳.length) done(); } else if (i > b.n) { b.msg = s.곳[b.n].힌트; b.mi = (b.mi || 0) + 1; } } break;
      case 'order': if (a.k === 'solved') b.ok = 1; if (a.k === 'next' && b.ok) done(); break;
      case 'ride': if (a.k === 'go') b.on = 1; if (a.k === 'next' && b.fin) done(); break;
      case 'bell': if (a.k === 'hit' && a.i === (b.n || 0)) { b.n = a.i + 1; if (b.n >= s.수) { b.fin = 1; setTimeout(() => { if (G.sub === b) { done(); } }, 2600); } } break;
      case 'talk': if (a.k === 'write') { b.w = b.w || [null, null]; if (a.s === 0 || a.s === 1) b.w[a.s] = String(a.t || '').slice(0, 300); if (b.w[0] != null && b.w[1] != null) { G.ans[s.열쇠] = b.w.slice(); b.ok = 1; } } if (a.k === 'next' && b.ok) done(); break;
      case 'count': if (a.k === 'go' && !b.on) { b.on = 1; const q = b; let n = 10; q.n = n; const iv = setInterval(() => { if (G.sub !== q) return clearInterval(iv); q.n = --n; dirty = true; if (n <= 0) { clearInterval(iv); setTimeout(() => { if (G.sub === q) done(); }, 1200); } }, 1150); } break;
    }
  }

  /* ================= 화면 ================= */
  let key = '', worldKey = '', upd = null, busy = false, spots = [], near = null, wasSub = {}, focus = null, song = '';
  const card = $('card'), big = $('big');
  const hide = () => { card.hidden = big.hidden = true; card.className = ''; card.replaceChildren(); big.replaceChildren(); $('steer').hidden = true; const c = $('count'); if (c) c.remove(); };
  let tt; function toast(t, ms) { $('toast').textContent = T(t); $('toast').classList.add('on'); clearTimeout(tt); tt = setTimeout(() => $('toast').classList.remove('on'), ms || 2600); }
  const showCard = (cls, ...k) => { card.className = cls || ''; card.replaceChildren(...k.flat(2).filter(Boolean)); card.hidden = false; card.scrollTop = 0; };
  const showBig = (...k) => { big.replaceChildren(h('div.sheet', 0, ...k)); big.hidden = false; };
  const nextB = (t, f) => h('button.main', { on: () => { Snd.fx('tap'); f(); }, id: 'nx' }, t || '다음');
  const readB = (list, on) => Snd.can() ? h('button', { on: () => Snd.read([].concat(list).map(T), on) }, '읽어 주기') : null;
  const shuffle = (n, sd) => { const a = [...Array(n).keys()]; let s = sd * 7919 + 17; for (let i = n - 1; i > 0; i--) { s = s * 16807 % 2147483647; const j = s % (i + 1);[a[i], a[j]] = [a[j], a[i]]; } return a; };

  function world() {
    let w = null, at = 'start', idx = -1; for (let i = G.st; i >= 0; i--) if (CH[G.ch].걸음[i].t === 'world') { w = CH[G.ch].걸음[i].w; at = CH[G.ch].걸음[i].at; idx = i; break; }
    const s = step(); if (s.t === 'ride') { w = s.종류; idx = G.st + 50; } const k = G.ch + ':' + w + ':' + idx; if (k === worldKey) return false; const first = !worldKey; worldKey = k; const go = () => {
      W.load(w); const st = W.state(); if (!st.ride) { const p = W.spot(at) || [0, 20], d = Math.atan2(-p[0], -p[1]), l = hyp(p[0], p[1]) || 1, q = at.startsWith('gate') ? [p[0] * (1 - 4 / l), p[1] * (1 - 4 / l)] : p; W.place(0, q[0], q[1], d); W.place(1, q[0] - Math.cos(d) * 1.6, q[1] + Math.sin(d) * 1.6, d); W.yaw = d + Math.PI; W.pitch = .26; } W.snap(); setup(); W.showStars(G.stars[w] || []);
      const sg = { hub: 'night', finale: 'night', spring: 'spring', beach: 'beach', light: 'beach', autumn: 'autumn', winter: 'night', boat: 'ride', sled: 'ride' }[w]; song = sg; Snd.song(sg);
    };
    if (first) { go(); return true; } busy = true; $('fade').classList.add('on'); hide(); $('use').hidden = true; setTimeout(() => { go(); key = ''; busy = false; render(); $('fade').classList.remove('on'); }, 480); return true;
  }
  /* 되돌아왔을 때도 같은 모습이 되도록, 지나온 걸음의 결과를 세계에 반영한다 */
  function setup() {
    const c = W.state(), steps = CH[G.ch].걸음; if (c.ride) return; let from = 0; for (let i = G.st; i >= 0; i--) if (steps[i].t === 'world') { from = i; break; }
    for (let i = from; i <= G.st; i++) { const s = steps[i]; if (s.옮김) for (const k in s.옮김) W.moveNpc(k, s.옮김[k]); if (i < G.st) { if (s.t === 'seq') { for (const k in c.fires) c.fires[k].on = 1; c.bell.thaw = 1; } if (s.등불) for (const k in c.posts) post(k); if (s.t === 'choice' && s.누구 === 'cloud') W.npcs.cloud.calm = 1; if (s.t === 'collect') W.items(null); } }
    if (W.npcs.cloud && W.npcs.cloud.calm) calmCloud();
  }
  function post(k) { const p = W.state().posts[k]; if (p && !p.on) { p.on = 1; p.b.material.color.set(p.color); p.g.material.opacity = .85; } }
  function calmCloud() { const c = W.npcs.cloud; c.calm = 1; const t = W.spot('tree'); c.x = t[0] + 4.6; c.z = t[1] + 3.4; W.state().spots.cloud = [c.x, c.z]; }

  function render() {
    if (!G || busy || !started) return; if (world() && busy) return; const s = step(), b = G.sub, k = uid() + JSON.stringify([s.t === 'collect' || s.t === 'ride' && b.on && !b.fin || s.t === 'bell' && !b.fin || s.t === 'count' ? 0 : s.t === 'talk' && !solo() ? [b.ok, !!(b.w && b.w[me] != null)] : b, solo()]);
    $('chap').textContent = CH[G.ch].이름; if (k !== key) { const stepNew = !key || key.split(/[\[{]/)[0] !== String(uid()); key = k; Snd.stop(); hide(); upd = null; spots = []; focus = null; if (stepNew) enter(s); draw(s, b); wasSub = JSON.parse(JSON.stringify(b)); } if (upd) upd();
    if (s.t === 'collect') { (b.g || []).forEach(i => W.hideItem(i)); $('cnt').hidden = false; $('cnt').textContent = `${(b.g || []).length} / ${s.수}`; } else if (s.t === 'ride' && b.on) { $('cnt').hidden = false; $('cnt').textContent = `빛 ${(b.got || []).length}`; } else $('cnt').hidden = true;
    (G.stars[W.name()] || []).forEach(i => W.hideStar(i));
  }
  function enter(s) { /* 새 걸음에 들어설 때 한 번만 */
    if (s.t === 'collect') W.items(s.물건); else W.items(null); if (s.옮김) for (const k in s.옮김) W.moveNpc(k, s.옮김[k]); const pv = G.st > 0 ? CH[G.ch].걸음[G.st - 1] : null;
    if (pv) { if (pv.t === 'collect' || pv.t === 'find' || pv.t === 'order') { Snd.fx('light'); W.cheer(); } if (pv.t === 'seq') { const c = W.state(); if (c.fires) { for (const k in c.fires) c.fires[k].on = 1; c.bell.thaw = 1; } Snd.fx('light'); } if (pv.등불) { for (const k in W.state().posts) post(k); Snd.fx('light'); } if (pv.t === 'choice' && pv.누구 === 'cloud') { calmCloud(); Snd.fx('light'); } if (pv.t === 'talk') { Snd.fx('light'); W.cheer(); } }
    if (s.fx === 'lighthouse' || s.fx === 'bloom') Snd.fx('light'); if (s.fx === 'dawn') { Snd.song('dawn'); Snd.fx('bell'); for (let i = 0; i < 9; i++) setTimeout(() => { W.firework(); Snd.fx('boom'); }, 500 + i * 650); }
  }
  const goal = t => { $('task').textContent = t ? T(t) : ''; };
  const faceOf = w => w === 'na' || w === 's' || w === 't' ? null : W.npcs[w] ? w : null;
  function draw(s, b) { goal(s.할일); W.guide(null); ({ say, go, collect, choice, read, find, clues, seq, order, ride, bell, talk, count, end })[s.t](s, b); }

  function say(s, b) {
    const i = b.i || 0, L = s.줄[i]; if (!L) return; const [w, t, m] = L, mine = w === 's' || w === 't'; goal(''); let f = faceOf(w); if (!f) for (let j = i; j >= 0 && !f; j--) f = faceOf(s.줄[j][0]); const pv = CH[G.ch].걸음[G.st - 1]; if (!f && w === 'na' && pv) f = faceOf(pv.t === 'go' ? pv.at : pv.t === 'choice' ? pv.누구 : 's'); if (w === 'na' && s.fx) f = null; focus = f; if (faceOf(w)) W.mood(w, m); if (mine) W.wave(w === 's' ? 0 : 1);
    showCard(w === 'na' ? 'na' : w === 's' ? 'me' : w === 't' ? 'tea' : '', h('div.who', 0, who(w), mine ? h('span.note', 0, `  ${w === 's' ? josa(G.names[0], '이/가') : josa(G.names[1], '이/가')} 소리 내어 읽어요`) : ''), h('p.txt', 0, T(t)), h('div.row', 0, readB(t), h('span.note', 0, `${i + 1} / ${s.줄.length}`), h('span.sp'), nextB('다음', () => act({ k: 'next', i }))));
  }
  function go(s) { const p = W.spot(s.at); spots = [{ at: s.at, p, label: s.단추, near: s.at === 'tree' ? 6.5 : 3.6 }]; W.guide(p); }
  function collect() { W.guide(null); }
  function choice(s, b) {
    focus = s.누구; goal(''); const o = b.o, ord = shuffle(s.고르기.length, uid());
    if (o == null) { showCard('', h('h2', 0, T(s.물음)), h('div.list', 0, ord.map(i => h('button', { on: () => act({ k: 'pick', o: i }), disabled: (b.tr || []).includes(i) }, T(s.고르기[i].말)))), h('p.note', 0, '소리 내어 읽어 보고, 함께 의논해서 골라요.')); return; }
    const q = s.고르기[o]; W.mood(s.누구, q.기분); Snd.fx(q.좋음 ? 'ok' : 'no'); showCard('', h('div.who', 0, who(s.누구)), h('p.txt', 0, T(q.반응)), h('p.fb' + (q.좋음 ? '' : '.no'), 0, T(q.까닭)), h('div.row.end', 0, nextB(q.좋음 ? '다음' : '다른 말 골라 보기', () => act({ k: 'next' }))));
  }
  function passage(s, on) { const ps = s.글.map(t => h('p', 0, T(t))); return [h('div.pas' + (s.t === 'seq' ? '.poem' : ''), 0, ps), readB(s.글, i => ps.forEach((p, j) => p.classList.toggle('on', i === j)))]; }
  function read(s, b) {
    goal(''); const [p, r] = passage(s); if (b.q == null) { showBig(h('h2', 0, T(s.제목)), p, h('p.note', 0, '한 문장씩 번갈아 소리 내어 읽어 보세요.'), h('div.row', 0, r, h('span.sp'), nextB('다 읽었어요', () => act({ k: 'start' })))); return; }
    const q = s.물음[b.q], ord = shuffle(3, uid() * 5 + b.q), ok = b.o === 0; if (b.o != null) Snd.fx(ok ? 'ok' : 'no');
    showBig(h('div.two', 0, h('div.list', 0, h('h3', 0, T(s.제목)), p, r ? h('div.row', 0, r) : null), h('div.list', 0, h('span.note', 0, `물음 ${b.q + 1} / ${s.물음.length}`), h('h2', 0, T(q.문제)), h('div.list', 0, ord.map(i => { const e = h('button', { on: () => act({ k: 'pick', o: i, q: b.q }), disabled: b.o != null || (b.tr || []).includes(i) }, T(q.보기[i])); if (b.o === i) e.classList.add(ok ? 'right' : 'wrong'); return e; })), b.o != null ? h('p.fb' + (ok ? '' : '.no'), 0, ok ? '맞았어요! 글에서 잘 찾아냈어요.' : '힌트: ' + T(q.힌트)) : null, b.o != null ? h('div.row.end', 0, nextB(ok ? '다음' : '다시 생각하기', () => act({ k: 'next', q: b.q }))) : null)));
  }
  function find(s, b) { spots = s.곳.map(q => ({ at: q.at, p: W.spot(q.at), label: q.이름 + '에서 찾기', near: 4 })); if (b.mi && b.mi !== wasSub.mi) { toast(b.msg, 5200); Snd.fx('no'); } tagSpots(s.곳); }
  let spotTags = []; const tagSpots = l => { spotTags = l.map(q => ({ p: W.spot(q.at), t: q.이름 })); };
  function clues(s, b) {
    const v = b.v || []; if (b.open) {
      const q = s.곳.find(x => x.at === b.open), nx = nextB('다음', () => act({ k: 'next', at: b.open })); goal(''); focus = q.누구 || null; if (q.누구) W.mood(q.누구, q.기분);
      if (s.등불) { post(q.at); Snd.fx('light'); W.sparkle(...W.spot(q.at)); const a = G.ans[q.기억]; showCard('', h('div.who', 0, q.이름), h('p', 0, '등불 속에 우리가 나눈 이야기가 비칩니다.'), a ? [0, 1].map(i => h('div.said', 0, h('b', 0, G.names[i]), a[i] || '말로 나눈 이야기')) : h('p.txt', 0, '따뜻한 빛이 손끝에 번집니다.'), h('div.row.end', 0, nx)); }
      else { Snd.fx('get'); showCard('', h('div.who', 0, q.이름), h('p.txt', 0, T(q.글)), h('div.row', 0, readB(q.글), h('span.sp'), nx)); } return;
    }
    spots = s.곳.filter(q => !v.includes(q.at)).map(q => ({ at: q.at, p: W.spot(q.at), label: s.등불 ? q.이름 + ' 켜기' : q.누구 ? q.이름 + ' 이야기 듣기' : q.이름 + ' 살펴보기', near: 3.8 })); tagSpots(s.곳.filter(q => !v.includes(q.at))); upd = () => { $('cnt').hidden = false; $('cnt').textContent = `${v.length} / ${s.곳.length}`; if (spots.length) { const m = W.heroes[me]; W.guide(spots.slice().sort((x, y) => hyp(x.p[0] - m.x, x.p[1] - m.z) - hyp(y.p[0] - m.x, y.p[1] - m.z))[0].p); } };
  }
  function seq(s, b) {
    const [p, r] = passage(s); if (b.n == null) { goal(''); showBig(h('h2', 0, s.제목), p, h('p.note', 0, '한 줄씩 읽고, 어떤 곳을 말하는지 생각해 보세요. 불을 붙이는 동안에도 시를 다시 볼 수 있어요.'), h('div.row', 0, r, h('span.sp'), nextB('불 붙이러 가기', () => act({ k: 'start' })))); return; }
    const c = W.state(); s.곳.forEach((q, i) => { const on = i < b.n ? 1 : 0; if (on && !c.fires[q.at].on) { Snd.fx('fire'); W.sparkle(...W.spot(q.at), '#ffb35a'); } c.fires[q.at].on = on; }); if (b.mi && b.mi !== wasSub.mi) { toast('아직 차례가 아니에요. ' + b.msg, 5600); Snd.fx('no'); }
    spots = s.곳.slice(b.n).map(q => ({ at: q.at, p: W.spot(q.at), label: q.이름 + '에 불 붙이기', near: 3.6 })); tagSpots(s.곳.slice(b.n)); showCard('', h('div.row', 0, h('b', 0, `${b.n + 1}번째 줄:`), h('span', 0, s.글[b.n]), h('span.sp'), h('button', { on: () => { showBig(h('h2', 0, s.제목), passage(s)[0], h('div.row.end', 0, nextB('닫기', () => { big.hidden = true; }))); } }, '시 다시 보기'))); card.classList.add('slim'); upd = () => { $('cnt').hidden = false; $('cnt').textContent = `${b.n} / ${s.곳.length}`; };
  }
  function order(s, b) {
    goal(''); if (b.ok) { showBig(h('h2', 0, s.제목), h('div.list', 0, s.카드.map((t, i) => h('p.fb', 0, `${i + 1}. ${T(t)}`))), h('p', 0, '차례가 딱 맞았어요! 처음부터 끝까지 이어서 읽어 보세요.'), h('div.row', 0, readB(s.카드), h('span.sp'), nextB('다음', () => act({ k: 'next' })))); return; }
    const ord = shuffle(s.카드.length, uid() + 3), put = [], a = h('div.list'), z = h('div.list'), msg = h('p.fb.no', { hidden: true });
    const paint = () => { a.replaceChildren(h('h3', 0, '고른 차례'), ...put.map((i, n) => h('button', { on: () => { put.splice(n); paint(); } }, `${n + 1}. ${T(s.카드[i])}`)), put.length < s.카드.length ? h('p.note', 0, '오른쪽에서 다음에 올 문장을 고르세요. 잘못 골랐으면 고른 문장을 누르면 돌아가요.') : h('div.row', 0, nextB('이 차례로 확인하기', check))); z.replaceChildren(h('h3', 0, '남은 문장'), ...ord.filter(i => !put.includes(i)).map(i => h('button', { on: () => { Snd.fx('tap'); msg.hidden = true; put.push(i); paint(); } }, T(s.카드[i])))); };
    const check = () => { const k = put.findIndex((v, i) => v !== i); if (k < 0) { Snd.fx('ok'); act({ k: 'solved' }); return; } Snd.fx('no'); put.splice(k); msg.textContent = (k ? `${k}번째까지 맞았어요. ` : '첫 문장부터 다시 생각해 봐요. ') + '힌트: ' + s.힌트; msg.hidden = false; paint(); }; paint(); showBig(h('h2', 0, s.제목), h('p', 0, s.물음), msg, h('div.two', 0, a, z));
  }
  function ride(s, b) {
    if (b.fin) { goal(''); Snd.fx('light'); showCard('', h('h2', 0, s.종류 === 'boat' ? '등대섬에 도착했어요!' : '종탑 마을에 도착했어요!'), h('p', 0, `둘이 함께 빛 ${(b.got || []).length}개를 모았어요.`), h('div.row.end', 0, nextB('내리기', () => act({ k: 'next' })))); return; }
    if (!b.on) { showCard('', h('h2', 0, s.종류 === 'boat' ? '뗏목 타기' : '눈썰매 타기'), h('p', 0, solo() ? '← → 키나 화면 단추로 움직여요. 한 사람은 앞을 보며 방향을 말해 주고, 한 사람은 움직여요. 중간에 바꿔도 좋아요.' : '두 사람의 방향이 합쳐져요. 같은 쪽을 누르면 빠르게, 서로 다르면 똑바로 가요. 말로 신호를 맞춰 보세요!'), h('p.note', 0, '부딪쳐도 괜찮아요. 잠깐 느려졌다가 다시 갈 수 있어요.'), h('div.row.end', 0, nextB('출발!', () => act({ k: 'go' })))); return; }
    if (touch) $('steer').hidden = false;
  }
  let gph = 0; function bell(s, b) {
    if (b.fin) { goal(''); return; } const bar = h('i'), txt = h('h2'), btn = nextB('댕— 울리기!', hit), turn = () => (G.sub.n || 0) % 2; let last = 0, lk = 0; focus = null;
    function hit() { const n = G.sub.n || 0; if (now() < lk || !solo() && turn() !== me) return; const x = .5 + .5 * Math.sin(gph); if (x > .34 && x < .66) { lk = now() + 700; act({ k: 'hit', i: n }); } else { Snd.fx('no'); toast('초록색 칸에 왔을 때 눌러요!', 1300); lk = now() + 350; } }
    showCard('', txt, h('div.gauge', 0, h('u'), bar), h('div.row', 0, h('span.note', 0, '막대가 초록색 칸에 올 때 눌러요. 서로 "하나, 둘, 셋!"을 외쳐 주세요.'), h('span.sp'), btn)); upd = () => { const n = G.sub.n || 0; if (n !== last) { last = n; ring(n); } txt.textContent = `${G.names[turn()]} 차례  (${n} / ${s.수})`; bar.style.left = (50 + 50 * Math.sin(gph)) + '%'; btn.disabled = !solo() && turn() !== me; };
  }
  function ring(n) { Snd.fx('bell'); const c = W.state(); if (c.bell) c.bell.v = (n % 2 ? 1 : -1) * (1 + n * .28); }
  function talk(s, b) {
    goal(''); const wr = b.w || [null, null], both = solo(), L = s.편지, ttl = i => L ? `${josa(G.names[i], '이/가')} ${G.names[1 - i]}에게` : `${G.names[i]}의 이야기`;
    if (b.ok) { showBig(h('h2', 0, s.제목), [0, 1].map(i => h('div.said', 0, h('b', 0, ttl(i)), b.w[i] || '말로 나눈 이야기')), h('p.note', 0, L ? '상대가 쓴 편지를 천천히 소리 내어 읽어 주세요.' : '상대의 이야기에서 궁금한 점을 하나 물어보세요.'), h('div.row.end', 0, nextB('마음에 담기', () => act({ k: 'next' })))); return; }
    const box = i => { if (wr[i] != null) return h('div.list', 0, h('h3', 0, ttl(i)), h('p.fb', 0, '다 썼어요. 상대를 기다리는 중…')); const a = h('textarea', { maxLength: 300, placeholder: '여기에 쓰거나, 말로 이야기해도 돼요.' }); a.setAttribute('aria-label', ttl(i)); a.value = drafts[uid() + ':' + i] || ''; a.oninput = () => { drafts[uid() + ':' + i] = a.value; }; const put = v => { Snd.fx('ok'); act({ k: 'write', s: i, t: v }); if (!host) { wait.hidden = false; bt.forEach(x => x.disabled = true); } }, wait = h('p.fb', { hidden: true }, '다 썼어요. 상대를 기다리는 중…'), bt = [h('button', { on: () => put('') }, '말로 했어요'), h('button.main', { on: () => { const v = a.value.trim(); if (!v) { a.focus(); toast('한 줄만 써도 좋아요. 말로 했다면 "말로 했어요"를 눌러요.'); return; } put(v); } }, '다 썼어요')];
      return h('div.list', 0, h('h3', 0, ttl(i)), h('div.chips', 0, (s.첫말 || []).map(c => h('button', { on: () => { const v = a.value; a.value = v + (v && !/\s$/.test(v) ? ' ' : '') + c; a.oninput(); a.focus(); } }, c.trim() + ' …'))), a, h('div.row.end', 0, bt), wait); };
    showBig(h('h2', 0, s.제목), h('div.list', 0, s.물음.map(q => h('p.fb', 0, q))), both ? h('div.two', 0, box(0), box(1)) : box(me), h('p.note', 0, '서로 먼저 말로 이야기한 뒤에 짧게 적으면 쉬워요.'));
  }
  const drafts = {};
  function count(s, b) { goal(''); let l = -1; if (!b.on) showCard('', h('h2', 0, '마지막 종을 함께 울려요'), h('p', 0, '둘이 큰 소리로 열부터 거꾸로 세어 볼까요?'), h('div.row.end', 0, nextB('세기 시작!', () => act({ k: 'go' })))); upd = () => { const n = G.sub.n; if (!G.sub.on || n === l) return; l = n; card.hidden = true; let c = $('count'); if (!c) { c = h('div', { id: 'count' }); document.body.append(c); } c.textContent = n > 0 ? n : ''; if (n > 0) Snd.fx('tap'); else Snd.fx('bell'); }; }
  function end() {
    goal('새해의 아침이에요. 마을을 자유롭게 걸어 보세요!'); const n = Object.values(G.stars).reduce((a, x) => a + x.length, 0); showCard('', h('h2', 0, '한해나무의 등불이 모두 켜졌어요'), h('p', 0, `숨은 별 ${n}개를 찾았고, 네 계절의 이야기를 되찾았어요.`), h('div.row', 0, h('button', { on: () => { W.firework(); Snd.fx('boom'); } }, '불꽃 쏘기'), h('span.sp'), nextB('우리의 한 해 보기', album)));
  }
  function album() {
    const it = [['봄', '우리의 봄'], ['여름', '우리의 여름'], ['가을', '우리의 가을'], ['겨울', '우리의 겨울'], ['편지', '서로에게 쓴 편지'], ['내년', '새해의 나에게']].filter(q => G.ans[q[0]]); const d = new Date();
    screen(true, h('h1', 0, '우리의 한 해'), h('p', 0, `${d.getFullYear()}년 ${d.getMonth() + 1}월 ${d.getDate()}일, ${G.names[0]}, ${G.names[1]}`), h('div.album', 0, it.map(q => h('div' + (q[0] === '편지' || q[0] === '내년' ? '.wide' : ''), 0, h('h3', 0, q[1]), [0, 1].map(i => h('div.said', 0, h('b', 0, G.names[i]), G.ans[q[0]][i] || '말로 나눈 이야기'))))), h('p', 0, '끝은 사라지는 것이 아니라, 다음 이야기에 불을 붙이는 것이에요.'), h('div.row.noprint', 0, h('button', { on: () => print() }, '인쇄하기'), h('button', { on: () => { if (confirm('이 컴퓨터에 남은 기록을 지울까요? 지우면 되돌릴 수 없어요.')) { wipe(); started = false; location.href = location.pathname; } } }, '기록 지우고 끝내기'), h('span.sp'), h('button.main', { on: closeScreen }, '마을로 돌아가기')));
  }

  /* ================= 첫 화면과 메뉴 ================= */
  const scr = $('screen'), closeScreen = () => { scr.className = ''; scr.replaceChildren(); paused = false; };
  function screen(mid, ...k) { scr.className = 'on' + (mid ? ' mid' : ''); scr.replaceChildren(h('div.panel', 0, ...k)); scr.scrollTop = 0; }
  const set = { q: 1, big: false }; let hasSet = false; try { hasSet = !!localStorage.getItem('year-set'); Object.assign(set, JSON.parse(localStorage.getItem('year-set') || '{}')); } catch (e) { }
  const keep = () => { try { localStorage.setItem('year-set', JSON.stringify({ q: set.q, big: set.big })); } catch (e) { } document.body.classList.toggle('big', set.big); };
  function options() { const r = (t, l, cur, f) => h('div.list', 0, h('h3', 0, t), h('div.row', 0, l.map(([v, n]) => { const b = h('button', { on: () => { f(v); [...b.parentNode.children].forEach(x => x.setAttribute('aria-pressed', x === b)); } }, n); b.setAttribute('aria-pressed', cur === v); return b; }))); return [r('그래픽', [[0, '가볍게'], [1, '보통'], [2, '자세히']], set.q, v => { set.q = v; auto = false; W.quality(v); keep(); }), r('글자', [[false, '보통'], [true, '크게']], set.big, v => { set.big = v; keep(); }), r('소리', [[2, '켜기'], [1, '음악만 끄기'], [0, '모두 끄기']], Snd.on ? Snd.music ? 2 : 1 : 0, v => { Snd.on = v > 0; Snd.music = v > 1; Snd.set(); })]; }
  function chooser(i, d) { const nm = h('input', { type: 'text', maxLength: 8, placeholder: d ? '선생님 별명' : '학생 별명', autocomplete: 'off' }), g = h('div.pick', 0, Object.entries(W.kinds).map(([k, n]) => { const b = h('button', { on: () => { pre.kinds[i] = k; [...g.children].forEach(x => x.setAttribute('aria-pressed', x === b)); W.hero(i, k); showHeroes(); } }, n); b.setAttribute('aria-pressed', pre.kinds[i] === k); return b; })); nm.setAttribute('aria-label', d ? '선생님 별명' : '학생 별명'); nm.value = pre.names[i] || ''; nm.oninput = () => { pre.names[i] = nm.value.trim().slice(0, 8); }; return h('div', 0, h('h3', 0, d ? '선생님' : '학생'), nm, g); }
  let pre = { names: ['', ''], kinds: ['cat', 'bear'] };
  const showHeroes = () => { W.place(0, 6.4, 16.8, .1); W.place(1, 8.2, 16.3, -.1); };
  function title() {
    const sv = load(), m = sv ? Math.round(sv.el / 60) : 0; screen(false, h('h1', 0, '한해나무의 마지막 등불'), h('p', 0, '한 해의 마지막 밤, 꺼진 등불을 찾아 네 계절을 여행하는 이야기'), sv ? h('div.list', 0, h('button.main', { on: () => { G = sv; begin(); } }, `이어서 하기 (${CH[sv.ch].이름}, ${m}분째)`)) : null, h('div.row', 0, h('button' + (sv ? '' : '.main'), { on: () => one() }, sv ? '처음부터 하기' : '한 기기로 같이 하기'), h('button', { on: two }, '기기 두 대로 하기')), h('details', 0, h('summary', 0, '화면과 소리 설정'), options()), h('p.note', 0, '약 45분 동안 둘이 함께 하는 이야기예요. 진행한 내용은 이 기기에만 저장돼요.'), h('p', 0, h('a', { href: '../index.html' }, '다른 놀이 보러 가기')));
  }
  function one() { screen(false, h('h2', 0, '누가 함께 떠나나요?'), h('div.who2', 0, chooser(0, 0), chooser(1, 1)), h('p.note', 0, '진짜 이름 대신 별명을 써 주세요.'), h('div.row', 0, h('button', { on: title }, '뒤로'), h('span.sp'), h('button.main', { on: () => { make(); begin(); } }, '이야기 시작'))); }
  const make = () => { G = fresh(); G.names = [pre.names[0] || '별이', pre.names[1] || '달이']; G.kinds = pre.kinds.slice(); };
  /* QR: 학생 기기의 방 번호 칸으로 바로 가는 주소 */
  const asked = (new URLSearchParams(location.search).get('room') || '').replace(/\D/g, '').slice(0, 6);
  function qr() {
    const url = (location.protocol === 'https:' ? location.origin + location.pathname.replace(/index\.html$/, '') : 'https://doyoung-9728.github.io/special-game/year/') + '?room=' + code, c = h('canvas', { id: 'qr', role: 'img' }); c.setAttribute('aria-label', '학생 기기로 찍는 QR 코드'); c.dataset.url = url;
    try { const q = qrcode(0, 'M'); q.addData(url); q.make(); const n = q.getModuleCount(), k = 8; c.width = c.height = (n + 8) * k; const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.fillStyle = '#000'; for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) if (q.isDark(i, j)) x.fillRect((j + 4) * k, (i + 4) * k, k, k); } catch (e) { return null; }
    return c;
  }
  const roomBox = () => h('div.room', 0, qr(), h('div.list', 0, h('p', 0, '학생 기기의 카메라로 QR을 찍으면 방 번호가 채워진 화면이 열려요.'), h('p.note', 0, '찍을 수 없으면 「기기 두 대로 하기」를 누르고 이 번호를 넣어요.'), h('div.no6', 0, code.slice(0, 3) + ' ' + code.slice(3))));
  function two() {
    const cd = h('input', { type: 'text', inputMode: 'numeric', maxLength: 7, placeholder: '방 번호 여섯 자리', autocomplete: 'off' }), er = h('p.err'); cd.setAttribute('aria-label', '방 번호'); cd.value = asked;
    screen(false, h('h2', 0, asked ? '방에 들어가기' : '기기 두 대로 하기'), asked ? h('p', 0, '방 번호가 맞는지 보고, 별명과 캐릭터를 고른 뒤 「들어가기」를 눌러요.') : h('div.list', 0, h('h3', 0, '선생님 기기'), chooser(1, 1), h('div.row', 0, h('button.main', { on: () => connect(true) }, '방 만들기'), load() ? h('button', { on: () => { const sv = load(); connect(true, sv); } }, '저장한 곳부터 방 만들기') : null)), asked ? null : h('hr'), h('div.list', 0, asked ? null : h('h3', 0, '학생 기기'), asked ? h('h3', 0, '방 번호') : null, asked ? cd : null, chooser(0, 0), asked ? null : cd, h('div.row', 0, h('button.main', { on: () => { const v = cd.value.replace(/\D/g, ''); if (v.length !== 6) { er.textContent = '방 번호는 숫자 여섯 자리예요.'; return; } code = v; connect(false); } }, '들어가기')), er), h('div.row', 0, h('button', { on: title }, '뒤로')));
  }
  let roomMsg = null, resume = null;
  async function connect(h0, sv) {
    host = h0; me = host ? 1 : 0; id = Math.random().toString(36).slice(2); since = now(); if (host) { code = String(100000 + crypto.getRandomValues(new Uint32Array(1))[0] % 900000); resume = sv || null; } Snd.start(); roomMsg = h('p.fb', 0, '연결하는 중…');
    screen(false, h('h2', 0, host ? '방을 만들었어요' : '방에 들어가는 중'), host ? roomBox() : null, roomMsg, host ? h('div.row', 0, h('button', { on: () => location.reload() }, '그만두기'), h('span.sp'), h('button.main', { id: 'roomGo', disabled: true, on: () => { if (resume) G = resume; else make(); if (P[0].nm) G.names[0] = P[0].nm; if (P[0].kd) G.kinds[0] = P[0].kd; G.names[1] = pre.names[1] || G.names[1]; G.kinds[1] = pre.kinds[1]; begin(); } }, '함께 시작하기')) : h('div.row', 0, h('button', { on: () => location.reload() }, '그만두기')));
    try { net = await openRoom(host, 'year' + code, onMsg); } catch (e) { roomMsg.textContent = '이 브라우저에서는 연결할 수 없어요. 크롬이나 엣지로 열어 주세요.'; }
  }
  function begin() { Snd.start(); started = true; closeScreen(); W.hero(0, G.kinds[0]); W.hero(1, G.kinds[1]); if (step().t === 'world') done(); worldKey = ''; key = ''; $('hud').hidden = false; save(); render(); }
  function menu() {
    if (!started) return; paused = !net; const m = Math.floor(G.el / 60); let acc = 0; screen(true, h('div.row', 0, h('h2', 0, '메뉴'), h('span.sp'), h('button.main', { on: closeScreen }, '계속하기')), h('p', 0, `지금까지 ${m}분 지났어요. 숨은 별은 계절마다 3개씩 있어요.`), host ? h('div.list', 0, h('h3', 0, '선생님용: 이야기 건너뛰기'), h('div.row', 0, h('button', { on: () => { closeScreen(); skip(); } }, '지금 활동 넘기기')), h('div.row', 0, CH.map((c, i) => { acc += c.분; const b = h('button', { on: () => { closeScreen(); jump(i); render(); } }, `${c.이름.split(':')[0]} (${acc - c.분}분쯤)`); b.setAttribute('aria-pressed', i === G.ch); return b; })), h('p.note', 0, '괄호 안은 45분 수업일 때 그 장면을 시작하면 좋은 시각이에요.')) : null, host && net ? h('details', 0, h('summary', 0, '학생 기기 다시 연결하기 (QR, 방 번호)'), roomBox()) : null, options(), h('p.note', 0, '이동: 방향키나 W A S D, 달리기: Shift, 말 걸기: Space, 둘러보기: 화면을 끌기'), h('div.row', 0, h('button', { on: () => { save(); location.reload(); } }, '저장하고 첫 화면으로')));
  }
  function skip() { const s = step(); if (s.t === 'end') return; if (s.t === 'talk' && !G.ans[s.열쇠]) G.ans[s.열쇠] = ['', '']; done(); render(); }
  $('menuB').onclick = () => scr.classList.contains('on') ? closeScreen() : menu();

  /* ================= 주고받기 ================= */
  function onMsg(m) {
    if (peerId && m.i !== peerId && now() - peerAt < 7000) return; if (host && m.h) return; peerId = m.i; const was = solo(); peerAt = now(); const o = 1 - me; if (m.p) P[o].to = m.p; if (m.nm) { P[o].nm = String(m.nm).slice(0, 8); P[o].kd = W.kinds[m.kd] ? m.kd : 'cat'; } P[o].dx = m.dx || 0;
    if (host) { if (Array.isArray(m.a)) for (const a of m.a) if (a.n > (P[0].an || 0)) { P[0].an = a.n; if (started) apply(a, 0); dirty = true; } if (started && was && P[0].nm && G.names[0] !== P[0].nm) { G.names[0] = P[0].nm; G.kinds[0] = P[0].kd; W.hero(0, G.kinds[0]); } }
    else { if (m.g) { G = m.g; if (!started) { started = true; closeScreen(); W.hero(0, G.kinds[0]); W.hero(1, G.kinds[1]); worldKey = key = ''; $('hud').hidden = false; } outbox = outbox.filter(a => a.n > (m.an || 0)); render(); } if (m.r && step().t === 'ride') R.to = m.r; }
  }
  function sync() {
    const t = now(); if (!net) return; if (roomMsg && !started) { const on = t - peerAt < 5000; roomMsg.textContent = on ? host ? `${P[0].nm || '학생'} 기기와 연결됐어요!` : '연결됐어요! 선생님이 시작하면 함께 떠나요.' : !net.up() ? t - since > 7000 ? '인터넷 연결이 막혔거나 느려요. 다시 시도하는 중…' : '연결하는 중…' : host ? '학생 기기를 기다리는 중…' : t - since > 8000 ? '아직 방을 찾지 못했어요. 번호와 선생님 화면을 확인해 주세요.' : '방을 찾는 중…'; const b = $('roomGo'); if (b) b.disabled = !on; }
    const lost = started && t - peerAt > 7000; $('net').hidden = !lost; if (lost) $('net').textContent = host ? '학생 기기와 끊겼어요. 이 기기에서 계속하거나, 같은 방 번호(' + code + ')로 다시 들어오면 이어져요.' : '선생님 기기와 연결이 끊겼어요. 다시 연결하는 중…';
    const c = W.heroes[me], moving = c && (c.speed > .1 || started && W.state() && W.state().ride), gap = dirty ? 110 : moving || outbox.length ? 130 : 700; if (t - sentAt < gap) return; sentAt = t; const m = { i: id }; if (c) m.p = [+c.x.toFixed(2), +c.z.toFixed(2), +c.ry.toFixed(2), +(c.speed || 0).toFixed(1)]; if (W.state() && W.state().ride) m.dx = steerX();
    if (host) { m.h = 1; m.an = P[0].an || 0; if (started && (dirty || t - sentS > 600)) { m.g = G; sentS = t; } if (started && step().t === 'ride') m.r = [+R.z.toFixed(1), +R.x.toFixed(2), +R.v.toFixed(2)]; } else { m.nm = pre.names[0] || '별이'; m.kd = pre.kinds[0]; if (outbox.length) m.a = outbox; } dirty = false; net.send(m).catch(() => { });
  }

  /* ================= 조작 ================= */
  const keys = {}; let touch = matchMedia('(pointer:coarse)').matches, joy = null, look = null, btnX = 0, auto = true;
  const typing = () => /INPUT|TEXTAREA/.test((document.activeElement || {}).tagName || '');
  addEventListener('keydown', e => {
    if (typing()) return; Snd.start(); keys[e.code] = true; if (/^Arrow|Space/.test(e.code)) e.preventDefault(); if (e.repeat) return;
    if (e.code === 'Escape' || e.code === 'KeyM') { scr.classList.contains('on') ? started && closeScreen() : menu(); return; } if (scr.classList.contains('on')) { if (e.code === 'Space' && document.activeElement && document.activeElement.tagName === 'BUTTON') document.activeElement.click(); return; }
    if (e.code === 'Space' || e.code === 'Enter' || e.code === 'KeyE') { const a = document.activeElement; if (e.code === 'Enter' && a && a.tagName === 'BUTTON' && a.id !== 'menuB' && a.offsetParent) return; const nx = $('nx'); e.preventDefault(); if (near && !$('use').hidden) $('use').click(); else if (nx && !nx.disabled) nx.click(); }
    if (/^Digit[1-5]$/.test(e.code)) { const l = [...document.querySelectorAll('#card .list button, #big .list .list button')]; const b = l[+e.code[5] - 1]; if (b && !b.disabled) b.click(); }
  });
  addEventListener('keyup', e => { keys[e.code] = false; }); addEventListener('blur', () => { for (const k in keys) keys[k] = false; joy = look = null; btnX = 0; $('stick').hidden = true; });
  addEventListener('pointerdown', () => Snd.start());
  const cv = $('view'); cv.addEventListener('pointerdown', e => { if (document.activeElement && document.activeElement.blur) document.activeElement.blur(); try { cv.setPointerCapture(e.pointerId); } catch (x) { } if (e.pointerType !== 'mouse') touch = true; if (e.pointerType !== 'mouse' && e.clientX < innerWidth * .5 && !joy) { joy = { id: e.pointerId, x: e.clientX, y: e.clientY, dx: 0, dy: 0 }; const s = $('stick'); s.hidden = false; s.style.left = e.clientX - 66 + 'px'; s.style.top = e.clientY - 66 + 'px'; s.firstChild.style.transform = ''; } else if (!look) look = { id: e.pointerId, x: e.clientX, y: e.clientY }; });
  cv.addEventListener('pointermove', e => { if (joy && e.pointerId === joy.id) { let x = (e.clientX - joy.x) / 50, y = (e.clientY - joy.y) / 50; const l = Math.max(1, hyp(x, y)); joy.dx = x / l; joy.dy = y / l; $('stick').firstChild.style.transform = `translate(${joy.dx * 42}px,${joy.dy * 42}px)`; } else if (look && e.pointerId === look.id) { W.yaw -= (e.clientX - look.x) * .0055; W.pitch = clamp(W.pitch + (e.clientY - look.y) * .004, .05, 1.1); look.x = e.clientX; look.y = e.clientY; } });
  const upP = e => { if (joy && e.pointerId === joy.id) { joy = null; $('stick').hidden = true; } if (look && e.pointerId === look.id) look = null; }; cv.addEventListener('pointerup', upP); cv.addEventListener('pointercancel', upP);
  $('steer').querySelectorAll('button').forEach(b => { b.onpointerdown = e => { btnX = +b.dataset.d; try { b.setPointerCapture(e.pointerId); } catch (x) { } }; b.onpointerup = b.onpointercancel = () => { btnX = 0; }; b.oncontextmenu = e => e.preventDefault(); });
  $('use').onclick = () => { if (near) { Snd.fx('tap'); const n = near; near = null; $('use').hidden = true; act({ k: 'visit', at: n.at }); } };
  const ax = () => (keys.ArrowRight || keys.KeyD ? 1 : 0) - (keys.ArrowLeft || keys.KeyA ? 1 : 0), steerX = () => clamp(ax() + btnX + (joy ? joy.dx : 0), -1, 1);

  /* ================= 매 화면 ================= */
  const R = { z: 0, x: 0, v: 0, k: '', slow: 0, sh: 0, to: null }; let C = null;
  function rideTick(dt) {
    const s = step(), b = G.sub, kind = W.state().ride; if (R.k !== kind) { R.k = kind; R.z = R.x = R.v = R.slow = 0; R.to = null; C = W.course(kind); R.got = 0; } R.sh = Math.max(0, R.sh - dt * 2);
    if (host) {
      if (b.on && !b.fin) { const mx = steerX(), ix = solo() ? mx : (mx + (P[1 - me].dx || 0)) * .62; R.v += (ix * 9.5 - R.v) * (1 - Math.exp(-4 * dt)); R.x = clamp(R.x + R.v * dt, -8, 8); R.slow = Math.max(0, R.slow - dt); R.z += (kind === 'sled' ? 11.5 : 9) * (R.slow > 0 ? .35 : 1) * dt; b.got = b.got || []; b.hit = b.hit || 0; C.pick.forEach((p, i) => { if (!b.got.includes(i) && Math.abs(p[1] - R.z) < 1.6 && Math.abs(p[0] - R.x) < 2) { b.got.push(i); dirty = true; } }); C.rock.forEach((r, i) => { if (!(R.hit || (R.hit = {}))[i] && Math.abs(r[1] - R.z) < 1.5 + r[2] * .6 && Math.abs(r[0] - R.x) < 1.5 + r[2] * .7) { R.hit[i] = 1; b.hit++; R.slow = 1.1; R.v = (R.x >= r[0] ? 1 : -1) * 7; dirty = true; } }); if (R.z >= W.LEN) { b.fin = 1; dirty = true; } }
      if (!b.on) { R.z = R.x = R.v = 0; R.hit = {}; }
    } else if (R.to) { const k = 1 - Math.exp(-6 * dt); if (b.on && !b.fin) R.to[0] += 9 * dt; R.z += (R.to[0] - R.z) * k; R.x += (R.to[1] - R.x) * k; R.v += (R.to[2] - R.v) * k; }
    const g = (b.got || []).length; if (g > R.got) Snd.fx('get'); R.got = g; if ((b.hit || 0) > (R.hn || 0)) { Snd.fx('hit'); R.sh = 1; toast('쿵! 괜찮아요. 다시 가요!', 1100); } R.hn = b.hit || 0; W.rideShow(R.z, R.x, R.v, b.got || []);
  }
  const canWalk = () => { const s = step(); return big.hidden && !scr.classList.contains('on') && !busy && (['go', 'collect', 'find', 'end'].includes(s.t) || s.t === 'clues' && !G.sub.open || s.t === 'seq' && G.sub.n != null); };
  let stepT = 0, starT = 0;
  function walk(dt) {
    const c = W.heroes[me], o = W.heroes[1 - me], ok = canWalk(); let x = 0, y = 0; if (ok) { x = ax() + (joy ? joy.dx : 0); y = (keys.ArrowDown || keys.KeyS ? 1 : 0) - (keys.ArrowUp || keys.KeyW ? 1 : 0) + (joy ? joy.dy : 0); } const l = hyp(x, y); if (l > 1) { x /= l; y /= l; }
    const v = (keys.ShiftLeft || keys.ShiftRight ? 8.2 : 5.8) * Math.min(1, l), s = Math.sin(W.yaw), k = Math.cos(W.yaw), dx = (x * k + y * s), dz = (-x * s + y * k); const mv = l > .05 ? W.walk(me, dx * v * dt, dz * v * dt, dt) : 0; c.speed = mv / Math.max(dt, .001); if (c.speed > 1) { stepT += dt * c.speed; if (stepT > 2.6) { stepT = 0; Snd.fx('step'); } }
    if (!solo() && P[1 - me].to) { const t = P[1 - me].to, q = 1 - Math.exp(-7 * dt), d = hyp(t[0] - o.x, t[1] - o.z); if (d > 12) { o.x = t[0]; o.z = t[1]; } const nx = (t[0] - o.x) * q, nz = (t[1] - o.z) * q; o.x += nx; o.z += nz; o.speed = d > .12 ? Math.max(t[3], hyp(nx, nz) / Math.max(dt, .001)) : 0; const a = t[2] - o.ry; o.ry += Math.atan2(Math.sin(a), Math.cos(a)) * q; }
    else { const bk = c.speed > 1 ? 1.1 : .1, tx = c.x - Math.sin(c.ry) * bk - Math.cos(c.ry) * 1.6, tz = c.z - Math.cos(c.ry) * bk + Math.sin(c.ry) * 1.6, ex = tx - o.x, ez = tz - o.z, d = hyp(ex, ez); if (d > 14) { o.x = tx; o.z = tz; } const w = d > .5 ? Math.min(8, d * 2.6) : 0; o.speed = w ? W.walk(1 - me, ex / d * w * dt, ez / d * w * dt, dt) / Math.max(dt, .001) : 0; }
    near = null; if (ok) { let bd = 99; for (const q of spots) { const d = hyp(q.p[0] - c.x, q.p[1] - c.z); if (d < q.near && d < bd) { bd = d; near = q; } } const st = step(); if (st.t === 'collect') { const g = G.sub.g || []; let bp = null, b2 = 99; W.itemPos().forEach((p, i) => { if (g.includes(i)) return; const d = hyp(p[0] - c.x, p[1] - c.z); if (d < 1.7) { if (!sentG[uid() + ':' + i] || now() - sentG[uid() + ':' + i] > 1500) { sentG[uid() + ':' + i] = now(); Snd.fx('get'); W.hideItem(i); act({ k: 'get', i }); } } else if (d < b2) { b2 = d; bp = p; } }); W.guide(bp); } }
    const wn = W.name(), gs = G.stars[wn] || []; W.stars().forEach((p, i) => { if (!gs.includes(i) && hyp(p[0] - c.x, p[1] - c.z) < 1.8 && now() - starT > 900) { starT = now(); Snd.fx('star'); toast('숨은 별을 찾았어요!'); act({ k: 'star', w: wn, i }); } });
    const u = $('use'); if (near) { if (u.hidden || u.dataset.at !== near.at) { u.dataset.at = near.at; u.replaceChildren(near.label, touch ? '' : h('small', 0, 'Space')); u.hidden = false; } u.style.bottom = card.hidden ? '' : card.offsetHeight + 30 + 'px'; } else u.hidden = true;
  }
  const sentG = {};
  /* 이름표 */
  const tags = $('tags'), V3 = new THREE.Vector3(); function drawTags() { const L = []; if (started && !W.state().ride && big.hidden) { for (const k in W.npcs) { const n = W.npcs[k]; L.push([n.x, W.H(n.x, n.z) + (n.cloud ? n.calm ? 2.1 : 4 : 2.2), n.z, who(k)]); } if (['find', 'clues', 'seq'].includes(step().t)) spotTags.forEach(q => { if (q.p && !Object.values(W.npcs).some(n => hyp(n.x - q.p[0], n.z - q.p[1]) < 1)) L.push([q.p[0], W.H(q.p[0], q.p[1]) + 2.6, q.p[1], q.t]); }); if (net && !solo()) { const o = W.heroes[1 - me]; L.push([o.x, W.H(o.x, o.z) + 2.1, o.z, G.names[1 - me]]); } } while (tags.children.length < L.length) tags.append(h('span')); [...tags.children].forEach((e, i) => { const q = L[i]; if (!q) { e.style.display = 'none'; return; } V3.set(q[0], q[1], q[2]).project(W.cam); if (V3.z > 1 || Math.abs(V3.x) > 1.05 || Math.abs(V3.y) > 1.05) { e.style.display = 'none'; return; } e.style.display = ''; if (e.textContent !== q[3]) e.textContent = q[3]; e.style.transform = `translate(${((V3.x + 1) / 2 * innerWidth).toFixed(1)}px,${((1 - V3.y) / 2 * innerHeight).toFixed(1)}px) translate(-50%,-50%)`; }); }
  let lt = now(), fps = 60, slowT = 0, saveT = 0, ft = 0;
  function frame() {
    requestAnimationFrame(frame); const t = now(), raw = (t - lt) / 1000, dt = Math.min(.05, raw); lt = t; tick(dt, raw);
  }
  function tick(dt, raw) {
    gph += dt * 2.3; if (!started) { W.update(dt, { me: 0, titleCam: 1, focus: null, wide: false, lit: 0, rz: 0, rx: 0 }); return; }
    if (host && !paused) G.el += Math.min(raw, 1); if ((saveT += raw) > 10) { saveT = 0; save(); } const s = step(), ride = W.state().ride; if (ride && s.t === 'ride') rideTick(dt); else if (!ride) walk(dt); render();
    const wide = s.fx || s.t === 'bell' || s.t === 'count' || s.t === 'talk' && G.ch === 5; W.update(dt, { me, focus: focus && (W.npcs[focus] || W.spot(focus)) ? focus : null, wide: wide && !focus, moving: W.heroes[me].speed > 1, drag: !!look, lit: lit(), bloom: G.ch === 5 && fxOn('bloom'), lhOn: G.ch === 2 && fxOn('lighthouse'), dawn: G.ch === 5 && fxOn('dawn'), rz: R.z, rx: R.x, shake: R.sh, card: card.hidden || ride ? 0 : Math.min(.17, card.offsetHeight / innerHeight * .36) }); drawTags();
    if (G.ch === 5 && fxOn('dawn') && (ft += dt) > 3.2) { ft = 0; W.firework(); }
    const el = Math.floor(G.el / 60) + '분'; if ($('clock').textContent !== el) $('clock').textContent = el;
    fps += ((raw > 0 ? 1 / raw : 60) - fps) * .04; if (auto && !document.hidden && raw < .5) { slowT = fps < 27 ? slowT + dt : 0; if (slowT > 5 && set.q > 0) { slowT = -4; set.q--; W.quality(set.q); toast('컴퓨터에 맞춰 화면을 조금 가볍게 바꿨어요.'); } }
  }
  if (touch && Math.min(innerWidth, innerHeight) < 700 && !hasSet) set.q = 0;
  W.init(cv); W.quality(set.q); keep(); W.hero(0, pre.kinds[0]); W.hero(1, pre.kinds[1]); W.load('hub'); showHeroes(); W.yaw = .1; W.pitch = .12; if (asked) two(); else title();
  setInterval(sync, 40); addEventListener('beforeunload', save); requestAnimationFrame(frame); window.yearReady = true;
  window.YEAR = { get G() { return G; }, act, skip, jump: c => { jump(c); render(); }, step, tick, get fps() { return fps; }, get R() { return R; }, W, solo };
})();
