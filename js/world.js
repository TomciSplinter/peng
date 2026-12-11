// peng — the world: one camera, a sky, three lights, and four small places that are shown one at a time.
import * as THREE from 'three';
import { Peng } from './peng.js';
import { buildBench, buildLake, buildStall, buildPeak } from './sets.js';

const C = (h) => new THREE.Color(h);
// how each place is lit, and how the phone's camera copes with it
// sky: top, horizon, below; fog: colour, near, far; hemi: sky, ground, strength; key: colour, strength, direction it comes from
export const MOODS = {
  bench: { bg: 0x9fbf8c, sky: [0xcfe4c4, 0xbfdcae, 0x5a7a4a], fog: [0x9fbf8c, 6, 40], hemi: [0xe8f4dc, 0x5c4a36, 1.55], key: [0xfff0d2, 2.1, [-1.2, 2.6, 1.1]], flash: 0, stars: 0, sun: [0, 0, 0],
    cam: { expo: 1.02, sat: .92, con: .96, tint: [1.0, 1.02, .95], lift: [.035, .04, .025], noise: .045, glow: .22, vig: .38, soft: .85 } },
  lake: { bg: 0xdfe6ee, sky: [0x9db2ca, 0xe2e8ef, 0xe8edf3], fog: [0xdde5ee, 9, 75], hemi: [0xe6eefa, 0x8fa2c4, 1.4], key: [0xfff0dc, 1.9, [2.2, 1.3, -.5]], flash: 0, stars: 0, sun: [0, 0, 0],
    cam: { expo: .98, sat: .92, con: 1.03, tint: [.99, 1.0, 1.03], lift: [.03, .035, .05], noise: .04, glow: .3, vig: .32, soft: .85 } },
  stall: { bg: 0x06070b, sky: [0x05060c, 0x0b0c14, 0x040406], fog: [0x07080c, 3, 20], hemi: [0x3c4a72, 0x1a1412, .62], key: [0xffc890, .75, [-1.6, 2.4, -1.2]], flash: 3.4, stars: 0, sun: [0, 0, 0],
    cam: { expo: 1.08, sat: 1.06, con: 1.12, tint: [1.04, 1.0, .93], lift: [.0, .0, .004], noise: .1, glow: .75, vig: .75, soft: .9 } },
  peak: { bg: 0x7fa2e0, sky: [0x2d5bb5, 0xf2b89a, 0xe8b0a0], fog: [0xe9b9a6, 10, 150], hemi: [0x9dbcff, 0xf2b898, 1.15], key: [0xffc98c, 2.8, [1.3, .9, -2.2]], flash: 0, stars: 0, sun: [1.2, .75, .45],
    cam: { expo: 1.0, sat: 1.14, con: 1.02, tint: [1.02, 1.0, 1.02], lift: [.02, .02, .03], noise: .035, glow: .32, vig: .34, soft: .85 } },
};

