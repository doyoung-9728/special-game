/* 소리: 모두 코드로 직접 만든 소리. 읽어 주기는 컴퓨터 안의 목소리만 쓴다 */
(function () {
  'use strict';
  const A = window.Snd = { on: true, music: true }; let ac, out, mus, step = 0, next = 0, song = 'night';
  const hz = n => 440 * Math.pow(2, (n - 69) / 12);
  const SONG = {
    night: { b: .36, c: [[45, 52, 57, 60, 64], [41, 48, 53, 57, 60], [48, 52, 55, 60, 64], [43, 50, 55, 59, 62]], m: [76, 0, 74, 72, 0, 71, 72, 0, 69, 0, 72, 0, 71, 0, 67, 0] },
    spring: { b: .27, c: [[48, 55, 60, 64, 67], [45, 52, 57, 60, 64], [41, 48, 53, 57, 60], [43, 50, 55, 59, 62]], m: [79, 0, 76, 0, 77, 79, 0, 72, 74, 0, 76, 0, 72, 0, 74, 0] },
    beach: { b: .3, c: [[50, 57, 62, 66, 69], [43, 50, 55, 59, 62], [45, 52, 57, 61, 64], [43, 50, 55, 59, 62]], m: [78, 0, 0, 76, 74, 0, 69, 0, 71, 0, 74, 0, 73, 0, 69, 0] },
    autumn: { b: .32, c: [[50, 57, 62, 65, 69], [46, 53, 58, 62, 65], [41, 48, 53, 57, 60], [45, 52, 57, 60, 64]], m: [77, 0, 76, 0, 74, 0, 72, 74, 0, 0, 69, 0, 72, 0, 70, 0] },
    ride: { b: .17, c: [[50, 57, 62, 66, 69], [47, 54, 59, 62, 66], [43, 50, 55, 59, 62], [45, 52, 57, 61, 64]], m: [74, 0, 78, 0, 81, 0, 78, 74, 76, 0, 79, 0, 78, 0, 76, 0], d: 1 },
    dawn: { b: .3, c: [[48, 55, 60, 64, 67], [43, 50, 55, 59, 62], [45, 52, 57, 60, 64], [41, 48, 53, 57, 60]], m: [72, 0, 76, 0, 79, 0, 84, 0, 83, 0, 79, 0, 76, 0, 79, 0] }
  };
  A.start = () => { if (ac) { if (ac.state === 'suspended') ac.resume(); return; } const C = window.AudioContext || window.webkitAudioContext; if (!C) return; ac = new C(); out = ac.createGain(); out.gain.value = A.on ? .55 : 0; out.connect(ac.destination); mus = ac.createGain(); mus.gain.value = A.music ? .5 : 0; mus.connect(out); const d = ac.createDelay(1), f = ac.createGain(), w = ac.createGain(); d.delayTime.value = .33; f.gain.value = .35; w.gain.value = .3; mus.connect(d); d.connect(f); f.connect(d); d.connect(w); w.connect(out); setInterval(run, 70); };
  A.set = () => { if (ac) { out.gain.value = A.on ? .55 : 0; mus.gain.value = A.music ? .5 : 0; } if (!A.on) A.stop(); };
  A.song = s => { song = SONG[s] ? s : 'night'; };
  function tone(f, t, len, type, v, o, f2) { const q = ac.createOscillator(), g = ac.createGain(); q.type = type; q.frequency.setValueAtTime(f, t); if (f2) q.frequency.exponentialRampToValueAtTime(f2, t + len); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + .012); g.gain.exponentialRampToValueAtTime(.0006, t + len); q.connect(g); g.connect(o || out); q.start(t); q.stop(t + len + .05); }
  function hiss(t, len, v, fr, o) { const n = ac.sampleRate * len | 0, b = ac.createBuffer(1, n, ac.sampleRate), d = b.getChannelData(0); for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n); const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(); s.buffer = b; f.type = 'bandpass'; f.frequency.value = fr; g.gain.value = v; s.connect(f); f.connect(g); g.connect(o || out); s.start(t); }
  function run() { if (ac.state !== 'running') return; if (next < ac.currentTime) next = ac.currentTime + .05; while (next < ac.currentTime + .2) { const S = SONG[song], i = step % 16, c = S.c[(step >> 4) % 4]; if (A.on && A.music) { if (i === 0) c.slice(1).forEach(n => tone(hz(n), next, S.b * 16, 'sine', .05, mus)); if (i % 8 === 0) tone(hz(c[0] - 12), next, S.b * 7, 'triangle', .2, mus); if (i % 2 === 0) tone(hz(c[[1, 3, 2, 4][(i / 2) % 4]] + 12), next, .5, 'sine', .055, mus); const m = S.m[i]; if (m && (step >> 6) % 3 !== 2) { tone(hz(m), next, .9, 'triangle', .085, mus); tone(hz(m + 12), next, .5, 'sine', .03, mus); } if (S.d) { if (i % 4 === 0) tone(110, next, .14, 'sine', .4, mus, 45); if (i % 4 === 2) hiss(next, .05, .14, 7000, mus); } } step++; next += S.b; } }
  const FX = {
    tap: t => tone(660, t, .06, 'triangle', .1), get: t => { tone(1175, t, .12, 'sine', .15); tone(1568, t + .07, .28, 'sine', .14); }, star: t => [79, 83, 86, 91].forEach((n, i) => tone(hz(n), t + i * .07, .35, 'triangle', .13)),
    ok: t => [72, 76, 79, 84].forEach((n, i) => tone(hz(n), t + i * .08, .4, 'triangle', .17)), no: t => [67, 64].forEach((n, i) => tone(hz(n), t + i * .16, .3, 'sine', .17)), light: t => [60, 67, 72, 76, 79, 84, 88].forEach((n, i) => tone(hz(n), t + i * .11, 1.3, 'sine', .15)),
    hit: t => { hiss(t, .25, .5, 300); tone(130, t, .25, 'triangle', .3, 0, 60); }, fire: t => { hiss(t, .5, .3, 900); tone(196, t, .4, 'sine', .15, 0, 392); }, bell: t => [[1, 1.0, 5], [2, .5, 3.6], [2.4, .45, 3], [3, .3, 2.4], [4.2, .2, 1.6]].forEach(q => tone(146.8 * q[0], t, q[2], 'sine', .3 * q[1])), boom: t => { hiss(t, .9, .5, 240); hiss(t + .15, .7, .16, 5200); }, step: t => hiss(t, .06, .05, 700)
  };
  A.fx = n => { if (ac && A.on && ac.state === 'running') FX[n](ac.currentTime + .005); };
  let voice = null; const syn = window.speechSynthesis, find = () => { voice = syn ? syn.getVoices().find(v => /^ko/i.test(v.lang) && v.localService) || null : null; }; find(); if (syn && syn.addEventListener) syn.addEventListener('voiceschanged', find);
  A.can = () => !!voice; A.stop = () => { if (syn) syn.cancel(); }; A.read = (list, on) => { A.stop(); if (!voice) return;[].concat(list).forEach((x, i, all) => { const u = new SpeechSynthesisUtterance(x); u.voice = voice; u.lang = 'ko-KR'; u.rate = .88; u.onstart = () => on && on(i); if (i === all.length - 1) u.onend = () => on && on(-1); syn.speak(u); }); };
})();
