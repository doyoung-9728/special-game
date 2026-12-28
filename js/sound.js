/* 소리: 모두 이 게임을 위해 코드로 직접 만든 소리입니다. 읽어 주기는 컴퓨터 안의 목소리만 씁니다. */
(function () {
  'use strict';
  const A = window.Sound = { on: true, music: true };
  let ac, master, mus, timer, step = 0, nextT = 0;
  A.start = function () {
    if (ac) { if (ac.state === 'suspended') ac.resume(); return; }
    const C = window.AudioContext || window.webkitAudioContext; if (!C) return;
    ac = new C(); master = ac.createGain(); master.gain.value = .5; master.connect(ac.destination);
    mus = ac.createGain(); mus.gain.value = 0; mus.connect(master);
    nextT = ac.currentTime + .1; timer = setInterval(schedule, 60);
  };
  function tone(f, t, len, type, vol, out, f2) {
    const o = ac.createOscillator(), g = ac.createGain(); o.type = type; o.frequency.setValueAtTime(f, t); if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + len);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + .008); g.gain.exponentialRampToValueAtTime(.0008, t + len);
    o.connect(g); g.connect(out || master); o.start(t); o.stop(t + len + .03);
  }
  function hiss(t, len, vol, freq, out) {
    const n = ac.sampleRate * len | 0, b = ac.createBuffer(1, n, ac.sampleRate), d = b.getChannelData(0); for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n);
    const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(); s.buffer = b; f.type = 'bandpass'; f.frequency.value = freq; g.gain.value = vol; s.connect(f); f.connect(g); g.connect(out || master); s.start(t);
  }
  const hz = n => 440 * Math.pow(2, (n - 69) / 12);
  const CH = [[50, 57, 62, 66, 69], [47, 54, 59, 62, 66], [43, 50, 55, 59, 66], [45, 52, 57, 61, 64]], AR = [2, 4, 3, 4, 1, 3, 4, 3];
  function schedule() {
    if (!ac || ac.state !== 'running') return;
    if (nextT < ac.currentTime) nextT = ac.currentTime + .05;
    while (nextT < ac.currentTime + .16) {
      if (A.music && A.on && mus.gain.value > .01) {
        const c = CH[(step >> 4) % 4], s = step % 16;
        if (s % 4 === 0 || s === 6 || s === 14) tone(hz(c[0] - 12 + (s === 14 ? 7 : 0)), nextT, .2, 'triangle', .3, mus);
        if (s % 2 === 0) tone(hz(c[AR[(s / 2 + (step >> 6)) % 8]] + 12), nextT, .22, 'triangle', .11, mus);
        if (s % 4 === 2) hiss(nextT, .04, .12, 7500, mus);
        if (s % 8 === 0) tone(120, nextT, .13, 'sine', .4, mus, 45);
        if (s === 0) [2, 3, 4].forEach(i => tone(hz(c[i]), nextT, 1.5, 'sine', .055, mus));
      }
      step++; nextT += .112;
    }
  }
  A.level = function (v) { if (ac) mus.gain.setTargetAtTime(v, ac.currentTime, .4); };
  const FX = {
    ring: t => { tone(1175, t, .09, 'sine', .14); tone(1568, t + .05, .2, 'sine', .13); },
    jump: t => tone(260, t, .2, 'triangle', .26, 0, 560),
    spring: t => { tone(200, t, .38, 'triangle', .3, 0, 950); },
    boost: t => { hiss(t, .5, .32, 1100); tone(110, t, .42, 'sawtooth', .07, 0, 330); },
    hit: t => { hiss(t, .18, .35, 320); tone(170, t, .22, 'triangle', .28, 0, 80); },
    smash: t => { hiss(t, .26, .45, 650); tone(110, t, .2, 'triangle', .3, 0, 50); },
    ok: t => [74, 78, 81, 86].forEach((n, i) => tone(hz(n), t + i * .075, .3, 'triangle', .2)),
    soft: t => [69, 66].forEach((n, i) => tone(hz(n), t + i * .15, .3, 'sine', .18)),
    heart: t => [66, 71, 74, 78].forEach((n, i) => tone(hz(n), t + i * .1, .5, 'sine', .16)),
    tap: t => tone(620, t, .05, 'triangle', .1),
    end: t => [62, 66, 69, 74, 78, 81, 86].forEach((n, i) => tone(hz(n), t + i * .1, .7, 'triangle', .18))
  };
  A.fx = function (n) { if (ac && A.on && ac.state === 'running') FX[n](ac.currentTime + .005); };

  /* 읽어 주기: 인터넷으로 글을 보내는 목소리는 쓰지 않는다(localService 인 것만) */
  let voice = null; const syn = window.speechSynthesis;
  function pick() { voice = syn ? syn.getVoices().find(v => /^ko/i.test(v.lang) && v.localService) || null : null; }
  if (syn) { pick(); if (syn.addEventListener) syn.addEventListener('voiceschanged', pick); }
  A.canRead = () => !!voice;
  let token = 0;
  A.stopRead = function () { token++; if (syn) syn.cancel(); };
  A.read = function (list, onItem, onEnd) {
    A.stopRead(); if (!voice) return; const my = token, arr = [].concat(list);
    arr.forEach((text, i) => {
      const u = new SpeechSynthesisUtterance(text.replace(/\(\s*\)/g, ' 빈칸 ')); u.voice = voice; u.lang = 'ko-KR'; u.rate = .88;
      u.onstart = () => { if (my === token && onItem) onItem(i); };
      if (i === arr.length - 1) u.onend = () => { if (my === token && onEnd) onEnd(); };
      syn.speak(u);
    });
  };
})();