class Sky {
  constructor() {
    this.U = { uTop: { value: C(0) }, uHor: { value: C(0) }, uBot: { value: C(0) }, uSunDir: { value: new THREE.Vector3(0, .1, -1) }, uSunCol: { value: C(0) }, uStars: { value: 0 } };
    this.mesh = new THREE.Mesh(new THREE.SphereGeometry(300, 24, 16), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false, uniforms: this.U,
      vertexShader: `varying vec3 vD; void main(){ vD = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
      fragmentShader: `uniform vec3 uTop, uHor, uBot, uSunDir, uSunCol; uniform float uStars; varying vec3 vD;
        float h31(vec3 p){ p = fract(p * vec3(.1031, .1030, .0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
        void main(){ vec3 d = normalize(vD); vec3 c = mix(uHor, uTop, smoothstep(0., .55, d.y)); c = mix(c, uBot, smoothstep(0., -.22, d.y));
          float s = max(dot(d, normalize(uSunDir)), 0.); c += uSunCol * (pow(s, 5.) * .55 + pow(s, 48.) * 1.6);
          float st = step(.9965, h31(floor(d * 150.))) * smoothstep(-.02, .25, d.y); c += st * uStars * vec3(.8, .85, 1.);
          gl_FragColor = vec4(c, 1.); }` }));
    this.mesh.renderOrder = -10; this.mesh.frustumCulled = false;
  }
}

export class World {
  constructor(renderer) {
    this.renderer = renderer;
    const scene = this.scene = new THREE.Scene(); scene.fog = new THREE.Fog(0xffffff, 5, 60); scene.background = C(0);
    this.cam = new THREE.PerspectiveCamera(45, 1, .03, 500); scene.add(this.cam);
    this.sky = new Sky(); scene.add(this.sky.mesh);
    this.hemi = new THREE.HemisphereLight(0xffffff, 0x444444, 1); scene.add(this.hemi);
    const key = this.key = new THREE.DirectionalLight(0xffffff, 1); key.castShadow = true; key.shadow.mapSize.set(2048, 2048); key.shadow.bias = -.0005; key.shadow.normalBias = .004;
    const sc = key.shadow.camera; sc.left = -1.3; sc.right = 1.3; sc.top = 1.3; sc.bottom = -1.3; sc.near = .2; sc.far = 9; scene.add(key, key.target);
    this.flash = new THREE.PointLight(0xfff4e6, 0, 5, 1.6); this.cam.add(this.flash); this.flash.position.set(.03, .02, .02);
    this.peng = new Peng(); scene.add(this.peng.root, this.peng.fx);
    this.sets = { bench: buildBench(this), lake: buildLake(this), stall: buildStall(this), peak: buildPeak(this) };
    for (const k in this.sets) { scene.add(this.sets[k].g); this.sets[k].g.visible = false; }
    this.focus = new THREE.Vector3(); this.name = ''; this.cur = null; this.mood = MOODS.bench; this.keyDir = [0, 1, 0]; this.vw = 1; this.vh = 1; this.portrait = false;
  }
  // put up one place, lit its own way, and hand him over with nothing left on him from the last one
  show(name) {
    if (this.cur && this.cur.end) this.cur.end(this);
    this.name = name; for (const k in this.sets) this.sets[k].g.visible = k === name;
    const S = this.cur = this.sets[name], m = this.mood = MOODS[S.mood];
    this.scene.background.set(m.bg); this.scene.fog.color.set(m.fog[0]); this.scene.fog.near = m.fog[1]; this.scene.fog.far = m.fog[2];
    const U = this.sky.U; U.uTop.value.set(m.sky[0]); U.uHor.value.set(m.sky[1]); U.uBot.value.set(m.sky[2]); U.uStars.value = m.stars; U.uSunCol.value.setRGB(...m.sun);
    this.hemi.color.set(m.hemi[0]); this.hemi.groundColor.set(m.hemi[1]); this.hemi.intensity = m.hemi[2];
    this.key.color.set(m.key[0]); this.key.intensity = m.key[1]; this.keyDir = m.key[2]; this.flash.intensity = m.flash;
    const P = this.peng, A = P.add; P.wind = 0; P.zzz = 1; P.walking = false; P.onStep = null; P.ryOver = null; P.cap.visible = false; P.pk = 0; P.hop = 0;
    A.hx = A.hy = A.hz = A.beak = A.fa = A.ff = A.lean = 0; P.root.rotation.set(0, 0, 0);
    if (S.sun) U.uSunDir.value.copy(S.sun);
    // shadows: a small patch that goes where he goes, or, where he covers ground, one patch over all of it that stays put
    const sh = this.shade = S.shade || null, r = sh ? sh.r : 1.3, c = this.key.shadow.camera; this.shK = r / 1.3;
    c.left = c.bottom = -r; c.right = c.top = r; c.far = 9 * this.shK; c.updateProjectionMatrix(); this.key.shadow.normalBias = .004 * Math.max(1, this.shK * .55);
  }
  // build every shader now, so the first frame of each place does not stall
  warm() { const vis = {}; for (const k in this.sets) { vis[k] = this.sets[k].g.visible; this.sets[k].g.visible = true; } this.renderer.compile(this.scene, this.cam); for (const k in this.sets) this.sets[k].g.visible = vis[k]; }
  aim() { const d = this.keyDir, k = this.shK || 1; if (this.shade) this.focus.set(...this.shade.at); else this.focus.copy(this.peng.root.position); this.key.target.position.copy(this.focus); this.key.position.set(this.focus.x + d[0] * k, this.focus.y + d[1] * k, this.focus.z + d[2] * k); this.key.target.updateMatrixWorld(); }
  resize(w, h) { this.vw = w; this.vh = h; this.portrait = h > w; this.cam.aspect = w / h; this.cam.updateProjectionMatrix(); for (const k in this.sets) this.sets[k].resize && this.sets[k].resize(w / h); }
  update(dt, t) {
    this.sky.mesh.position.copy(this.cam.position);
    if (this.cur) this.cur.update(dt, t, this);
    this.peng.update(dt, t, this.cam); this.aim();
  }
}
