// peng — the penguin. A grey ball of down with a black-and-white face, two flippers, two feet and a straw hat.
// The down is drawn as a stack of shells pushed out along the surface, each with more holes than the one below.
import * as THREE from 'three';
import { clamp, lerp, damp, smooth, ctex, rng, GLSL_NOISE } from './fx.js';

export const SCALE = .5;                 // the model is built 0.5 tall; the bird is 25 cm
const D = Math.PI / 180;

/* ---------- down ---------- */
const PATTERN = [
  // 0: body. grey, paler on the belly, a white bib under the chin, dark at the nape
  `vec3 pattern(vec3 p){ float front = smoothstep(-.03, .11, p.z);
     vec3 c = mix(vec3(.30, .30, .315), vec3(.56, .56, .56), front * smoothstep(.36, .1, p.y) * .8);
     c = mix(c, vec3(.045, .045, .05), smoothstep(.29, .36, p.y) * (1. - front));
     c = mix(c, vec3(.74, .73, .70), smoothstep(.27, .35, p.y) * front * .9);
     return c * (.8 + .4 * vn(p * 26.)); }`,
  // 1: head. black, with a white mask round the eyes and cheeks that meets under the chin
  `vec3 pattern(vec3 p){ vec3 d = normalize(p); float ax = abs(d.x);
     float w = .045 + .55 * max(0., d.y - .06);
     float lobe = smoothstep(w, w + .11, ax) * smoothstep(-.12, .16, d.z) * smoothstep(.6, .36, d.y);
     float chin = smoothstep(-.2, -.42, d.y) * smoothstep(-.25, .12, d.z);
     vec3 c = mix(vec3(.028, .028, .033), vec3(.86, .85, .82), max(lobe, chin));
     return c * (.86 + .28 * vn(p * 40.)); }`,
  // 2: flipper. grey, darker toward the tip
  `vec3 pattern(vec3 p){ return mix(vec3(.31, .31, .325), vec3(.1, .1, .11), smoothstep(-.05, -.19, p.y)) * (.82 + .36 * vn(p * 30.)); }`,
];
function furMat(kind, len, dens) {
  const m = new THREE.MeshLambertMaterial({ color: 0xffffff });
  const u = m.userData.u = { uFur: { value: len }, uDens: { value: dens }, uDown: { value: new THREE.Vector3(0, -1, 0) }, uTime: { value: 0 }, uWind: { value: 0 } };
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader
      .replace('#include <common>', `#include <common>\nattribute float aShell; uniform float uFur, uTime, uWind; uniform vec3 uDown; varying float vShell; varying vec3 vBase;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n vBase = position; vShell = aShell; float fl = aShell * uFur;
        transformed += normalize(objectNormal) * fl + uDown * (aShell * aShell * uFur * .3)
          + vec3(sin(uTime * 7. + position.y * 31. + position.x * 17.), sin(uTime * 5.3 + position.z * 23.) * .4, cos(uTime * 6.1 + position.z * 29. + position.y * 13.)) * (fl * uWind);`);
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>\n${GLSL_NOISE}\nuniform float uDens; varying float vShell; varying vec3 vBase;\n${PATTERN[kind]}`)
      .replace('#include <color_fragment>', `#include <color_fragment>\n float fn = vn(vBase * uDens) * .62 + vn(vBase * uDens * 2.7 + 7.) * .38;
        if (vShell > .001 && fn < vShell * .78 + .12) discard;
        diffuseColor.rgb = pattern(vBase) * mix(.42, 1.12, vShell) * mix(.86, 1.1, fn);`)
      .replace('#include <opaque_fragment>', `float rim = pow(1. - saturate(dot(normalize(vViewPosition), normal)), 2.4); outgoingLight *= 1. + rim * (.5 + 1.1 * vShell);\n#include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => 'down' + kind;
  return m;
}
function shells(base, n) {
  const pos = base.attributes.position, nor = base.attributes.normal, idx = base.index, V = pos.count, K = idx.count;
  const P = new Float32Array(V * 3 * n), N = new Float32Array(V * 3 * n), S = new Float32Array(V * n), I = new (V * n > 65535 ? Uint32Array : Uint16Array)(K * n);
  for (let k = 0; k < n; k++) { P.set(pos.array, k * V * 3); N.set(nor.array, k * V * 3); S.fill(k / (n - 1), k * V, (k + 1) * V); for (let i = 0; i < K; i++) I[k * K + i] = idx.array[i] + k * V; }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 3)); g.setAttribute('aShell', new THREE.BufferAttribute(S, 1)); g.setIndex(new THREE.BufferAttribute(I, 1));
  return g;
}

