// 光線與材質。全屋的光事先算好（tools/bake 產生 assets/ 裡的檔案），遊戲只負責把每盞燈、天光各自乘上現在的亮度，
// 所以開關燈、日夜都能即時變化，手機也不必即時計算十幾盞燈。
//   牆、地板、天花板：讀光線貼圖（LMAP）    家具：每個頂點存著算好的光（BAKED）    會動的東西：用所在位置的亮度（其餘）
// 六種光：主燈、玄關燈、廚房燈、走廊燈（沒有牆的大空間要分開算）、天光、環境光。
import { THREE } from './core.js';

export const ROOM_MAX = 13, RECT_MAX = 14;
const v4 = () => new THREE.Vector4();
const one = (r, g, b, a) => { const t = new THREE.DataTexture(new Uint8Array([r, g, b, a]), 1, 1); t.needsUpdate = true; return t; };
// 所有材質共用同一份數值，改一次就全部生效
export const G = {
  uRooms: { value: Array.from({ length: ROOM_MAX }, v4) },          // 每個房間看得到的四組燈，各自開多亮
  uSelf: { value: new Float32Array(ROOM_MAX).fill(1) },             // 每個房間自己的燈亮不亮（燈泡用）
  uRects: { value: Array.from({ length: RECT_MAX }, v4) },
  uRectRoom: { value: new Float32Array(RECT_MAX).fill(12) },
  uLampCol: { value: new THREE.Color(1, 0.92, 0.79) }, uDayCol: { value: new THREE.Color(1, 0.97, 0.9) }, uSunCol: { value: new THREE.Color(1, 0.9, 0.7) }, uAmbCol: { value: new THREE.Color(0.3, 0.3, 0.32) },
  uInDay: { value: new THREE.Color(1, 0.97, 0.9) }, uInSun: { value: new THREE.Color(1, 0.9, 0.7) }, uInAmb: { value: new THREE.Color(0.3, 0.3, 0.32) },   // 屋子裡面的光：主人睡著時換成紫色
  uShrine: { value: new THREE.Vector4(-9.45, 1.55, -6.6, 0) },      // 神明桌的紅光：位置、現在多亮
  uFogCol: { value: new THREE.Color(0.8, 0.85, 0.9) }, uFogDen: { value: 0.004 },
  uLmA: { value: one(110, 0, 0, 255) }, uLmB: { value: one(60, 150, 0, 255) },          // 還沒載入前先給平均亮度
  uPrA: { value: one(110, 0, 0, 0) }, uPrB: { value: one(70, 170, 0, 255) }, uPrBox: { value: new THREE.Vector4(-41, -22.4, 1 / 62, 1 / 46.6) },
  uDetail: { value: null }, uEnv: { value: null }, uTime: { value: 0 }, uDim: { value: 1 },
};
export const RANGE = { lamp: 2.5, day: 5 };   // 烘焙檔的 1.0 代表多亮（要和 tools/bake 一致）

// ---------- 紋路：木紋、布紋、斑點、編織各一個通道，全部材質共用一張小圖 ----------
function makeDetail() {
  const S = 256, d = new Uint8Array(S * S * 4), R = new Float32Array(65536);
  for (let i = 0, s = 7; i < 65536; i++) { s = (s * 1664525 + 1013904223) >>> 0; R[i] = s / 4294967296; }
  const noise = (x, y, px, py) => {   // 會無縫接起來的亂數
    const X = Math.floor(x), Y = Math.floor(y), fx = x - X, fy = y - Y, ux = fx * fx * (3 - 2 * fx), uy = fy * fy * (3 - 2 * fy);
    const at = (a, b) => R[(((a % px) + px) % px * 311 + ((b % py) + py) % py * 1723) & 65535];
    const a = at(X, Y), b = at(X + 1, Y), c = at(X, Y + 1), e = at(X + 1, Y + 1);
    return a + (b - a) * ux + (c - a) * uy + (a - b - c + e) * ux * uy;
  };
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const u = x / S, v = y / S, k = (y * S + x) * 4;
    const warp = noise(u * 3, v * 3, 3, 3) * 2.2;
    const wood = 0.5 * noise(u * 2, v * 22 + warp, 2, 22) + 0.32 * noise(u * 5, v * 58 + warp, 5, 58) + 0.18 * noise(u * 14, v * 110, 14, 110);
    const weft = 0.5 + 0.5 * Math.sin(u * Math.PI * 64), warpT = 0.5 + 0.5 * Math.sin(v * Math.PI * 64);
    const cloth = 0.62 + 0.26 * ((Math.floor(u * 32) + Math.floor(v * 32)) % 2 ? weft : warpT) + 0.2 * noise(u * 9, v * 9, 9, 9);
    const speck = 0.72 + 0.4 * (noise(u * 12, v * 12, 12, 12) - 0.5) + 0.42 * (noise(u * 70, v * 70, 70, 70) - 0.5);
    const strand = Math.abs(Math.sin((Math.floor(v * 16) % 2 ? u + 0.03125 : u) * Math.PI * 16)) * 0.5 + Math.abs(Math.sin(v * Math.PI * 16)) * 0.35 + 0.2 * noise(u * 40, v * 40, 40, 40);
    d[k] = 255 * Math.min(1, 0.42 + wood * 0.72); d[k + 1] = 255 * Math.min(1, cloth); d[k + 2] = 255 * Math.min(1, Math.max(0, speck)); d[k + 3] = 255 * Math.min(1, 0.35 + strand * 0.65);
  }
  const t = new THREE.DataTexture(d, S, S);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true;
  return t;
}
G.uDetail.value = makeDetail();

