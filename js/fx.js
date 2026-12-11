// peng — small helpers, canvas-drawn textures, and the camera: a cheap phone that saves soft, blocky photos.
import * as THREE from 'three';

export const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
export const sat = x => clamp(x, 0, 1);
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = x => { x = sat(x); return x * x * (3 - 2 * x); };
export const ease = x => 1 - Math.pow(1 - sat(x), 3);
export const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
export function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6D2B79F5) >>> 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
export const SHARED = { uTime: { value: 0 } };

// a canvas you draw on once, as a texture
export function ctex(w, h, draw, opt = {}) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = opt.data ? THREE.NoColorSpace : THREE.SRGBColorSpace;
  if (opt.repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = opt.aniso || 4; return t;
}
// a soft round dab of colour: everything out of focus is made of these
export function dab(g, x, y, r, rgb, a = 1) {
  const gr = g.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, `rgba(${rgb},${a})`); gr.addColorStop(.55, `rgba(${rgb},${a * .55})`); gr.addColorStop(1, `rgba(${rgb},0)`);
  g.fillStyle = gr; g.fillRect(x - r, y - r, r * 2, r * 2);
}
export const TEX = {};
export function makeTextures() {
  TEX.glow = ctex(128, 128, (g) => { const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(.18, 'rgba(255,255,255,.62)'); gr.addColorStop(.5, 'rgba(255,255,255,.16)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 128, 128); });
  TEX.soft = ctex(128, 128, (g) => { const R = rng(7); for (let i = 0; i < 26; i++) dab(g, 64 + (R() - .5) * 60, 64 + (R() - .5) * 60, 22 + R() * 26, '255,255,255', .16); });
  TEX.disc = ctex(64, 64, (g) => { const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(.7, 'rgba(255,255,255,.9)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 64, 64); });
}

export const GLSL_NOISE = /* glsl */`
float h31(vec3 p){ p = fract(p * vec3(.1031, .1030, .0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
float vn(vec3 p){ vec3 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(mix(h31(i), h31(i + vec3(1,0,0)), f.x), mix(h31(i + vec3(0,1,0)), h31(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(h31(i + vec3(0,0,1)), h31(i + vec3(1,0,1)), f.x), mix(h31(i + vec3(0,1,1)), h31(i + vec3(1,1,1)), f.x), f.y), f.z); }`;

/* ---------------------------------------------------------------------------------------------
   The camera. Three steps, like the real thing:
   1. the scene, drawn small;
   2. the sensor: soft lens, blown highlights, a colour cast, noise, the flash;
   3. the file: 8 by 8 blocks whose flat areas lose their detail and whose colour is kept at low resolution,
      shown stretched over the whole screen. While a picture "arrives" it is first a coarse mosaic.
--------------------------------------------------------------------------------------------- */
const VERT = /* glsl */`varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }`;
const SENSOR = /* glsl */`
uniform sampler2D tScene; uniform vec2 uPx; uniform float uExpo, uSat, uCon, uVig, uNoise, uFlash, uTime, uSoft, uFade; uniform vec3 uTint, uLift;
varying vec2 vUv;
float h21(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
void main(){
  vec2 o = uPx * uSoft;
  vec3 c = texture2D(tScene, vUv).rgb * .36 + (texture2D(tScene, vUv + vec2(o.x, 0.)).rgb + texture2D(tScene, vUv - vec2(o.x, 0.)).rgb + texture2D(tScene, vUv + vec2(0., o.y)).rgb + texture2D(tScene, vUv - vec2(0., o.y)).rgb) * .16;
  c *= uExpo;
  c = c / (1. + c * .22); c = min(c * 1.2, vec3(1.));                                              // a small sensor clips early
  float l = dot(c, vec3(.299, .587, .114));
  c = mix(vec3(l), c, uSat); c = (c - .5) * uCon + .5; c = c * uTint + uLift;
  vec2 q = vUv - .5; c *= 1. - uVig * dot(q, q) * 2.2;
  float t = floor(uTime * 13.); vec2 fc = gl_FragCoord.xy;
  float n = h21(fc + t * 17.13) - .5; vec3 cn = vec3(h21(fc * 1.31 + t * 5.7), h21(fc * 1.73 + t * 9.1), h21(fc * 2.11 + t * 3.3)) - .5;
  c += (n * .9 + cn * .55) * uNoise * (1.25 - l);
  c = mix(c, vec3(1.), uFlash) * uFade;
  gl_FragColor = vec4(pow(clamp(c, 0., 1.), vec3(1. / 2.2)), 1.);
}`;
const FILE = /* glsl */`
uniform sampler2D tPhoto; uniform vec2 uRes; uniform float uPix, uQ, uRaw, uGlow;
varying vec2 vUv;
vec3 ycc(vec3 c){ return vec3(dot(c, vec3(.299, .587, .114)), dot(c, vec3(-.1687, -.3313, .5)), dot(c, vec3(.5, -.4187, -.0813))); }
vec3 rgb(vec3 y){ return vec3(y.x + 1.402 * y.z, y.x - .34414 * y.y - .71414 * y.z, y.x + 1.772 * y.y); }
void main(){
  vec2 p = vUv * uRes; vec3 c;
  if (uPix > 1.5) { float lod = log2(uPix); vec2 b = (floor(p / uPix) + .5) * uPix / uRes; c = textureLod(tPhoto, b, lod).rgb; }
  else c = textureLod(tPhoto, vUv, .3 * uQ).rgb;
  if (uRaw < .5) {
    ivec2 last = ivec2(uRes) / 8 - 1; ivec2 blk = min(ivec2(p) / 8, last);
    vec3 m = texelFetch(tPhoto, blk, 3).rgb;                                   // what the whole block looks like on average
    vec3 yc = ycc(c), ym = ycc(m);
    vec2 ch = mix(yc.yz, ym.yz, .8 * uQ); ch = mix(ch, floor(ch * 36. + .5) / 36., uQ);            // colour: one value a block, in steps
    float ms = mix(1. / 255., 1. / 56., uQ), ymq = floor(ym.x / ms + .5) * ms;                       // brightness of the block, in steps
    float d = yc.x - ym.x, th = .034 * uQ, dq = sign(d) * max(abs(d) - th, 0.) * (1. + .5 * uQ);     // small detail is thrown away, edges kept and sharpened
    c = rgb(vec3(ymq + dq, ch));
  }
  vec3 g = textureLod(tPhoto, vUv, 2.6).rgb * .4 + textureLod(tPhoto, vUv, 4.4).rgb * .6;          // light bleeding round bright things
  c += max(g - .5, 0.) * uGlow;
  gl_FragColor = vec4(c, 1.);
}`;
export class LoFi {
  constructor(renderer) {
    this.r = renderer;
    const touch = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
    this.rtScene = new THREE.WebGLRenderTarget(8, 8, { type: THREE.HalfFloatType, samples: touch ? 0 : 4, depthBuffer: true, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
    this.rtPhoto = new THREE.WebGLRenderTarget(8, 8, { type: THREE.UnsignedByteType, depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter });
    this.S = { tScene: { value: this.rtScene.texture }, uPx: { value: new THREE.Vector2() }, uExpo: { value: 1 }, uSat: { value: 1 }, uCon: { value: 1 }, uVig: { value: .5 }, uNoise: { value: .05 }, uFlash: { value: 0 }, uTime: SHARED.uTime, uSoft: { value: 1 }, uFade: { value: 1 }, uTint: { value: new THREE.Color(1, 1, 1) }, uLift: { value: new THREE.Color(0, 0, 0) } };
    this.F = { tPhoto: { value: this.rtPhoto.texture }, uRes: { value: new THREE.Vector2(8, 8) }, uPix: { value: 1 }, uQ: { value: .5 }, uRaw: { value: 0 }, uGlow: { value: .3 } };
    const tri = new THREE.BufferGeometry(); tri.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3)); tri.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 2, 0, 0, 2], 2));
    const mat = (fs, u) => new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: fs, uniforms: u, depthTest: false, depthWrite: false });
    this.mS = new THREE.Mesh(tri, mat(SENSOR, this.S)); this.mF = new THREE.Mesh(tri, mat(FILE, this.F)); this.mS.frustumCulled = this.mF.frustumCulled = false;
    this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); this.lw = 8; this.lh = 8;
  }
  // w, h: the canvas in device pixels; cw, ch: the page in CSS pixels. The picture itself is far smaller than either.
  setSize(w, h, cw, ch) {
    const a = cw / ch, L = clamp(Math.max(cw, ch) / 1.5, a >= 1 ? 720 : 640, 880), r8 = v => Math.max(8, Math.round(v / 8) * 8);
    this.lw = r8(a >= 1 ? L : L * a); this.lh = r8(a >= 1 ? L / a : L);
    this.rtScene.setSize(this.lw, this.lh); this.rtPhoto.setSize(this.lw, this.lh);
    this.S.uPx.value.set(1 / this.lw, 1 / this.lh); this.F.uRes.value.set(this.lw, this.lh); this.w = w; this.h = h;
  }
  // how this place looks to the sensor
  look(m) { const S = this.S; S.uExpo.value = m.expo; S.uSat.value = m.sat; S.uCon.value = m.con; S.uTint.value.setRGB(...m.tint); S.uLift.value.setRGB(...m.lift); S.uNoise.value = m.noise; this.F.uGlow.value = m.glow; S.uVig.value = m.vig; S.uSoft.value = m.soft; }
  render(scene, camera) {
    const r = this.r;
    r.setRenderTarget(this.rtScene); r.render(scene, camera);
    r.setRenderTarget(this.rtPhoto); r.render(this.mS, this.cam);
    r.setRenderTarget(null); r.render(this.mF, this.cam);
  }
}
