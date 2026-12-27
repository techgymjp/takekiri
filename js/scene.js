// 見た目。竹の切り口は絵を使わず、筒・節・斬った面の位置から1点ずつ計算して塗る。
import * as T from '../vendor/three.slim.js';
import { BAMBOO, VIEW, TIME } from './config.js';
import { INNER, outerRadius, nodeHeight, planeHeight, slope } from './bamboo.js';

const MAX = 6, MIST = '#d3e0cd';
const ease = (k) => k * k * (3 - 2 * k), out = (k) => 1 - (1 - k) ** 3;
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));

const HEAD = `
  uniform vec4 uCut; uniform float uSide; uniform vec4 uNodes[${MAX}]; varying vec3 vP;
  float planeY(vec3 p){ return (uCut.w - uCut.x*p.x - uCut.z*p.z) / uCut.y; }
  float rimY(int i, vec3 p){ return uNodes[i].x + uNodes[i].y*p.x + uNodes[i].z*p.z; }
  float nodeY(int i, vec3 p){ return rimY(i,p) - ${BAMBOO.nodeCup.toFixed(3)}*max(0.0, 1.0 - dot(p.xz,p.xz)/${(INNER * INNER).toFixed(5)}); }
  float hash(vec2 p){ return fract(sin(dot(p, vec2(12.9898,78.233)))*43758.5453); }
  float noise(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f);
    return mix(mix(hash(i),hash(i+vec2(1,0)),f.x), mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x), f.y); }
`;
const VERT = `varying vec3 vP; varying vec3 vN; varying vec3 vV;
  void main(){ vP=position; vec4 m=modelViewMatrix*vec4(position,1.0); vN=normalMatrix*normal; vV=-m.xyz; gl_Position=projectionMatrix*m; }`;

// 竹の皮
const SKIN = `precision highp float; ${HEAD} varying vec3 vN; varying vec3 vV;
  void main(){
    if (uSide*(vP.y-planeY(vP)) > 0.0) discard;
    vec3 n=normalize(vN), v=normalize(vV);
    float a=atan(vP.z,vP.x);
    float streak=noise(vec2(a*26.0, vP.y*0.35))*0.6 + noise(vec2(a*70.0, vP.y*0.8))*0.4;
    vec3 col=mix(vec3(0.17,0.46,0.20), vec3(0.42,0.66,0.27), 0.25+0.6*streak);
    float seg=0.0;
    for(int i=0;i<${MAX};i++){ float h=vP.y-rimY(i,vP);
      col=mix(col, vec3(0.86,0.93,0.80), 0.75*smoothstep(-0.62,-0.24,h)*(1.0-smoothstep(-0.24,-0.2,h)));
      col=mix(col, vec3(0.20,0.33,0.13), 0.75*exp(-pow((h+0.1)/0.035,2.0)));
      col=mix(col, vec3(0.62,0.72,0.36), 0.5*exp(-pow(h/0.06,2.0))); }
    float side=dot(n, normalize(vec3(-0.62,0.42,0.66)));
    float light=0.42+0.68*clamp(side*0.6+0.4,0.0,1.0);
    col*=light;
    col+=vec3(1.0,0.97,0.82)*0.34*pow(max(0.0,dot(n,normalize(normalize(vec3(-0.7,0.25,0.66))+v))),26.0);
    float rim=pow(1.0-max(0.0,dot(n,v)),3.0); col=mix(col, vec3(0.80,0.90,0.74), rim*0.55);
    gl_FragColor=vec4(col,1.0);
  }`;