/* ---------- how he holds himself ---------- */
// tx: tipped forward (+) or back (-); ly: height of the belly's middle; hx hy hz: head nod, turn, tilt;
// fa: flippers out from the sides; ff: flippers forward; eye: how shut; es: 0 asleep (a curve like a smile), 1 pleased (a curve like a hill)
const POSE = {
  stand:  { tx: 0, ly: .16, hx: 0, hy: 0, hz: 0, fa: [.34, .34], ff: [0, 0], eye: 0, es: 0, hat: [-.12, 0], awake: 1 },
  walk:   { tx: 5 * D, ly: .16, hx: 3 * D, hy: 0, hz: 0, fa: [.55, .55], ff: [.1, .1], eye: 0, es: 0, hat: [-.12, 0], awake: 1, lk: .3 },
  prone:  { tx: 78 * D, ly: .172, hx: -60 * D, hy: 30 * D, hz: 16 * D, fa: [1.05, .85], ff: [.45, .2], eye: 1, es: 0, hat: [-.38, .16], awake: 0 },
  // rolled over where he lay: on his back, head the same way, hat tipped under his head like a plate
  back:   { tx: 82 * D, ry: Math.PI, ly: .178, hx: 12 * D, hy: 0, hz: 6 * D, fa: [1.3, 1.2], ff: [0, 0], eye: 1, es: 0, hat: [-1.2, .08], awake: 0, foot: [.95, -.55] },
  supine: { tx: -74 * D, ly: .176, hx: 16 * D, hy: 0, hz: 8 * D, fa: [1.3, 1.22], ff: [0, 0], eye: 1, es: 0, hat: [.1, .12], awake: 0, foot: [.95, -.55] },
  // on his front and going fast: flippers swept back, head up, very pleased
  slide:  { tx: 84 * D, ly: .152, hx: -68 * D, hy: 0, hz: 0, fa: [.42, .42], ff: [-1.05, -1.05], eye: 1, es: 1, hat: [-.5, 0], awake: 0, foot: [.15, .9], nozz: 1 },
  // looking down at something: over an edge, into a bowl
  peer:   { tx: 11 * D, ly: .16, hx: 30 * D, hy: 0, hz: 4 * D, fa: [.5, .5], ff: [.28, .28], eye: 0, es: 0, hat: [-.22, 0], awake: 1, lk: 0 },
  // on his feet and gone: with a rod under one flipper, and without
  fish:   { tx: -5 * D, ly: .157, hx: 15 * D, hy: -6 * D, hz: 6 * D, fa: [.34, .26], ff: [.8, .04], eye: 1, es: 0, hat: [.03, .03], awake: 0, foot: [.44, 0] },
  doze:   { tx: -4 * D, ly: .157, hx: 15 * D, hy: 0, hz: 6 * D, fa: [.28, .28], ff: [0, 0], eye: 1, es: 0, hat: [.03, .03], awake: 0, foot: [.44, 0] },
  basket: { tx: 4 * D, ly: .16, hx: -4 * D, hy: 0, hz: 5 * D, fa: [.5, .5], ff: [1.1, 1.1], eye: 0, es: 0, hat: [-.14, .04], awake: 1 },
  eat:    { tx: 8 * D, ly: .16, hx: 6 * D, hy: 0, hz: 0, fa: [.45, .45], ff: [.7, .7], eye: 0, es: 0, hat: [-.3, 0], awake: 1 },
  proud:  { tx: -9 * D, ly: .16, hx: -15 * D, hy: 0, hz: 0, fa: [1.15, 1.15], ff: [-.2, -.2], eye: 1, es: 1, hat: [-.2, 0], awake: 0, nozz: 1 },
};
for (const k in POSE) POSE[k].ry = POSE[k].ry || 0;
const KEYS = ['tx', 'ry', 'ly', 'hx', 'hy', 'hz', 'eye'], FOOT = [.32, 0], STRIDE = .1;      // two steps, in metres
const _v = new THREE.Vector3(), _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _c = new THREE.Vector3();

