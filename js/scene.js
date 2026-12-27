// 見た目。竹の切り口は絵を使わず、筒・節・斬った面の位置から1点ずつ計算して塗る。
import * as T from '../vendor/three.slim.js';
import { BAMBOO, VIEW, TIME } from './config.js';
import { HOUSE, paintHouse } from './houses.js';
import { MAX, VERT, SKIN, INSIDE, CAP, POLE_V, POLE_F, GROUND_V, GROUND_F, SPRAY_V, SPRAY_F, BACK_F, SHOW_V, SHOW_F, FX_V, FX_F, STRAW_F, HOUSE_F } from './shaders.js';
import { INNER, outerRadius, nodeHeight, planeHeight, slope } from './bamboo.js';

const ease = (k) => k * k * (3 - 2 * k), out = (k) => 1 - (1 - k) ** 3;
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));

function grid(cols, rows, at) {
  const g = new T.BufferGeometry(), pos = new Float32Array((cols + 1) * (rows + 1) * 3), round = new Float32Array(pos.length / 3), idx = [];
  for (let j = 0, k = 0; j <= rows; j++) for (let i = 0; i <= cols; i++, k++) { pos.set(at(i, j), k * 3); round[k] = i / cols; }
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
    const a = j * (cols + 1) + i, b = a + 1, c = a + cols + 1, d = c + 1;
    idx.push(a, c, b, b, c, d);
  }
  g.setAttribute('position', new T.BufferAttribute(pos, 3));
  g.setAttribute('around', new T.BufferAttribute(round, 1));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

function rand(seed) { return () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; }; }

function paint(w, h, draw, data = false) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'));
  const t = new T.CanvasTexture(c);
  t.wrapS = t.wrapT = T.RepeatWrapping; t.minFilter = T.LinearMipmapLinearFilter; t.anisotropy = data ? 2 : 1;
  return t;
}

// つなぎ目のない模様。赤＝縦の筋、緑＝大きなむら、青＝斑点と傷
function patterns(size) {
  const rnd = rand(2468), n = size * size, fine = new Float32Array(n), wide = new Float32Array(n);
  const layer = (into, cx, cy, amp) => {
    const v = Float32Array.from({ length: cx * cy }, rnd);
    for (let y = 0; y < size; y++) {
      const fy = y / size * cy, y0 = fy | 0, ky = ease(fy - y0), r0 = y0 * cx, r1 = ((y0 + 1) % cy) * cx;
      for (let x = 0; x < size; x++) {
        const fx = x / size * cx, x0 = fx | 0, kx = ease(fx - x0), x1 = (x0 + 1) % cx;
        const a = v[r0 + x0], b = v[r0 + x1], c = v[r1 + x0], d = v[r1 + x1];
        into[y * size + x] += (a + (b - a) * kx + (c - a) * ky + (a - b - c + d) * kx * ky) * amp;
      }
    }
  };
  for (const [cx, cy, k] of [[size / 2, 5, 0.34], [size / 4, 9, 0.3], [size / 10 | 0, 4, 0.22], [size / 2, 64, 0.14]]) layer(fine, cx, cy, k);
  for (const [cx, cy, k] of [[5, 5, 0.42], [11, 11, 0.28], [24, 24, 0.17], [60, 60, 0.13]]) layer(wide, cx, cy, k);
  return paint(size, size, (c) => {
    const im = c.createImageData(size, size), stretch = (v) => clamp((v - 0.5) * 1.75 + 0.5) * 255;
    for (let i = 0; i < n; i++) { im.data[i * 4] = stretch(fine[i]); im.data[i * 4 + 1] = stretch(wide[i]); im.data[i * 4 + 3] = 255; }
    const spot = (x, y, w, h, v) => {
      for (let j = -Math.ceil(h); j <= h; j++) for (let i = -Math.ceil(w); i <= w; i++) {
        const k = 1 - (i / w) ** 2 - (j / h) ** 2; if (k <= 0) continue;
        const at = (((y + j + size) % size) * size + (x + i + size) % size) * 4 + 2;
        im.data[at] = Math.max(im.data[at], v * Math.min(1, k * 1.6) * 255);
      }
    };
    for (let i = 0; i < size * 0.5; i++) { const s = 0.7 + rnd() ** 4 * 2.6; spot(rnd() * size | 0, rnd() * size | 0, s, s * (0.8 + rnd()), 0.55 + rnd() * 0.45); }
    for (let i = 0; i < size / 14; i++) spot(rnd() * size | 0, rnd() * size | 0, 0.8, 6 + rnd() * 22, 0.55 + rnd() * 0.35);
    c.putImageData(im, 0, 0);
  }, true);
}

// 描く細かさ。遅い端末では右へ進む。ratio は [スマホ, パソコン]、thin は竹林を間引くか、plate は背景の粗さ、rest は動いている間に背景を描き直す間隔
export const LEVELS = [
  { ratio: [1.35, 2] },
  { ratio: [1.1, 1.5] },
  { ratio: [1, 1], thin: true, plate: 0.36 },
  { ratio: [0.8, 0.8], thin: true, plate: 0.32, rest: 2 },
  { ratio: [0.62, 0.62], thin: true, plate: 0.3, rest: 3 },
];

