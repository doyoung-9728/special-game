/* 방 번호로 기기들을 잇는다. 공개 중계 서버 세 곳에 함께 보내고 먼저 온 것을 쓴다.
   내용은 방 번호로 만든 열쇠로 암호화한다. */
(function () {
  const RELAYS = ['wss://broker.emqx.io:8084/mqtt', 'wss://broker.hivemq.com:8884/mqtt', 'wss://test.mosquitto.org:8081/mqtt'];
  const te = new TextEncoder(), td = new TextDecoder();
  const str = s => { const b = te.encode(s); return [b.length >> 8, b.length & 255, ...b]; };
  function pack(head, a, body) {
    let l = a.length + (body ? body.length : 0); const L = [];
    do { let d = l % 128; l = Math.floor(l / 128); if (l) d |= 128; L.push(d); } while (l);
    const o = new Uint8Array(1 + L.length + a.length + (body ? body.length : 0));
    o[0] = head; o.set(L, 1); o.set(a, 1 + L.length); if (body) o.set(body, 1 + L.length + a.length);
    return o;
  }
  // 중계 서버 한 곳과의 연결 (MQTT 3.1.1에서 필요한 부분만)
  function link(url, sub, pub, onData) {
    let ws, up = false, dead = false, rest = new Uint8Array(0), again;
    function read(b) {
      const a = new Uint8Array(rest.length + b.length); a.set(rest); a.set(b, rest.length);
      let i = 0;
      while (i + 1 < a.length) {
        let l = 0, m = 1, j = i + 1, c;
        do { if (j >= a.length || j > i + 4) { c = -1; break; } c = a[j++]; l += (c & 127) * m; m *= 128; } while (c & 128);
        if (c === -1 || j + l > a.length) break;
        const kind = a[i] >> 4, q = a.subarray(j, j + l); i = j + l;
        if (kind === 2) { if (q[1] === 0) ws.send(pack(0x82, [0, 1, ...str(sub), 0])); else ws.close(); }
        else if (kind === 9) up = q[2] !== 128;
        else if (kind === 3) onData(q.slice(2 + q[0] * 256 + q[1]));
      }
      rest = a.slice(i);
      if (rest.length > 60000) { rest = new Uint8Array(0); ws.close(); }
    }
    function go() {
      if (dead) return;
      rest = new Uint8Array(0);
      const w = ws = new WebSocket(url, 'mqtt'); w.binaryType = 'arraybuffer';
      w.onopen = () => w.send(pack(0x10, [...str('MQTT'), 4, 2, 0, 60, ...str('mq' + Math.random().toString(36).slice(2, 14))]));
      w.onmessage = e => { if (w === ws) read(new Uint8Array(e.data)); };
      w.onclose = () => { if (w !== ws) return; up = false; if (!dead) again = setTimeout(go, 3000); };
    }
    const ping = setInterval(() => { if (up && ws.readyState === 1) ws.send(new Uint8Array([0xc0, 0])); }, 25000);
    go();
    return {
      up: () => up,
      send: b => { if (up && ws.readyState === 1 && ws.bufferedAmount < 24000) ws.send(pack(0x30, str(pub), b)); },
      close() { dead = true; up = false; clearInterval(ping); clearTimeout(again); try { ws.close(); } catch (e) { } }
    };
  }
  window.openRoom = async function (host, code, onMsg) {
    if (!window.crypto || !crypto.subtle) throw new Error('no-crypto');
    const k = await crypto.subtle.importKey('raw', te.encode(code), 'PBKDF2', false, ['deriveBits']);
    const b = new Uint8Array(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: te.encode('malgrim-quiz-room-1'), iterations: 100000 }, k, 384));
    const key = await crypto.subtle.importKey('raw', b.slice(0, 32), 'AES-GCM', false, ['encrypt', 'decrypt']);
    const t = 'malgrim/' + [...b.slice(32)].map(v => v.toString(16).padStart(2, '0')).join('');
    const seen = {}; let n = Date.now();
    async function got(d) {
      if (d.length < 29 || d.length > 40000) return;
      let o; try { o = JSON.parse(td.decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: d.slice(0, 12) }, key, d.slice(12)))); } catch (e) { return; }
      if (!o || typeof o.i !== 'string' || typeof o.n !== 'number' || o.n <= (seen[o.i] || 0)) return;
      seen[o.i] = o.n; onMsg(o);
    }
    const links = RELAYS.map(u => link(u, t + (host ? '/g' : '/h'), t + (host ? '/h' : '/g'), got));
    return {
      up: () => links.some(l => l.up()),
      async send(o) {
        const iv = crypto.getRandomValues(new Uint8Array(12)); o.n = ++n;
        const c = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, te.encode(JSON.stringify(o))));
        const m = new Uint8Array(12 + c.length); m.set(iv); m.set(c, 12); links.forEach(l => l.send(m));
      },
      close() { links.forEach(l => l.close()); }
    };
  };
})();
