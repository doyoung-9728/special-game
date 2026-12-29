/* 학생 기기: 선생님 화면과 같은 장면을 이 기기에서 그리고, 학생 캐릭터를 직접 움직인다.
   사진은 인터넷으로 오가지 않는다. 이 기기에 있는 파일을 고르면 이 기기 안에서만 읽는다. */
(function () {
  'use strict';
  const inFile = !!window.PHOTOS, tag = decodeURIComponent(location.hash); if (inFile && !/^#(학생|room)/.test(tag)) return;
  const $ = i => document.getElementById(i), id = Math.random().toString(36).slice(2, 12), H = W.H, cl = (v, a, b) => Math.max(a, Math.min(b, v)), O = { q: matchMedia('(pointer: coarse)').matches ? 0 : 1, snd: 0 };
  let net = null, host = null, last = 0, seq = 0, q = [], ver = -1, code = '', world = null, ready = 0, broken = 0, P = {}, own = 0, cur = null, S = null, game = null, gk = '', cnt = 0, first = 0, tapAt = 0, tapSeq = 0, dq = [], lr = 0, hold = 0, mv = [0, 0], keys = {}, drag = null, sent = 0, lastPs = '', soon = 0;
  document.body.classList.add('guest', 'run'); if ($('start')) $('start').hidden = true; Snd.on = false; Snd.music = false;
  /* ---------- 보내기 ---------- */
  function put(m) { if (!net) return; const l = q[q.length - 1]; if (m.a === 'w' && l && l.a === 'w' && l.k === m.k && l.key === m.key && !l.sent) l.v = m.v; else { if (m.a === 'ps') q = q.filter(o => o.a !== 'ps'); q.push(Object.assign(m, { s: ++seq })); } push(); return seq; }
  let tm = 0, at = 0; function push() { if (tm) return; tm = setTimeout(() => { tm = 0; at = Date.now(); if (!net) return; q.forEach(m => m.sent = 1); net.send({ i: id, t: 'g', q: q.slice(0, 30), nw: world ? 0 : 1, ph: own, sk: gk, sn: cnt }); }, Math.max(0, 70 - (Date.now() - at))); }
  const myTurn = () => game && S && S.g && !S.g[1] && !S.g[2] && (game.two || S.g[4] === 0);
  function tap() { if (!myTurn() || !game.tap) return; const t = game.at; game.two ? game.tap(0, false) : game.tap(false); tapSeq = put({ a: 'tap', key: cur.key, w: 0, at: t }); tapAt = Date.now(); }
  function jump() { if (S && S.sk === 'walk' && ready) { H.mine = 1.2; H.p[0].jump(); put({ a: 'jp', key: cur.key }); } }
  const ui = UI($('ui'), m => { if (m.a === 'mv') { mv = [m.x, m.y]; return; } if (m.a === 'jp') { jump(); return; } if (m.a === 'tap' && ready) { tap(); return; } if (m.a === 'hold') hold = m.v; if (m.a === 'lr') lr = m.v; put(m); }, { remote: true, photo: n => P[n] });
  let tt = 0; function toast(t) { const e = $('toast'); e.textContent = t; e.hidden = false; clearTimeout(tt); tt = setTimeout(() => { e.hidden = true; }, 4600); }
  /* ---------- 받기 ---------- */
  function got(o) {
    if ((o.t !== 'h' && o.t !== 's' && o.t !== 'w') || (host && o.i !== host && Date.now() - last < 7000)) return;
    if (host !== o.i) { host = o.i; ver = -1; } if (o.to === id && o.ack) q = q.filter(m => m.s > o.ack);
    if (o.full) { fail('이 방에는 이미 다른 기기가 들어와 있어요.'); return; } last = Date.now(); if (o.to !== id) return;
    if (o.t === 'w') { if (!world) { world = o; build(); } return; }
    if (o.t === 'h') { if (o.d && o.v !== ver) { ver = o.v; $('gate').hidden = true; $('ui').hidden = $('bar').hidden = false; if (o.f) document.documentElement.style.setProperty('--f', o.f); if (!cur || cur.key !== o.d.key) { mv = [0, 0]; hold = lr = 0; } cur = o.d; ui.draw(o.d); } return; }
    S = o; if (ready) scene(); state();
  }
  function scene() {
    const g = S.g; document.body.dataset.k = S.sk; H.apply(S.h);
    if (!g) { if (game) { game = null; gk = ''; cnt = 0; W.play(null); } }
    else { if (gk !== S.k || !game) { W.k.seed(4242); game = Play[g[0]](); gk = S.k; cnt = 0; first = S.ln || 0; tapSeq = 0; W.play(game); Object.assign(game, { st: g[3] }); }
      if (!(tapSeq && S.ack < tapSeq && Date.now() - tapAt < 2500)) game.st = g[3];
      if (S.lg && S.l0 <= cnt) { const n = S.lg.slice(cnt - S.l0); n.forEach((p, i) => { if (p[3] !== 'g') game.draw(p[0], p[1], !!p[2], 'h'); else if (cnt + i < first) game.draw(p[0], p[1], !!p[2], 'o'); }); cnt += n.length; if (n.length) push(); } }
    Snd.song(['dawn', 'ride', 'ride', 'beach', 'autumn', 'autumn', 'dawn'][S.c]); const al = S.sk === 'album' && own; if (al === !$('album').hidden) return; $('album').hidden = !al; if (al) album();
  }
  /* ---------- 장면 준비 ---------- */
  function blank(n) { const a = +world.as[n] || 1.33, c = document.createElement('canvas'); c.height = 300; c.width = 300 * a | 0; const g = c.getContext('2d'), w = c.width; const l = g.createLinearGradient(0, 0, w, 300); l.addColorStop(0, '#ffe9bf'); l.addColorStop(1, '#f6bf86'); g.fillStyle = l; g.fillRect(0, 0, w, 300); g.fillStyle = '#7a4a20'; g.textAlign = 'center'; g.font = '700 30px "Malgun Gothic",sans-serif'; g.fillText(n + '번째 장면', w / 2, 142, w * .9); g.font = '20px "Malgun Gothic",sans-serif'; g.fillText('사진은 선생님 화면에서', w / 2, 182, w * .9); return c.toDataURL('image/jpeg', .8); }
  const small = src => new Promise(r => { const m = new Image(); m.onload = () => { const k = Math.min(1, 1000 / Math.max(m.width, m.height)), c = document.createElement('canvas'); c.width = m.width * k | 0; c.height = m.height * k | 0; c.getContext('2d').drawImage(m, 0, 0, c.width, c.height); r(c.toDataURL('image/jpeg', .85)); }; m.onerror = () => r(null); m.src = src; });
  async function build() {
    const all = world.c.flat(); all.forEach(n => { P[n] = blank(n); }); note('전시관을 여는 중…');
    try { await W.init($('cv'), P, world.c, world.tt, world.nm); all.forEach(n => H.set(n, false)); W.quality(O.q); ready = 1; if (S) scene(); requestAnimationFrame(tick); if (inFile) photos(window.PHOTOS); } catch (e) { console.error(e); broken = 1; toast('이 기기에서는 3D 화면을 열 수 없어요. 글과 단추로 함께 할 수 있어요.'); }
    note(''); if (innerWidth < innerHeight && innerWidth < 700) toast('기기를 가로로 돌리면 화면이 더 넓게 보여요.'); push();
  }
  async function photos(set) { const all = world.c.flat().filter(n => set[n]); let k = 0; for (const n of all) { const s = await small(set[n]); if (!s) continue; P[n] = s; await W.frames[n].load(s); k++; } if (k) { own = 1; push(); toast(`사진 ${k}장을 이 기기에서 보여 줄게요.`); if (cur && cur.thumbs) ui.draw({ ...cur, key: cur.key, thumbs: cur.thumbs.map(t => ({ ...t, v: 1 })) }); } else toast('사진을 찾지 못했어요. 선생님께 받은 시작하기.html 파일을 골라 주세요.'); return k; }
  async function pick(files) { const set = {}; toast('사진을 읽는 중이에요…'); for (const f of files) { if (/^image\//.test(f.type)) { const n = parseInt(f.name, 10); if (n) set[n] = URL.createObjectURL(f); continue; } const t = await f.text(), re = /(\d+):"(data:image\/jpeg;base64,[A-Za-z0-9+\/=]+)"/g; let m; while ((m = re.exec(t))) set[m[1]] = m[2]; } await photos(set); }
  function album() { const a = $('album'); a.replaceChildren(h('div.in', 0, h('header', 0, h('p.small', 0, '3월에서 12월까지'), h('h1', 0, '우리가 기록한 1년'), h('p.note', 0, '편지는 선생님 화면에서 함께 읽어요.')), world.c.map((c, k) => h('section', 0, h('h2', 0, `${k + 1}. ${world.nm[k]}`), h('div.grid', 0, c.map(n => h('figure', 0, h('img', { src: P[n], alt: '', style: 'width:100%;aspect-ratio:4/3;object-fit:cover;border-radius:4px;display:block' }), h('figcaption', 0, `${n}. ${world.tt[n]}`)))))))); a.scrollTop = 0; }
  /* 수업 중에 휴대폰 화면이 저절로 꺼지지 않게 한다 */
  let wl = null; const awake = async () => { try { if (net && navigator.wakeLock && document.visibilityState === 'visible' && (!wl || wl.released)) wl = await navigator.wakeLock.request('screen'); } catch (e) { } }; addEventListener('pointerdown', awake); document.addEventListener('visibilitychange', awake);
  /* ---------- 메뉴 ---------- */
  function menu(on) { const m = $('menu'); m.hidden = !on; if (!on) return; const seg = (label, k, a) => h('div.seg', 0, h('span', 0, label), a.map(([v, t]) => h('button' + (O[k] === v ? '.on' : ''), { onclick: () => { O[k] = v; Snd.on = Snd.music = !!O.snd; if (O.snd) Snd.start(); Snd.set(); if (ready) W.quality(O.q); menu(1); } }, t))); const f = h('input', { type: 'file', multiple: '', hidden: '', onchange: () => { if (f.files.length) { menu(0); pick([...f.files]); } } }); m.replaceChildren(h('div.card', 0, h('h2', 0, '학생 기기 메뉴'), ready && !own && h('p.note', 0, '사진까지 보려면 이 기기에 담아 둔 시작하기.html 파일을 골라 주세요. 사진은 이 기기 안에서만 읽고 인터넷으로 보내지 않아요.'), ready && !own && h('button.main', { onclick: () => f.click() }, '사진 넣기'), f, seg('화질', 'q', [[0, '빠르게'], [1, '보통'], [2, '좋게']]), seg('소리', 'snd', [[1, '켜기'], [0, '끄기']]), h('p.note', 0, '두 기기의 소리가 겹치지 않도록 학생 기기의 소리는 처음에 꺼져 있어요.'), h('button.sub', { onclick: () => menu(0) }, '닫기'))); }
  $('mb').onclick = () => menu($('menu').hidden); $('fs').onclick = () => { const d = document; d.fullscreenElement ? d.exitFullscreen() : d.documentElement.requestFullscreen && d.documentElement.requestFullscreen().catch(() => { }); };
  /* ---------- 조작 ---------- */
  addEventListener('keydown', e => { if (e.key === 'Escape' && !$('bar').hidden) { menu($('menu').hidden); return; } if (ui.busy() || !cur || !$('menu').hidden || $('ui').hidden) return; const c = e.code; keys[c] = 1; if (/^(Arrow|Space)/.test(c)) e.preventDefault(); if (e.repeat) return; if (game && S.g && !S.g[1] && !S.g[2]) { if (/^(Space|Enter|KeyA)$/.test(c) && cur.pad && cur.pad.t === 'tap') { e.preventDefault(); tap(); } held(); return; } if (S && S.sk === 'walk') { if (c === 'Space' || c === 'Enter') { e.preventDefault(); jump(); } return; } if (c === 'Space' || c === 'Enter') { const b = document.querySelector('#ui .foot .main:not(:disabled)'); if (b && document.activeElement !== b) { e.preventDefault(); b.click(); } } });
  addEventListener('keyup', e => { keys[e.code] = 0; held(); }); addEventListener('blur', () => { keys = {}; mv = [0, 0]; held(); });
  let kh = 0, kl = 0; function held() { if (!cur || !cur.pad) return; if (cur.pad.t === 'hold') { const v = keys.Space || keys.KeyA || keys.ArrowUp ? 1 : 0; if (v !== kh) { kh = hold = v; put({ a: 'hold', w: 'a', v, key: cur.key }); } } if (cur.pad.t === 'lr') { const v = (keys.ArrowRight || keys.KeyD ? 1 : 0) - (keys.ArrowLeft || keys.KeyA ? 1 : 0); if (v !== kl) { kl = lr = v; put({ a: 'lr', v, key: cur.key }); } } }
  const cv = $('cv'), xy = e => [e.clientX / innerWidth, e.clientY / innerHeight]; function ink(e, p) { if (!game || !game.pointer || !S.g || S.g[1] || S.g[2]) return; const n = game.log.length; game.pointer(...xy(e), p); dq.push(...game.log.slice(n).map(l => l.slice(0, 3))); }
  cv.onpointerdown = e => { try { cv.setPointerCapture(e.pointerId); } catch (_) { } drag = { i: e.pointerId, x: e.clientX, y: e.clientY }; ink(e, true); }; cv.onpointermove = e => { if (!drag || e.pointerId !== drag.i) return; if (game) ink(e, true); else if (S && S.sk === 'walk') mv = [cl((e.clientX - drag.x) / 55, -1, 1), cl((e.clientY - drag.y) / 55, -1, 1)]; }; cv.onpointerup = cv.onpointercancel = e => { if (!drag || e.pointerId !== drag.i) return; drag = null; mv = [0, 0]; ink(e, false); };
  /* ---------- 반복 ---------- */
  let pt = 0, slow = 0, inkAt = 0;
  function frame(dt) {
    if (!ready || !S) return; const now = Date.now(), K = c => keys[c] ? 1 : 0;
    if (S.sk === 'walk' && !game && cur && cur.key === S.k) {
      const x = cl(mv[0] + K('KeyD') - K('KeyA') + K('ArrowRight') - K('ArrowLeft'), -1, 1), y = cl(mv[1] + K('KeyS') - K('KeyW') + K('ArrowDown') - K('ArrowUp'), -1, 1), l = Math.hypot(x, y), p = H.p[0];
      if (l > .12) { const k = 3.3 * dt / Math.max(1, l); H.mine = 1.2; W.walk(0, x * k, y * k, dt); }
      if (H.mine > 0 && now - sent > 90) { const r = v => Math.round(v * 100) / 100, s = [r(p.x), r(p.z), r(p.ry)], g = s.join(); if (g !== lastPs || l > .12) { lastPs = g; sent = now; put({ a: 'ps', key: S.k, x: s[0], z: s[1], r: s[2] }); } }
      H.marks.forEach(m => { if (m.w !== 0 || m.type !== 'pick') return; if (!m.hid && Math.hypot(p.x - m.x, p.z - m.z) < .8 && (m.y < 2 || p.y > .25)) { m.hid = now; m.g.visible = false; Snd.fx('get'); } else if (m.hid && now - m.hid > 1800) { m.hid = 0; m.g.visible = true; } });
    } else H.mine = 0;
    if (dq.length && now - inkAt > 90) { inkAt = now; put({ a: 'draw', key: cur.key, p: dq.splice(0, 200) }); }
    const g = S.g; W.update(game && g[1] ? .00001 : dt, { a: hold, b: g && g[5], x: cl(lr + (g ? g[6] : 0), -1.3, 1.3) }); hud();
    if (S.sk === 'fly') { const z = W.cam.position.z, f = W.frames.filter(Boolean).reduce((a, b) => Math.abs(b.z - z) < Math.abs(a.z - z) ? b : a); $('cap').textContent = world.tt[f.n]; } $('cap').hidden = S.sk !== 'fly';
  }
  function tick(t) { requestAnimationFrame(tick); const dt = Math.min(.05, (t - pt) / 1000 || .016); pt = t; frame(dt); slow = dt > .045 ? slow + 1 : Math.max(0, slow - 2); if (slow > 60 && O.q > 0 && document.visibilityState === 'visible') { slow = 0; O.q--; W.quality(O.q); } }
  function hud() { const e = $('hud'), on = game && S.g && !S.g[1] && !S.g[2]; e.hidden = !on; if (!on) return; $('hinfo').textContent = game.info || ''; const v = game.gauge; $('gauge').hidden = !v; if (v) { $('zone').style.left = v.lo * 100 + '%'; $('zone').style.width = (v.hi - v.lo) * 100 + '%'; $('needle').style.left = v.v * 100 + '%'; } const b = game.bars; $('bars').hidden = !b; if (b) [...$('bars').children].forEach((e, i) => { e.firstChild.style.height = b[i] * 100 + '%'; }); }
  /* ---------- 들어가기 ---------- */
  const inC = h('input', { id: 'code', inputmode: 'numeric', autocomplete: 'off', maxlength: 6, 'aria-label': '방 번호 여섯 자리', onkeydown: e => { if (e.key === 'Enter') go(); } }), bt = h('button.main', { onclick: () => go() }, '들어가기'), er = h('p.hint', { hidden: '' }), nt = h('p.note', 0, '선생님 화면에 나온 숫자 여섯 개를 넣으세요. 이 기기에도 선생님과 같은 전시관이 나와요.');
  document.body.append(h('div', { id: 'gate' }, h('div.card', 0, h('div.small', 0, '12월의 기록자 · 학생 기기'), h('h2', 0, '방 번호로 들어가기'), nt, inC, bt, er, inFile && h('button.sub', { onclick: () => { location.hash = ''; location.reload(); } }, '선생님용으로 돌아가기'))), h('div', { id: 'net' }, h('span', { id: 'state' }), h('span.dot', { id: 'dot' })));
  const fail = t => { er.hidden = !t; er.textContent = t; }, note = t => { $('state').textContent = t; };
  let was = 0; function state() { const ok = Date.now() - last < 6000; $('dot').className = 'dot' + (ok ? ' on' : ''); if (ok && (was !== ok || !ready)) note(ready || broken ? '' : world ? '전시관을 여는 중…' : '연결됨'); else if (!ok) note(!net ? '' : last ? '다시 잇는 중…' : '선생님 화면을 찾는 중…'); was = ok; }
  async function go() { code = inC.value.replace(/\D/g, ''); fail(''); if (code.length !== 6) { fail('숫자 여섯 개를 모두 넣어 주세요.'); return; } if (net) net.close(); net = null; bt.disabled = true; try { net = await openRoom(false, 'rec' + code, got); push(); } catch (e) { fail('이 브라우저에서는 연결할 수 없어요. 다른 브라우저로 열어 주세요.'); } bt.disabled = false; state(); }
  setInterval(() => { if (net && (q.length || Date.now() - at > 900)) push(); state(); }, 400);
  const r = new URLSearchParams(location.search).get('room') || (tag.match(/\d{6}/) || [])[0]; if (/^\d{6}$/.test(r || '')) { inC.value = r; go(); }
  window.Guest = { frame, put, pick, photos, tap, s: () => S, cur: () => cur, game: () => game, ready: () => ready, own: () => own, q: () => q, set: o => { if (o.mv) mv = o.mv; if ('hold' in o) hold = o.hold; } };
})();