// ---------- 反光用的環境：一個有窗有燈的小房間，拍成六面圖，讓漆器、瓷器、銅器有亮點 ----------
export function makeEnv(renderer) {
  const s = new THREE.Scene(), basic = c => new THREE.MeshBasicMaterial({ color: c, side: THREE.DoubleSide });
  const wall = (w, h, x, y, z, rx, ry, c, k = 1) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), basic(new THREE.Color(c).multiplyScalar(k))); m.position.set(x, y, z); m.rotation.set(rx, ry, 0); s.add(m); };
  wall(20, 20, 0, -4, 0, -Math.PI / 2, 0, 0x8a6a4a, 0.55); wall(20, 20, 0, 5, 0, Math.PI / 2, 0, 0xe8dcc6, 0.75);
  for (const [x, z, ry] of [[0, -9, 0], [0, 9, 0], [-9, 0, Math.PI / 2], [9, 0, Math.PI / 2]]) wall(20, 10, x, 1, z, 0, ry, 0xd9cdb4, 0.6);
  for (const [x, z, ry] of [[-3.6, -8.8, 0], [3.2, -8.8, 0], [-8.8, 2, Math.PI / 2], [8.8, -2, Math.PI / 2], [1, 8.8, 0]]) wall(3.4, 3.6, x, 1.9, z, 0, ry, 0xf4f8ff, 3.2);
  for (const [x, z] of [[-3, -2], [3, 3]]) wall(1.7, 1.7, x, 4.8, z, Math.PI / 2, 0, 0xffe8bd, 7);
  const rt = new THREE.WebGLCubeRenderTarget(128, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
  const tm = renderer.toneMapping; renderer.toneMapping = THREE.NoToneMapping;
  new THREE.CubeCamera(0.1, 50, rt).update(renderer, s);
  renderer.toneMapping = tm;
  s.traverse(o => { o.geometry?.dispose(); o.material?.dispose(); });
  G.uEnv.value = rt.texture;
}