// 筒の内側と節の板。口から入る光が、奥ほど届かない
const INSIDE = `precision highp float; ${HEAD} varying vec3 vN; varying vec3 vV; uniform float uFloor;
  void main(){
    float deep=planeY(vP)-vP.y; if (deep < -1.5*fwidth(deep)) discard; deep=max(deep,0.0);
    float shut=0.0;
    if (uFloor<0.5) for(int i=0;i<${MAX};i++) if (uNodes[i].w>0.5 && vP.y<nodeY(i,vP)) shut=1.0;
    float light=exp(-deep*mix(0.5,0.9,shut))*mix(1.0,0.34,shut);
    if (uFloor>0.5 && uNodes[int(uFloor)-1].w<0.5) light*=0.6;
    float r=length(vP.xz)/${INNER.toFixed(4)};
    float grain=noise(vP.xz*vec2(9.0,9.0))*0.5+noise(vec2(atan(vP.z,vP.x)*18.0,vP.y*0.8))*0.5;
    vec3 col=mix(vec3(0.90,0.83,0.62), vec3(0.97,0.92,0.75), grain);
    if (uFloor>0.5) col=mix(vec3(0.93,0.87,0.66),vec3(0.99,0.95,0.80),grain)*(1.0-0.28*smoothstep(0.72,1.0,r));
    vec3 dark=vec3(0.13,0.075,0.04);
    gl_FragColor=vec4(mix(dark,col,clamp(light,0.0,1.0)),1.0);
  }`;

// 切り口。面の上の点が、筒の輪の中か、節の板の中かを計算して塗る。どちらでもなければ穴
const CAP = `precision highp float; ${HEAD} uniform float uHole; varying vec3 vN; varying vec3 vV;
  void main(){
    float r=length(vP.xz), R=1.0;
    for(int i=0;i<${MAX};i++){ float h=vP.y-rimY(i,vP); R+=0.075*exp(-pow(h/0.075,2.0))+0.05*exp(-pow((h+0.2)/0.05,2.0))-0.025*exp(-pow((h-0.25)/0.16,2.0)); }
    float px=fwidth(r)+1e-5;
    float wall=smoothstep(-px,px,r-${INNER.toFixed(4)});
    float plate=0.0;
    for(int i=0;i<${MAX};i++){ float d=abs(vP.y-nodeY(i,vP))-${(BAMBOO.nodeThick / 2).toFixed(4)}; float w=fwidth(d)+1e-5; plate=max(plate,1.0-smoothstep(-w,w,d)); }
    float solid=max(wall,plate)*(1.0-smoothstep(-px,px,r-R));
    float a=atan(vP.z,vP.x), t=clamp((r-${INNER.toFixed(4)})/${BAMBOO.wall.toFixed(4)},0.0,1.0);
    vec3 col=vec3(0.995,0.965,0.845);
    float dots=smoothstep(0.62,0.85,noise(vec2(a*44.0, r*46.0)))*(0.05+0.26*t);
    col=mix(col, vec3(0.72,0.66,0.40), dots*wall);
    col=mix(col, vec3(0.985,0.94,0.79), plate*(1.0-wall));
    col=mix(col, vec3(0.70,0.80,0.44), smoothstep(R-0.075,R-0.03,r));
    col=mix(col, vec3(0.22,0.47,0.20), smoothstep(R-0.035,R-0.015,r));
    if (uHole>0.5 && r<R) { col=mix(vec3(0.16,0.10,0.05),col,solid); solid=1.0; }
    gl_FragColor=vec4(col,solid);
  }`;

function grid(cols, rows, at) {
  const g = new T.BufferGeometry(), pos = new Float32Array((cols + 1) * (rows + 1) * 3), idx = [];
  for (let j = 0, k = 0; j <= rows; j++) for (let i = 0; i <= cols; i++, k += 3) pos.set(at(i, j), k);
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
    const a = j * (cols + 1) + i, b = a + 1, c = a + cols + 1, d = c + 1;
    idx.push(a, c, b, b, c, d);
  }
  g.setAttribute('position', new T.BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

function rand(seed) { return () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; }; }

function paint(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'));
  const t = new T.CanvasTexture(c);
  t.colorSpace = T.SRGBColorSpace;
  return t;
}

