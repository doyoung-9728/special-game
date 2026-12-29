/* 학생 기기: 선생님 화면이 보내는 글과 단추를 보여 주고, 누른 것을 돌려보낸다. 사진은 오지 않는다. */
(function () {
  'use strict';
  const $ = id => document.getElementById(id), id = Math.random().toString(36).slice(2, 12); let net = null, host = null, last = 0, seq = 0, q = [], ver = -1;
  const ui = UI($('root'), m => { if (!net) return; const l = q[q.length - 1]; if (m.a === 'w' && l && l.a === 'w' && l.k === m.k && l.key === m.key && !l.sent) { l.v = m.v; } else if (m.a === 'mv' && l && l.a === 'mv' && !l.sent) { l.x = m.x; l.y = m.y; } else q.push(Object.assign(m, { s: ++seq })); push(); }, { remote: true });
  let tm = 0, at = 0; function push() { if (tm) return; tm = setTimeout(() => { tm = 0; at = Date.now(); q.forEach(m => m.sent = 1); net.send({ i: id, t: 'g', q: q.slice(0, 30) }); }, Math.max(0, 70 - (Date.now() - at))); }
  function got(o) { if (o.t !== 'h' || (host && o.i !== host && Date.now() - last < 7000)) return; if (host !== o.i) { host = o.i; ver = -1; } last = Date.now(); if (o.to === id && o.ack) q = q.filter(m => m.s > o.ack); if (o.full) { $('err').hidden = false; $('err').textContent = '이 방에는 이미 다른 기기가 들어와 있어요.'; return; } if (o.d && o.v !== ver) { ver = o.v; $('enter').hidden = true; $('root').hidden = false; if (o.f) document.documentElement.style.setProperty('--f', o.f); ui.draw(o.d); } state(); }
  function state() { const ok = Date.now() - last < 6000; $('dot').className = 'dot' + (ok ? ' on' : ''); $('state').textContent = !net ? '' : ok ? '연결됨' : last ? '다시 잇는 중…' : '선생님 화면을 찾는 중…'; }
  async function go() { const c = $('code').value.replace(/\D/g, ''); $('err').hidden = true; if (c.length !== 6) { $('err').hidden = false; $('err').textContent = '숫자 여섯 개를 모두 넣어 주세요.'; return; } if (net) net.close(); net = null; try { $('go').disabled = true; net = await openRoom(false, 'rec' + c, got); net.send({ i: id, t: 'g', q: [] }); } catch (e) { $('err').hidden = false; $('err').textContent = '이 브라우저에서는 연결할 수 없어요. 다른 브라우저로 열어 주세요.'; } $('go').disabled = false; state(); }
  $('go').onclick = go; $('code').onkeydown = e => { if (e.key === 'Enter') go(); }; setInterval(() => { if (net) { if (q.length || Date.now() - at > 900) push(); } state(); }, 400);
  const r = new URLSearchParams(location.search).get('room'); if (/^\d{6}$/.test(r || '')) { $('code').value = r; go(); }
})();
