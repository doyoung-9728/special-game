/* 두 기기가 함께 쓰는 화면 그리기. 설명(객체)을 받아 단추와 글을 그린다. */
(function () {
  'use strict';
  const h = window.h = (tag, at, ...kids) => { const [t, ...c] = tag.split('.'), e = document.createElement(t || 'div'); if (c.length) e.className = c.join(' '); for (const k in at || {}) if (k.startsWith('on')) e[k] = at[k]; else if (at[k] != null && at[k] !== false) e.setAttribute(k, at[k]); kids.flat(9).forEach(x => { if (x != null && x !== false) e.append(x); }); return e; };
  /* d: { key, kind, who, me, title, text[], small, q, choices[{id,t,s}], thumbs, btns[{id,t,main,off}], writes[{k,label,ph,starts,val,lock}], pad, turn, read } */
  window.UI = function (root, act, opt) {
    const parts = {}, sig = {}; opt = opt || {}; let cur = {}; const send = (id, x) => act(Object.assign({ a: id, key: cur.key }, x)), held = {}; let lr = 0, box = null;
    const card = h('div.card'); root.append(card); for (const p of ['head', 'body', 'ask', 'write', 'pad', 'foot']) { parts[p] = h('div.' + p); card.append(parts[p]); }
    function part(p, data, make) { const s = JSON.stringify(data); if (sig[p] === s) return; sig[p] = s; const old = parts[p].scrollTop; parts[p].replaceChildren(...[make()].flat(9).filter(Boolean)); parts[p].hidden = !parts[p].childNodes.length; parts[p].scrollTop = old; }
    const release = () => { for (const w in held) if (held[w]) { held[w] = 0; send('hold', { w, v: 0 }); } if (lr) { lr = 0; send('lr', { v: 0 }); } }; addEventListener('blur', release); addEventListener('pointerup', release); addEventListener('pointercancel', release);
    function pad(d) {
      const p = d.pad; if (!p) return []; const hold = (w, t, c) => h('button.big' + c, { onpointerdown: e => { e.preventDefault(); held[w] = 1; send('hold', { w, v: 1 }); }, oncontextmenu: () => false }, t);
      if (p.t === 'tap') return p.b.map(b => h('button.big.' + (b.c || 'x'), { disabled: b.off ? '' : null, onpointerdown: e => { e.preventDefault(); if (!b.off) send('tap', { w: b.w }); }, onkeydown: e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); if (!e.repeat) send('tap', { w: b.w }); } } }, b.t));
      if (p.t === 'hold') return p.b.map(b => hold(b.w, b.t, '.' + (b.c || 'x')));
      if (p.t === 'lr') return [['-1', '← 왼쪽'], ['1', '오른쪽 →']].map(([v, t]) => h('button.big.x', { onpointerdown: e => { e.preventDefault(); lr = +v; send('lr', { v: +v }); }, oncontextmenu: () => false }, t));
      if (p.t === 'draw' && opt.remote) { const c = h('canvas', { width: 800, height: 400 }), g = c.getContext('2d'); g.lineWidth = 14; g.lineCap = 'round'; g.strokeStyle = '#7b5a35'; let on = 0, l = null, q = [], tm = 0; const at = e => { const r = c.getBoundingClientRect(); return [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height]; }, flush = () => { tm = 0; if (q.length) { send('draw', { p: q }); q = []; } }, push = (x, y, d) => { q.push([+x.toFixed(3), +y.toFixed(3), d]); if (!tm) tm = setTimeout(flush, 90); }; c.onpointerdown = e => { e.preventDefault(); on = 1; try { c.setPointerCapture(e.pointerId); } catch (_) { } l = at(e); push(...l, 1); }; c.onpointermove = e => { if (!on) return; const n = at(e); if (Math.hypot(n[0] - l[0], n[1] - l[1]) < .006) return; g.beginPath(); g.moveTo(l[0] * 800, l[1] * 400); g.lineTo(n[0] * 800, n[1] * 400); g.stroke(); l = n; push(...n, 1); }; c.onpointerup = c.onpointercancel = () => { if (on) { on = 0; push(...l, 0); } }; return [c]; }
      return [];
    }
    return {
      el: card, send, busy: () => { const a = document.activeElement; return !!a && /TEXTAREA|INPUT/.test(a.tagName); },
      draw(d) {
        if (cur.key !== d.key) { release(); if (window.Snd && Snd.stop) Snd.stop(); } cur = d; card.dataset.kind = d.kind || ''; card.hidden = !!d.hide; root.classList.toggle('side', d.kind === 'side'); const say = (d.text || []).join(' ');
        part('head', [d.key, d.title, d.who, d.me, d.small], () => [d.small && h('div.small', 0, d.small), d.title && h('h2', 0, d.title), d.who && h('div.who' + (d.me ? '.me' : ''), 0, d.who)]);
        part('body', [d.key, d.text, d.old], () => [(d.old || []).map(t => h('p.old', 0, t)), (d.text || []).map(t => h('p', 0, t))]);
        part('ask', [d.key, d.q, d.choices, d.hint, d.thumbs], () => [d.q && h('p.q', 0, d.q), d.thumbs && h('div.thumbs', 0, d.thumbs.map(c => h('button.th' + (c.s ? '.' + c.s : ''), { disabled: c.s ? '' : null, onclick: () => send('pick', { v: c.id }) }, opt.photo ? h('img', { src: opt.photo(c.id), alt: '' }) : null, h('span', 0, c.t)))), (d.choices || []).length ? h('div.choices', 0, d.choices.map(c => h('button.ch' + (c.s ? '.' + c.s : ''), { disabled: c.s ? '' : null, onclick: () => send('pick', { v: c.id }) }, c.t))) : null, d.hint && h('p.hint', 0, d.hint)]);
        part('write', [d.key, (d.writes || []).map(w => [w.k, w.w, w.label, w.lock])], () => (d.writes || []).map(w => { let tm = 0; const ta = h('textarea', { rows: 4, maxlength: 400, placeholder: w.ph || '여기에 써 보세요.', readonly: w.lock ? '' : null, oninput: () => { clearTimeout(tm); tm = setTimeout(push, 250); }, onblur: () => push() }), push = () => { clearTimeout(tm); send('w', { k: w.k, w: w.w, v: ta.value }); }; ta.value = w.val || ''; return h('div.wr', 0, h('b', 0, w.label), !w.lock && h('div.st', 0, (w.starts || []).map(s => h('button', { onclick: () => { ta.value = (ta.value + (ta.value && !/\s$/.test(ta.value) ? ' ' : '') + s + ' ').slice(0, 400); ta.focus(); push(); } }, s))), ta); }));
        part('pad', [d.key, d.pad], () => pad(d));
        part('foot', [d.key, d.btns, d.note, !!d.read], () => [d.read && window.Snd && Snd.can() && say && h('button.sub', { onclick: () => Snd.read(say) }, '🔊 들어 보기'), d.note && h('span.note', 0, d.note), h('i'), (d.btns || []).map(b => h('button' + (b.main ? '.main' : '.sub'), { disabled: b.off ? '' : null, onclick: () => { document.activeElement && document.activeElement.blur(); send(b.id); } }, b.t))]);
      }
    };
  };
})();