export function createStage(canvas, light) {
  const gl = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  const scene = new T.Scene(), camera = new T.PerspectiveCamera(VIEW.fov, 1, 0.5, 90);
  scene.background = new T.Color(MIST);
  scene.fog = new T.Fog(MIST, 20, 46);
  let ratio = Math.min(devicePixelRatio || 1, light ? 1.5 : 2);
  const segs = light ? 40 : 64;

  /* ---- 竹林 ---- */
  const rnd = rand(4321);
  const back = new T.Mesh(new T.PlaneGeometry(90, 60), new T.MeshBasicMaterial({ fog: false, depthWrite: false, map: paint(256, 256, (c) => {
    const g = c.createLinearGradient(0, 0, 0, 256);
    g.addColorStop(0, '#9dbf9b'); g.addColorStop(0.36, '#e4ebcf'); g.addColorStop(0.5, '#f1efd8'); g.addColorStop(0.63, MIST); g.addColorStop(1, MIST);
    c.fillStyle = g; c.fillRect(0, 0, 256, 256);
    const s = c.createRadialGradient(108, 100, 4, 108, 100, 60);
    s.addColorStop(0, 'rgba(255,247,214,.95)'); s.addColorStop(1, 'rgba(255,247,214,0)');
    c.fillStyle = s; c.fillRect(0, 0, 256, 256);
  }) }));
  back.position.set(0, 4, -44);
  scene.add(back);

  scene.add(new T.HemisphereLight('#f4f7dc', '#55704a', 2.2));
  const sun = new T.DirectionalLight('#fff2cf', 1.7);
  sun.position.set(-6, 8, 5);
  scene.add(sun);

  const pole = new T.CylinderGeometry(1, 1, 1, 8, 1, true);
  const ring = new T.CylinderGeometry(1.1, 1.1, 0.12, 8, 1, true);
  const count = light ? 34 : 52, gaps = 6, o = new T.Object3D(), tint = new T.Color();
  const poles = new T.InstancedMesh(pole, new T.MeshLambertMaterial({ color: '#ffffff' }), count);
  const rings = new T.InstancedMesh(ring, new T.MeshLambertMaterial({ color: '#cfe0b0' }), count * gaps);
  for (let i = 0; i < count; i++) {
    const z = -5 - 28 * (i / count) ** 0.8 - rnd() * 2, wide = 2.6 + (-z) * 0.42;
    let x = (rnd() * 2 - 1) * wide; if (Math.abs(x) < 1.7) x += Math.sign(x || 1) * 1.9;
    const r = 0.22 + rnd() * 0.24, lean = (rnd() - 0.5) * 0.09;
    o.position.set(x, 7, z); o.rotation.set(0, 0, lean); o.scale.set(r, 26, r); o.updateMatrix();
    poles.setMatrixAt(i, o.matrix);
    poles.setColorAt(i, tint.set(['#5f9450', '#4f8548', '#7ba65a', '#6b9a4c'][i % 4]));
    const from = rnd() * 2;
    for (let k = 0; k < gaps; k++) {
      const y = -4 + from + k * 2.6;
      o.position.set(x - Math.sin(lean) * (y - 7), y, z); o.scale.set(r, 1, r); o.updateMatrix();
      rings.setMatrixAt(i * gaps + k, o.matrix);
    }
  }
  scene.add(poles, rings);

  const leaf = (c, x, y, a, l, color) => {
    c.save(); c.translate(x, y); c.rotate(a); c.fillStyle = color; c.beginPath(); c.moveTo(0, 0);
    c.quadraticCurveTo(l * 0.35, -l * 0.13, l, 0); c.quadraticCurveTo(l * 0.35, l * 0.11, 0, 0); c.fill(); c.restore();
  };
  const spray = paint(256, 256, (c) => {
    const r = rand(77);
    for (let i = 0; i < 46; i++) leaf(c, 128 + (r() - 0.5) * 130, 56 + r() * 90, 0.5 + r() * 2.1, 50 + r() * 52, ['#5c9447', '#7fb055', '#48803d', '#9cc268'][i % 4]);
  });
  const crowns = light ? 18 : 30;
  const crown = new T.InstancedMesh(new T.PlaneGeometry(5, 5), new T.MeshBasicMaterial({ map: spray, alphaTest: 0.5, side: T.DoubleSide }), crowns);
  for (let i = 0; i < crowns; i++) {
    const z = -4 - rnd() * 18, high = VIEW.height / 2 - z * 0.24;
    o.position.set((rnd() * 2 - 1) * (3.2 - z * 0.42), high + rnd() * 2.4 - 0.2, z);
    o.rotation.set(0, 0, (rnd() - 0.5) * 0.9); o.scale.setScalar(0.75 + rnd() * 0.7); o.updateMatrix();
    crown.setMatrixAt(i, o.matrix);
  }
  scene.add(crown);

  const ground = new T.Mesh(new T.PlaneGeometry(90, 60), new T.MeshBasicMaterial({ map: paint(512, 512, (c) => {
    c.fillStyle = '#87a05f'; c.fillRect(0, 0, 512, 512);
    const r = rand(99);
    for (let i = 0; i < 2600; i++) leaf(c, r() * 512, r() * 512, r() * 6.3, 3 + r() * 5, ['#7c9852', '#93a864', '#a3ab6c', '#768f4e', '#b0ad74'][i % 5]);
    const s = c.createRadialGradient(256, 358, 3, 256, 358, 24);
    s.addColorStop(0, 'rgba(38,52,24,.8)'); s.addColorStop(1, 'rgba(38,52,24,0)');
    c.fillStyle = s; c.fillRect(0, 0, 512, 512);
  }) }));
  ground.rotation.x = -Math.PI / 2;
  ground.position.set(0, BAMBOO.bottom, -12);
  scene.add(ground);

  // 舞い落ちる葉。指が触れている間は止まる
  const fallers = light ? 9 : 16;
  const oneLeaf = new T.InstancedMesh(new T.PlaneGeometry(0.5, 0.5), new T.MeshBasicMaterial({ side: T.DoubleSide, alphaTest: 0.5,
    map: paint(64, 64, (c) => leaf(c, 2, 32, 0, 60, '#a9bf5c')) }), fallers);
  oneLeaf.frustumCulled = false;
  const flying = Array.from({ length: fallers }, () => ({ x: (rnd() - 0.5) * 9, z: -5 + rnd() * 5.5, y: rnd(), s: 0.045 + rnd() * 0.04, w: rnd() * 6 }));
  scene.add(oneLeaf);

  /* ---- 斬る竹 ---- */
  const nodes = Array.from({ length: MAX }, () => new T.Vector4(-99, 0, 0, 0));
  const cut = new T.Vector4(0, 1, 0, 99);
  const mat = (fragmentShader, more = {}, opt = {}) => new T.ShaderMaterial({ vertexShader: VERT, fragmentShader,
    uniforms: { uCut: { value: cut }, uNodes: { value: nodes }, uSide: { value: 1 }, ...more }, ...opt });
  const stump = new T.Group(), upper = new T.Group(), whole = new T.Group();
  whole.add(stump, upper);
  scene.add(whole);
  const empty = () => new T.BufferGeometry();
  const capOpt = { transparent: true, side: T.DoubleSide, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 };
  const skinA = new T.Mesh(empty(), mat(SKIN)), skinB = new T.Mesh(empty(), mat(SKIN, { uSide: { value: -1 } }));
  const snug = INNER / Math.cos(Math.PI / segs) + 0.004; // 多角形の辺が切り口の穴の内側に出ないように
  const tube = new T.Mesh(grid(segs, 1, (i, j) => {
    const a = i / segs * Math.PI * 2; return [Math.cos(a) * snug, j ? BAMBOO.top : BAMBOO.bottom - 6, Math.sin(a) * snug];
  }), mat(INSIDE, { uFloor: { value: 0 } }, { side: T.DoubleSide }));
  const floors = nodes.map((_, i) => new T.Mesh(empty(), mat(INSIDE, { uFloor: { value: i + 1 } }, { side: T.DoubleSide })));
  const capA = new T.Mesh(empty(), mat(CAP, { uHole: { value: 0 } }, capOpt)), capB = new T.Mesh(capA.geometry, mat(CAP, { uHole: { value: 1 } }, capOpt));
  stump.add(skinA, tube, ...floors, capA);
  upper.add(skinB, capB);
  for (const m of [...stump.children, ...upper.children]) m.frustumCulled = false;
  const setGeo = (m, g) => { m.geometry.dispose(); m.geometry = g; };

  let current = null, plane = null, turnTo = 0, way = 1, low = 0, faceY = 0;

  function plant(bamboo) {
    current = bamboo; plane = null;
    nodes.forEach((v, i) => { const n = bamboo.nodes[i]; if (n) v.set(n.y, n.tx, n.tz, 0); else v.set(-99, 0, 0, 0); });
    // 節の傾きに合わせて、輪の列も傾ける
    const rowsOf = [[() => BAMBOO.bottom - 6]];
    for (const n of bamboo.nodes) rowsOf.push([-0.36, -0.27, -0.23, -0.2, -0.17, -0.13, -0.09, -0.05, -0.02, 0.02, 0.05, 0.09, 0.14, 0.22, 0.34, 0.5].map((d) => (x, z) => n.y + n.tx * x + n.tz * z + d));
    rowsOf.push([() => BAMBOO.top]);
    const rows = rowsOf.flat();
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
    setGeo(skinA, g); skinB.geometry.dispose(); skinB.geometry = g;
    floors.forEach((m, i) => {
      const n = bamboo.nodes[i]; m.visible = !!n; if (!n) return;
      setGeo(m, grid(segs, 6, (c, j) => {
        const a = c / segs * Math.PI * 2, r = snug * j / 6, x = Math.cos(a) * r, z = Math.sin(a) * r;
        return [x, nodeHeight(n, x, z) + BAMBOO.nodeThick / 2, z];
      }));
    });
    cut.set(0, 1, 0, 99); // 斬る前は、全部が下の竹
    upper.visible = capA.visible = false;
    stump.rotation.set(0, 0, 0);
  }

  function slice(p, crossed) {
    plane = p;
    cut.set(p.x, p.y, p.z, p.d);
    nodes.forEach((v, i) => { v.w = crossed.includes(current.nodes[i]) ? 1 : 0; });
    const s = 1.25;
    const g = grid(1, 1, (i, j) => { const x = (i * 2 - 1) * s, z = (j * 2 - 1) * s; return [x, planeHeight(p, x, z), z]; });
    capA.geometry.dispose(); capA.geometry = capB.geometry = g;
    upper.visible = capA.visible = true;
    way = p.x >= 0 ? 1 : -1;          // 低いほうへすべる
    const psi = Math.atan2(p.x, p.z);
    turnTo = -psi + way * Math.PI * 2; // 遠回りして、顔は最後に見せる
    faceY = p.d / p.y;
    low = faceY - Math.abs(p.x) / p.y;
    pose(0);
  }

  // 斬ってからの秒数で、上の竹を動かす
  function pose(t) {
    const nudge = 0.13 * out(clamp(t / 0.07)), k = Math.max(0, (t - TIME.beat) / TIME.fall);
    const steep = Math.abs(plane.x) / plane.y, drop = low - BAMBOO.bottom, side = 1.75;
    const slid = Math.min(drop, side * steep), part = clamp(0.75 - 0.35 * (1 - slid / drop), 0.4, 0.75);
    let x, y;
    if (k <= part) { const q = (k / part) ** 2; x = side * q; y = -slid * q; }
    else {
      const q = (k - part) / (1 - part); x = side + (side * 1.1) * (k - part);
      y = -slid - (drop - slid) * (0.45 * q + 0.55 * q * q);
      if (k > 1) { y = -drop + 0.5 * Math.sin(Math.min(1, (k - 1) * 1.6) * Math.PI) * 0.5; }
    }
    const lean = 0.1 * Math.min(k, 1) ** 2 + (k > 1 ? 1.5 * (k - 1) ** 1.5 : 0);
    const c = Math.cos(lean * way), s = Math.sin(lean * way);
    // 切り口の低い端を中心に傾ける
    const px = way, py = low;
    upper.rotation.z = -lean * way;
    upper.position.set(way * (x + nudge * plane.y) + px - (px * c + py * s), y - nudge * Math.abs(plane.x) + py - (-px * s + py * c), 0);
    if (k > 3) upper.visible = false;
  }

  /* ---- カメラ ---- */
  const eye = new T.Vector3(), look = new T.Vector3(), eye2 = new T.Vector3(), look2 = new T.Vector3();
  let aspect = 1;
  const tan = Math.tan(VIEW.fov * Math.PI / 360);
  function aim(close, zoom = 1) {
    const far = Math.max(VIEW.height / 2 / tan, VIEW.width / 2 / tan / aspect) / BAMBOO.thickness;
    eye.set(0, VIEW.eye, far); look.set(0, VIEW.look, 0);
    if (close > 0) {
      const e = VIEW.faceLift * Math.PI / 180, th = Math.atan(slope(plane));
      const tall = Math.max(1.2, 2 / Math.cos(th) * Math.sin(th + e));
      const dist = Math.max((tall + 0.9) / 2 / tan / 0.62, (2 + VIEW.facePad) / 2 / tan / aspect) * zoom;
      eye2.set(0, faceY + Math.sin(e) * dist, Math.cos(e) * dist);
      look2.set(0, faceY, 0);
      const drop = 0.075 * 2 * tan * dist; // 顔を画面の少し上に置く
      eye2.y -= drop; look2.y -= drop;
      eye.lerp(eye2, close); look.lerp(look2, close);
    }
    camera.position.copy(eye); camera.lookAt(look);
  }

  function resize() {
    const w = innerWidth, h = innerHeight;
    aspect = w / h; camera.aspect = aspect; camera.updateProjectionMatrix();
    gl.setPixelRatio(ratio); gl.setSize(w, h, false);
  }
  resize();

  const ray = new T.Vector3();
  let leafTime = 0;
  return {
    plant, slice, pose, resize, camera,
    aim,
    turn(k) { stump.rotation.y = turnTo * ease(clamp(k)); },
    raise(y) { whole.position.y = y; },
    // 画面の点を、竹の軸を通る正面の面へ
    toWorld(px, py) {
      ray.set(px / innerWidth * 2 - 1, 1 - py / innerHeight * 2, 0.5).unproject(camera).sub(camera.position);
      const k = -camera.position.z / ray.z;
      return { x: camera.position.x + ray.x * k, y: camera.position.y + ray.y * k, z: 0 };
    },
    eye: () => camera.position,
    leaves(dt) {
      leafTime += dt;
      flying.forEach((f, i) => {
        const y = 1 - ((f.y + leafTime * f.s) % 1), t = leafTime + f.w;
        o.position.set(f.x + Math.sin(t * 0.9) * 0.6, BAMBOO.bottom + y * 12, f.z);
        o.rotation.set(Math.sin(t * 1.3) * 0.9, t * 0.8, Math.sin(t * 0.9) * 0.8); o.scale.setScalar(0.8); o.updateMatrix();
        oneLeaf.setMatrixAt(i, o.matrix);
      });
      oneLeaf.instanceMatrix.needsUpdate = true;
    },
    render() { gl.render(scene, camera); },
    // 重い端末では、描く細かさを落とす
    lighter() { if (ratio <= 1) return false; ratio = Math.max(1, ratio - 0.25); resize(); return true; },
    // 最初の一太刀で止まらないよう、全部の部品を先に一度描いておく
    warm() { upper.visible = capA.visible = true; gl.compile(scene, camera); gl.render(scene, camera); },
  };
}