// ====================================================================
// 材質
// ====================================================================
const VERT = `
attribute vec4 aCol; attribute vec4 aMat; attribute vec2 aUv;
#ifdef BAKED
attribute vec4 aL0; attribute vec4 aL1;
#endif
#ifdef LMAP
attribute vec4 aLm;
#endif
uniform vec4 uRooms[ROOM_MAX]; uniform float uSelf[ROOM_MAX]; uniform vec4 uRects[RECT_MAX]; uniform float uRectRoom[RECT_MAX];
uniform sampler2D uPrA, uPrB; uniform vec4 uPrBox;
centroid varying vec3 vCol; centroid varying vec4 vMat; varying vec2 vUv2; centroid varying vec3 vN; varying vec3 vW; centroid varying vec4 vE;
#ifdef LMAP
centroid varying vec2 vLm; varying vec4 vOn;
#endif
int roomOf(vec2 p) {
  for (int i = 0; i < RECT_MAX; i++) { vec4 r = uRects[i]; if (p.x >= r.x && p.x < r.y && p.y >= r.z && p.y < r.w) return int(uRectRoom[i] + 0.5); }
  return ROOM_MAX - 1;
}
void main() {
  mat4 mm = modelMatrix;
  vec3 objN = normal.xyz;
  #ifdef USE_INSTANCING
  mm = modelMatrix * instanceMatrix;
  #endif
  vec4 wp = mm * vec4(position, 1.0);
  vec3 c = aCol.rgb;
  #ifdef USE_INSTANCING_COLOR
  c *= instanceColor.rgb;
  #endif
  vCol = c * c * (c * 0.305306011 + 0.682171111) + c * 0.012522878;   // sRGB → 線性
  vUv2 = aUv; vW = wp.xyz;
  mat3 m3 = mat3(mm);
  vec3 sc = vec3(dot(m3[0], m3[0]), dot(m3[1], m3[1]), dot(m3[2], m3[2]));
  vN = m3 * (objN / sc);
  int room;
  #if defined(LMAP)
    room = int(aLm.z + 0.5); vLm = aLm.xy; vOn = uRooms[room];
    vE = vec4(0.0, 0.0, 0.0, aCol.a);
  #elif defined(BAKED)
    room = int(aL1.w * 255.0 + 0.5);
    vec4 l = aL0 * aL0 * LAMP_MAX;
    vE = vec4(dot(l, uRooms[room]), aL1.x * aL1.x * DAY_MAX, aL1.y, aCol.a);
  #else
    #ifdef SIDED
      vec2 at = wp.xz + normalize(vN).xz * 0.4; room = roomOf(at);   // 門扇：兩面各看自己那一間的光
    #else
      vec2 at = wp.xz; room = roomOf(mm[3].xz);
    #endif
    vec2 pu = (at - uPrBox.xy) * uPrBox.zw;
    vec4 l = texture2D(uPrA, pu); vec4 d = texture2D(uPrB, pu);
    vE = vec4(dot(l * l * LAMP_MAX, uRooms[room]), d.x * d.x * DAY_MAX, d.y, aCol.a);
  #endif
  float z = aMat.z * 255.0, isLamp = step(126.0, z);
  vMat = vec4(aMat.x, aMat.y, floor((z - isLamp * 127.5) / 7.96875 + 0.5), aMat.w * 2.0 * mix(1.0, uSelf[room], isLamp));   // 燈具跟著那間房的開關亮
  gl_Position = projectionMatrix * viewMatrix * wp;
}`;
const FRAG = `
uniform vec3 uLampCol, uDayCol, uSunCol, uAmbCol, uInDay, uInSun, uInAmb, uFogCol; uniform vec4 uShrine; uniform float uFogDen, uAlpha; uniform vec3 uTint;
uniform sampler2D uDetail; uniform samplerCube uEnv;
centroid varying vec3 vCol; centroid varying vec4 vMat; varying vec2 vUv2; centroid varying vec3 vN; varying vec3 vW; centroid varying vec4 vE;
#ifdef LMAP
uniform sampler2D uLmA, uLmB; centroid varying vec2 vLm; varying vec4 vOn;
#endif
#ifdef MAP
uniform sampler2D map;
#endif
#ifdef GHOST
uniform vec3 uGlow; uniform float uGhost, uSolid;
#endif
float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
// 磁磚、磚頭的縫：g＝縫寬（佔一格的比例）。離遠了自動糊掉，不會閃
float seams(vec2 q, vec2 g, out float near) {
  vec2 w = fwidth(q) + 1e-4, d = 0.5 - abs(fract(q) - 0.5);
  vec2 l = 1.0 - smoothstep(g, g + w, d);
  near = clamp(1.5 - max(w.x, w.y) * 2.5, 0.0, 1.0);
  return mix(g.x * 2.0 + g.y * 2.0, max(l.x, l.y), near);
}
void main() {
  vec3 N = normalize(vN);
  #ifdef DOUBLE
  if (!gl_FrontFacing) N = -N;
  #endif
  vec3 toCam = cameraPosition - vW; float dist = length(toCam); vec3 V = toCam / dist;
  float nv = clamp(dot(N, V), 0.0, 1.0);
  float type = vMat.z, rough = clamp(vMat.x, 0.06, 1.0), metal = vMat.y, emis = vMat.w;
  vec3 alb = vCol * uTint; float alpha = uAlpha;
  float near, sm;
  if (type > 11.5 && type < 12.5) {
    #ifdef MAP
    vec4 tx = texture2D(map, vUv2);
    alb *= tx.rgb;
    #ifdef CUTOUT
    if (tx.a < 0.5) discard;
    #endif
    #ifdef MAPGLOSS
    rough = clamp(rough * (1.5 - dot(tx.rgb, vec3(0.8))), 0.06, 1.0);
    #endif
    #endif
  } else if (type > 14.5) {   // 刺繡：布的顏色照舊，繡線從圖上來；金屬感只給繡線
    #ifdef MAP
    vec4 tx = texture2D(map, vUv2); float e = clamp(tx.a * 1.07 - 0.07, 0.0, 1.0);
    float weave = emis > 0.02 ? 1.0 : 0.6 + 0.55 * texture2D(uDetail, vUv2 * 5.0).g;   // 畫在臉上的（帶一點點自發光）沒有布紋
    alb = mix(alb * weave, tx.rgb * uTint, e); metal *= e; rough = mix(emis > 0.02 ? 0.5 : 0.88, rough, e);
    #endif
  } else if (type < 0.5) {}
  else if (type < 1.5) { float w = texture2D(uDetail, vUv2 * vec2(0.9, 2.6)).r; alb *= 0.62 + w * 0.56; rough += 0.12 * (1.0 - w); }
  else if (type < 2.5) { alb *= 0.6 + 0.55 * texture2D(uDetail, vUv2 * 5.0).g; }
  else if (type < 3.5) { alb *= 0.55 + 0.62 * texture2D(uDetail, vUv2 * 3.0).b; }
  else if (type < 4.5) { alb *= 0.45 + 0.72 * texture2D(uDetail, vUv2 * 4.0).a; }
  else if (type < 6.5) {   // 方磚；JADE 會夾雜幾塊玉綠色
    vec2 q = vUv2 / 0.15; float h = hash(floor(q)); sm = seams(q, vec2(0.018), near);
    if (type > 5.5) alb = mix(alb, vec3(0.30, 0.50, 0.38), step(0.62, h) * near + 0.38 * (1.0 - near));
    alb *= 1.0 + (h - 0.5) * 0.12 * near; alb = mix(alb, alb * 0.45 + vec3(0.12, 0.118, 0.105), sm); rough = mix(rough, 0.9, sm);
  } else if (type < 7.5) {   // 木板條
    vec2 q = vec2(vUv2.x / 0.9 + hash(vec2(floor(vUv2.y / 0.16), 3.0)), vUv2.y / 0.16); float h = hash(floor(vec2(0.0, q.y)));
    sm = seams(vec2(0.5, q.y), vec2(0.0, 0.03), near); float w = texture2D(uDetail, vUv2 * vec2(0.5, 1.6) + h).r;
    alb *= (0.7 + w * 0.42) * (1.0 + (h - 0.5) * 0.14 * near); alb *= 1.0 - sm * 0.55;
  } else if (type < 8.5) {   // 磚
    vec2 q = vUv2 / vec2(0.23, 0.075); q.x += 0.5 * mod(floor(q.y), 2.0); float h = hash(floor(q)); sm = seams(q, vec2(0.02, 0.06), near);
    alb *= 0.86 + 0.3 * h * near + 0.15 * (1.0 - near); alb *= 0.7 + 0.42 * texture2D(uDetail, vUv2 * 3.0).b; alb = mix(alb, vec3(0.45, 0.42, 0.37), sm);
  } else if (type < 9.5) {   // 屋瓦：一壟一壟
    vec2 q = vUv2 / vec2(0.26, 0.34); float h = hash(floor(q)); vec2 f = fract(q); vec2 w = fwidth(q); near = clamp(1.5 - max(w.x, w.y) * 2.5, 0.0, 1.0);
    float r1 = 0.62 + 0.5 * sin(f.x * 3.14159); float step1 = 1.0 - 0.45 * smoothstep(0.80, 0.98, f.y);
    alb *= mix(0.86, r1 * step1 * (0.86 + 0.28 * h), near);
  } else if (type < 10.5) {   // 小馬賽克
    vec2 q = vUv2 / 0.05; float h = hash(floor(q)); sm = seams(q, vec2(0.05), near);
    alb = mix(alb, h > 0.86 ? vec3(0.16, 0.33, 0.30) : h > 0.7 ? vec3(0.42, 0.56, 0.50) : alb, near); alb = mix(alb, vec3(0.45, 0.46, 0.43), sm); rough = mix(rough, 0.85, sm);
  } else if (type > 13.5) {   // 鏡面：淡淡的藍，帶幾道斜斜的亮光
    float s = vUv2.x * 0.9 + vUv2.y * 0.55 + dot(V.xz, vec2(0.35)); float b = smoothstep(0.02, 0.05, abs(fract(s * 1.7) - 0.36) - 0.07) * smoothstep(0.0, 0.03, abs(fract(s * 1.7) - 0.56) - 0.025);
    alb = mix(vec3(0.86, 0.93, 0.95), mix(vec3(0.36, 0.49, 0.54), vec3(0.56, 0.68, 0.72), smoothstep(-0.4, 0.5, vUv2.y)), b); metal = 0.25; rough = 0.12;
  } else if (type > 12.5) {   // 圍牆上的鏤空花磚
    vec2 q = vUv2 / 0.25, f = abs(fract(q) - 0.5); float w = max(fwidth(q.x), fwidth(q.y)); near = clamp(1.5 - w * 2.5, 0.0, 1.0);
    float hole = max(smoothstep(0.27 + w, 0.27 - w, length(f)), smoothstep(0.13 + w, 0.13 - w, length(f - 0.36))); sm = seams(q, vec2(0.02), near);
    alb = mix(alb, alb * 0.12, mix(0.35, hole, near)); alb = mix(alb, vec3(0.5, 0.47, 0.4), sm * near);
  } else {   // 石板
    vec2 q = vUv2 / vec2(0.6, 0.4); q.x += 0.37 * floor(q.y); float h = hash(floor(q)); sm = seams(q, vec2(0.016, 0.024), near);
    alb *= 0.86 + 0.26 * h * near; alb *= 0.66 + 0.48 * texture2D(uDetail, vUv2 * 1.7).b; alb = mix(alb, vec3(0.20, 0.20, 0.16), sm * 0.8);
  }
  float lamp, day, amb;
  #ifdef LMAP
    vec3 la = texture2D(uLmA, vLm).rgb, lb = texture2D(uLmB, vLm).rgb;
    la *= la; lamp = dot(vec4(la, lb.b * lb.b) * LAMP_MAX, vOn); day = lb.r * lb.r * DAY_MAX; amb = lb.g;
  #else
    lamp = vE.x; day = vE.y; amb = vE.z;
    #ifndef BAKED
      // 會動的東西：燈從上面照，天光斜斜進來，讓臉和身體有明暗
      lamp *= 0.72 + 0.34 * N.y + 0.1 * N.z; day *= 0.8 + 0.2 * N.y + 0.16 * N.x - 0.1 * N.z; amb *= 0.86 + 0.14 * N.y;
    #endif
  #endif
  float inside = step(abs(vW.x + 10.125), 23.37) * step(abs(vW.z - 3.75), 12.74) * step(vW.y, 3.5);   // 外牆中心線以內＝屋子裡
  vec3 E = uLampCol * lamp + mix(mix(uDayCol, uInDay, inside), mix(uSunCol, uInSun, inside), smoothstep(0.7, 2.2, day)) * day + mix(uAmbCol, uInAmb, inside) * amb;
  if (uShrine.w > 0.0) {   // 紅光只照得到客廳這一側，不會穿過後面的牆
    vec3 toL = uShrine.xyz - vW; float d2 = dot(toL, toL), far = 1.0 - smoothstep(16.0, 170.0, d2);
    float red = uShrine.w * far * (0.3 + 0.7 * max(0.0, dot(N, toL) / sqrt(d2 + 0.01))) / (0.5 + 0.16 * d2) * inside * step(-10.7, vW.x);
    E = E * vec3(1.0, 1.0 - 0.8 * min(1.0, red), 1.0 - 0.85 * min(1.0, red * 1.4)) + vec3(0.92, 0.02, 0.012) * red;   // 靠近神明桌，紫色讓位給紅色
  }
  E *= vE.w;
  vec3 col = alb * (1.0 - metal) * E;
  #ifdef SKIN
    col += alb * E * 0.22 * pow(1.0 - nv, 2.0);          // 皮膚、布料邊緣柔柔亮一圈
  #endif
  // 圓角比一個像素還細的地方，把反光抹開，邊緣才不會冒出一排白點
  vec3 nx = dFdx(N), ny = dFdy(N); float a2 = rough * rough; a2 = a2 * a2 + min(0.5 * (dot(nx, nx) + dot(ny, ny)), 0.25); rough = min(1.0, sqrt(sqrt(a2)));
  // 反光（簡化的能量守恆寫法，手機也跑得動）
  vec3 F0 = mix(vec3(0.04), alb, metal);
  vec4 r = rough * vec4(-1.0, -0.0275, -0.572, 0.022) + vec4(1.0, 0.0425, 1.04, -0.04);
  float a4 = min(r.x * r.x, exp2(-9.28 * nv)) * r.x + r.y;
  vec2 ab = vec2(-1.04, 1.04) * a4 + r.zw;
  vec3 R = reflect(-V, N);
  vec3 env = textureLod(uEnv, R, rough * 6.0).rgb;
  float lum = dot(E, vec3(0.3, 0.5, 0.2));
  col += env * (F0 * ab.x + ab.y) * mix(E, vec3(lum), 0.4) * (1.0 - 0.35 * rough);
  col += alb * emis;
  #ifdef GHOST
    float firm = smoothstep(0.62, 0.8, uSolid), rim = pow(1.0 - nv, 2.0 + firm * 1.4);   // 越實體，光邊越細
    col = mix(col, col * mix(0.82, 0.95, firm) + alb * uGlow * 0.12 + uGlow * (rim * 1.1 + 0.03 * (1.0 - firm)), uGhost);
    alpha *= mix(1.0, clamp(uSolid + rim * 0.7, 0.0, 1.0), uGhost);
  #endif
  float fog = 1.0 - exp(-uFogDen * uFogDen * dist * dist);
  col = mix(col, uFogCol, fog);
  gl_FragColor = vec4(col, alpha);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  gl_FragColor.rgb += (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) / 255.0;   // 暗部漸層不斷層
}`;
// mode：'map' 牆地板（讀光線貼圖）、'bake' 家具、'live' 會動的東西
export function material(mode = 'live', o = {}) {
  const defines = { ROOM_MAX, RECT_MAX, LAMP_MAX: RANGE.lamp.toFixed(1), DAY_MAX: RANGE.day.toFixed(1) };
  if (mode === 'map') defines.LMAP = 1;
  if (mode === 'bake') defines.BAKED = 1;
  if (o.map) defines.MAP = 1;
  if (o.gloss) defines.MAPGLOSS = 1;
  if (o.cutout) defines.CUTOUT = 1;
  if (o.double) defines.DOUBLE = 1;
  if (o.skin) defines.SKIN = 1;
  if (o.ghost) defines.GHOST = 1;
  if (o.sided) defines.SIDED = 1;
  const m = new THREE.ShaderMaterial({
    vertexShader: VERT, fragmentShader: FRAG, defines,
    side: o.double ? THREE.DoubleSide : THREE.FrontSide, transparent: !!o.transparent, depthWrite: o.depthWrite ?? !o.transparent,
  });
  m.uniforms = { ...G, uAlpha: { value: o.alpha ?? 1 }, uTint: { value: new THREE.Color(o.tint ?? 0xffffff) } };
  if (o.map) m.uniforms.map = { value: o.map };
  if (o.ghost) { m.uniforms.uGlow = { value: new THREE.Color(o.glow ?? 0xffd489) }; m.uniforms.uGhost = { value: o.ghost === true ? 1 : 0 }; m.uniforms.uSolid = { value: o.solid ?? 0.6 }; }
  m.userData = { mode, o };
  return m;
}
// 同一個材質的半透明版本，給「擋住鏡頭就淡出」用
export function fadeCopy(m) {
  if (m.userData?.fade) return m.userData.fade();
  if (!m.userData?.mode) { const c = m.clone(); c.transparent = true; c.depthWrite = false; return c; }
  const c = material(m.userData.mode, { ...m.userData.o, transparent: true, alpha: m.uniforms.uAlpha.value });
  c.uniforms.uTint = m.uniforms.uTint;
  if (m.uniforms.map) c.uniforms.map = m.uniforms.map;
  return c;
}
export const setAlpha = (m, a) => { if (m.uniforms?.uAlpha) m.uniforms.uAlpha.value = a; else m.opacity = a; };

// 半透明的人先畫一次深度，就只看得到最外面那一層，不會透出衣服裡的手腳和後腦勺
export const depthOnly = material('live', { skin: true, ghost: true }); depthOnly.colorWrite = false; depthOnly.transparent = true; depthOnly.depthWrite = true;
// 共用材質
export const live = material('live'), liveDouble = material('live', { double: true });