export function createStage(canvas, light, level = 0) {
  const weak = level >= 2; // 前に遅かった端末では、絵も小さく作る
  const gl = new T.WebGLRenderer({ canvas, antialias: !weak, powerPreference: 'high-performance' });
  const scene = new T.Scene(), far = new T.Scene(), camera = new T.PerspectiveCamera(VIEW.fov, 1, 0.5, 90);
  let leafTime = 0, ratio = 1;
  const segs = light ? 40 : 64;
  const uTex = { value: patterns(light || weak ? 256 : 512) }, uTime = { value: 0 }, uBlur = { value: 0.012 };
  const world = { uTex, uTime, uBlur, uSnow: { value: 0 }, uWet: { value: 0 }, uSway: { value: 0 }, uAirA: { value: new T.Vector3() }, uAirB: { value: new T.Vector3() }, uSunC: { value: new T.Vector3() }, uAmb: { value: new T.Vector3() } };

  /* ---- 竹林 ---- */
  const rnd = rand(4321), o = new T.Object3D();
  const back = new T.Mesh(new T.PlaneGeometry(90, 60), new T.ShaderMaterial({ depthWrite: false, vertexShader: GROUND_V, fragmentShader: BACK_F, uniforms: { ...world, uSky: { value: paint(512, 512, (c) => {
    const g = c.createLinearGradient(0, 0, 0, 512), r = rand(31);
    g.addColorStop(0, '#6f8a45'); g.addColorStop(0.3, '#b3c07f'); g.addColorStop(0.52, '#dcdcae'); g.addColorStop(0.64, '#cdd0a0'); g.addColorStop(1, '#c3c896');
    c.fillStyle = g; c.fillRect(0, 0, 512, 512);
    const glow = (x, y, s, rgb, a) => { const q = c.createRadialGradient(x, y, 0, x, y, s); q.addColorStop(0, `rgba(${rgb},${a})`); q.addColorStop(1, `rgba(${rgb},0)`); c.fillStyle = q; c.fillRect(0, 0, 512, 512); };
    glow(222, 235, 150, '255,250,214', 0.95);
    // 葉のかたまりと、そのすき間の光の玉
    for (let i = 0; i < 46; i++) glow(r() * 512, 60 + r() * 165, 12 + r() * 30, ['74,102,40', '96,124,52', '52,78,32'][i % 3], 0.34);
    for (let i = 0; i < 90; i++) { c.fillStyle = `rgba(255,252,${200 + r() * 40 | 0},${0.08 + r() * 0.2})`; c.beginPath(); c.arc(120 + r() * 270, 110 + r() * 130, 2 + r() * 5, 0, 7); c.fill(); }
  }) } } }));
  back.position.set(0, 4, -44); back.renderOrder = -2;
  far.add(back);

  const count = light ? 40 : 60, at = new Float32Array(count * 4), looks = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) { // 奥から手前へ順に描く
    const z = -4.5 - 30 * (1 - i / count) ** 1.25 - rnd(), wide = 2.8 - z * 0.42;
    let x = (rnd() * 2 - 1) * wide; if (z > -13 && Math.abs(x) < 1.8) x += Math.sign(x || 1) * 1.9;
    at.set([x, z, 0.24 + rnd() * 0.26, (rnd() - 0.5) * 0.09], i * 4);
    looks.set([rnd(), rnd(), rnd()], i * 3);
  }
  const poleGeo = new T.PlaneGeometry(2, 1); poleGeo.translate(0, 0.5, 0);
  poleGeo.setAttribute('aAt', new T.InstancedBufferAttribute(at, 4)); poleGeo.setAttribute('aLook', new T.InstancedBufferAttribute(looks, 3));
  const poles = new T.InstancedMesh(poleGeo, new T.ShaderMaterial({ vertexShader: POLE_V, fragmentShader: POLE_F, uniforms: world, transparent: true, depthWrite: false }), count);
  // 間引くときは1本おきに残す。奥から手前への順は変わらない
  function thinOut(on) {
    const pick = (mesh, name, from, size, n) => { const a = mesh[name] || mesh.geometry.getAttribute(name), k = on ? 2 : 1, m = Math.ceil(n / k); for (let i = 0; i < m; i++) for (let j = 0; j < size; j++) a.array[i * size + j] = from[i * k * size + j]; a.needsUpdate = true; mesh.count = m; };
    pick(poles, 'aAt', allAt, 4, count); pick(poles, 'aLook', allLooks, 3, count); pick(crown, 'instanceMatrix', allCrowns, 16, crowns);
  }
  const allAt = at.slice(), allLooks = looks.slice();
  poles.frustumCulled = false; poles.renderOrder = 1;
  far.add(poles);

  // 笹の葉1枚。中央の筋と、裏表の明るさの差をつける
  const leaf = (c, x, y, a, l, color, shade = 0.2) => {
    const half = (s) => { c.beginPath(); c.moveTo(0, 0); c.bezierCurveTo(l * 0.12, s * l * 0.10, l * 0.5, s * l * 0.085, l, 0); c.closePath(); c.fill(); };
    c.save(); c.translate(x, y); c.rotate(a); c.fillStyle = color; half(1); half(-1);
    c.fillStyle = `rgba(20,24,6,${shade})`; half(1); c.restore();
  };
  const uLeaf = { value: paint(512, 512, (c) => {
    const r = rand(77);
    for (let i = 0; i < 26; i++) { // 枝先に数枚ずつ、垂れてつく
      const x = 90 + r() * 330, y = 40 + r() * 230, a = 0.5 + r() * 2.1;
      c.strokeStyle = '#6a6a2e'; c.lineWidth = 2; c.beginPath(); c.moveTo(256, 0); c.quadraticCurveTo((x + 256) / 2, y * 0.3, x, y); c.stroke();
      for (let k = 0; k < 5; k++) leaf(c, x, y, a + (k - 2) * 0.34 + (r() - 0.5) * 0.2, 80 + r() * 95, ['#55702a', '#7d963a', '#415c22', '#a3b552', '#66812f'][(i + k) % 5], 0.12 + r() * 0.22);
    }
  }) };
  uLeaf.value.premultiplyAlpha = true;
  const crowns = light ? 20 : 34;
  const crown = new T.InstancedMesh(new T.PlaneGeometry(5, 5), new T.ShaderMaterial({ vertexShader: SPRAY_V, fragmentShader: SPRAY_F, uniforms: { ...world, uLeaf }, transparent: true, premultipliedAlpha: true, depthWrite: false }), crowns);
  for (let i = 0; i < crowns; i++) {
    const z = -23 + 20 * i / crowns, high = VIEW.height / 2 - z * 0.24;
    o.position.set((rnd() * 2 - 1) * (3.2 - z * 0.42), high + rnd() * 2.6 - 0.1, z);
    o.rotation.set(0, 0, (rnd() - 0.5) * 0.9); o.scale.setScalar(0.75 + rnd() * 0.7); o.updateMatrix();
    crown.setMatrixAt(i, o.matrix);
  }
  const allCrowns = crown.instanceMatrix.array.slice();
  crown.frustumCulled = false; crown.renderOrder = 2;
  far.add(crown);

  // 地面は、枯れた笹の葉が積もったもの
  const uLitter = { value: paint(light || weak ? 512 : 1024, light || weak ? 512 : 1024, (c) => {
    const S = c.canvas.width, r = rand(99);
    c.fillStyle = '#4a3b22'; c.fillRect(0, 0, S, S);
    for (let i = 0; i < 2600; i++) {
      const x = r() * S, y = r() * S, a = r() * 6.3, l = S * (0.022 + r() * 0.045), k = i / 2600, sh = 0.1 + r() * 0.4;
      const color = r() < 0.06 ? '#8c9345' : ['#8a7145', '#b39a68', '#6d5733', '#c7b184', '#9b8252', '#7d6a45'][i % 6];
      c.globalAlpha = 0.55 + 0.45 * k;
      for (const dx of [0, x > S * 0.9 ? -S : x < S * 0.1 ? S : 0]) for (const dy of [0, y > S * 0.9 ? -S : y < S * 0.1 ? S : 0]) {
        if (k > 0.4) leaf(c, x + dx + 2, y + dy + 3, a, l, 'rgba(25,17,6,.45)', 0);
        leaf(c, x + dx, y + dy, a, l, color, sh);
      }
    }
  }, true) };
  const uFoot = { value: 1.35 }, uStone = { value: 0 };
  const ground = new T.Mesh(new T.PlaneGeometry(90, 90), new T.ShaderMaterial({ vertexShader: GROUND_V, fragmentShader: GROUND_F, uniforms: { ...world, uLitter, uFoot, uStone } }));
  ground.rotation.x = -Math.PI / 2;
  ground.position.set(0, BAMBOO.bottom, 3);
  far.add(ground);

  // 客の玄関。絵は、その客が初めて来たときに描く
  const doors = {}, uHouse = { value: uTex.value };
  const wall = new T.Mesh(new T.PlaneGeometry(90, 40), new T.ShaderMaterial({ vertexShader: GROUND_V, fragmentShader: HOUSE_F, uniforms: { ...world, uHouse } }));
  wall.position.set(0, BAMBOO.bottom + 20, HOUSE.z); wall.visible = false;
  far.add(wall);
  function readyHouse(id) { if (!doors[id]) { doors[id] = paint(weak ? 512 : light ? 768 : 1024, weak ? 512 : light ? 768 : 1024, (c) => paintHouse(c, id, rand(id.length * 977 + id.charCodeAt(0)))); doors[id].generateMipmaps = false; doors[id].minFilter = T.LinearFilter; gl.initTexture(doors[id]); } }
  function house(id) {
    const on = !!id; if (on) { readyHouse(id); uHouse.value = doors[id]; }
    uStone.value = +on; wall.visible = on; back.visible = poles.visible = crown.visible = !on;
    resize();
  }

  // 舞い落ちる葉。指が触れている間は止まる
  const fallers = light ? 9 : 16;
  const oneLeaf = new T.InstancedMesh(new T.PlaneGeometry(0.5, 0.5), new T.MeshBasicMaterial({ side: T.DoubleSide, alphaTest: 0.5,
    map: paint(64, 64, (c) => leaf(c, 2, 32, 0, 60, '#b7a35a')) }), fallers);
  oneLeaf.frustumCulled = false; oneLeaf.renderOrder = 3;
  const flying = Array.from({ length: fallers }, () => ({ x: (rnd() - 0.5) * 9, z: -5 + rnd() * 5.5, y: rnd(), s: 0.045 + rnd() * 0.04, w: rnd() * 6 }));
  scene.add(oneLeaf);

  // 斬った瞬間に飛ぶ、細い繊維のくず
  const bits = 16, chips = new T.InstancedMesh(new T.PlaneGeometry(0.13, 0.016), new T.MeshBasicMaterial({ color: '#eadfb4', side: T.DoubleSide }), bits);
  chips.frustumCulled = false; chips.visible = false;
  const toss = Array.from({ length: bits }, () => ({ at: rnd() * 2 - 1, x: (rnd() - 0.35) * 3.4, y: 0.6 + rnd() * 2.6, z: 0.5 + rnd() * 1.8, w: rnd() * 9 }));

  // 竹林はぼけているので、粗く別の絵に描いておき、動いたときと数コマに1回だけ描き直す
  const plate = new T.WebGLRenderTarget(4, 4, { depthBuffer: true });
  const show = new T.Mesh(new T.PlaneGeometry(2, 2), new T.ShaderMaterial({ vertexShader: SHOW_V, fragmentShader: SHOW_F, uniforms: { uPlate: { value: plate.texture } }, depthTest: false, depthWrite: false }));
  show.frustumCulled = false; show.renderOrder = -9;
  scene.add(show);
  const seen = new T.Vector3(1e9, 0, 0); let age = 99, seenTime = -1;
  function paintFar() {
    age++;
    const moved = seen.distanceToSquared(camera.position) > 1e-6;
    if (moved && age < (LEVELS[level].rest || 1) && seen.x < 1e8) return; // 遅い端末では、動いている間も間をあける
    if (!moved && (age < (wind ? 3 : light ? 8 : 4) || seenTime === leafTime)) return;
    seen.copy(camera.position); seenTime = leafTime; age = 0;
    gl.setRenderTarget(plate); gl.render(far, camera); gl.setRenderTarget(null);
  }

  /* ---- 天気 ---- */
  const drops = light ? 90 : 170, fxGeo = new T.PlaneGeometry(2, 2), uFx = { value: 0 };
  fxGeo.setAttribute('aS', new T.InstancedBufferAttribute(Float32Array.from({ length: drops * 4 }, rnd), 4));
  const fx = new T.InstancedMesh(fxGeo, new T.ShaderMaterial({ vertexShader: FX_V, fragmentShader: FX_F, uniforms: { ...world, uFx }, transparent: true, depthWrite: false, side: T.DoubleSide }), drops);
  fx.frustumCulled = false; fx.renderOrder = 6;
  scene.add(fx);
  let wind = 0;
  function setStage(th) {
    world.uAirA.value.set(...th.air[0]); world.uAirB.value.set(...th.air[1]); world.uSunC.value.set(...th.sun); world.uAmb.value.set(...th.amb);
    world.uSnow.value = th.snow || 0; world.uWet.value = th.wet || 0; world.uSway.value = th.sway || 0; wind = th.sway ? 1 : 0;
    seen.x = 1e9; // 背景を描き直す
    uFx.value = th.fx; fx.visible = th.fx > 0; fx.count = th.fx === 1 ? 34 : drops;
    oneLeaf.visible = !th.snow && (!th.wet || wind > 0);
    const m = Math.min(1.1, (th.amb[1] + th.sun[1]) / 2);
    oneLeaf.material.color.setRGB(m, m, m); chips.material.color.set('#eadfb4').multiplyScalar(m);
    for (const m of [straw, pine]) m.material.color.setRGB(th.amb[0] * 0.6 + th.sun[0] * 0.5, th.amb[1] * 0.6 + th.sun[1] * 0.5, th.amb[2] * 0.6 + th.sun[2] * 0.4);
  }

  /* ---- 斬る竹。3本ぶんの残り竹と、斬り落とす上の竹 ---- */
  const mat = (fragmentShader, st, more = {}, opt = {}) => new T.ShaderMaterial({ vertexShader: VERT, fragmentShader,
    uniforms: { ...world, uCut: { value: st.cut }, uNodes: { value: st.nodes }, uSide: { value: 1 }, ...more }, ...opt });
  const empty = () => new T.BufferGeometry();
  const setGeo = (m, g) => { m.geometry.dispose(); m.geometry = g; };
  const capOpt = { transparent: true, depthWrite: false, side: T.DoubleSide, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 };
  const snug = INNER / Math.cos(Math.PI / segs) + 0.004; // 多角形の辺が切り口の穴の内側に出ないように
  const DOWN = BAMBOO.bottom - 8;
  const tubeGeo = grid(segs, 1, (i, j) => { const a = i / segs * Math.PI * 2; return [Math.cos(a) * snug, j ? BAMBOO.top : DOWN, Math.sin(a) * snug]; });
  const stumps = [0, 1, 2].map(() => {
    const st = { cut: new T.Vector4(0, 1, 0, 99), nodes: Array.from({ length: MAX }, () => new T.Vector4(-99, 0, 0, 0)), group: new T.Group(), plane: null, bamboo: null, turnTo: 0, faceY: 0, low: 0 };
    st.skin = new T.Mesh(empty(), mat(SKIN, st));
    st.floors = st.nodes.map((_, i) => new T.Mesh(empty(), mat(INSIDE, st, { uFloor: { value: i + 1 } }, { side: T.DoubleSide })));
    st.cap = new T.Mesh(empty(), mat(CAP, st, { uHole: { value: 0 } }, capOpt));
    st.cap.renderOrder = 5;
    st.tube = new T.Mesh(tubeGeo, mat(INSIDE, st, { uFloor: { value: 0 } }, { side: T.DoubleSide }));
    for (const m of [st.tube, ...st.floors]) m.renderOrder = 1; // 皮に隠れる所は塗らずに済ませる
    st.group.add(st.skin, st.tube, ...st.floors, st.cap);
    st.group.visible = false;
    for (const m of st.group.children) m.frustumCulled = false;
    return st;
  });
  // swing は地面を支点に揺れ、whole は高さを動かす
  const swing = new T.Group(), whole = new T.Group(), upper = new T.Group();
  swing.position.y = BAMBOO.bottom; whole.position.y = -BAMBOO.bottom;
  swing.add(whole); whole.add(upper, chips); scene.add(swing);
  const skinB = new T.Mesh(empty(), mat(SKIN, stumps[0], { uSide: { value: -1 } })), capB = new T.Mesh(empty(), mat(CAP, stumps[0], { uHole: { value: 1 } }, capOpt));
  capB.renderOrder = 5; skinB.frustumCulled = capB.frustumCulled = false;
  upper.add(skinB, capB);
  let cur = stumps[0], way = 1, size = 1;
  const worldY = (st, y) => BAMBOO.bottom + (y - BAMBOO.bottom) * st.size;
  // 傾けても、竹の真ん中あたりが画面の中央に残るよう、根元をずらす
  function lean(a) { swing.rotation.z = a; swing.position.x = Math.sin(a) * 5.2; }

  const RIBS = [-0.36, -0.27, -0.23, -0.2, -0.18, -0.16, -0.13, -0.09, -0.05, -0.02, 0.02, 0.05, 0.09, 0.14, 0.22, 0.34, 0.5];
  // slot 番目の竹を立てる
  function plant(bamboo, slot = 0) {
    cur = stumps[slot]; cur.bamboo = bamboo; cur.plane = null;
    whole.add(cur.group);
    size = bamboo.size || 1; swing.scale.setScalar(size); lean(0);
    cur.group.visible = true; cur.group.position.set(0, 0, 0); cur.group.rotation.set(0, 0, 0); cur.group.scale.setScalar(1); cur.size = size;
    for (const m of [skinB, capB]) { m.material.uniforms.uCut.value = cur.cut; m.material.uniforms.uNodes.value = cur.nodes; }
    cur.nodes.forEach((v, i) => { const n = bamboo.nodes[i]; if (n) v.set(n.y, n.tx, n.tz, 0); else v.set(-99, 0, 0, 0); });
    // 節の傾きに合わせて、輪の列も傾ける
    const rows = [() => DOWN];
    for (const n of bamboo.nodes) for (const d of RIBS) rows.push((x, z) => n.y + n.tx * x + n.tz * z + d);
    rows.push(() => BAMBOO.top);
    const g = grid(segs, rows.length - 1, (i, j) => {
      const a = i / segs * Math.PI * 2, x = Math.cos(a), z = Math.sin(a), y = rows[j](x, z), r = outerRadius(bamboo.nodes, y, x, z);
      return [x * r, y, z * r];
    });
    // 一周のつなぎ目の法線をそろえる
    const N = g.getAttribute('normal');
    for (let j = 0; j < rows.length; j++) {
      const a = j * (segs + 1), b = a + segs, v = new T.Vector3(N.getX(a) + N.getX(b), N.getY(a) + N.getY(b), N.getZ(a) + N.getZ(b)).normalize();
      N.setXYZ(a, v.x, v.y, v.z); N.setXYZ(b, v.x, v.y, v.z);
    }
    setGeo(cur.skin, g); skinB.geometry = g;
    cur.floors.forEach((m, i) => {
      const n = bamboo.nodes[i]; m.visible = false; if (!n) return;
      setGeo(m, grid(segs, 6, (c, j) => {
        const a = c / segs * Math.PI * 2, r = snug * j / 6, x = Math.cos(a) * r, z = Math.sin(a) * r;
        return [x, nodeHeight(n, x, z) + BAMBOO.nodeThick / 2, z];
      }));
    });
    cur.cut.set(0, 1, 0, 99); // 斬る前は、全部が下の竹
    upper.visible = cur.cap.visible = cur.tube.visible = chips.visible = false;
  }

  function slice(p, crossed) {
    cur.plane = p;
    cur.cut.set(p.x, p.y, p.z, p.d);
    cur.nodes.forEach((v, i) => { v.w = crossed.includes(cur.bamboo.nodes[i]) ? 1 : 0; });
    const s = 1.25;
    const g = grid(1, 1, (i, j) => { const x = (i * 2 - 1) * s, z = (j * 2 - 1) * s; return [x, planeHeight(p, x, z), z]; });
    setGeo(cur.cap, g); capB.geometry = g;
    upper.visible = cur.cap.visible = cur.tube.visible = true;
    const mid = p.d / p.y, reach = Math.hypot(p.x, p.z) / p.y;
    cur.floors.forEach((m, i) => { const n = cur.bamboo.nodes[i]; m.visible = !!n && n.y < mid + reach + 0.5 && n.y > mid - reach - 5; });
    way = p.x >= 0 ? 1 : -1;               // 低いほうへすべる
    cur.turnTo = -Math.atan2(p.x, p.z) + way * Math.PI * 2; // 遠回りして、顔は最後に見せる
    cur.faceY = p.d / p.y;
    cur.low = cur.faceY - Math.abs(p.x) / p.y;
    pose(0);
  }

  // 斬ってからの秒数で、上の竹を動かす
  function pose(t) {
    const { plane, low, faceY } = cur;
    const nudge = 0.13 * out(clamp(t / 0.07)), k = Math.max(0, (t - TIME.beat) / TIME.fall);
    const steep = Math.abs(plane.x) / plane.y, drop = low - BAMBOO.bottom, side = 1.75;
    const slid = Math.min(drop, side * steep), part = clamp(0.75 - 0.35 * (1 - slid / drop), 0.4, 0.75);
    let x, y;
    if (k <= part) { const q = (k / part) ** 2; x = side * q; y = -slid * q; }
    else {
      const q = (k - part) / (1 - part); x = side + (side * 1.1) * (k - part);
      y = -slid - (drop - slid) * (0.45 * q + 0.55 * q * q);
      if (k > 1) y = -drop + 0.25 * Math.sin(Math.min(1, (k - 1) * 1.6) * Math.PI);
    }
    const lean = 0.1 * Math.min(k, 1) ** 2 + (k > 1 ? 1.5 * (k - 1) ** 1.5 : 0);
    const c = Math.cos(lean * way), s = Math.sin(lean * way), px = way, py = low; // 切り口の低い端を中心に傾ける
    upper.rotation.z = -lean * way;
    upper.position.set(way * (x + nudge * plane.y) + px - (px * c + py * s), y - nudge * Math.abs(plane.x) + py - (-px * s + py * c), 0);
    if (k > 3) upper.visible = false;
    chips.visible = t > 0 && t < 1.3;
    if (chips.visible) {
      toss.forEach((b, i) => {
        const lift = faceY - b.at * plane.x / plane.y, air = 1 - Math.exp(-t * 3);
        o.position.set(b.at * 0.9 - way * b.x * air * 0.5, lift + b.y * air * 0.45 - 2.6 * t * t, 0.95 + b.z * air * 0.4);
        o.rotation.set(b.w + t * 9, b.w * 2 + t * 5, b.w * 3 + t * 7); o.scale.setScalar(0.5 + (i % 4) * 0.25); o.updateMatrix();
        chips.setMatrixAt(i, o.matrix);
      });
      chips.instanceMatrix.needsUpdate = true;
    }
  }

  /* ---- 門松。わらで巻き、松を添える ---- */
  const base = new T.Group(), HUG = 2.36, TALL = 3.3, MID = -0.2;
  const blank = { cut: new T.Vector4(0, 1, 0, 99), nodes: Array.from({ length: MAX }, () => new T.Vector4(-99, 0, 0, 0)) };
  const wrap = new T.Mesh(grid(segs, 10, (i, j) => {
    const a = i / segs * Math.PI * 2, k = Math.min(1, j / 9), r = j === 10 ? HUG * 0.55 : HUG * 1.05 + 0.02 * Math.sin(i * 7.3);
    return [Math.cos(a) * r, k * TALL - (j === 10 ? 0.25 : 0), Math.sin(a) * r];
  }), mat(STRAW_F, blank, { uRope: { value: 0 } }, { side: T.DoubleSide }));
  base.add(wrap);
  [0.55, 0.78, 1.55, 1.78, 2.55, 2.78].forEach((y, k) => {
    const s = 8, R = HUG * 1.075 + 0.07;
    base.add(new T.Mesh(grid(segs, s, (i, j) => { const a = i / segs * Math.PI * 2, b = -j / s * Math.PI * 2, r = R + Math.cos(b) * 0.12; return [Math.cos(a) * r, y + Math.sin(b) * 0.12, Math.sin(a) * r]; }), mat(STRAW_F, blank, { uRope: { value: k + 1 } }, { side: T.DoubleSide })));
  });
  // 1本ずつのわら。上下の端がふぞろいに出る
  const stalks = light ? 230 : 380, straw = new T.InstancedMesh(new T.PlaneGeometry(0.055, 1), new T.MeshBasicMaterial({ side: T.DoubleSide }), stalks), hue = new T.Color();
  for (let i = 0; i < stalks; i++) {
    const a = Math.PI * 2 * (i + rnd()) / stalks, l = TALL * (0.93 + rnd() * 0.16), y = TALL * 0.5 + (rnd() - 0.4) * 0.34, r = HUG * 1.075 - rnd() * 0.06;
    o.position.set(Math.cos(a) * r, y, Math.sin(a) * r); o.rotation.order = 'YXZ'; o.rotation.set((rnd() - 0.5) * 0.02, Math.PI / 2 - a, (rnd() - 0.5) * 0.07);
    o.scale.set(0.7 + rnd() * 0.8, l, 1); o.updateMatrix(); straw.setMatrixAt(i, o.matrix);
    const lit = 0.42 + 0.42 * Math.max(0, -Math.cos(a) * 0.6 + Math.sin(a) * 0.7) + rnd() * 0.34;
    straw.setColorAt(i, hue.setRGB(0.80 * lit, 0.66 * lit, 0.37 * lit));
  }
  straw.frustumCulled = false; base.add(straw);
  // 松葉の1房。細い葉を放射状に
  const needles = 34, tuftPos = [], tuftCol = [];
  for (let i = 0; i < needles; i++) {
    const a = i * 2.4, open = 0.12 + 0.95 * Math.sqrt(i / needles), l = 0.8 + rnd() * 0.35, w = 0.025;
    const d = [Math.cos(a) * Math.sin(open), Math.cos(open), Math.sin(a) * Math.sin(open)], q = [-Math.sin(a) * w, 0, Math.cos(a) * w], root = (i % 5) * 0.07;
    tuftPos.push(q[0], root, q[2], -q[0], root, -q[2], d[0] * l, root + d[1] * l, d[2] * l);
    const t = 0.75 + rnd() * 0.5;
    for (const [r, g, b] of [[0.13, 0.17, 0.05], [0.11, 0.17, 0.05], [0.24, 0.42, 0.13]]) tuftCol.push(r * t, g * t, b * t);
  }
  const tuft = new T.BufferGeometry();
  tuft.setAttribute('position', new T.BufferAttribute(new Float32Array(tuftPos), 3)); tuft.setAttribute('color', new T.BufferAttribute(new Float32Array(tuftCol), 3));
  const tufts = light ? 48 : 74, pine = new T.InstancedMesh(tuft, new T.MeshBasicMaterial({ vertexColors: true, side: T.DoubleSide }), tufts);
  for (let i = 0; i < tufts; i++) {
    const a = Math.PI * (-0.12 + 1.24 * (i + 0.5) / tufts) + (rnd() - 0.5) * 0.12, row = i % 3, r = HUG * (1.0 - row * 0.05), out_ = 0.95 - row * 0.32 + (rnd() - 0.5) * 0.25;
    const side = Math.abs(Math.cos(a));
    o.position.set(Math.cos(a) * r, TALL - 0.32 + row * 0.2 + side * 0.12, Math.sin(a) * r);
    o.rotation.set(0, 0, 0); o.up.set(0, 0, 1);
    o.rotation.order = 'YXZ'; o.rotation.set(out_, Math.PI / 2 - a, rnd() * 0.5 - 0.25);
    o.scale.setScalar(0.95 + side * 0.5 + rnd() * 0.3); o.updateMatrix(); pine.setMatrixAt(i, o.matrix);
  }
  o.rotation.order = 'XYZ'; pine.frustumCulled = false;
  base.add(pine);
  base.position.set(0, BAMBOO.bottom, MID); base.visible = false;
  scene.add(base);

  const SLOT = [[-2.15, -2.3], [2.15, -2.3]];             // 斬り終えた竹の置き場所
  const BUNDLE = [[0, -1.2], [-1.03, 0.52], [1.03, 0.52]]; // 高い順。真ん中の奥、左、右
  let plan = null;
  // 揺れや太さの入れ物から出して、同じ見た目のまま場面へ置く
  function free(st) { if (st.group.parent === scene) return; const { x, z } = st.group.position; scene.add(st.group); st.group.scale.setScalar(st.size); st.group.position.set(x * st.size, BAMBOO.bottom * (1 - st.size), z * st.size); }
  function prepareGather() {
    stumps.forEach(free); lean(0);
    const order = stumps.slice().sort((a, b) => worldY(b, b.faceY) - worldY(a, a.faceY)), floor = BAMBOO.bottom + TALL + 1.1;
    const lift = Math.max(0, floor - Math.min(...order.map((s) => worldY(s, s.low))));
    const wide = 1 + (Math.max(...order.map((s) => s.size)) - 1) * 0.72;
    plan = { lift, items: order.map((s, i) => ({ s, from: s.group.position.clone(), turn: s.group.rotation.y, to: BUNDLE[i].map((v) => v * wide) })), top: Math.max(...order.map((s) => worldY(s, 2 * s.faceY - s.low))) + lift };
    base.scale.set(wide, 1, wide);
    plan.eye = camera.position.clone(); plan.look = look.clone();
  }
  function gather(k) {
    const q = ease(clamp(k / 0.62)), b = out(clamp((k - 0.45) / 0.4));
    for (const it of plan.items) it.s.group.position.set(it.from.x + (it.to[0] - it.from.x) * q, it.from.y + plan.lift * q + Math.sin(q * Math.PI) * 0.5, it.from.z + (it.to[1] - it.from.z) * q);
    uFoot.value = 1.35 + 2.0 * b;
    base.visible = b > 0.02; straw.visible = b > 0.55; pine.visible = b > 0.75; base.position.y = BAMBOO.bottom - (1 - b) * 4.6; pine.scale.setScalar(0.35 + 0.65 * ease(clamp((k - 0.72) / 0.28)));
    const high = plan.top - BAMBOO.bottom + 0.8, mid = BAMBOO.bottom + high / 2, e = 0.24;
    const room = aspect < 0.8 ? 0.53 : 0.6, dist = Math.max(high / 2 / tan / room, 3.5 / tan / aspect);
    eye2.set(0, mid + Math.sin(e) * dist, Math.cos(e) * dist); look2.set(0, mid, 0);
    const drop = (aspect < 0.8 ? 0.17 : 0.16) * 2 * tan * dist; eye2.y -= drop; look2.y -= drop;
    const c = ease(clamp(k)); eye.lerpVectors(plan.eye, eye2, c); look.lerpVectors(plan.look, look2, c);
    put();
  }

  /* ---- カメラ ---- */
  const eye = new T.Vector3(), look = new T.Vector3(), eye2 = new T.Vector3(), look2 = new T.Vector3();
  let aspect = 1, sharper = 0;
  const tan = Math.tan(VIEW.fov * Math.PI / 360);
  function put() {
    camera.position.copy(eye); camera.lookAt(look); camera.updateMatrixWorld();
    uBlur.value = 0.26 / Math.max(6, eye.distanceTo(look)); // 近づくほど背景がぼける
  }
  function aim(close, zoom = 1) {
    const away = Math.max(VIEW.height / 2 / tan, VIEW.width / 2 / tan / aspect) / BAMBOO.thickness;
    eye.set(0, VIEW.eye, away); look.set(0, VIEW.look, 0);
    if (close > 0) {
      const e = VIEW.faceLift * Math.PI / 180, th = Math.atan(slope(cur.plane));
      const tall = Math.max(1.2, 2 / Math.cos(th) * Math.sin(th + e));
      const dist = Math.max((tall + 0.9) / 2 / tan / 0.62, (2 + VIEW.facePad) / 2 / tan / aspect) * zoom;
      const fy = worldY(cur, cur.faceY);
      eye2.set(0, fy + Math.sin(e) * dist, Math.cos(e) * dist);
      look2.set(0, fy, 0);
      const drop = 0.075 * 2 * tan * dist; // 顔を画面の少し上に置く
      eye2.y -= drop; look2.y -= drop;
      eye.lerp(eye2, close); look.lerp(look2, close);
    }
    put();
  }

  function resize() {
    ratio = sharper || Math.min(devicePixelRatio || 1, LEVELS[level].ratio[light ? 0 : 1]);
    const w = innerWidth, h = innerHeight;
    aspect = w / h; camera.aspect = aspect; camera.updateProjectionMatrix();
    gl.setPixelRatio(ratio); gl.setSize(w, h, false);
    const q = Math.min(1, ratio * (wall.visible ? 0.85 : LEVELS[level].plate || (light ? 0.42 : 0.6))); plate.setSize(Math.round(w * q), Math.round(h * q)); seen.x = 1e9;
  }
  if (LEVELS[level].thin) thinOut(true);
  resize();

  const ray = new T.Vector3();
  // 揺れている竹から見た位置に直す
  const local = (p) => {
    const a = -swing.rotation.z, c = Math.cos(a), s = Math.sin(a), x = p.x - swing.position.x, y = p.y - BAMBOO.bottom;
    return { x: (x * c - y * s) / size, y: (x * s + y * c) / size + BAMBOO.bottom, z: p.z / size };
  };
  return {
    plant, slice, pose, resize, camera, aim, setStage, house, readyHouse,
    height: () => worldY(cur, cur.faceY), prepareGather, gather,
    turn(k) { cur.group.rotation.y = cur.turnTo * ease(clamp(k)); },
    raise(y) { whole.position.y = y - BAMBOO.bottom; },
    sway: lean,
    // 斬り終えた竹を、横の置き場所へ
    stow(slot, k) { const q = ease(clamp(k)); cur.group.position.set(SLOT[slot][0] * q / size, 0, SLOT[slot][1] * q / size); if (k >= 1) free(cur); },
    clear() { for (const s of stumps) s.group.visible = false; base.visible = false; uFoot.value = 1.35; upper.visible = chips.visible = false; lean(0); if (wall.visible) house(null); },
    // 画面の点を、竹の軸を通る正面の面へ
    toWorld(px, py) {
      ray.set(px / innerWidth * 2 - 1, 1 - py / innerHeight * 2, 0.5).unproject(camera).sub(camera.position);
      const k = -camera.position.z / ray.z;
      return local({ x: camera.position.x + ray.x * k, y: camera.position.y + ray.y * k, z: 0 });
    },
    eye: () => local(camera.position),
    leaves(dt) {
      leafTime += dt; uTime.value = leafTime;
      flying.forEach((f, i) => {
        const y = 1 - ((f.y + leafTime * f.s * (1 + wind * 3)) % 1), t = leafTime * (1 + wind * 3) + f.w;
        const x = wind ? ((f.x - leafTime * (5 + f.w) + 6000) % 12) - 6 : f.x + Math.sin(t * 0.9) * 0.6;
        o.position.set(x, BAMBOO.bottom + y * 12, f.z);
        o.rotation.set(Math.sin(t * 1.3) * 0.9, t * 0.8, Math.sin(t * 0.9) * 0.8); o.scale.setScalar(0.8); o.updateMatrix();
        oneLeaf.setMatrixAt(i, o.matrix);
      });
      oneLeaf.instanceMatrix.needsUpdate = true;
    },
    render() { paintFar(); gl.render(scene, camera); },
    // 共有する絵を撮る間だけ、細かく描く
    sharp(draw) { sharper = Math.max(ratio, Math.min(3, 1080 / innerWidth)); resize(); paintFar(); gl.render(scene, camera); draw(); sharper = 0; resize(); paintFar(); gl.render(scene, camera); },
    // 重い端末では、描く細かさを落とす
    get level() { return level; },
    setLevel(n) { if (n < 0 || n >= LEVELS.length || n === level) return false; level = n; thinOut(!!LEVELS[n].thin); resize(); return true; },
    // 描く仕組みが端末に取り上げられ、戻ってきたとき
    revive() { seen.x = 1e9; resize(); },
    // 最初の一太刀で止まらないよう、全部の部品を先に一度描いておく
    warm() {
      wall.visible = true;
      const was = [upper, chips, base, fx].map((m) => m.visible);
      upper.visible = chips.visible = base.visible = fx.visible = true;
      gl.compile(scene, camera); paintFar(); gl.render(scene, camera);
      gl.compile(far, camera); wall.visible = false; seen.x = 1e9;
      [upper, chips, base, fx].forEach((m, i) => { m.visible = was[i]; });
    },
  };
}
