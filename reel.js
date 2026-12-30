/* The moving posters: one card for each title, drawn with WebGL 2 and no library.
   A scene is a formula: card + time → where that card is. Changing scene flies every card from wherever it is to its new place. */
(() => {
  const D = 3.4, CW = 154, CH = 231, COLS = 13, ROWS = 8, SIDE = 2048, BIGW = 500, BIGH = 750;
  const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), ease = k => k < .5 ? 4 * k * k * k : 1 - (-2 * k + 2) ** 3 / 2;
  const rnd = i => { const x = Math.sin(i * 127.1 + 11.7) * 43758.5453; return x - Math.floor(x); };
  const qmul = (a, b) => [a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0], a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]];
  const qx = a => [Math.sin(a / 2), 0, 0, Math.cos(a / 2)], qy = a => [0, Math.sin(a / 2), 0, Math.cos(a / 2)], qz = a => [0, 0, Math.sin(a / 2), Math.cos(a / 2)];
  const turn = (q, v) => { const [x, y, z, w] = q, a = 2 * (y * v[2] - z * v[1]), b = 2 * (z * v[0] - x * v[2]), c = 2 * (x * v[1] - y * v[0]); return [v[0] + w * a + y * c - z * b, v[1] + w * b + z * a - x * c, v[2] + w * c + x * b - y * a]; };
  const FLAT = [0, 0, 0, 1];

  const VERT = `#version 300 es
  layout(location=0) in vec2 corner; layout(location=1) in vec4 place; layout(location=2) in vec4 q; layout(location=3) in vec4 look; layout(location=4) in vec4 cell;
  uniform vec4 view; uniform float far; out vec2 uv; out vec3 n; out vec4 lk; flat out vec4 cl; out float depth;
  vec3 rot(vec3 v){ return v + 2.0*cross(q.xyz, cross(q.xyz, v) + q.w*v); }
  void main(){ float grow = look.w; vec3 p = rot(vec3(corner*vec2(.6667,1.)*(1.+grow), 0.)*place.w) + place.xyz; float w = ${D.toFixed(2)} - p.z;
    gl_Position = vec4(p.x*${D.toFixed(2)}*view.x + view.z*w, p.y*${D.toFixed(2)}*view.y + view.w*w, w*(far+.05)/(far-.05) - 2.*far*.05/(far-.05), w);
    uv = corner*(1.+grow)+.5; n = rot(vec3(0,0,1)); lk = look; cl = cell; depth = w; }`;
  const FRAG = `#version 300 es
  precision highp float; precision highp sampler2DArray; in vec2 uv; in vec3 n; in vec4 lk; flat in vec4 cl; in float depth; uniform sampler2DArray small, big; uniform float glow; out vec4 col;
  float box(vec2 p, vec2 b, float r){ vec2 d = abs(p)-b+r; return length(max(d,0.))+min(max(d.x,d.y),0.)-r; }
  void main(){ vec2 p = (uv-.5)*vec2(2.,3.); float d = box(p, vec2(1.,1.5), .1);
    if(glow>.5){ if(lk.y<.01) discard; float g = exp(-max(d,0.)*5.5)*lk.y*.5*step(0.,d); col = vec4(vec3(.89,.7,.36)*g*lk.x, .89*g*lk.x); return; }
    float aa = fwidth(d); float a = 1.-smoothstep(-aa,aa,d); if(a<.02) discard;
    vec3 c = vec3(.035,.15,.085) + .03*(1.-uv.y); vec2 t = vec2(uv.x, 1.-uv.y);
    if(!gl_FrontFacing) t.x = 1.-t.x;
    { vec2 dx = dFdx(t), dy = dFdy(t); vec2 k = vec2(${CW}.,${CH}.)/${SIDE}.;
      vec3 s = textureGrad(small, vec3(cl.xy+clamp(t,.012,.988)*k, cl.z), dx*k, dy*k).rgb; c = mix(c, s, clamp(lk.z,0.,1.));
      if(cl.w>=0.) c = mix(c, textureGrad(big, vec3(t, cl.w), dx, dy).rgb, clamp(lk.z-1.,0.,1.)); }
    vec3 nn = gl_FrontFacing ? n : -n; float l = .62 + .38*clamp(dot(nn, normalize(vec3(-.25,.35,1.))),0.,1.); c *= l;
    c = mix(c, vec3(.89,.74,.45), smoothstep(-.055-aa,-.055+aa,d)*lk.y);
    c = mix(c*lk.x, vec3(.012,.067,.039), clamp((depth-${(D + .4).toFixed(2)})*.16,0.,.86)); col = vec4(c, a); }`;

  function make(canvas, titles, { bigIds = [], star = 0, blur = {}, onlabel, still = false }) {
    const gl = canvas.getContext('webgl2', { antialias: true, alpha: true, premultipliedAlpha: true }); if (!gl) return null;
    const sh = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(s)); return s; };
    const prog = gl.createProgram(); gl.attachShader(prog, sh(gl.VERTEX_SHADER, VERT)); gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FRAG)); gl.linkProgram(prog); gl.useProgram(prog);
    const U = k => gl.getUniformLocation(prog, k), uView = U('view'), uFar = U('far'), uGlow = U('glow'); gl.uniform1i(U('small'), 0); gl.uniform1i(U('big'), 1); gl.uniform1f(uFar, 40);

    /* the cards: one for each title, and extra copies of the most rewatched one */
    const most = star, extra = Math.max(0, titles[most].w - 1), N = titles.length + extra, of = i => i < titles.length ? i : most;
    const bigOf = new Map(bigIds.map((id, k) => [titles.findIndex(x => x.id === id), k]));
    const data = new Float32Array(N * 16), from = new Float32Array(N * 10), now = new Float32Array(N * 10), shown = new Float32Array(N);
    for (let i = 0; i < N; i++) { const j = of(i), c = j % (COLS * ROWS); data.set([c % COLS * (CW + 2) / SIDE, Math.floor(c / COLS) * (CH + 2) / SIDE, Math.floor(j / (COLS * ROWS)), bigOf.has(j) ? bigOf.get(j) : -1], i * 16 + 12); }
    const quad = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, quad); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-.5, -.5, .5, -.5, -.5, .5, .5, .5]), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    const buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.bufferData(gl.ARRAY_BUFFER, data.byteLength, gl.DYNAMIC_DRAW);
    for (let a = 0; a < 4; a++) { gl.enableVertexAttribArray(a + 1); gl.vertexAttribPointer(a + 1, 4, gl.FLOAT, false, 64, a * 16); gl.vertexAttribDivisor(a + 1, 1); }

    /* pictures: TMDB's own, loaded as you visit and never saved */
    const layers = Math.ceil(titles.length / (COLS * ROWS)), aniso = gl.getExtension('EXT_texture_filter_anisotropic');
    const array = (unit, w, h, n, levels) => { const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D_ARRAY, t); gl.texStorage3D(gl.TEXTURE_2D_ARRAY, levels, gl.RGBA8, w, h, n); gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); if (aniso) gl.texParameterf(gl.TEXTURE_2D_ARRAY, aniso.TEXTURE_MAX_ANISOTROPY_EXT, 4); return t; };
    array(0, SIDE, SIDE, layers, 4); array(1, BIGW, BIGH, Math.max(1, bigIds.length), 6);
    const ready = new Float32Array(titles.length); let dirty = 0, sinceMip = 0;
    /* first a tiny colour blur of each poster, all at once, so there is never an empty card */
    { const c = document.createElement('canvas'), tiny = document.createElement('canvas'), g = c.getContext('2d'), tg = tiny.getContext('2d'); c.width = c.height = SIDE; tiny.width = 4; tiny.height = 6; g.imageSmoothingQuality = 'high'; gl.activeTexture(gl.TEXTURE0);
      for (let l = 0; l < layers; l++) { g.fillStyle = '#09261a'; g.fillRect(0, 0, SIDE, SIDE); for (let k = 0; k < COLS * ROWS; k++) { const i = l * COLS * ROWS + k, code = titles[i] && blur[titles[i].p]; if (!code) continue; const raw = atob(code), im = tg.createImageData(4, 6); for (let q = 0; q < 24; q++) { for (let z = 0; z < 3; z++) im.data[q * 4 + z] = raw.charCodeAt(q * 3 + z); im.data[q * 4 + 3] = 255; } tg.putImageData(im, 0, 0);
          const x = k % COLS * (CW + 2), y = Math.floor(k / COLS) * (CH + 2); g.drawImage(tiny, .5, .5, 3, 5, x, y, CW, CH); ready[i] = 1; } gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, 0, l, SIDE, SIDE, 1, gl.RGBA, gl.UNSIGNED_BYTE, c); } gl.generateMipmap(gl.TEXTURE_2D_ARRAY); }
    /* then the real ones, the nearest first. If one size won't come, the next size up usually does */
    const picture = async (sizes, p, w, h) => { let bad; for (const [size, cache] of [[sizes[0], 'default'], [sizes[0], 'reload'], [sizes[1], 'default']]) try { const r = await fetch(`https://image.tmdb.org/t/p/${size}/${p}`, { cache }); if (!r.ok) throw Error(r.status); return await createImageBitmap(await r.blob(), { resizeWidth: w, resizeHeight: h, resizeQuality: 'high' }); } catch (e) { bad = e; } throw bad; };
    const SMALL = ['w92', 'w154'], SHARP = ['w154', 'w185'], phone = innerWidth < 700, level = new Uint8Array(titles.length), LARGE = innerWidth < 700 ? ['w342', 'w500'] : ['w500', 'w780'], far = i => { const u = (i + .5) / N; return -Math.sin(u * 5.2 * 6.283) * (.62 + u * 1.5); };
    const near = titles.map((x, i) => i).sort((p, q) => far(p) - far(q)), queue = near.map(i => [i, 0]).concat([...bigOf].map(([i]) => [i, 1]), phone ? [] : near.map(i => [i, 2])).filter(([i]) => i >= 0 && titles[i].p);
    let at = 0; const worker = async () => { while (at < queue.length) { const [i, kind] = queue[at++]; try {
      if (kind !== 1) { const im = await picture(kind ? SHARP : SMALL, titles[i].p, CW, CH); if (level[i] > kind) { im.close(); continue; } level[i] = kind; const c = i % (COLS * ROWS); gl.activeTexture(gl.TEXTURE0); gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, c % COLS * (CW + 2), Math.floor(c / COLS) * (CH + 2), Math.floor(i / (COLS * ROWS)), CW, CH, 1, gl.RGBA, gl.UNSIGNED_BYTE, im); im.close(); dirty |= 1; ready[i] = Math.max(ready[i], 1); }
      else { const im = await picture(LARGE, titles[i].p, BIGW, BIGH); gl.activeTexture(gl.TEXTURE1); gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, 0, bigOf.get(i), BIGW, BIGH, 1, gl.RGBA, gl.UNSIGNED_BYTE, im); im.close(); dirty |= 2; ready[i] = 2; }
    } catch { /* the blur stays */ } if (still) request(); } };

    /* ── the room ── */
    let W = 1, H = 1, rect = { x: 0, y: 0, w: 1, h: 1 }, a = 1, wide = true, vx = 1, vy = 1, cx = 0, cy = 0;
    const layouts = {}, by = f => titles.map((_, i) => i).sort((p, q) => f(titles[p]) - f(titles[q]) || p - q);
    function size() {
      const r = Math.min(devicePixelRatio || 1, 2); W = canvas.clientWidth; H = canvas.clientHeight; canvas.width = W * r; canvas.height = H * r; gl.viewport(0, 0, canvas.width, canvas.height); wide = W >= 900;
      for (const k in layouts) delete layouts[k]; frameIt();
    }
    let area = 'step';
    function frameIt() {
      const goal = area === 'hero' ? (wide ? { x: W * .3, y: 0, w: W * .7, h: H } : { x: 0, y: H * .36, w: W, h: H * .62 }) : wide ? { x: Math.max(W * .37, 470), y: 84, w: W - Math.max(W * .37, 470) - Math.max(24, W * .03), h: H - 130 } : { x: 14, y: 70, w: W - 28, h: H * .5 };
      rect = goal; a = rect.w / rect.h; vx = rect.h / W; vy = rect.h / H; 
    }
    /* columns of posters: finds the biggest card that lets the tallest column fit */
    function columns(key, value, bins, top = 1.78) {
      const id = key + a.toFixed(3); if (layouts[key]?.id === id) return layouts[key];
      const n = bins.length, cols = bins.map(() => []); by(x => x.s).forEach(i => { const b = value(titles[i]); if (b != null) cols[bins.indexOf(b)]?.push(i); });
      const bw = 2 * a / n, most = Math.max(...cols.map(c => c.length)); let best = [0, 1];
      for (let m = 1; m < 9; m++) { const w = Math.min(bw * .9 / m, top / Math.ceil(most / m) / 1.5), one = w; if (one > best[0]) best = [one, m]; }
      const [w, m] = best, h = w * 1.5, spot = new Map(); cols.forEach((c, b) => c.forEach((i, k) => spot.set(i, [-a + bw * (b + .5) + (k % m - (Math.min(m, c.length) - 1) / 2) * w, -.88 + h * (Math.floor(k / m) + .5), 0])));
      return layouts[key] = { id, spot, h: h * .93, x: b => -a + bw * (b + .5), topOf: b => -.88 + h * Math.ceil(cols[b].length / m), cols };
    }
    const range = (lo, hi, step) => Array.from({ length: Math.round((hi - lo) / step) + 1 }, (_, i) => lo + i * step);
    const SB = range(1, 9.5, .5), GB = range(-4.5, 2.5, .5), half = x => Math.min(9.5, Math.floor(x.s * 2) / 2);
    const tilt = (t, x = .05, y = -.2) => qmul(qx(x + Math.sin(t * .31) * .025), qy(y + Math.sin(t * .23) * .07));
    const set = (p, q = FLAT, s = .2, b = 1, g = 0) => ({ p, q, s, b, g });
    const inGroup = (G, o) => ({ ...o, p: turn(G, o.p), q: qmul(G, o.q) });
    const ids = list => list.map(id => titles.findIndex(x => x.id === id));
    /* everyone who isn't in the picture: a slow ring far behind */
    const away = (i, t, dim = .34) => { const u = rnd(i) * 6.283 + t * .035 * (rnd(i + 9) > .5 ? 1 : -1), r = 3 + rnd(i + 3) * 2.2; return set([Math.cos(u) * r * 1.25, Math.sin(u) * r * .72, -5 - rnd(i + 5) * 4], qmul(qy(Math.sin(u) * .5), qz((rnd(i + 7) - .5) * .6)), .62, dim); };

    let special = {};
    const SCENES = {
      reel(i, t) {      // a strip of film, wound round and coming towards you
        const u = (i + .5) / N, turns = 5.2, ang = u * turns * 6.283 + t * .075, r = .62 + u * 1.5, G = qmul(qx(.42), qz(-.2));
        return inGroup(G, set([Math.cos(ang) * r, .85 - u * 1.75 + Math.sin(t * .4 + ang) * .012, Math.sin(ang) * r], qy(Math.PI / 2 - ang), .245 + u * .06, 1.05));
      },
      scores(i, t) { const L = columns('scores', half, SB), j = of(i); return inGroup(tilt(t), i === j ? set(L.spot.get(j), FLAT, L.h, 1, titles[j].s >= 9 ? .8 : 0) : set([...L.spot.get(j).slice(0, 2), -.02], FLAT, L.h, 0)); },
      crowd(i, t) { const L = columns('crowd', x => x.g, GB), j = of(i), s = L.spot.get(j); if (!s) return away(i, t); return inGroup(tilt(t, .05, .16), i === j ? set(s, FLAT, L.h, titles[j].g < 0 ? .5 : 1, titles[j].g > 0 ? .55 : 0) : set([s[0], s[1], -.02], FLAT, L.h, 0)); },
      fights(i, t) {
        const more = special.more.indexOf(i), less = special.less.indexOf(i), w = Math.min(.43 * a, .52); if (more < 0 && less < 0) return away(i, t);
        const k = more >= 0 ? more : less, y = more >= 0 ? .48 : -.5; return set([(k - 1) * w * 1.42, y + Math.sin(t * .7 + k * 1.3 + y) * .012, .1], qmul(qy((1 - k) * .2 + Math.sin(t * .5 + k) * .05), qx(.02)), w * 1.5, more >= 0 ? 1.08 : .92, more >= 0 ? 1 : 0);
      },
      cartoons(i, t) {      // a curved wall of every cartoon and anime
        const k = special.drawn.indexOf(i); if (k < 0) return away(i, t, .22); const n = special.drawn.length, cols = a > .7 ? 10 : 9, rows = Math.ceil(n / cols), w = Math.min(2.08 * a / cols, 1.86 / rows / 1.5), c = k % cols - (cols - 1) / 2, r = Math.floor(k / cols) - (rows - 1) / 2;
        const last = Math.floor(k / cols) === rows - 1 ? (cols - (n - 1) % cols - 1) / 2 : 0, x = (c + last) * w, th = x / (1.5 * a + .4), R = 1.5 * a + .4, wave = Math.sin(t * .9 - c * .5 - r * .4) * .035;
        return set([Math.sin(th) * R, -r * w * 1.5, (1 - Math.cos(th)) * R * .9 + wave], qmul(qy(-th * .9), qx(wave)), w * 1.5 * .92, 1.04, 0);
      },
      again(i, t) {      // the most rewatched one as a hand of cards, the other rewatches circling it
        const copies = [most, ...Array.from({ length: extra }, (_, k) => titles.length + k)], h = copies.indexOf(i), S = Math.min(.9, a * .85);
        if (h >= 0) { const f = h - extra / 2; return set([f * (extra > 1 ? .19 : .4) * S, -Math.abs(f) * .035 * S + .02 + Math.sin(t * .8) * .01, .35 + h * .012], qz(-f * .13), S, 1.05, 1); }
        const k = special.again.indexOf(i); if (k < 0) return away(i, t, .22); const n = special.again.length, ang = k / n * 6.283 + t * .14, rx = Math.min(1.12, a * 1.02), z = Math.sin(ang);
        return inGroup(qmul(qx(.3), qz(.12)), set([Math.cos(ang) * rx, (k % 2 ? .13 : -.13), z * 1.02], qy(Math.PI / 2 - ang), .27, z > 0 ? 1.05 : .62));
      },
      fun(i, t) { const x = titles[of(i)], S = Math.min(1, a), px = v => (v - 5.6) / 4.6 * .95 * a, py = v => (v - 5.6) / 4.6 * .9; const jit = (rnd(i) - .5) * .05; return inGroup(tilt(t, .04, .14), set([px(x.c) + jit * a * .4, py(x.e) + (rnd(i + 2) - .5) * .05, rnd(i + 4) * .06], FLAT, i === of(i) ? .115 * S : .01, x.e > x.c ? 1 : .5, special.guilty === i ? 1 : 0)); },
      top(i, t) {
        if (i >= 10) return away(i, t, .4); if (!i) return set([0, .06 + Math.sin(t * .7) * .012, .5], qy(Math.sin(t * .45) * .12), Math.min(1.12, a * 1.12), 1.1, 1);
        const side = i % 2 ? 1 : -1, k = Math.ceil(i / 2), x = side * (Math.min(.36, a * .34) + k * Math.min(.2, a * .155)); return set([x, .02 - k * .012, .3 - k * .3], qy(-side * .62), Math.min(.94, a * .95), 1 - k * .07, 0);
      },
    };
    const LABELS = {
      scores: () => { const L = columns('scores', half, SB); return [...[2, 4, 6, 8, 9].map(v => [String(v), [L.x(SB.indexOf(v)), -.95, 0], 'axis'])]; },
      crowd: () => { const L = columns('crowd', x => x.g, GB); return [[-4, '−4'], [-2, '−2'], [0, 'Same as\nthe crowd'], [2, '+2']].map(([v, s]) => [s, [L.x(GB.indexOf(v)), -.95, 0], 'axis']); },
      fights: () => [...special.more, ...special.less].map((i, k) => { const w = Math.min(.43 * a, .52), up = k < 3, g = Math.abs(titles[i].g).toFixed(1); return [`${titles[i].s.toFixed(1)}\n${up ? '+' : '−'}${g}`, [(k % 3 - 1) * w * 1.42, (up ? .48 : -.5) - w * .75 - .015, .1], 'tag' + (up ? ' up' : '')]; }),
      again: () => [], cartoons: () => [], top: () => [], reel: () => [],
      fun: () => [['How good I think it is →', [.42 * a, -.98, 0], 'axis'], ['How much I enjoyed it ↑', [-.62 * a, .93, 0], 'axis']],
    };
    const LINES = { fun: () => [[-.95 * a * (3.1 / 4.6), -.9 * (3.1 / 4.6), 0], [.95 * a * (4.4 / 4.6), .9 * (4.4 / 4.6), 0]] };
    const GROUP = { scores: t => tilt(t), crowd: t => tilt(t, .05, .16), fun: t => tilt(t, .04, .14) };

    /* ── time ── */
    let scene = 'reel', start = -9, clock = 0, last = 0, on = false, raf = 0, hot = -1, pointer = null;
    const project = p => { const w = D - p[2]; return [(p[0] * D * vx / w / 2 + cx + .5) * W, (.5 - p[1] * D * vy / w / 2 - cy) * H, w]; };
    const cen = () => [(rect.x + rect.w / 2) / W - .5, .5 - (rect.y + rect.h / 2) / H];
    function write(i, o) { const k = i * 10; now[k] = o.p[0]; now[k + 1] = o.p[1]; now[k + 2] = o.p[2]; now[k + 3] = o.q[0]; now[k + 4] = o.q[1]; now[k + 5] = o.q[2]; now[k + 6] = o.q[3]; now[k + 7] = o.s; now[k + 8] = o.b; now[k + 9] = o.g; }
    function draw(ts) {
      raf = 0; const dt = Math.min(.05, (ts - last) / 1000 || 0); last = ts; if (!still) clock += dt; const t = clock, since = t - start;
      const [gx, gy] = cen(), kk = still ? 1 : 1 - Math.exp(-dt * 4); cx += (gx - cx) * kk; cy += (gy - cy) * kk;
      for (let i = 0; i < N; i++) {
        const o = SCENES[scene](i, t), k = still ? 1 : clamp((since - rnd(i + 1) * .55) / 1.55); if (k < 1) {
          const e = ease(k), f = i * 10, m = (x, y) => x + (y - x) * e; let q = o.q, d = from[f + 3] * q[0] + from[f + 4] * q[1] + from[f + 5] * q[2] + from[f + 6] * q[3], sg = d < 0 ? -1 : 1; const r = [m(from[f + 3] * sg, q[0]), m(from[f + 4] * sg, q[1]), m(from[f + 5] * sg, q[2]), m(from[f + 6] * sg, q[3])], l = Math.hypot(...r) || 1; q = r.map(v => v / l);
          const arc = Math.sin(Math.PI * e); q = qmul(q, qy(arc * (rnd(i + 21) - .5) * 1.6)); write(i, { p: [m(from[f], o.p[0]), m(from[f + 1], o.p[1]) + arc * (rnd(i + 31) - .4) * .22, m(from[f + 2], o.p[2]) + arc * rnd(i + 41) * .55], q, s: m(from[f + 7], o.s), b: m(from[f + 8], o.b), g: m(from[f + 9], o.g) });
        } else write(i, o);
        const j = of(i), z = i * 16, n = i * 10, lift = i === hot ? 1 : 0; shown[i] += ((ready[j] || 0) - shown[i]) * (still ? 1 : Math.min(1, dt * 3.2));
        data[z] = now[n]; data[z + 1] = now[n + 1]; data[z + 2] = now[n + 2] + lift * .12; data[z + 3] = now[n + 7] * (1 + lift * .35); for (let c = 0; c < 4; c++) data[z + 4 + c] = now[n + 3 + c]; data[z + 8] = Math.max(now[n + 8], lift * 1.1); data[z + 9] = Math.max(now[n + 9], lift); data[z + 10] = shown[i];
      }
      if (dirty && ts - sinceMip > 350) { sinceMip = ts; for (const u of [0, 1]) if (dirty & (1 << u)) { gl.activeTexture(gl.TEXTURE0 + u); gl.generateMipmap(gl.TEXTURE_2D_ARRAY); } dirty = 0; }
      gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); gl.uniform4f(uView, vx, vy, cx * 2, cy * 2);
      for (let i = 0; i < N; i++) data[i * 16 + 11] = 0; gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.bufferSubData(gl.ARRAY_BUFFER, 0, data);
      gl.enable(gl.DEPTH_TEST); gl.disable(gl.BLEND); gl.enable(gl.SAMPLE_ALPHA_TO_COVERAGE); gl.uniform1f(uGlow, 0); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, N);
      for (let i = 0; i < N; i++) data[i * 16 + 11] = .9; gl.bufferSubData(gl.ARRAY_BUFFER, 0, data);
      gl.disable(gl.SAMPLE_ALPHA_TO_COVERAGE); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); gl.depthMask(false); gl.uniform1f(uGlow, 1); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, N); gl.depthMask(true);
      const G = GROUP[scene]?.(t) || FLAT; onlabel?.({ project: p => project(turn(G, p)), fade: still ? 1 : clamp((since - 1.3) / .6), line: LINES[scene]?.() }); if (pointer) pick();
      if (on && !still) request(); if (still && dirty) setTimeout(request, 400);
    }
    function request() { if (!raf) raf = requestAnimationFrame(draw); }
    function pick() {
      const [mx, my] = pointer; let best = -1, near = 1e9; for (let i = 0; i < titles.length; i++) { const k = i * 10; if (now[k + 8] < .45) continue; const [x, y, w] = project([now[k], now[k + 1], now[k + 2]]), h = now[k + 7] * D / w * rect.h / 2; if (Math.abs(mx - x) < h / 3 && Math.abs(my - y) < h / 2 && w < near) { near = w; best = i; } }
      if (best !== hot) { hot = best; api.onhover?.(best < 0 ? null : titles[best], pointer); if (still) request(); }
    }
    const api = {
      set(id, f) {
        special = f; if (id === scene && start > -9) return; from.set(now); scene = id; start = clock; area = id === 'reel' ? 'hero' : 'step'; hot = -1; api.onhover?.(null); frameIt(); request(); return LABELS[id]();
      },
      labels: () => LABELS[scene](), size() { size(); request(); }, run(v) { on = v; if (v) { last = performance.now(); request(); } },
      point(p) { pointer = p; if (!p && hot >= 0) { hot = -1; api.onhover?.(null); } if (still) request(); }, get wide() { return wide; }, indexes: ids,
    };
    size();[cx, cy] = cen(); for (let i = 0; i < N; i++) { const o = SCENES.reel(i, 0); write(i, { ...o, p: [o.p[0] * 2.4, o.p[1] * 2.4, o.p[2] * 1.5 - 7], b: 0 }); } from.set(now); start = still ? -9 : .05;
    for (let k = 0; k < 40; k++) worker(); return api;
  }
  window.Reel = { make };
})();