export class Peng {
  constructor() {
    const root = this.root = new THREE.Group(); root.scale.setScalar(SCALE); root.rotation.order = 'YXZ';      // turned, then tipped
    const tilt = this.tilt = new THREE.Group(); root.add(tilt);
    const body = this.body = new THREE.Group(); body.position.y = -.16; tilt.add(body);
    this.furs = [];
    // one coat per part: each needs to know which way is down for itself
    const fur = (g, kind, len, dens, n, par) => { const m = furMat(kind, len, dens), o = new THREE.Mesh(shells(g, n), m), u = m.userData.u; o.castShadow = true; o.receiveShadow = true; o.frustumCulled = false; par.add(o);
      o.onBeforeRender = () => { u.uDown.value.set(0, -1, 0).transformDirection(_m.copy(o.matrixWorld).invert()); }; this.furs.push(o); return o; };
    // body: an egg, a little deeper than it is wide
    const prof = [[.001, 0], [.07, .004], [.12, .03], [.15, .085], [.158, .14], [.148, .2], [.128, .26], [.104, .31], [.075, .345], [.04, .364], [.001, .37]].map(p => new THREE.Vector2(p[0], p[1]));
    const bg = new THREE.LatheGeometry(prof, 30); bg.scale(1, 1, 1.07);
    fur(bg, 0, .03, 185, 11, body);
    // head
    const head = this.head = new THREE.Group(); head.position.set(0, .31, 0); body.add(head);
    const hc = this.hc = new THREE.Group(); hc.position.set(0, .085, .012); head.add(hc);        // the middle of the skull
    const hg = new THREE.SphereGeometry(.108, 28, 20); hg.scale(1, .95, 1);
    fur(hg, 1, .019, 230, 9, hc);
    // eyes: two beads, and the curve each becomes when shut
    const dark = new THREE.MeshBasicMaterial({ color: 0x050506 }), shine = new THREE.MeshBasicMaterial({ color: 0xffffff }), lidM = new THREE.MeshBasicMaterial({ color: 0x0b0b0d });
    this.eyes = []; this.lids = [];
    for (const sd of [1, -1]) {
      const p = new THREE.Vector3(sd * .40, .10, .91).normalize();
      const e = new THREE.Group(); e.position.copy(p).multiplyScalar(.116); e.lookAt(p.clone().multiplyScalar(2)); hc.add(e);
      const ball = new THREE.Mesh(new THREE.SphereGeometry(.0145, 12, 10), dark); e.add(ball);
      const sh = new THREE.Mesh(new THREE.SphereGeometry(.0042, 6, 5), shine); sh.position.set(sd * .004, .006, .0115); ball.add(sh);
      const lid = new THREE.Mesh(new THREE.TorusGeometry(.0165, .0042, 5, 12, Math.PI * .86), lidM); lid.position.z = .006; e.add(lid);
      this.eyes.push(ball); this.lids.push(lid);
    }
    // beak
    const bk = new THREE.MeshLambertMaterial({ color: 0x1d1d20 });
    const beak = this.beak = new THREE.Group(); beak.position.set(0, -.02, .1); hc.add(beak);
    const up = new THREE.Mesh(new THREE.ConeGeometry(.023, .058, 10).rotateX(Math.PI / 2).translate(0, 0, .029), bk); up.rotation.x = .12; up.scale.set(1, .72, 1); beak.add(up);
    const lo = this.jaw = new THREE.Mesh(new THREE.ConeGeometry(.018, .046, 8).rotateX(Math.PI / 2).translate(0, 0, .023), new THREE.MeshLambertMaterial({ color: 0x2c2a2b })); lo.position.y = -.006; lo.scale.set(1, .55, 1); lo.rotation.x = .2; beak.add(lo);
    // flippers
    this.fl = [];
    for (const sd of [1, -1]) {
      const f = new THREE.Group(); f.position.set(sd * .136, .262, .004); body.add(f);
      const g = new THREE.SphereGeometry(1, 16, 12); g.scale(.027, .102, .056); g.translate(0, -.086, 0);
      fur(g, 2, .014, 210, 7, f); this.fl.push(f);
    }
    // feet
    const ftM = new THREE.MeshLambertMaterial({ color: 0x34343a }); this.feet = [];
    for (const sd of [1, -1]) {
      const f = new THREE.Group(); f.position.set(sd * .062, .012, .05); f.rotation.y = sd * .32; body.add(f);
      const pad = new THREE.Mesh(new THREE.SphereGeometry(1, 10, 8).scale(.036, .013, .05), ftM); pad.position.z = .02; pad.castShadow = true; f.add(pad);
      for (let k = -1; k <= 1; k++) { const toe = new THREE.Mesh(new THREE.SphereGeometry(1, 8, 6).scale(.013, .011, .028), ftM); toe.position.set(k * .02, 0, .058 - Math.abs(k) * .006); toe.rotation.y = k * .3; f.add(toe); }
      this.feet.push(f);
    }
    // the hat: a shallow cone of woven straw
    const straw = ctex(256, 128, (g) => {
      g.fillStyle = '#c59f58'; g.fillRect(0, 0, 256, 128); const R = rng(3);
      for (let x = 0; x < 256; x += 4) { g.fillStyle = `rgba(${R() < .5 ? '120,84,36' : '236,206,138'},${.18 + R() * .3})`; g.fillRect(x, 0, 2, 128); }
      for (let y = 0; y < 128; y += 9) { g.fillStyle = 'rgba(104,70,28,.5)'; g.fillRect(0, y, 256, 2); g.fillStyle = 'rgba(244,220,160,.35)'; g.fillRect(0, y + 2, 256, 2); }
      const gr = g.createLinearGradient(0, 0, 0, 128); gr.addColorStop(0, 'rgba(90,60,24,.35)'); gr.addColorStop(.2, 'rgba(0,0,0,0)'); gr.addColorStop(.86, 'rgba(0,0,0,0)'); gr.addColorStop(1, 'rgba(84,54,20,.6)'); g.fillStyle = gr; g.fillRect(0, 0, 256, 128);
    }, { repeat: true });
    const hat = this.hat = new THREE.Group(); hat.position.set(0, .068, -.004); hc.add(hat);
    const hp = [[.001, .1], [.05, .074], [.115, .036], [.182, 0], [.185, -.004], [.176, -.002], [.11, .03], [.001, .09]].map(p => new THREE.Vector2(p[0], p[1]));
    const hm = new THREE.Mesh(new THREE.LatheGeometry(hp, 28), new THREE.MeshLambertMaterial({ map: straw, side: THREE.DoubleSide })); hm.castShadow = true; hm.receiveShadow = true; hat.add(hm);
    // snow that has settled on the hat (winter only)
    const cp = [[.001, .106], [.05, .08], [.092, .056], [.1, .046], [.09, .044], [.001, .1]].map(p => new THREE.Vector2(p[0], p[1]));
    this.cap = new THREE.Mesh(new THREE.LatheGeometry(cp, 20), new THREE.MeshLambertMaterial({ color: 0xf4f8ff, side: THREE.DoubleSide })); this.cap.visible = false; hat.add(this.cap);
    // z z z
    this.fx = new THREE.Group(); this.zs = [];
    const zt = ctex(32, 32, (g) => { g.fillStyle = '#fff'; const px = (x, y, w = 1, h = 1) => g.fillRect(6 + x * 4, 6 + y * 4, w * 4, h * 4); px(0, 0, 5); px(3, 1); px(2, 2); px(1, 3); px(0, 4, 5); }); zt.magFilter = THREE.NearestFilter;
    for (let i = 0; i < 3; i++) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: zt, transparent: true, opacity: 0, depthWrite: false, fog: false })); s.visible = false; this.fx.add(s); this.zs.push(s); }

    this.name = 'stand'; this.T = POSE.stand; this.P = { tx: 0, ry: 0, ly: .16, hx: 0, hy: 0, hz: 0, eye: 0, fa: [.22, .22], ff: [0, 0], hat: [-.12, 0] };
    this.rate = 5; this.walking = false; this.gait = 0; this.wph = 0; this.sPos = true; this.onStep = null; this.ryOver = null;   // ryOver: whoever is directing him turns him over by hand
    this.add = { hx: 0, hy: 0, hz: 0, beak: 0, fa: 0, ff: 0, lean: 0 };   // for whoever is directing him
    this.wind = 0; this.pk = 0; this.blink = 0; this.nextBlink = 2; this.hatV = [0, 0]; this.hatO = [0, 0]; this.look = 0; this.breath = 0; this.zzz = 1; this.t = 0; this.hop = 0;
    this.setPose('stand', true);
  }
  get asleep() { return !this.T.awake; }
  // how he would take being prodded just now
  get mood() { return this.T.es ? 'busy' : this.T.awake ? 'awake' : 'asleep'; }
  // rate: how briskly he gets into it (5 is unhurried, 12 is a start)
  setPose(name, snap, rate = 5) {
    if (name === this.name && !snap) { this.rate = rate; return; }
    this.name = name; const T = this.T = POSE[name]; this.rate = rate;
    if (snap) { for (const k of KEYS) this.P[k] = T[k]; for (const k of ['fa', 'ff', 'hat']) { this.P[k][0] = T[k][0]; this.P[k][1] = T[k][1]; } this.pk = 0; this.gait = 0; this.walking = false; this.apply(0); }
  }
  // he has moved this far along the ground: the feet keep up
  advance(dist) { this.wph += dist / STRIDE * Math.PI * 2; }
  footPos(i, out) { return out.set(0, -.012, .025).applyMatrix4(this.feet[i].matrixWorld); }
  // a prod: he starts, opens his eyes, and goes back to whatever he was doing
  poke() { this.pk = 1; this.hop = 1; this.hatV[0] += 7; this.hatV[1] += (Math.random() - .5) * 6; return this.asleep; }
  // something half wakes him: the eyes open, he looks, and they close again
  stir() { this.pk = Math.max(this.pk, .95); }
  center(out) { return out.set(0, .02, 0).applyMatrix4(this.tilt.matrixWorld); }
  headPos(out) { return out.set(0, .06, 0).applyMatrix4(this.hc.matrixWorld); }
  beakTip(out) { return out.set(0, -.004, .055).applyMatrix4(this.beak.matrixWorld); }
  hit(ray) { return ray.distanceSqToPoint(this.center(_c)) < Math.pow(.25 * SCALE, 2) || ray.distanceSqToPoint(this.headPos(_c)) < Math.pow(.2 * SCALE, 2); }

  update(dt, t, cam) {
    this.t = t; const T = this.T, P = this.P, k = 1 - Math.exp(-this.rate * dt);
    this.gait = damp(this.gait, this.walking ? 1 : 0, 9, dt);
    const sp = Math.sin(this.wph) >= 0; if (sp !== this.sPos) { this.sPos = sp; if (this.gait > .5 && this.onStep) this.onStep(sp ? 1 : 0); }   // a foot comes down
    for (const key of KEYS) if (key !== 'eye') P[key] += (T[key] - P[key]) * k;
    if (this.ryOver !== null) P.ry = this.ryOver;
    for (const key of ['fa', 'ff', 'hat']) for (let i = 0; i < 2; i++) P[key][i] += (T[key][i] - P[key][i]) * k;
    // eyes: shut when asleep; when awake a blink now and then; a prod opens them wide
    this.pk = Math.max(0, this.pk - dt / 2.2); this.hop = Math.max(0, this.hop - dt * 2.4);
    let shut = T.eye;
    if (T.awake) { this.nextBlink -= dt; if (this.nextBlink < 0) { this.blink = 1; this.nextBlink = 2.2 + Math.random() * 3.5; } this.blink = Math.max(0, this.blink - dt * 7); shut = Math.max(shut, this.blink > .25 ? 1 : 0); }
    else if (this.pk > .25) shut = 0;
    P.eye = damp(P.eye, shut, 22, dt);
    // looking at whoever holds the camera
    let ly = 0, lx = 0;
    if (cam && (T.awake || this.pk > .25)) {
      this.head.parent.updateWorldMatrix(true, false); _v.copy(cam.position).applyMatrix4(_m.copy(this.head.parent.matrixWorld).invert()).sub(this.head.position);
      ly = clamp(Math.atan2(_v.x, _v.z), -.85, .85) * .7; lx = clamp(-Math.atan2(_v.y - .085, Math.hypot(_v.x, _v.z)), -.5, .5) * .6;
    }
    const w = T.awake ? (T.lk === undefined ? 1 : T.lk) : smooth((this.pk - .25) * 3);
    this.look = damp(this.look, w, 6, dt); this.ly = damp(this.ly || 0, ly, 5, dt); this.lx = damp(this.lx || 0, lx, 5, dt);
    this.apply(dt);
  }
  apply(dt) {
    const T = this.T, P = this.P, A = this.add, t = this.t, asleep = !T.awake && this.pk < .25;
    // breath: slow and deep asleep, quicker awake
    const br = Math.sin(t * (asleep ? 1.5 : 2.6)), b = this.breath = br * (asleep ? 1 : .5);
    const start = this.hop > 0 ? Math.sin(this.hop * Math.PI) * Math.sin(this.hop * 14) : 0;
    // the waddle: he rocks from foot to foot, and the foot that is off the ground swings forward
    const g = this.gait, ws = Math.sin(this.wph), wc = Math.cos(this.wph), roll = ws * .25 * g;
    this.tilt.position.set(-ws * .02 * g, P.ly + (this.hop > 0 ? Math.sin(this.hop * Math.PI) * .03 : 0) + Math.abs(wc) * .008 * g, 0);
    this.tilt.rotation.set(P.tx + A.lean, P.ry, start * .06 + roll, 'XYZ');
    this.body.rotation.y = Math.sin(this.wph + .5) * .12 * g;
    this.body.scale.set(1 + b * .014 - start * .03, 1 + b * .012 + start * .05, 1 + b * .03 - start * .03);
    const L = this.look || 0, hx0 = lerp(P.hx, T.awake ? P.hx : P.hx - .25, T.awake ? 0 : L);
    this.head.rotation.set(hx0 + (this.lx || 0) * L + A.hx + b * .012 + Math.abs(wc) * .03 * g, lerp(P.hy, P.hy * .35, T.awake ? 0 : L) + (this.ly || 0) * L * (T.awake ? 1 : .5) + A.hy, P.hz * (1 - .6 * L * (T.awake ? 0 : 1)) + A.hz + Math.sin(t * .7) * .012 - roll * .6, 'YXZ');
    for (let i = 0; i < 2; i++) { const sd = i ? -1 : 1, flap = this.hop > 0 ? Math.sin(this.hop * 20) * .5 * this.hop : 0;
      this.fl[i].rotation.set(-(P.ff[i] + A.ff), 0, sd * (P.fa[i] + A.fa + flap + b * .02 + (Math.sin(this.wph * 2 + i * 2) * .07 + sd * ws * .1) * g)); }
    // eyes
    const open = 1 - P.eye;
    for (let i = 0; i < 2; i++) { const e = this.eyes[i], l = this.lids[i]; e.visible = open > .2; e.scale.set(1, Math.max(.15, open) * (1 + this.pk * .12), 1); l.visible = !e.visible; l.rotation.z = (T.es ? 0 : Math.PI) + Math.PI * .07; }
    this.jaw.rotation.x = .2 + clamp(A.beak, 0, 1) * .55;
    const ft = T.foot || FOOT, fk = dt > 0 ? Math.min(1, dt * 6) : 1;
    for (let i = 0; i < 2; i++) { const sd = i ? -1 : 1, f = this.feet[i], sw = i ? wc : -wc, up = Math.max(0, i ? -ws : ws);
      f.rotation.y += (sd * ft[0] - f.rotation.y) * fk; f.rotation.x += (ft[1] - f.rotation.x) * fk; f.rotation.z = -roll;
      f.position.set(sd * .062, .012 + up * .034 * g, .05 + sw * .046 * g); }
    // the hat rides on a soft spring, so it lags and wobbles
    if (dt > 0) { const n = Math.ceil(dt / .012), h = dt / n;
      for (let i = 0; i < 2; i++) { for (let k = 0; k < n; k++) { this.hatV[i] += ((0 - this.hatO[i]) * 90 - this.hatV[i] * 9) * h; this.hatO[i] += this.hatV[i] * h; } this.hat.rotation[i ? 'z' : 'x'] = P.hat[i] + this.hatO[i] * .12 + (i ? 0 : Math.sin(t * 2.3) * this.wind * .05); } }
    else { this.hat.rotation.x = P.hat[0]; this.hat.rotation.z = P.hat[1]; }
    // down: which way is down for each part, and the wind
    this.root.updateWorldMatrix(true, true);
    for (const f of this.furs) { const u = f.material.userData.u; u.uTime.value = t; u.uWind.value = .05 + this.wind * .55; }
    // z z z, drifting up from his head
    const hp = this.headPos(_v);
    for (let i = 0; i < 3; i++) { const s = this.zs[i], ph = ((t * .28 + i / 3) % 1), on = asleep && this.zzz && !T.nozz ? 1 : 0;
      s.visible = on > 0; if (!s.visible) continue; s.position.set(hp.x + .05 + ph * .09 + Math.sin(ph * 6 + i) * .012, hp.y + .07 + ph * .2, hp.z + .02); s.scale.setScalar(.016 + ph * .026); s.material.opacity = Math.sin(ph * Math.PI) * .95; }
  }
}
