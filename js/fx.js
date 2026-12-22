// 天空、窗玻璃、電視螢幕、光暈、煙。都不受光線檔影響，自己算顏色。
import { THREE } from './core.js';
import { G, ROOM_MAX } from './shade.js';

// ---------- 天空：白天和晚上各畫成一張圖，之後只要貼圖，不用每一格重算雲 ----------
export const SKY = { uDaySky: { value: null }, uNightSky: { value: null }, uNight: { value: 0 }, uHaze: { value: 0 } };
export const MOON = new THREE.Vector3(-0.42, 0.52, 0.74).normalize();
const UV = `vec2 skyUv(vec3 d) { return vec2(atan(d.x, d.z) / 6.2831853 + 0.5, (asin(clamp(d.y, -1.0, 1.0)) + 0.2) / 1.7708); }`;
export function makeSky(renderer) {
  const m = new THREE.ShaderMaterial({
    uniforms: { night: { value: 0 }, moon: { value: MOON } }, depthTest: false, depthWrite: false,
    vertexShader: 'varying vec2 vU; void main() { vU = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: `
varying vec2 vU; uniform float night; uniform vec3 moon;
float h2(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float h3(vec3 p) { p = fract(p * vec3(0.1031, 0.1130, 0.1267)); p += dot(p, p.yzx + 19.19); return fract((p.x + p.y) * p.z); }
float n3(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(h3(i), h3(i + vec3(1,0,0)), f.x), mix(h3(i + vec3(0,1,0)), h3(i + vec3(1,1,0)), f.x), f.y), mix(mix(h3(i + vec3(0,0,1)), h3(i + vec3(1,0,1)), f.x), mix(h3(i + vec3(0,1,1)), h3(i + vec3(1,1,1)), f.x), f.y), f.z); }
float fbm(vec3 p) { float a = 0.5, s = 0.0; for (int i = 0; i < 6; i++) { s += a * n3(p); p = p * 2.03 + 7.1; a *= 0.5; } return s; }
void main() {
  float az = (vU.x - 0.5) * 6.2831853, el = vU.y * 1.7708 - 0.2;
  vec3 d = vec3(sin(az) * cos(el), sin(el), cos(az) * cos(el));
  float e = max(el, 0.0);
  vec3 day = mix(vec3(0.80, 0.91, 0.96), vec3(0.42, 0.68, 0.90), smoothstep(0.0, 0.55, e)); day = mix(day, vec3(0.22, 0.47, 0.80), smoothstep(0.45, 1.5, e)); day = mix(day, vec3(0.99, 0.93, 0.80), 0.5 * exp(-e * 9.0));
  vec3 ngt = mix(vec3(0.17, 0.24, 0.42), vec3(0.045, 0.075, 0.19), smoothstep(0.0, 0.9, e)); ngt = mix(ngt, vec3(0.42, 0.33, 0.40), 0.35 * exp(-e * 8.0));
  // 星星、月亮
  vec2 q = vec2(az * cos(el) * 42.0, el * 42.0); vec2 c = floor(q); float r = h2(c);
  float star = step(0.93, r) * smoothstep(0.16, 0.0, length(fract(q) - 0.5 - (vec2(h2(c + 3.1), h2(c + 7.7)) - 0.5) * 0.6)) * (0.4 + 0.9 * h2(c + 1.7)) * smoothstep(0.05, 0.35, e);
  ngt += star * vec3(0.95, 0.95, 1.0);
  float ma = acos(clamp(dot(d, moon), -1.0, 1.0));
  ngt += vec3(0.55, 0.6, 0.75) * exp(-ma * 7.0) * 0.6;
  vec3 disc = vec3(1.0, 0.97, 0.86) * (0.86 + 0.16 * fbm(d * 26.0));
  ngt = mix(ngt, disc, smoothstep(0.052, 0.047, ma));
  // 雲：低空一團一團，高空薄薄幾絲
  vec3 cp = vec3(d.x, d.y * 2.1, d.z) * 2.6; float n = fbm(cp + 3.0), n2 = fbm(cp * 1.0 + vec3(0.13, 0.22, -0.1) + 3.0);
  float band = smoothstep(0.02, 0.16, el) * (1.0 - smoothstep(0.42, 0.95, el)), cl = smoothstep(0.50, 0.60, n + band * 0.08 - 0.03) * band, li = clamp(0.62 + (n - n2) * 5.5, 0.0, 1.0);
  float wisp = smoothstep(0.52, 0.8, fbm(vec3(d.x * 2.0, d.y * 7.0, d.z * 2.0) + 9.0)) * smoothstep(0.3, 0.7, el) * 0.35;
  day = mix(day, vec3(1.0), wisp); day = mix(day, mix(vec3(0.70, 0.79, 0.88), vec3(1.0, 0.99, 0.96), li), cl);
  ngt = mix(ngt, mix(vec3(0.09, 0.12, 0.23), vec3(0.24, 0.29, 0.44), li), cl * 0.75 * (1.0 - smoothstep(0.1, 0.03, ma)));
  // 遠山、近處的樹影
  vec3 rg = vec3(sin(az), cos(az), 0.0);
  float far = 0.035 + 0.13 * fbm(rg * 2.2 + 5.0) * fbm(rg * 5.0 + 2.0) * 2.0, mid = 0.02 + 0.10 * fbm(rg * 4.2 + 11.0), tr = 0.012 + 0.045 * fbm(rg * 9.0 + 21.0) + 0.022 * fbm(rg * 60.0);
  float tex = fbm(vec3(d.x, d.y * 1.6, d.z) * 34.0);
  float kf = smoothstep(0.004, -0.004, el - far), km = smoothstep(0.004, -0.004, el - mid), kt = smoothstep(0.004, -0.004, el - tr);
  day = mix(day, vec3(0.56, 0.72, 0.80), kf); day = mix(day, mix(vec3(0.36, 0.56, 0.46), vec3(0.50, 0.68, 0.52), tex), km); day = mix(day, mix(vec3(0.20, 0.36, 0.17), vec3(0.42, 0.58, 0.27), smoothstep(0.25, 0.75, tex)), kt);
  ngt = mix(ngt, vec3(0.10, 0.145, 0.27), kf); ngt = mix(ngt, vec3(0.055, 0.085, 0.15), km); ngt = mix(ngt, vec3(0.03, 0.05, 0.085) * (0.7 + 0.6 * tex), kt);
  // 對面人家的燈火
  vec2 w = vec2(az * 60.0, el * 70.0); float lit = step(0.985, h2(floor(w))) * step(0.004, el) * step(el, 0.045); ngt += lit * vec3(1.0, 0.7, 0.35) * 0.8 * smoothstep(0.5, 0.2, length(fract(w) - 0.5));
  vec3 col = mix(day, ngt, night);
  gl_FragColor = vec4(col, 1.0);
}` });
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), m), cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const tm = renderer.toneMapping; renderer.toneMapping = THREE.NoToneMapping;
  for (const [k, key] of [[0, 'uDaySky'], [1, 'uNightSky']]) {
    const rt = new THREE.WebGLRenderTarget(2048, 512, { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false });
    rt.texture.wrapS = THREE.RepeatWrapping;
    m.uniforms.night.value = k;
    renderer.setRenderTarget(rt); renderer.render(quad, cam);
    SKY[key].value = rt.texture;
  }
  renderer.setRenderTarget(null); renderer.toneMapping = tm;
  quad.geometry.dispose(); m.dispose();
}
// 天空圖裡存的是「眼睛看到的顏色」，所以直接輸出、不再做色調映射；整個畫面調暗時跟著暗
// 煙霧和遠景的霧：這幾種材質直接輸出螢幕上的顏色，霧的顏色也先換算好
const FOG = `uniform vec3 uFogCol; uniform float uFogDen; vec3 foggy(vec3 c) { float d = length(cameraPosition - vW); return mix(c, pow(min(uFogCol * 1.05, 1.0), vec3(0.4545)), 1.0 - exp(-uFogDen * uFogDen * d * d)); }`;
const OUTC = `vec3 lin(vec3 c) { return c * c * (c * 0.305306011 + 0.682171111) + c * 0.012522878; }`;
export function skyDome() {
  const m = new THREE.ShaderMaterial({
    uniforms: { ...SKY, uFogCol: G.uFogCol, uDim: G.uDim }, side: THREE.BackSide, depthWrite: false,
    vertexShader: 'varying vec3 vD; void main() { vD = position; vec4 p = projectionMatrix * mat4(mat3(modelViewMatrix)) * vec4(position, 1.0); gl_Position = p.xyww; }',
    fragmentShader: `varying vec3 vD; uniform sampler2D uDaySky, uNightSky; uniform float uNight, uHaze, uDim; uniform vec3 uFogCol; ${UV}
void main() { vec2 u = skyUv(normalize(vD)); vec3 c = mix(textureLod(uDaySky, u, 0.0).rgb, textureLod(uNightSky, u, 0.0).rgb, uNight); c = mix(c, vec3(0.80, 0.78, 0.72), uHaze); gl_FragColor = vec4(c * uDim, 1.0); }` });
  const d = new THREE.Mesh(new THREE.SphereGeometry(40, 32, 16), m);
  d.frustumCulled = false; d.renderOrder = -10;
  return d;
}

// ---------- 窗玻璃：從屋裡看是亮亮的天光和樹影，從外面看會反光，晚上屋裡開燈時透出暖光 ----------
const selfDecl = `uniform float uSelf[${ROOM_MAX}];`;
export function paneMat(o = {}) {
  const m = new THREE.ShaderMaterial({
    uniforms: { ...SKY, uSelf: G.uSelf, uDim: G.uDim, uFogCol: G.uFogCol, uFogDen: G.uFogDen, uAlpha: { value: 1 }, uFrost: { value: o.frost ? 1 : 0 }, uRoom: { value: o.room ?? 0 }, uSize: { value: new THREE.Vector2(o.w ?? 0, o.h ?? 0) } },
    side: THREE.DoubleSide, transparent: !!o.transparent, depthWrite: !o.transparent,
    vertexShader: 'varying vec3 vW, vN; varying vec2 vU; void main() { vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; vN = mat3(modelMatrix) * normal; vU = uv; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: `varying vec3 vW, vN; varying vec2 vU; uniform sampler2D uDaySky, uNightSky; uniform float uNight, uAlpha, uFrost, uRoom, uDim; uniform vec2 uSize; ${selfDecl} ${UV} ${OUTC} ${FOG}
float ln(float d, float w) { float f = fwidth(d) * 1.2 + 1e-4; return (1.0 - smoothstep(w, w + f, abs(d))) * min(1.0, w * 2.5 / f); }
// 老式鐵窗花：直條、上下兩圈卷草、中間一排菱形
float grille(vec2 p, vec2 s) {
  float cw = s.x / max(2.0, floor(s.x / 0.17 + 0.5)), fx = (fract((p.x + s.x * 0.5) / cw) - 0.5) * cw, ax = abs(fx), g = ln(cw * 0.5 - ax, 0.0045), hy = s.y * 0.5;
  float y = p.y + s.y * 0.13, ay = abs(y);
  g = max(g, ln(ay - 0.17, 0.0045)); g = max(g, ln(hy - 0.07 - abs(p.y), 0.0045));
  if (ay < 0.17) { g = max(g, ln((ax / (cw * 0.5) + ay / 0.17 - 1.0) * 0.06, 0.004)); g = max(g, ln(length(vec2(fx, y)) - 0.03, 0.004)); }
  else { float c = ay - 0.235; g = max(g, ln(length(vec2(ax - 0.036, c)) - 0.032, 0.0035)); g = max(g, ln(length(vec2(ax - 0.036, c - 0.07)) - 0.018, 0.003) * step(0.0, hy - 0.1 - abs(p.y))); }
  return g;
}
void main() {
  vec3 v = normalize(vW - cameraPosition), n = normalize(vN); vec3 c;
  float lamp = 0.0; for (int i = 0; i < ${ROOM_MAX}; i++) if (i == int(uRoom + 0.5)) lamp = uSelf[i];
  if (gl_FrontFacing) {   // 屋內這一面
    vec3 d = normalize(vec3(v.x, v.y * 0.8 + 0.09 + (vU.y - 0.5) * 0.24, v.z)); vec2 u = skyUv(d);
    float lod = mix(2.2, 5.5, uFrost);
    vec3 day = textureLod(uDaySky, u, lod).rgb, ngt = textureLod(uNightSky, u, max(0.0, lod - 1.5)).rgb;
    day = mix(day, mix(vec3(0.95, 0.985, 0.96), vec3(1.0, 0.985, 0.94), uFrost), 0.26 + 0.54 * uFrost); day = mix(day, vec3(1.0, 0.98, 0.9), smoothstep(0.35, 1.0, vU.y) * 0.45);
    c = mix(day * 1.06, ngt * 0.95 + vec3(0.01, 0.015, 0.03) + vec3(0.16, 0.13, 0.08) * uFrost * lamp, uNight);
    if (uSize.x > 0.1) c = mix(c, mix(vec3(0.22, 0.33, 0.29), vec3(0.05, 0.07, 0.09) + vec3(0.20, 0.19, 0.13) * lamp, uNight), grille((vU - 0.5) * uSize, uSize) * 0.85);
  } else {
    vec3 N = -n, r = reflect(v, N); float f = 0.12 + 0.75 * pow(1.0 - max(0.0, dot(-v, N)), 3.0); r.y = abs(r.y); vec2 u = skyUv(r);
    vec3 sky = mix(textureLod(uDaySky, u, 2.0).rgb, textureLod(uNightSky, u, 1.0).rgb, uNight);
    float fold = 0.88 + 0.12 * sin(vU.x * 46.0), cur = smoothstep(0.30, 0.24, min(vU.x, 1.0 - vU.x));   // 兩側的窗簾影子
    vec3 inDay = mix(vec3(0.17, 0.16, 0.14), vec3(0.62, 0.57, 0.48) * fold, cur * (1.0 - uFrost)), inLamp = mix(vec3(1.0, 0.80, 0.47), vec3(0.98, 0.70, 0.36) * fold, cur) * (0.82 + 0.25 * vU.y);
    vec3 inner = mix(inDay * (0.75 + 0.35 * lamp), mix(vec3(0.05, 0.06, 0.09), inLamp, lamp), uNight);
    c = inner + sky * f * mix(0.75, 0.5, uNight);
  }
  gl_FragColor = vec4(foggy(min(c, 1.0) * uDim), uAlpha);
}` });
  m.userData = { shared: true, fade: () => paneMat({ ...o, transparent: true }) };
  return m;
}

// ---------- 電視、電腦螢幕 ----------
export function screenMat(kind = 0) {
  const m = new THREE.ShaderMaterial({
    uniforms: { uOn: { value: 0 }, uTime: G.uTime, uKind: { value: kind }, uDim: G.uDim, uFogCol: G.uFogCol, uFogDen: G.uFogDen },
    vertexShader: 'varying vec2 vU; varying vec3 vN, vW; void main() { vU = uv; vN = normalize(mat3(modelMatrix) * normal); vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: `varying vec2 vU; varying vec3 vN, vW; uniform float uOn, uTime, uKind, uDim; ${FOG}
float h(float x) { return fract(sin(x * 91.7) * 43758.5); }
float h2(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
void main() {
  vec3 v = normalize(cameraPosition - vW); float g = pow(1.0 - max(0.0, dot(v, vN)), 3.0);
  vec3 off = vec3(0.035, 0.042, 0.055) + g * 0.12 + 0.05 * smoothstep(0.3, 0.0, abs(vU.x + vU.y * 0.6 - 1.1));
  vec3 c;
  if (uKind < 0.5) {   // 電視：傍晚的老街，天空慢慢變色、燈籠在晃、有人影走過
    vec2 p = vU; float t = uTime;
    vec3 a = mix(vec3(0.98, 0.62, 0.35), vec3(0.22, 0.42, 0.78), smoothstep(0.35, 1.0, p.y + 0.12 * sin(t * 0.13)));
    c = a; float sun = length((p - vec2(0.72 + 0.03 * sin(t * 0.1), 0.62)) * vec2(1.8, 1.0)); c = mix(c, vec3(1.0, 0.9, 0.62), smoothstep(0.13, 0.11, sun)); c += vec3(0.5, 0.25, 0.1) * exp(-sun * 6.0);
    float mt = 0.42 + 0.08 * sin(p.x * 7.0 + 1.0) + 0.04 * sin(p.x * 17.0); c = mix(c, vec3(0.20, 0.25, 0.42), smoothstep(0.012, 0.0, p.y - mt));
    float k = floor(p.x * 7.0), rf = 0.30 + 0.10 * h(k + 2.0) + 0.05 * abs(fract(p.x * 7.0) - 0.5); c = mix(c, vec3(0.10, 0.07, 0.12), smoothstep(0.008, 0.0, p.y - rf));
    vec2 q = vec2(fract(p.x * 14.0), p.y * 9.0); float win = step(0.3, q.x) * step(q.x, 0.7) * step(0.35, fract(q.y)) * step(fract(q.y), 0.8) * step(p.y, rf - 0.05) * step(0.10, p.y); c = mix(c, vec3(1.0, 0.76, 0.35), win * step(0.45, h(floor(p.x * 14.0) + floor(q.y) * 7.0 + floor(t * 0.12)))) ;
    c = mix(c, vec3(0.17, 0.12, 0.14), step(p.y, 0.09)); for (int i = 0; i < 4; i++) { float f = float(i); vec2 l = p - vec2(0.14 + f * 0.24 + 0.006 * sin(t * 1.3 + f), 0.80 + 0.02 * sin(f * 2.0)); l.x *= 1.8; c = mix(c, vec3(1.0, 0.30, 0.16), smoothstep(0.052, 0.045, length(l * vec2(1.0, 1.15)))); c += vec3(0.6, 0.15, 0.05) * exp(-length(l) * 16.0); }
    float wx = fract(t * 0.045) * 1.3 - 0.15; vec2 m = p - vec2(wx, 0.15 + 0.004 * abs(sin(t * 5.0))); m.x *= 1.8; c = mix(c, vec3(0.06, 0.05, 0.09), max(smoothstep(0.034, 0.028, length(m - vec2(0.0, 0.10))), smoothstep(0.045, 0.036, length(m * vec2(1.2, 0.55)))));
    c *= 0.94 + 0.06 * sin(vU.y * 700.0); c *= 1.0 - 0.35 * pow(length((vU - 0.5) * vec2(1.1, 1.0)) * 1.35, 3.0);
  } else {   // 電腦：藍底視窗，一行一行冒出字
    vec2 p = vU; c = vec3(0.10, 0.36, 0.48); vec2 w = abs(p - vec2(0.5, 0.52)) - vec2(0.38, 0.34); if (max(w.x, w.y) < 0.0) { c = vec3(0.86, 0.87, 0.84); if (p.y > 0.77) c = vec3(0.10, 0.18, 0.48); else { float ln = floor(p.y * 22.0), f = fract(p.y * 22.0); float len = 0.2 + 0.5 * h(ln + floor(uTime * 0.2)); if (f > 0.3 && f < 0.75 && p.x > 0.16 && p.x < 0.16 + len * min(1.0, fract(uTime * 0.2) * 3.0 + h(ln)) && h2(vec2(floor(p.x * 60.0), ln)) > 0.15) c = vec3(0.15, 0.17, 0.2); } }
    if (p.y < 0.09) c = vec3(0.72, 0.73, 0.71); c *= 0.95 + 0.05 * sin(vU.y * 500.0);
  }
  c = mix(off, c * 1.05, clamp(uOn, 0.0, 1.0));
  gl_FragColor = vec4(foggy(min(c, 1.0) * mix(1.0, uDim, 0.4)), 1.0);
}` });
  // 舊程式用 emissiveIntensity 開關電視，這裡接住同一個名字
  Object.defineProperty(m, 'emissiveIntensity', { get: () => m.uniforms.uOn.value, set: v => { m.uniforms.uOn.value = Math.min(1, v); } });
  m.userData = { shared: true };
  return m;
}

// ---------- 光暈：燈籠、燭燈、電視旁邊柔柔的亮光。一次畫完 ----------
const glows = [];
// room＝跟著哪間房的燈（-1 一直亮、-2 跟著電視、-3 只有晚上亮）；flat＝貼在牆上／地上的光斑，給法線方向
export function glow(x, y, z, size, color, k = 0.5, { room = -1, normal = null, sy = 1, wave = 0 } = {}) { glows.push({ x, y, z, size, color: new THREE.Color(color), k, room, normal, sy, wave }); }
export const glowCtl = { uTv: { value: 0 } };
export function buildGlows() {
  const g = new THREE.InstancedBufferGeometry(), q = new THREE.PlaneGeometry(1, 1), n = glows.length;
  g.index = q.index; g.setAttribute('position', q.attributes.position);
  const P = new Float32Array(n * 4), C = new Float32Array(n * 4), D = new Float32Array(n * 4), F = new Float32Array(n * 2);
  glows.forEach((s, i) => {
    P.set([s.x, s.y, s.z, s.size], i * 4); C.set([s.color.r, s.color.g, s.color.b, s.k], i * 4);
    const nn = s.normal || [0, 0, 0]; D.set([...nn, s.room], i * 4); F.set([s.sy, s.wave], i * 2);
  });
  g.setAttribute('aP', new THREE.InstancedBufferAttribute(P, 4)); g.setAttribute('aC', new THREE.InstancedBufferAttribute(C, 4)); g.setAttribute('aD', new THREE.InstancedBufferAttribute(D, 4)); g.setAttribute('aF', new THREE.InstancedBufferAttribute(F, 2));
  g.instanceCount = n;
  const m = new THREE.ShaderMaterial({
    uniforms: { uSelf: G.uSelf, uTime: G.uTime, uTv: glowCtl.uTv, uNight: SKY.uNight, uDim: G.uDim }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `attribute vec4 aP, aC, aD; attribute vec2 aF; uniform float uTime, uTv, uNight; ${selfDecl} varying vec2 vU; varying vec3 vC;
void main() {
  vU = position.xy * 2.0; float k = aC.w; int r = int(floor(aD.w + 0.5));
  if (r >= 0) k *= uSelf[r]; else if (r == -2) k *= uTv * (0.85 + 0.15 * sin(uTime * 7.0) * sin(uTime * 3.1)); else if (r == -3) k *= uNight;
  k *= 1.0 + aF.y * (0.12 * sin(uTime * 9.0 + aP.x * 5.0) + 0.08 * sin(uTime * 23.0 + aP.z * 7.0)); k *= mix(0.62, 1.0, uNight);
  vC = aC.rgb * k; vec4 p;
  if (dot(aD.xyz, aD.xyz) > 0.1) { vec3 n = aD.xyz, u = normalize(abs(n.y) > 0.5 ? vec3(1, 0, 0) : cross(vec3(0, 1, 0), n)), v = cross(n, u); p = viewMatrix * vec4(aP.xyz + (u * position.x + v * position.y * aF.x) * aP.w, 1.0); }
  else { p = viewMatrix * vec4(aP.xyz, 1.0); p.xy += position.xy * vec2(1.0, aF.x) * aP.w; p.z += 0.12; }
  gl_Position = projectionMatrix * p;
}`,
    fragmentShader: 'varying vec2 vU; varying vec3 vC; uniform float uDim; void main() { float r = dot(vU, vU); if (r > 1.0) discard; float f = 1.0 - r; f = f * f * (0.35 + 0.65 * f * f); gl_FragColor = vec4(vC * f * uDim, 1.0); }' });
  m.userData = { shared: true };
  const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.renderOrder = 6;
  return mesh;
}

// ---------- 煙：一團一團永遠面向鏡頭的軟霧 ----------
export class Puffs {
  constructor(n, color = 0xe5e7eb) {
    this.n = n; this.data = new Float32Array(n * 4); this.fade = new Float32Array(n * 2);
    const g = new THREE.InstancedBufferGeometry(), q = new THREE.PlaneGeometry(1, 1);
    g.index = q.index; g.setAttribute('position', q.attributes.position);
    g.setAttribute('aP', this.aP = new THREE.InstancedBufferAttribute(this.data, 4)); g.setAttribute('aF', this.aF = new THREE.InstancedBufferAttribute(this.fade, 2));
    g.instanceCount = n;
    this.mat = new THREE.ShaderMaterial({
      uniforms: { uCol: { value: new THREE.Color(color).convertLinearToSRGB() }, uDim: G.uDim }, transparent: true, depthWrite: false,
      vertexShader: 'attribute vec4 aP; attribute vec2 aF; varying vec2 vU; varying float vA; void main() { float c = cos(aF.y), s = sin(aF.y); vU = position.xy * 2.0; vA = aF.x; vec4 p = viewMatrix * vec4(aP.xyz, 1.0); p.xy += mat2(c, s, -s, c) * position.xy * aP.w; gl_Position = projectionMatrix * p; }',
      fragmentShader: `varying vec2 vU; varying float vA; uniform vec3 uCol; uniform float uDim;
float h(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float n(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
void main() { float r = length(vU) + (n(vU * 2.6 + 4.0) - 0.5) * 0.45; float a = smoothstep(1.0, 0.1, r); gl_FragColor = vec4(uCol * (0.55 + 0.45 * uDim), a * a * vA); }` });
    this.mat.userData = { shared: true };
    this.mesh = new THREE.Mesh(g, this.mat); this.mesh.frustumCulled = false; this.mesh.renderOrder = 7;
  }
  set(i, x, y, z, size, alpha, turn = 0) { this.data[i * 4] = x; this.data[i * 4 + 1] = y; this.data[i * 4 + 2] = z; this.data[i * 4 + 3] = size; this.fade[i * 2] = alpha; this.fade[i * 2 + 1] = turn; }
  flush() { this.aP.needsUpdate = this.aF.needsUpdate = true; }
}

// ---------- 陽光從窗戶斜斜照進來的光束 ----------
export function shaftMat() {
  const m = new THREE.ShaderMaterial({
    uniforms: { uNight: SKY.uNight, uDim: G.uDim, uTime: G.uTime }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    vertexShader: 'attribute float aK; varying vec2 vU; varying float vK; varying float vD; void main() { vU = uv; vK = aK; vec4 p = modelViewMatrix * vec4(position, 1.0); vD = -p.z; gl_Position = projectionMatrix * p; }',
    fragmentShader: 'varying vec2 vU; varying float vK, vD; uniform float uNight, uDim, uTime; void main() { float e = smoothstep(0.0, 0.12, vU.x) * smoothstep(1.0, 0.88, vU.x) * (0.75 + 0.25 * sin(vU.x * 38.0)); float f = (1.0 - vU.y) * smoothstep(0.0, 0.05, vU.y); float a = e * f * vK * smoothstep(0.6, 2.4, vD); vec3 c = mix(vec3(1.0, 0.88, 0.64) * 0.15, vec3(0.45, 0.6, 1.0) * 0.07, uNight); gl_FragColor = vec4(c * a * uDim, 1.0); }' });
  m.userData = { shared: true };
  return m;
}

// ---------- 光點：吸香火、顯靈、驅鬼時飛來飛去的亮點 ----------
export class Sparks {
  constructor(n = 200) {
    this.n = n; this.list = []; this.d = new Float32Array(n * 4); this.c = new Float32Array(n * 4);
    const g = this.g = new THREE.InstancedBufferGeometry(), q = new THREE.PlaneGeometry(1, 1);
    g.index = q.index; g.setAttribute('position', q.attributes.position);
    g.setAttribute('aP', this.aP = new THREE.InstancedBufferAttribute(this.d, 4)); g.setAttribute('aC', this.aC = new THREE.InstancedBufferAttribute(this.c, 4));
    g.instanceCount = 0;
    const m = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: 'attribute vec4 aP, aC; varying vec2 vU; varying vec4 vC; void main() { vU = position.xy * 2.0; vC = aC; vec4 p = viewMatrix * vec4(aP.xyz, 1.0); p.xy += position.xy * aP.w; gl_Position = projectionMatrix * p; }',
      fragmentShader: 'varying vec2 vU; varying vec4 vC; void main() { float r = length(vU); if (r > 1.0) discard; float f = 1.0 - r, core = smoothstep(0.30, 0.12, r), ray = max(0.0, 1.0 - abs(vU.x) * 14.0) * f + max(0.0, 1.0 - abs(vU.y) * 14.0) * f; gl_FragColor = vec4((vC.rgb * (f * f * 0.75 + ray * 0.35) + vec3(1.0, 0.96, 0.85) * core) * vC.a, 1.0); }',
    });
    m.userData = { shared: true };
    this.mesh = new THREE.Mesh(g, m); this.mesh.frustumCulled = false; this.mesh.renderOrder = 8;
  }
  // at(t, v)：t 從 0 到 1，把位置寫進 v
  emit({ at, dur = 0.8, wait = 0, size = 0.15, color = 0xffc94a, k = 1 }) { const c = new THREE.Color(color).convertLinearToSRGB(); this.list.push({ at, dur, wait, size, r: c.r, g: c.g, b: c.b, k, t: 0 }); }
  // 從一點往四面八方散開
  burst(x, y, z, { n = 14, r = 0.8, up = 0.5, color = 0xffc94a, size = 0.14, dur = 0.7 } = {}) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * 6.28, e = (Math.random() - 0.35) * 1.6, l = r * (0.5 + Math.random() * 0.7), dx = Math.sin(a) * Math.cos(e) * l, dy = Math.sin(e) * l, dz = Math.cos(a) * Math.cos(e) * l;
      this.emit({ dur: dur * (0.7 + Math.random() * 0.6), size: size * (0.6 + Math.random() * 0.8), color, at: (t, v) => { const q = 1 - (1 - t) ** 3; v.set(x + dx * q, y + dy * q + up * t * (1 - t * 0.9), z + dz * q); } });
    }
  }
  update(dt) {
    let n = 0;
    for (let i = this.list.length - 1; i >= 0; i--) {
      const s = this.list[i];
      if (s.wait > 0) { s.wait -= dt; continue; }
      s.t += dt / s.dur;
      if (s.t >= 1) { this.list.splice(i, 1); continue; }
      if (n >= this.n) continue;
      s.at(s.t, SV);
      const a = Math.min(1, s.t * 6) * (1 - s.t ** 3) * s.k, j = n++ * 4;
      this.d[j] = SV.x; this.d[j + 1] = SV.y; this.d[j + 2] = SV.z; this.d[j + 3] = s.size * (1.15 - 0.5 * s.t);
      this.c[j] = s.r; this.c[j + 1] = s.g; this.c[j + 2] = s.b; this.c[j + 3] = a;
    }
    this.g.instanceCount = n;
    this.mesh.visible = n > 0;
    if (n) this.aP.needsUpdate = this.aC.needsUpdate = true;
  }
}
const SV = new THREE.Vector3();
