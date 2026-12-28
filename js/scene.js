/* 3D 장면: 길, 배경, 캐릭터, 카메라. 문제나 점수는 여기에서 다루지 않습니다. */
(function () {
  'use strict';
  const T = THREE;
  const S = window.Scene3D = {};
  const LANE = S.LANE = 3.5;
  const LANE_COLORS = S.LANE_COLORS = ['#2563eb', '#d97706', '#c02672'];
  const rnd = (a, b) => a + Math.random() * (b - a);
  const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));

  let renderer, scene, camera, sun, hemi, sky, mountains = [], road, grounds = [], player, npc, flash;
  let theme, props = [], archProps = [], dust, dustData = [], lines, ringMesh, blob;
  let quality = 'mid', propFrac = 1, time = 0, heading = 0;
  const bend = { value: new T.Vector2(0, -0.00055) };
  const bendTo = new T.Vector2(0, -0.00055);
  let bendTimer = 0;

  /* 길이 휘고 언덕지는 느낌: 멀리 있는 점일수록 화면에서 더 많이 옮긴다 */
  function bendable(mat) {
    mat.onBeforeCompile = bendCompile;
    return mat;
  }
  function bendCompile(s) {
    s.uniforms.uBend = bend;
    s.vertexShader = 'uniform vec2 uBend;\n' + s.vertexShader.replace('#include <project_vertex>',
      `#include <project_vertex>
       float bz = max(0.0, -mvPosition.z - 12.0);
       mvPosition.xy += uBend * bz * bz;
       gl_Position = projectionMatrix * mvPosition;`);
  }

  /* 여러 도형을 색이 든 도형 하나로 합친다(그리기 횟수를 줄이려고) */
  function part(g, color, p, s, r, smooth) { return { g, color, p: p || [0, 0, 0], s: s || [1, 1, 1], r: r || [0, 0, 0], smooth }; }
  function merge(parts) {
    const pos = [], nor = [], col = [], c = new T.Color(), m = new T.Matrix4();
    parts.forEach(q => {
      const g = q.g.index ? q.g.toNonIndexed() : q.g.clone();
      if (!q.smooth) g.computeVertexNormals();
      m.compose(new T.Vector3(...q.p), new T.Quaternion().setFromEuler(new T.Euler(...q.r)), new T.Vector3(...q.s));
      g.applyMatrix4(m);
      const P = g.attributes.position.array, N = g.attributes.normal.array;
      c.set(q.color);
      for (let i = 0; i < P.length; i++) { pos.push(P[i]); nor.push(N[i]); }
      for (let i = 0; i < P.length / 3; i++) col.push(c.r, c.g, c.b);
    });
    const out = new T.BufferGeometry();
    out.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
    out.setAttribute('normal', new T.Float32BufferAttribute(nor, 3));
    out.setAttribute('color', new T.Float32BufferAttribute(col, 3));
    return out;
  }

  const box = new T.BoxGeometry(1, 1, 1);
  const cyl = (a, b, n) => new T.CylinderGeometry(a, b, 1, n || 7);
  const cone = n => new T.ConeGeometry(1, 1, n || 7);
  const ico = d => new T.IcosahedronGeometry(1, d || 0);
  const ball = new T.SphereGeometry(1, 20, 14);

  function canvasTex(w, h, draw, repeat) {
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    draw(c.getContext('2d'), w, h);
    const t = new T.CanvasTexture(c);
    t.colorSpace = T.SRGBColorSpace;
    if (repeat) { t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(repeat[0], repeat[1]); }
    t.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    return t;
  }

  /* ---------- 배경 네 곳 ---------- */
  const THEMES = [
    { name: '새벽 숲길', top: '#2b7fd4', horizon: '#cfe9f2', bottom: '#cfe9f2', disc: '#fff6d8', discDir: [0.35, 0.3, -1], ground: '#5f9a3d', groundY: -0.05,
      light: '#fff0d0', lightI: 3.0, lightDir: [-0.7, 1, 0.35], hemiSky: '#bfe0ff', hemiGround: '#5d7a3c', hemiI: 1.7, road: '#8b8f98', mount: ['#7fb0c4', '#4e8a6f'], stars: 0, clouds: 1,
      props: forest },
    { name: '바다 위 다리', top: '#0c63c7', horizon: '#c9f0f5', bottom: '#5cc0d2', disc: '#ffffff', discDir: [-0.4, 0.5, -1], ground: '#1289ad', groundY: -5, water: true,
      light: '#ffffff', lightI: 3.3, lightDir: [0.7, 1, 0.3], hemiSky: '#d2f1ff', hemiGround: '#3fa4b8', hemiI: 1.7, road: '#a9adb0', mount: ['#8fc6d6', '#5ba3a0'], stars: 0, clouds: 1,
      props: sea },
    { name: '노을 협곡', top: '#4a3a86', horizon: '#ffb072', bottom: '#ffb072', disc: '#fff0b8', discDir: [0.12, 0.13, -1], ground: '#c4966c', groundY: -0.05,
      light: '#ffd8ae', lightI: 3.1, lightDir: [0.55, 0.62, -0.75], hemiSky: '#ffdcc8', hemiGround: '#b08068', hemiI: 2.3, road: '#94807a', mount: ['#c9705c', '#8e4640'], stars: 0, clouds: 1,
      props: canyon },
    { name: '밤의 도시', top: '#0a0f2a', horizon: '#54547e', bottom: '#54547e', disc: '#e9efff', discDir: [-0.3, 0.42, -1], ground: '#4a4d5c', groundY: -0.05,
      light: '#e6e6f5', lightI: 1.7, lightDir: [-0.5, 1, 0.5], hemiSky: '#c3c6e6', hemiGround: '#5a5870', hemiI: 1.9, road: '#8d8f9c', mount: ['#3d3f66', '#2a2c4c'], stars: 1, clouds: 0,
      props: city }
  ];
  S.themeName = i => THEMES[i].name;

  let propMat, cityMat;
  function addProp(geo, n, opt, mat) {
    const mesh = new T.InstancedMesh(geo, mat || propMat, n);
    mesh.frustumCulled = false; mesh.castShadow = !opt.noShadow; mesh.receiveShadow = false;
    scene.add(mesh);
    const o = Object.assign({ mesh, n, geo, d: [], x: [], s: [], r: [], sy: [] }, opt);
    o.span = opt.gap ? opt.gap * n : 340;
    for (let i = 0; i < n; i++) {
      o.d[i] = opt.gap ? i * opt.gap + (opt.off || 0) : rnd(-20, 320);
      roll(o, i);
      if (opt.tint) mesh.setColorAt(i, new T.Color(opt.tint[i % opt.tint.length]));
    }
    o.base = 0; o.dirty = true;
    if (o.y) geo.translate(0, -o.y, 0);
    props.push(o);
  }
  function roll(o, i) {
    if (o.gap) { o.x[i] = o.fixX ? (i % 2 ? o.fixX : -o.fixX) : 0; o.s[i] = 1; o.sy[i] = 1; o.r[i] = o.fixX ? (i % 2 ? Math.PI : 0) : 0; return; }
    const side = Math.random() < 0.5 ? -1 : 1, t = Math.random();
    o.x[i] = side * (o.near + (o.far - o.near) * t * (o.spread ? 1 : t));
    o.s[i] = rnd(o.size[0], o.size[1]);
    o.sy[i] = o.s[i] * (o.tall ? rnd(o.tall[0], o.tall[1]) : 1);
    o.r[i] = o.square ? 0 : rnd(0, 6.28);
  }

  function forest() {
    const trunk = '#6b4a32';
    addProp(merge([part(cyl(.22, .34), trunk, [0, 1, 0], [1, 2, 1]), part(cone(8), '#2f6b3a', [0, 3, 0], [2, 3, 2]), part(cone(8), '#3a7d42', [0, 4.7, 0], [1.6, 2.6, 1.6], [0, .5, 0]), part(cone(8), '#4b9150', [0, 6.2, 0], [1.1, 2.2, 1.1], [0, 1, 0])]),
      130, { near: 10, far: 75, size: [.8, 1.9] });
    addProp(merge([part(cyl(.25, .42), '#76543a', [0, 1.4, 0], [1, 2.8, 1]), part(ico(1), '#6aa23f', [0, 4, 0], [2, 1.7, 2]), part(ico(1), '#83b64a', [1.1, 3.5, .5], [1.3, 1.1, 1.3]), part(ico(1), '#5a9239', [-1.1, 3.6, -.3], [1.4, 1.2, 1.4])]),
      50, { near: 11, far: 60, size: [.8, 1.7] });
    addProp(merge([part(ico(0), '#8c9196', [0, .3, 0], [1, .7, .8]), part(ico(0), '#7a8085', [.8, .15, .3], [.5, .4, .5])]), 34, { near: 8, far: 40, size: [.5, 1.6] });
    const blades = []; for (let i = 0; i < 7; i++) blades.push(part(cone(3), i % 2 ? '#79b14c' : '#5f9a3b', [rnd(-.5, .5), .3, rnd(-.5, .5)], [.07, rnd(.5, .9), .07], [rnd(-.3, .3), 0, rnd(-.3, .3)]));
    blades.push(part(ico(0), '#ffe066', [.2, .7, .1], [.1, .1, .1]), part(ico(0), '#ff8fa3', [-.3, .6, -.2], [.1, .1, .1]));
    addProp(merge(blades), 180, { near: 6.9, far: 24, size: [.7, 1.5], noShadow: true });
    lampPosts('#4a5560', '#fff3c4');
  }
  function sea() {
    addProp(merge([part(box, '#e9edf0', [-7.4, 5, 0], [.8, 21, 1.2]), part(box, '#e9edf0', [7.4, 5, 0], [.8, 21, 1.2]), part(box, '#e8622c', [0, 14.6, 0], [15.6, .9, 1]), part(box, '#e8622c', [0, 11.8, 0], [15.6, .4, .7]),
      part(cyl(.07, .07, 5), '#cfd8dc', [-7.4, 7.6, 11], [1, 26, 1], [-1.02, 0, 0]), part(cyl(.07, .07, 5), '#cfd8dc', [7.4, 7.6, 11], [1, 26, 1], [-1.02, 0, 0]),
      part(cyl(.07, .07, 5), '#cfd8dc', [-7.4, 7.6, -11], [1, 26, 1], [1.02, 0, 0]), part(cyl(.07, .07, 5), '#cfd8dc', [7.4, 7.6, -11], [1, 26, 1], [1.02, 0, 0])]), 6, { gap: 60, off: 20 });
    addProp(merge([part(box, '#f4f7f8', [0, .75, 0], [.16, 1.5, .16]), part(box, '#f4f7f8', [0, 1.4, 0], [.1, .12, 5]), part(box, '#f4f7f8', [0, .8, 0], [.08, .08, 5])]), 136, { gap: 2.5, fixX: 6.5, noShadow: true });
    addProp(merge([part(ico(1), '#d9c189', [0, -5, 0], [6, 1.6, 5]), part(ico(0), '#8a8f86', [2, -4.2, 1], [2, 2.2, 2]), part(cyl(.18, .3), '#8a6a45', [-1, -1.8, 0], [1, 5, 1], [0, 0, .12])]
      .concat([0, 1, 2, 3, 4, 5].map(i => part(cone(4), i % 2 ? '#4b9e4f' : '#3a8a46', [-1.3 + Math.cos(i * 1.05) * 1.1, .7, Math.sin(i * 1.05) * 1.1], [.4, 2.6, .15], [Math.sin(i * 1.05) * 1.7, 0, -Math.cos(i * 1.05) * 1.7])))),
      16, { y: -5, near: 24, far: 130, size: [.8, 2.0], spread: true, noShadow: true });
    addProp(merge([part(box, '#c8452f', [0, -4.7, 0], [1.3, .9, 4]), part(box, '#ffffff', [0, -4.1, 0], [1.4, .3, 4.2]), part(cyl(.07, .07, 5), '#7a5a3a', [0, -1.5, 0], [1, 6, 1]), part(cone(3), '#ffffff', [0, -1.3, .9], [.12, 5, 1.7])]),
      14, { y: -5, near: 20, far: 110, size: [.8, 1.6], spread: true, noShadow: true });
  }
  function canyon() {
    const a = '#c79070', b = '#dcae88', c = '#ad7458';
    addProp(merge([part(cyl(.9, 1.15, 8), a, [0, 2, 0], [3, 4, 3]), part(cyl(.85, .95, 8), b, [0, 4.6, 0], [2.9, 1.4, 2.9], [0, .3, 0]), part(cyl(.7, .9, 8), c, [0, 6.6, 0], [2.7, 2.8, 2.7], [0, .7, 0]), part(cyl(.75, .7, 8), b, [0, 8.4, 0], [2.6, .8, 2.6])]),
      64, { near: 14, far: 80, size: [.7, 2.4], tall: [.7, 1.9] });
    addProp(merge([part(cyl(.8, 1.3, 7), a, [-9, 5, 0], [2, 11, 3]), part(cyl(.8, 1.3, 7), c, [9, 5, 0], [2, 11, 3]), part(box, b, [0, 11.3, 0], [21, 2.2, 3.4], [0, 0, .03]), part(box, a, [-1, 12.8, 0], [13, 1.2, 2.8], [0, .05, -.03])]), 3, { gap: 115, off: 55 });
    addProp(merge([part(cyl(.3, .34, 8), '#4f8a55', [0, 1.4, 0], [1, 2.8, 1]), part(cyl(.2, .2, 7), '#5a9860', [.55, 1.6, 0], [1, .9, 1], [0, 0, 1.57]), part(cyl(.2, .2, 7), '#5a9860', [.95, 2, 0], [1, 1, 1]), part(cyl(.18, .18, 7), '#5a9860', [-.5, 1.1, 0], [1, .8, 1], [0, 0, 1.57]), part(cyl(.18, .18, 7), '#5a9860', [-.85, 1.45, 0], [1, .9, 1])]),
      40, { near: 8, far: 36, size: [.7, 1.5] });
    addProp(merge([part(ico(0), c, [0, .2, 0], [1, .6, .8]), part(ico(0), b, [.9, .1, .2], [.5, .35, .5])]), 60, { near: 7.2, far: 34, size: [.4, 1.5] });
  }
  function city() {
    const g = new T.BoxGeometry(1, 1, 1); g.translate(0, .5, 0);
    const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i), uv.getY(i) * 2);
    for (let i = 8; i < 16; i++) uv.setXY(i, 0.01, 0.01);
    addProp(g, 96, { near: 17, far: 85, size: [7, 13], tall: [1.2, 4.6], square: true, noShadow: true, tint: ['#b9b4b8', '#9aa0ad', '#b8a49a', '#8ea3ad', '#a39bb0'] }, cityMat);
    lampPosts('#39406a', '#ffe9b0');
    addProp(merge([part(box, '#2f3560', [-7.2, 3.5, 0], [.5, 8, .5]), part(box, '#2f3560', [7.2, 3.5, 0], [.5, 8, .5]), part(box, '#2f3560', [0, 7.6, 0], [15, .5, .5])]), 5, { gap: 70, off: 40 });
    const neon = new T.MeshBasicMaterial({ vertexColors: true, toneMapped: false });
    addProp(merge([part(box, '#36f1cd', [0, 7.2, .3], [13.6, .14, .1]), part(box, '#ff5fa2', [-6.85, 3.5, .3], [.14, 7, .1]), part(box, '#ff5fa2', [6.85, 3.5, .3], [.14, 7, .1])]), 5, { gap: 70, off: 40, noShadow: true }, bendable(neon));
  }
  function lampPosts(c, l) {
    const m = new T.MeshLambertMaterial({ vertexColors: true, emissive: '#ffffff', emissiveIntensity: 0 });
    addProp(merge([part(cyl(.08, .13, 6), c, [0, 2.6, 0], [1, 5.2, 1]), part(box, c, [.7, 5.2, 0], [1.6, .12, .14]), part(box, l, [1.35, 5.08, 0], [.6, .1, .28])]), 24, { gap: 15, fixX: 7.1 }, bendable(m));
  }

  /* ---------- 하늘 ---------- */
  function makeSky() {
    const mat = new T.ShaderMaterial({
      side: T.BackSide, depthWrite: false, depthTest: false, fog: false,
      uniforms: { top: { value: new T.Color() }, hor: { value: new T.Color() }, bot: { value: new T.Color() }, disc: { value: new T.Color() }, dir: { value: new T.Vector3() }, t: { value: 0 }, stars: { value: 0 }, clouds: { value: 1 } },
      vertexShader: 'varying vec3 vD; void main(){ vD=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
      fragmentShader: `
        varying vec3 vD; uniform vec3 top,hor,bot,disc,dir; uniform float t,stars,clouds;
        float h(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
        float n(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
        float fbm(vec2 p){ return n(p)*.5+n(p*2.1+7.)*.27+n(p*4.3+3.)*.15+n(p*8.7)*.08; }
        void main(){
          vec3 d=normalize(vD); float y=max(d.y,0.);
          vec3 c=mix(hor,top,pow(smoothstep(0.,.75,y),.6));
          float s=max(dot(d,normalize(dir)),0.);
          c+=disc*(pow(s,900.)*3.+pow(s,60.)*.28+pow(s,8.)*.14);
          if(clouds>.5&&d.y>.02){ vec2 p=d.xz/(d.y+.12)*1.3+vec2(t*.012,0.); float k=smoothstep(.5,.78,fbm(p))*smoothstep(.02,.22,d.y); c=mix(c,mix(hor,vec3(1.),.6)*1.05,k*.8); }
          if(stars>.5&&d.y>.03){ vec2 p=vec2(atan(d.x,-d.z)*70.,d.y*90.); float q=h(floor(p)); vec2 f=fract(p)-.5; c+=step(.965,q)*(1.-smoothstep(0.,.22,length(f)))*(.6+.4*sin(t*2.+q*400.)); }
          if(d.y<0.) c=mix(bot,hor,smoothstep(-.12,0.,d.y));
          gl_FragColor=vec4(c,1.);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`
    });
    sky = new T.Mesh(new T.SphereGeometry(400, 24, 16), mat);
    sky.renderOrder = -10; sky.frustumCulled = false; scene.add(sky);
  }
  function makeMountains() {
    [[370, 46, 0], [330, 26, 3]].forEach(([r, h, seed], k) => {
      const pos = [], idx = [], N = 120;
      for (let i = 0; i <= N; i++) {
        const a = i / N * Math.PI * 2, e = Math.abs(Math.sin(a * 5 + seed)) * .45 + Math.abs(Math.sin(a * 11 + seed * 2)) * .3 + Math.abs(Math.sin(a * 23 + seed)) * .2;
        pos.push(Math.sin(a) * r, -130, Math.cos(a) * r, Math.sin(a) * r, -16 + h * e, Math.cos(a) * r);
        if (i < N) { const b = i * 2; idx.push(b, b + 2, b + 1, b + 1, b + 2, b + 3); }
      }
      const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setIndex(idx);
      const m = new T.Mesh(g, new T.MeshBasicMaterial({ fog: false, side: T.DoubleSide, depthWrite: false }));
      m.renderOrder = -9 + k; m.frustumCulled = false; scene.add(m); mountains.push(m);
    });
  }

  /* ---------- 길과 땅 ---------- */
  function makeGround() {
    const noise = canvasTex(256, 256, (c, w, h) => {
      c.fillStyle = '#d8d8d8'; c.fillRect(0, 0, w, h);
      for (let i = 0; i < 4200; i++) { const v = 170 + Math.random() * 85 | 0; c.fillStyle = `rgba(${v},${v},${v},.5)`; c.fillRect(Math.random() * w, Math.random() * h, rnd(1, 5), rnd(1, 9)); }
    }, [24, 36]);
    const gg = new T.PlaneGeometry(240, 360, 10, 90); gg.rotateX(-Math.PI / 2);
    [-1, 1].forEach(s => {
      const m = new T.Mesh(gg, bendable(new T.MeshStandardMaterial({ map: noise, roughness: 1 })));
      m.position.x = s * 126.2; m.receiveShadow = true; m.frustumCulled = false; scene.add(m); grounds.push(m);
    });
    const tex = canvasTex(512, 512, (c, w, h) => {
      c.fillStyle = '#c4c4c8'; c.fillRect(0, 0, w, h);
      for (let i = 0; i < 9000; i++) { const v = 150 + Math.random() * 100 | 0; c.fillStyle = `rgba(${v},${v},${v},.35)`; c.fillRect(Math.random() * w, Math.random() * h, 2, 2); }
      c.fillStyle = '#f3f0e6'; c.fillRect(14, 0, 9, h); c.fillRect(w - 23, 0, 9, h);
      c.fillStyle = 'rgba(255,255,255,.75)';
      [1, 2].forEach(i => { const x = w / 2 + (i - 1.5) * w * 3.5 / 12.4; c.fillRect(x - 3, 0, 6, h * .5); });
      c.fillStyle = 'rgba(255,122,26,.9)'; for (let i = 0; i < 8; i++) { c.fillRect(0, i * 64, 11, 32); c.fillRect(w - 11, i * 64, 11, 32); }
    }, [1, 36]);
    const rg = new T.PlaneGeometry(12.4, 360, 4, 90); rg.rotateX(-Math.PI / 2);
    road = new T.Mesh(rg, bendable(new T.MeshStandardMaterial({ map: tex, roughness: .72, metalness: .05 })));
    road.receiveShadow = true; road.frustumCulled = false; scene.add(road);
    const side = new T.Mesh(new T.BoxGeometry(12.9, .8, 360, 1, 1, 90), bendable(new T.MeshLambertMaterial({ color: '#dfe3e6' })));
    side.position.y = -.43; side.frustumCulled = false; road.add(side);
  }

  /* ---------- 주인공: 하늘다람쥐 '다온' ---------- */
  function makePlayer() {
    const M = (c, r, e) => bendable(new T.MeshStandardMaterial({ color: c, roughness: r === undefined ? .7 : r, emissive: e || '#000' }));
    const fur = M('#e2762f'), dark = M('#7b3a1c'), cream = M('#ffe9cc'), suit = M('#17324d', .5), white = M('#ffffff', .25), black = M('#15151c', .2), teal = M('#14b8a6', .55, '#053b35'), lens = M('#8be9ff', .05, '#1a5a70'), sole = M('#ffd23f', .5, '#4a3800');
    const mesh = (g, m, p, s, r, parent) => { const o = new T.Mesh(g, m); o.position.set(...p); if (s) o.scale.set(...s); if (r) o.rotation.set(...r); o.castShadow = true; parent.add(o); return o; };
    const root = new T.Group(), body = new T.Group(); root.add(body);
    const hip = new T.Group(); hip.position.y = .95; body.add(hip);
    mesh(ball, suit, [0, .28, 0], [.36, .46, .31], 0, hip);
    mesh(ball, cream, [0, .3, -.1], [.26, .36, .24], 0, hip);
    mesh(new T.TorusGeometry(.335, .035, 8, 24), teal, [0, .1, 0], 0, [Math.PI / 2, 0, 0], hip);
    const head = new T.Group(); head.position.set(0, .98, -.03); hip.add(head);
    mesh(ball, fur, [0, .1, 0], [.45, .41, .42], 0, head);
    mesh(ball, cream, [0, -.03, -.16], [.33, .25, .31], 0, head);
    mesh(ball, black, [0, .05, -.49], [.055, .042, .04], 0, head);
    [-1, 1].forEach(s => {
      mesh(ball, white, [s * .16, .15, -.33], [.115, .145, .09], 0, head);
      mesh(ball, black, [s * .15, .14, -.4], [.068, .092, .045], 0, head);
      mesh(ball, white, [s * .13, .18, -.44], [.022, .026, .015], 0, head);
      mesh(ball, fur, [s * .31, .44, .04], [.15, .18, .07], [0, 0, -s * .4], head);
      mesh(ball, cream, [s * .31, .44, -.02], [.09, .11, .04], [0, 0, -s * .4], head);
      mesh(new T.TorusGeometry(.12, .035, 8, 18), dark, [s * .15, .39, -.27], 0, [-.7, 0, 0], head);
      mesh(ball, lens, [s * .15, .39, -.27], [.11, .11, .04], [-.7, 0, 0], head);
    });
    mesh(new T.TorusGeometry(.425, .03, 6, 28), dark, [0, .3, .02], [1, .95, 1], [1.35, 0, 0], head);
    mesh(ball, dark, [0, .3, .2], [.1, .2, .26], 0, head);
    /* 목도리 */
    mesh(new T.TorusGeometry(.25, .085, 8, 20), teal, [0, .7, 0], 0, [Math.PI / 2, 0, 0], hip);
    const scarf = [];
    [-1, 1].forEach(s => { let par = hip, pz = .22, py = .7, px = s * .1; for (let i = 0; i < 4; i++) { const g = new T.Group(); g.position.set(px, py, pz); par.add(g); mesh(box, teal, [0, 0, .15], [.16 - i * .015, .03, .32], 0, g); scarf.push({ g, i, s }); par = g; px = 0; py = 0; pz = .3; } });
    /* 납작하고 넓은 꼬리 */
    const tail = []; let par = hip, tp = [0, -.02, .26];
    for (let i = 0; i < 6; i++) { const g = new T.Group(); g.position.set(...tp); par.add(g); const w = [.12, .2, .28, .32, .28, .17][i]; mesh(ball, i === 5 ? cream : (i % 2 ? dark : fur), [0, 0, .12], [w, .1, .23], 0, g); tail.push(g); par = g; tp = [0, 0, .24]; }
    /* 팔다리 */
    const arms = [], legs = [];
    [-1, 1].forEach(s => {
      const a = new T.Group(); a.position.set(s * .33, .58, 0); hip.add(a);
      mesh(ball, fur, [0, -.17, 0], [.09, .22, .09], 0, a);
      const f = new T.Group(); f.position.y = -.34; a.add(f); mesh(ball, fur, [0, -.13, 0], [.08, .18, .08], 0, f); mesh(ball, white, [0, -.31, 0], [.115, .115, .115], 0, f);
      arms.push({ a, f, s });
      const l = new T.Group(); l.position.set(s * .17, -.02, 0); hip.add(l);
      mesh(ball, suit, [0, -.2, 0], [.13, .26, .14], 0, l);
      const k = new T.Group(); k.position.y = -.42; l.add(k); mesh(ball, fur, [0, -.16, 0], [.085, .22, .085], 0, k);
      mesh(ball, white, [0, -.4, -.09], [.15, .12, .26], 0, k); mesh(ball, teal, [0, -.36, .02], [.155, .08, .13], 0, k); mesh(box, sole, [0, -.49, -.08], [.25, .06, .44], 0, k);
      legs.push({ l, k, s });
    });
    /* 활강 날개막 */
    const wingGeo = s => { const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute([s * .3, .62, 0, s * 1.02, .66, 0, s * .32, -.42, .1], 3)); g.setIndex([0, 1, 2]); g.computeVertexNormals(); return g; };
    const wings = [-1, 1].map(s => { const o = new T.Mesh(wingGeo(s), bendable(new T.MeshStandardMaterial({ color: '#ffb067', side: T.DoubleSide, roughness: .8 }))); hip.add(o); return o; });
    /* 가속 빛줄기 */
    const glowM = bendable(new T.MeshBasicMaterial({ color: '#5ff5dc', transparent: true, opacity: 0, blending: T.AdditiveBlending, depthWrite: false }));
    const cg = new T.ConeGeometry(.75, 5, 16, 1, true); cg.rotateX(Math.PI / 2);
    const glow = new T.Mesh(cg, glowM); glow.position.set(0, 1.1, 2.6); root.add(glow);
    root.scale.setScalar(1.12);
    scene.add(root);
    player = { root, body, hip, head, scarf, tail, arms, legs, wings, glow, glowM, phase: 0, face: 0 };
    S.player = player;
    blob = new T.Mesh(new T.CircleGeometry(.75, 24), bendable(new T.MeshBasicMaterial({ color: '#000', transparent: true, opacity: .28, depthWrite: false })));
    blob.rotation.x = -Math.PI / 2; blob.position.y = .03; scene.add(blob);
  }

  function animatePlayer(dt, p) {
    const o = player, sp = p.speed, run = sp > .5 && p.grounded;
    o.phase += dt * (6 + sp * .52);
    const ph = o.phase, amp = Math.min(1.25, .35 + sp * .032);
    o.root.position.set(p.x, p.y, -p.d);
    o.face = damp(o.face, p.faceCam ? Math.PI - .35 : 0, 8, dt);
    o.root.rotation.y = o.face - (p.faceCam ? 0 : p.lean * .35);
    o.root.rotation.z = -p.lean * .28;
    const leanF = run ? -Math.min(.55, sp * .012) - (p.boost ? .16 : 0) : (p.glide ? -1.05 : (p.grounded ? 0 : -.2));
    o.hip.rotation.x = damp(o.hip.rotation.x, leanF, 10, dt);
    o.head.rotation.x = damp(o.head.rotation.x, -leanF * .85, 10, dt);
    o.hip.position.y = .95 + (run ? Math.abs(Math.sin(ph)) * .1 : Math.sin(time * 2.4) * .02);
    o.legs.forEach((q, i) => {
      const a = ph + (i ? Math.PI : 0);
      const lx = run ? Math.sin(a) * amp - leanF * .6 : p.glide ? -.5 : (p.grounded ? 0 : (i ? .9 : -.5));
      const kx = run ? -(Math.max(0, Math.cos(a)) * 1.5 * amp + .15) : p.grounded ? 0 : -.7;
      q.l.rotation.x = damp(q.l.rotation.x, lx, 25, dt); q.k.rotation.x = damp(q.k.rotation.x, kx, 25, dt);
    });
    o.arms.forEach((q, i) => {
      const a = ph + (i ? 0 : Math.PI);
      let rx = run ? Math.sin(a) * amp * .95 : 0, rz = q.s * .18, fx = run ? 1.35 : .25;
      if (p.boost && run) { rx = -1.25; fx = .15; rz = q.s * .35; }
      if (p.glide) { rx = 0; rz = q.s * 1.6; fx = 0; }
      else if (!p.grounded) { rx = .5; rz = q.s * .9; }
      if (p.faceCam && i === 0) { rz = q.s * (2.5 + Math.sin(time * 6) * .22); fx = .2; }
      if (p.cheer > 0) { rz = q.s * 2.7; rx = 0; }
      q.a.rotation.x = damp(q.a.rotation.x, rx, 18, dt); q.a.rotation.z = damp(q.a.rotation.z, rz, 14, dt); q.f.rotation.x = damp(q.f.rotation.x, fx, 18, dt);
    });
    const wk = p.glide ? 1 : 0;
    o.wings.forEach(w => { const s = damp(w.scale.x, wk || .001, 14, dt); w.scale.set(s, 1, 1); w.visible = s > .05; });
    o.tail.forEach((g, i) => { g.rotation.x = damp(g.rotation.x, (run ? (i === 0 ? -.35 : -.02) : (i === 0 ? -.75 : (i < 4 ? -.36 : .4))) + Math.sin(time * (run ? 9 : 2.2) - i * .7) * .07, 8, dt); g.rotation.y = Math.sin(time * 3 - i * .6) * .05 + p.lean * .08; });
    o.scarf.forEach(q => { const w = Math.min(1, sp / 22); q.g.rotation.x = (q.i === 0 ? (1 - w) * 1.25 : 0) + Math.sin(time * 14 - q.i * 1.1 + q.s) * .17 * w; q.g.rotation.y = q.s * .1 + Math.sin(time * 10 - q.i + q.s) * .1 * w; });
    o.glowM.opacity = damp(o.glowM.opacity, p.boost ? .34 : 0, 8, dt);
    o.glow.visible = o.glowM.opacity > .01; o.glow.scale.setScalar(1 + Math.sin(time * 40) * .05);
    o.root.visible = p.mode !== 'talk' && !(p.stun > 0 && Math.floor(time * 14) % 2); blob.visible = p.mode !== 'talk';
    blob.position.set(p.x, .035, -p.d); blob.scale.setScalar(Math.max(.35, 1 - p.y * .1));
  }

  /* ---------- 대화 상대 ---------- */
  function makeNpc() {
    const L = c => bendable(new T.MeshStandardMaterial({ color: c, roughness: .8 }));
    const m = { skin: L('#f3c9a5'), hair: L('#2a1f1c'), top: L('#2f5d8a'), low: L('#39404f'), shoe: L('#f2f2f2'), shirt: L('#ffffff') };
    const g = new T.Group();
    const add = (geo, mat, p, s, r, par) => { const o = new T.Mesh(geo, mat); o.position.set(...p); if (s) o.scale.set(...s); if (r) o.rotation.set(...r); o.castShadow = true; (par || g).add(o); return o; };
    const cap = (r, l) => new T.CapsuleGeometry(r, l, 6, 14);
    [-1, 1].forEach(s => { add(cap(.13, .62), m.low, [s * .15, .52, 0]); add(ball, m.shoe, [s * .15, .09, .07], [.13, .09, .22]); });
    add(cap(.3, .5), m.top, [0, 1.28, 0], [1, 1, .74]);
    add(box, m.shirt, [0, 1.42, .2], [.17, .3, .06]);
    const arms = [-1, 1].map(s => { const a = new T.Group(); a.position.set(s * .34, 1.6, 0); g.add(a); add(cap(.09, .5), m.top, [0, -.3, 0], 0, 0, a); add(ball, m.skin, [0, -.66, 0], [.1, .11, .1], 0, a); return { a, s }; });
    const head = new T.Group(); head.position.y = 2.05; g.add(head);
    add(cyl(.1, .1, 10), m.skin, [0, -.28, 0], [1, .2, 1], 0, head);
    add(ball, m.skin, [0, .08, 0], [.36, .38, .35], 0, head);
    [-1, 1].forEach(s => add(ball, m.skin, [s * .355, .05, 0], [.06, .09, .06], 0, head));
    add(new T.SphereGeometry(1, 24, 16, 0, 6.3, 0, 1.62), m.hair, [0, .13, -.05], [.405, .39, .385], [-.52, 0, 0], head);
    const styles = [new T.Group(), new T.Group(), new T.Group()]; styles.forEach(s => head.add(s));
    add(ball, m.hair, [.1, .46, .12], [.22, .09, .16], [0, 0, -.2], styles[0]);
    add(cap(.3, .35), m.hair, [0, -.08, -.17], [1.12, 1, .6], 0, styles[1]); add(ball, m.hair, [0, .43, .15], [.27, .09, .12], 0, styles[1]);
    add(ball, m.hair, [0, .3, -.42], [.17, .17, .17], 0, styles[2]); add(cap(.1, .3), m.hair, [0, .02, -.48], 0, [.2, 0, 0], styles[2]);
    const fc = document.createElement('canvas'); fc.width = fc.height = 256;
    const ft = new T.CanvasTexture(fc); ft.colorSpace = T.SRGBColorSpace;
    const fg = new T.SphereGeometry(1, 20, 16, Math.PI / 2 - .95, 1.9, Math.PI / 2 - .85, 1.7);
    const face = new T.Mesh(fg, bendable(new T.MeshBasicMaterial({ map: ft, transparent: true, depthWrite: false })));
    face.scale.set(.367, .387, .357); face.position.y = .08; head.add(face);
    g.scale.setScalar(1.08); g.visible = false; scene.add(g);
    npc = { g, m, arms, head, styles, fc, ft, expr: '보통', d: 0, x: 1.7, pop: 0 };
  }
  function drawFace(e) {
    const c = npc.fc.getContext('2d'); c.clearRect(0, 0, 256, 256);
    c.lineCap = 'round'; c.lineJoin = 'round'; c.strokeStyle = '#2a1a16'; c.fillStyle = '#2a1a16';
    const eye = (x, ry) => { c.beginPath(); c.ellipse(x, 118, 13, ry, 0, 0, 7); c.fill(); c.fillStyle = '#fff'; c.beginPath(); c.arc(x + 4, 111, 4.5, 0, 7); c.fill(); c.fillStyle = '#2a1a16'; };
    const line = (w, ...p) => { c.lineWidth = w; c.beginPath(); c.moveTo(p[0], p[1]); c.quadraticCurveTo(p[2], p[3], p[4], p[5]); c.stroke(); };
    const L = 80, R = 176;
    const blush = a => { c.fillStyle = `rgba(235,90,90,${a})`; [58, 198].forEach(x => { c.beginPath(); c.ellipse(x, 152, 21, 13, 0, 0, 7); c.fill(); }); c.fillStyle = '#2a1a16'; };
    const brow = (inY, outY) => { line(8, L - 22, outY, L, (inY + outY) / 2 - 5, L + 22, inY); line(8, R + 22, outY, R, (inY + outY) / 2 - 5, R - 22, inY); };
    if (e === '기쁨') { blush(.3); line(8, L - 17, 122, L, 100, L + 17, 122); line(8, R - 17, 122, R, 100, R + 17, 122); brow(84, 86); c.fillStyle = '#8c2f2f'; c.beginPath(); c.moveTo(96, 166); c.quadraticCurveTo(128, 214, 160, 166); c.closePath(); c.fill(); }
    else if (e === '슬픔') { eye(L, 13); eye(R, 13); brow(78, 96); line(8, 104, 192, 128, 166, 152, 192); c.fillStyle = '#62b6ff'; c.beginPath(); c.ellipse(190, 150, 8, 14, 0, 0, 7); c.fill(); }
    else if (e === '화남') { eye(L, 14); eye(R, 14); brow(98, 76); line(9, 102, 188, 128, 168, 154, 188); }
    else if (e === '놀람') { eye(L, 21); eye(R, 21); brow(72, 74); c.fillStyle = '#8c2f2f'; c.beginPath(); c.ellipse(128, 184, 15, 21, 0, 0, 7); c.fill(); }
    else if (e === '걱정') { eye(L, 15); eye(R, 15); brow(78, 92); line(8, 100, 184, 114, 172, 128, 182); line(8, 128, 182, 142, 192, 156, 180); }
    else if (e === '쑥스러움') { blush(.6); eye(L, 12); eye(R, 12); brow(82, 88); line(8, 108, 178, 130, 192, 150, 174); }
    else { eye(L, 17); eye(R, 17); brow(86, 88); line(8, 106, 178, 128, 190, 150, 178); }
    npc.ft.needsUpdate = true; npc.expr = e;
  }
  const LOOKS = [
    { hair: 0, hc: '#2a1f1c', top: '#2f5d8a', skin: '#f3c9a5' }, { hair: 1, hc: '#3b2418', top: '#8a3f5d', skin: '#f7d3b5' }, { hair: 2, hc: '#1d1a22', top: '#3d7a5c', skin: '#e8b88f' },
    { hair: 0, hc: '#4a2e1b', top: '#a0662b', skin: '#eec09a' }, { hair: 1, hc: '#1f1a18', top: '#5a4b93', skin: '#f3c9a5' }];
  S.showNpc = function (d, name, expr, adult) {
    let k = 0; for (const ch of name) k += ch.charCodeAt(0);
    const l = LOOKS[k % LOOKS.length];
    npc.m.hair.color.set(l.hc); npc.m.top.color.set(adult ? '#6b5b4b' : l.top); npc.m.skin.color.set(l.skin); npc.m.low.color.set(adult ? '#2d2a2e' : '#39404f');
    npc.styles.forEach((s, i) => s.visible = i === l.hair);
    npc.g.scale.setScalar(adult ? 1.22 : 1.08);
    npc.d = d; npc.leaving = false; npc.g.visible = true; drawFace(expr);
  };
  S.npcFace = function (e) { drawFace(e); npc.pop = 1; };
  S.hideNpc = () => { npc.g.visible = false; };
  S.npcWave = () => { npc.leaving = true; };
  function animateNpc(dt, p) {
    if (!npc.g.visible) return;
    npc.pop = Math.max(0, npc.pop - dt * 1.6);
    const e = npc.expr, happy = e === '기쁨';
    npc.g.position.set(npc.x, Math.sin(Math.max(0, npc.pop) * Math.PI) * (happy ? .45 : e === '놀람' ? .3 : 0), -npc.d);
    npc.g.rotation.y = damp(npc.g.rotation.y, p.mode === 'talk' ? Math.atan2(camera.position.x - npc.x, camera.position.z + npc.d) : 0, 6, dt);
    npc.head.rotation.x = damp(npc.head.rotation.x, e === '슬픔' ? .3 : e === '쑥스러움' ? .16 : 0, 6, dt);
    npc.head.rotation.z = Math.sin(time * 1.5) * .03 + (e === '걱정' ? .1 : 0);
    npc.arms.forEach((q, i) => {
      let rz = q.s * (.1 + Math.sin(time * 1.8) * .02), rx = 0;
      if (npc.leaving && i) rz = 2.6 + Math.sin(time * 9) * .25;
      else if (e === '화남') { rx = -.35; rz = q.s * .5; } else if (happy) { rx = -.8; rz = q.s * .15; }
      else if (e === '쑥스러움' && i) rz = 2.75; else if (e === '놀람') { rx = -1.3; rz = -q.s * .1; }
      q.a.rotation.z = damp(q.a.rotation.z, rz, 9, dt); q.a.rotation.x = damp(q.a.rotation.x, rx, 9, dt);
    });
    if (npc.d < p.d - 14) npc.g.visible = false;
  }

  /* ---------- 길 위의 물건 ---------- */
  const DEF = {}, pool = {};
  function makeItems() {
    const std = bendable(new T.MeshStandardMaterial({ vertexColors: true, roughness: .55 }));
    const lit = bendable(new T.MeshStandardMaterial({ vertexColors: true, roughness: .4, emissive: '#ffffff', emissiveIntensity: .12 }));
    const stripes = []; for (let i = 0; i < 6; i++) stripes.push(part(box, i % 2 ? '#ffffff' : '#e5372c', [-1.05 + i * .42, .78, 0], [.42, .34, .13]));
    DEF.hurdle = [merge([part(box, '#39424e', [-1.2, .45, 0], [.12, .95, .12]), part(box, '#39424e', [1.2, .45, 0], [.12, .95, .12]), part(box, '#39424e', [-1.2, .04, 0], [.2, .08, .8]), part(box, '#39424e', [1.2, .04, 0], [.2, .08, .8])].concat(stripes)), std];
    DEF.block = [merge([part(box, '#a8743f', [0, .85, 0], [2.3, 1.7, 1.7]), part(box, '#6d4522', [0, .09, 0], [2.42, .18, 1.82]), part(box, '#6d4522', [0, 1.63, 0], [2.42, .18, 1.82]), part(box, '#6d4522', [-1.13, .85, 0], [.18, 1.7, 1.84]), part(box, '#6d4522', [1.13, .85, 0], [.18, 1.7, 1.84]), part(box, '#ffd23f', [0, .85, .87], [1.2, .7, .04]), part(box, '#e5372c', [0, .85, .9], [.7, .16, .04], [0, 0, .78]), part(box, '#e5372c', [0, .85, .9], [.7, .16, .04], [0, 0, -.78]), part(box, '#a8743f', [.2, 2.2, .1], [1.3, 1, 1.2], [0, .3, 0])]), std];
    DEF.spring = [merge([part(cyl(1.15, 1.3, 20), '#2c3e63', [0, .12, 0], [1, .24, 1]), part(cyl(1, 1, 20), '#ff5c33', [0, .3, 0], [1, .16, 1]), part(cyl(.6, .6, 20), '#ffe066', [0, .4, 0], [1, .05, 1])]), lit];
    const ch = []; [0, 1, 2].forEach(i => [-1, 1].forEach(s => ch.push(part(box, '#4dffe1', [s * .5, .07, 1.2 - i * 1.2], [1.3, .05, .3], [0, s * .6, 0]))));
    DEF.boost = [merge([part(box, '#173a5c', [0, .03, 0], [2.8, .06, 4.4])].concat(ch)), bendable(new T.MeshStandardMaterial({ vertexColors: true, emissive: '#1fae9c', emissiveIntensity: .35, roughness: .4 }))];
    Object.keys(DEF).forEach(k => pool[k] = []);
    ringMesh = new T.InstancedMesh(new T.TorusGeometry(.56, .13, 8, 6), bendable(new T.MeshStandardMaterial({ color: '#ffc928', emissive: '#d98200', emissiveIntensity: .55, metalness: .35, roughness: .25 })), 160);
    ringMesh.frustumCulled = false; ringMesh.castShadow = true; ringMesh.count = 0; scene.add(ringMesh);
  }
  S.spawn = function (type, x, d) {
    const m = pool[type].pop() || new T.Mesh(DEF[type][0], DEF[type][1]);
    m.castShadow = type !== 'boost'; m.receiveShadow = true; m.frustumCulled = false; m.position.set(x, 0, -d); m.rotation.set(0, 0, 0); m.scale.setScalar(1); scene.add(m); return m;
  };
  S.free = function (type, m) { scene.remove(m); pool[type].push(m); };
  const M4 = new T.Matrix4(), Q = new T.Quaternion(), E = new T.Euler(), V = new T.Vector3(), SC = new T.Vector3();
  S.drawRings = function (list, dist) {
    let n = 0;
    for (const r of list) { if (n >= 160) break; if (r.d - dist > 210) continue; E.set(0, time * 3.2 + r.d * .12, 0); Q.setFromEuler(E); V.set(r.x, r.y, -r.d); SC.setScalar(1); M4.compose(V, Q, SC); ringMesh.setMatrixAt(n++, M4); }
    ringMesh.count = n; ringMesh.instanceMatrix.needsUpdate = true;
  };

  /* ---------- 답이 적힌 문 ---------- */
  function wrapText(c, text, w) {
    const out = []; let line = '';
    text.split(' ').forEach(word => {
      let t = line ? line + ' ' + word : word;
      if (c.measureText(t).width <= w) { line = t; return; }
      if (line) out.push(line);
      line = '';
      for (const chr of word) { if (c.measureText(line + chr).width > w) { out.push(line); line = ''; } line += chr; }
    });
    if (line) out.push(line);
    return out;
  }
  const gates = [];
  function makeGates() {
    for (let i = 0; i < 3; i++) {
      const g = new T.Group(), col = LANE_COLORS[i];
      const frameM = bendable(new T.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: .55, roughness: .3 }));
      [-1, 1].forEach(s => { const p = new T.Mesh(new T.CylinderGeometry(.13, .16, 3.9, 10), frameM); p.position.set(s * 1.58, 1.95, 0); p.castShadow = true; g.add(p); });
      const top = new T.Mesh(new T.TorusGeometry(1.58, .13, 8, 24, Math.PI), frameM); top.position.y = 3.9; top.scale.y = 1.05; top.castShadow = true; g.add(top);
      const veil = new T.Mesh(new T.PlaneGeometry(3.05, 3), bendable(new T.MeshBasicMaterial({ color: col, transparent: true, opacity: .22, side: T.DoubleSide, depthWrite: false }))); veil.position.y = 1.5; g.add(veil);
      const cv = document.createElement('canvas'); cv.width = 512; cv.height = 300;
      const tex = new T.CanvasTexture(cv); tex.colorSpace = T.SRGBColorSpace; tex.anisotropy = 4;
      const sign = new T.Mesh(new T.PlaneGeometry(3.25, 1.9), bendable(new T.MeshBasicMaterial({ map: tex, fog: false, toneMapped: false }))); sign.position.set(0, 4, .3); g.add(sign);
      g.position.x = (i - 1) * LANE; g.visible = false; scene.add(g);
      g.traverse(o => o.frustumCulled = false);
      gates.push({ g, cv, tex, frameM, veil, col });
    }
  }
  /* list: 길마다 {text, off} */
  S.setGates = function (list) {
    list.forEach((it, i) => {
      const q = gates[i], c = q.cv.getContext('2d'), col = it.off ? '#7c8592' : q.col;
      c.fillStyle = col; c.fillRect(0, 0, 512, 300); c.fillStyle = it.off ? '#d5d9de' : '#fffdf7'; c.fillRect(14, 14, 484, 272);
      c.fillStyle = col; c.beginPath(); c.arc(54, 54, 34, 0, 7); c.fill(); c.fillStyle = '#fff'; c.font = '900 44px "Malgun Gothic",sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(String(i + 1), 54, 56);
      c.fillStyle = it.off ? '#7c8592' : '#14213d';
      const text = it.off ? '닫힌 문' : it.text;
      let size = 88, L; do { size -= 4; c.font = `800 ${size}px "Malgun Gothic",sans-serif`; L = wrapText(c, text, 440); } while (size > 32 && (L.length * size * 1.18 > 216 || L.length > 3));
      L.forEach((t, k) => c.fillText(t, 262, 168 + (k - (L.length - 1) / 2) * size * 1.18));
      q.tex.needsUpdate = true; q.frameM.color.set(col); q.frameM.emissive.set(col); q.veil.material.color.set(col); q.veil.material.opacity = it.off ? .6 : .22; q.g.visible = true;
    });
  };
  S.moveGates = d => gates.forEach(q => q.g.position.z = -d);
  S.hideGates = () => gates.forEach(q => q.g.visible = false);

  /* ---------- 반짝이와 속도선 ---------- */
  const DN = 260;
  function makeFx() {
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(new Float32Array(DN * 3).fill(-999), 3)); g.setAttribute('color', new T.BufferAttribute(new Float32Array(DN * 3), 3));
    const tex = canvasTex(32, 32, c => { const r = c.createRadialGradient(16, 16, 0, 16, 16, 16); r.addColorStop(0, '#fff'); r.addColorStop(.5, 'rgba(255,255,255,.8)'); r.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = r; c.fillRect(0, 0, 32, 32); });
    dust = new T.Points(g, bendable(new T.PointsMaterial({ size: .32, map: tex, vertexColors: true, transparent: true, depthWrite: false, toneMapped: false }))); dust.frustumCulled = false; scene.add(dust);
    for (let i = 0; i < DN; i++) dustData.push({ life: 0, v: new T.Vector3() });
    lines = new T.InstancedMesh(new T.BoxGeometry(.025, .025, 5), new T.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0, blending: T.AdditiveBlending, depthWrite: false, fog: false }), 46);
    lines.frustumCulled = false; lines.data = [];
    for (let i = 0; i < 46; i++) { const a = rnd(0, Math.PI), r = rnd(5, 12); lines.data.push({ x: Math.cos(a) * r, y: .5 + Math.sin(a) * r * .8, z: rnd(-70, 5) }); }
    scene.add(lines);
  }
  let dustAt = 0;
  S.burst = function (x, y, d, n, colors, power) {
    const P = dust.geometry.attributes.position, C = dust.geometry.attributes.color, c = new T.Color();
    for (let i = 0; i < n; i++) {
      const k = dustAt = (dustAt + 1) % DN, q = dustData[k]; q.life = rnd(.5, 1.1); q.v.set(rnd(-1, 1), rnd(.1, 1.4), rnd(-1.4, .4)).multiplyScalar(power || 6);
      P.setXYZ(k, x + rnd(-.3, .3), y + rnd(-.3, .3), -d + rnd(-.3, .3)); c.set(colors[i % colors.length]); C.setXYZ(k, c.r, c.g, c.b);
    }
    C.needsUpdate = true;
  };
  function animateFx(dt, p) {
    const P = dust.geometry.attributes.position;
    for (let i = 0; i < DN; i++) { const q = dustData[i]; if (q.life <= 0) continue; q.life -= dt; q.v.y -= 13 * dt; P.setXYZ(i, P.getX(i) + q.v.x * dt, P.getY(i) + q.v.y * dt, P.getZ(i) + (q.v.z - p.speed * .55) * dt); if (q.life <= 0) P.setY(i, -999); }
    P.needsUpdate = true;
    const want = S.calm ? 0 : Math.max(0, Math.min(.5, (p.speed - 26) / 40)); lines.material.opacity = damp(lines.material.opacity, want, 5, dt); lines.visible = lines.material.opacity > .01;
    if (lines.visible) { lines.data.forEach((q, i) => { q.z += p.speed * 1.5 * dt; if (q.z > 8) q.z -= 78; M4.makeTranslation(q.x + p.x * .5, q.y, -p.d + q.z); lines.setMatrixAt(i, M4); }); lines.instanceMatrix.needsUpdate = true; }
  }

  /* ---------- 준비와 매 화면 갱신 ---------- */
  S.init = function (canvas) {
    renderer = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    renderer.toneMapping = T.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
    renderer.shadowMap.enabled = true; renderer.shadowMap.type = T.PCFSoftShadowMap;
    scene = new T.Scene(); scene.fog = new T.Fog('#fff', 60, 290);
    camera = new T.PerspectiveCamera(62, 1, .1, 900);
    hemi = new T.HemisphereLight(); scene.add(hemi);
    sun = new T.DirectionalLight(); sun.castShadow = true; scene.add(sun, sun.target);
    Object.assign(sun.shadow.camera, { left: -26, right: 26, top: 42, bottom: -22, near: 1, far: 120 }); sun.shadow.bias = -.0006; sun.shadow.normalBias = .03;
    propMat = bendable(new T.MeshLambertMaterial({ vertexColors: true }));
    const lit = []; for (let y = 0; y < 12; y++) for (let x = 0; x < 8; x++) lit.push(Math.random() < .42 ? ['#ffe3a1', '#fff3cf', '#bfe3ff'][Math.random() * 3 | 0] : null);
    const win = (base, dark) => canvasTex(128, 192, c => { c.fillStyle = base; c.fillRect(0, 0, 128, 192); lit.forEach((v, i) => { c.fillStyle = v || dark; c.fillRect((i % 8) * 16 + 4, (i / 8 | 0) * 16 + 4, 8, 9); }); }, [1, 1]);
    cityMat = bendable(new T.MeshLambertMaterial({ map: win('#85858f', '#40434f'), emissiveMap: win('#000', '#000'), emissive: '#ffffff', emissiveIntensity: .95 }));
    makeSky(); makeMountains(); makeGround(); makePlayer(); makeNpc(); makeItems(); makeGates(); makeFx();
    S.setTheme(0, 0); S.setQuality('mid'); S.resize(); addEventListener('resize', S.resize);
  };
  S.resize = function () {
    const w = innerWidth, h = innerHeight; if (!w || !h) return;
    renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix();
  };
  S.setQuality = function (q) {
    quality = q; const dpr = window.devicePixelRatio || 1;
    renderer.setPixelRatio(q === 'low' ? Math.min(dpr, .75) : q === 'mid' ? Math.min(dpr, 1.1) : Math.min(dpr, 1.75));
    sun.castShadow = q !== 'low';
    const sz = q === 'high' ? 2048 : 1024; if (sun.shadow.mapSize.x !== sz) { sun.shadow.mapSize.set(sz, sz); if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; } }
    propFrac = q === 'low' ? .45 : q === 'mid' ? .75 : 1;
    scene.fog.far = q === 'low' ? 200 : 290; scene.fog.near = q === 'low' ? 40 : 60;
    applyFrac(); S.resize();
  };
  S.getQuality = () => quality;
  function applyFrac() { props.forEach(o => { o.mesh.count = o.gap ? o.n : Math.ceil(o.n * propFrac); o.dirty = true; }); }

  S.setTheme = function (i, dist) {
    theme = THEMES[i];
    props.forEach(o => { scene.remove(o.mesh); o.mesh.dispose(); o.geo.dispose(); }); props = [];
    theme.props();
    props.forEach(o => { for (let k = 0; k < o.n; k++) o.d[k] += dist; });
    applyFrac();
    const u = sky.material.uniforms; u.top.value.set(theme.top); u.hor.value.set(theme.horizon); u.bot.value.set(theme.bottom); u.disc.value.set(theme.disc); u.dir.value.set(...theme.discDir); u.stars.value = theme.stars; u.clouds.value = theme.clouds;
    scene.fog.color.set(theme.horizon);
    mountains.forEach((m, k) => m.material.color.set(theme.mount[k]));
    grounds.forEach(g => { g.material.color.set(theme.ground); g.position.y = theme.groundY; g.material.roughness = theme.water ? .22 : 1; g.material.metalness = theme.water ? .25 : 0; });
    road.material.color.set(theme.road);
    sun.color.set(theme.light); sun.intensity = theme.lightI; hemi.color.set(theme.hemiSky); hemi.groundColor.set(theme.hemiGround); hemi.intensity = theme.hemiI;
  };

  const camP = new T.Vector3(0, 5, 10), camL = new T.Vector3(), wantP = new T.Vector3(), wantL = new T.Vector3();
  let snap = true, shake = 0;
  S.shake = v => { if (!S.calm) shake = v; };
  /* p: {d,x,y,speed,grounded,boost,glide,lean,stun,cheer,faceCam,mode} */
  S.update = function (dt, p) {
    time += dt;
    bendTimer -= dt;
    if (bendTimer < 0) { bendTimer = rnd(5, 9); const calm = p.mode === 'run' && !S.calm ? 1 : .25; bendTo.set(rnd(.0005, .0017) * (Math.random() < .5 ? -1 : 1) * calm, rnd(-.0015, .0002) * (calm === 1 ? 1 : .5)); }
    if (p.mode !== 'run') bendTo.set(0, -.0002);
    bend.value.x = damp(bend.value.x, bendTo.x, .9, dt); bend.value.y = damp(bend.value.y, bendTo.y, .9, dt);
    heading += bend.value.x * p.speed * dt * 1.6;

    animatePlayer(dt, p); animateNpc(dt, p); animateFx(dt, p);

    props.forEach(o => {
      let ch = o.dirty; const back = p.d - 26;
      for (let i = 0; i < o.mesh.count; i++) {
        if (o.d[i] < back) { while (o.d[i] < back) o.d[i] += o.span; roll(o, i); ch = true; }
      }
      if (!ch) return; o.dirty = false;
      for (let i = 0; i < o.mesh.count; i++) { E.set(0, o.r[i], 0); Q.setFromEuler(E); V.set(o.x[i], o.y || 0, -o.d[i]); SC.set(o.s[i], o.sy[i], o.s[i]); M4.compose(V, Q, SC); o.mesh.setMatrixAt(i, M4); }
      o.mesh.instanceMatrix.needsUpdate = true;
    });
    const tile = Math.floor(p.d / 10) * 10; road.position.z = -tile - 140; grounds.forEach(g => g.position.z = -tile - 140);
    if (theme.water) grounds.forEach(g => { g.material.map.offset.x = Math.sin(time * .2) * .05; });

    const talk = p.mode === 'talk', menu = p.mode === 'menu', portrait = camera.aspect < .8;
    let fov = portrait ? 76 : 62, k = 7;
    if (menu) { const mx = portrait ? 0 : -Math.max(1.5, 3.3 - camera.aspect); wantP.set(mx, 1.9, -p.d + (portrait ? 6.6 : 4.6)); wantL.set(portrait ? 0 : mx - .25, portrait ? .4 : 1.45, -p.d - 1); k = 3; }
    else if (talk) { const tp = camera.aspect < 1; wantP.set(p.x + (tp ? 1.2 : .9), 2.25, -p.d + (tp ? .6 : .9)); wantL.set(p.x + (tp ? 1.7 : .05), tp ? 1.35 : 1.72, -p.d - 3.3); k = 3.6; fov = tp ? 55 : 45; }
    else {
      wantP.set(p.x * .62, 4.1 + p.y * .45, -p.d + 8.2); wantL.set(p.x * .72, 2.0 + p.y * .5, -p.d - 11);
      if (p.mode === 'ask') wantL.y = 4.2;
      if (!S.calm) fov += Math.max(0, Math.min(18, (p.speed - 24) * .55));
    }
    if (snap) { camP.copy(wantP); camL.copy(wantL); snap = false; }
    camP.x = damp(camP.x, wantP.x, k, dt); camP.y = damp(camP.y, wantP.y, k, dt); camL.x = damp(camL.x, wantL.x, k, dt); camL.y = damp(camL.y, wantL.y, k, dt);
    /* 앞뒤 거리는 주인공 기준으로만 부드럽게 */
    S._cz = damp(S._cz === undefined ? wantP.z + p.d : S._cz, wantP.z + p.d, k, dt); S._lz = damp(S._lz === undefined ? wantL.z + p.d : S._lz, wantL.z + p.d, k, dt);
    camP.z = S._cz - p.d; camL.z = S._lz - p.d;
    camera.position.copy(camP);
    if (shake > 0) { shake = Math.max(0, shake - dt * 1.6); camera.position.x += Math.sin(time * 71) * shake * .3; camera.position.y += Math.sin(time * 93) * shake * .25; }
    camera.lookAt(camL);
    if (!S.calm) camera.rotateZ(-bend.value.x * 38 * Math.min(1, p.speed / 25));
    camera.fov = damp(camera.fov, fov, 4, dt); camera.updateProjectionMatrix();

    sky.position.copy(camera.position); sky.rotation.y = heading * .3; sky.material.uniforms.t.value = time;
    mountains.forEach((m, i) => { m.position.set(camera.position.x, 0, camera.position.z); m.rotation.y = heading * (.4 + i * .2); });
    const L = theme.lightDir; sun.target.position.set(p.x * .3, 0, -p.d - 8); sun.position.set(p.x * .3 + L[0] * 50, L[1] * 50, -p.d - 8 + L[2] * 50);
    renderer.render(scene, camera);
  };
  S.info = () => renderer.info.render;
})();
