// peng — the story: four short clips from an old phone. Each clip is a place, a few camera angles one after
// another, a few lines written under it, and whatever he does there. The places themselves say what happens
// (sets.js); this plays them: time, the angle changes, the hand holding the phone, the picture breaking up.
import * as THREE from 'three';
import { clamp, lerp, smooth } from './fx.js';

export const ORDER = ['bench', 'lake', 'stall', 'peak'];
// behind the start screen: him asleep on the bench, from a little way off
const GATE = { at: 0, end: 1, p: [.42, .34, .86], l: [-.3, .1, 0], fov: 30, tall: { p: [.36, .56, 1.02], l: [-.01, .1, 0], fov: 40 } };
const PIX = [[0, 32], [.14, 16], [.3, 8], [.48, 4], [.68, 2], [.88, 1]];      // a clip starting: coarse first
const BLIP = [[0, 8], [.07, 4], [.14, 2], [.21, 1]];                           // an angle change: a stumble, no more
const steps = (tab, u) => { let v = 1; for (const [t0, x] of tab) if (u >= t0) v = x; return v; };
const sat = x => clamp(x, 0, 1), kk = (rate, dt) => 1 - Math.exp(-rate * dt);
const widen = f => 2 * Math.atan(Math.tan(f * Math.PI / 360) * 1.38) * 180 / Math.PI;   // a tall screen sees less to either side: open the lens
const _p = new THREE.Vector3(), _t = new THREE.Vector3();
// the same angle for a tall screen: a wider lens, and anything the angle says for itself
function tallOf(c) {
  const t = Object.assign({}, c, { fov: widen(c.fov), fov2: c.fov2 ? widen(c.fov2) : undefined }), o = c.tall || {};
  for (const [a, b] of [['p', 'p2'], ['l', 'l2'], ['rel', 'rel2']]) if (o[a] && !o[b] && c[b]) t[b] = o[a].map((v, i) => v + c[b][i] - c[a][i]);   // keep the same drift
  return Object.assign(t, o);
}

export class Director {
  constructor(world, post, hooks = {}) {
    this.world = world; this.post = post; this.hooks = hooks; this.scenes = ORDER.map(k => world.sets[k].scene);
    for (const sc of this.scenes) sc.cams.forEach((c, i) => { c.end = i + 1 < sc.cams.length ? sc.cams[i + 1].at : sc.dur; c._t = tallOf(c); });
    GATE._t = tallOf(GATE);
    this.i = -1; this.bt = 0; this.t = 0; this.ci = -1; this.capI = 0; this.S = null; this.sc = null;
    this.pend = null; this.swapped = true; this.trT = 9; this.cutT = 9; this.auto = true; this.paused = false; this.calm = false; this.quiet = false; this.baseQ = .5;
    this.lk = new THREE.Vector3(); this.snap = true; this.free = null;
    this.fx = { sfx: (n) => { if (!this.quiet && this.hooks.sfx) this.hooks.sfx(n); } };
  }
  get beat() { return this.i; }
  get dur() { return this.sc ? this.sc.dur : 1; }
  // put a place up and set it to its first moment
  enter(k) { const W = this.world, S = this.S = W.sets[k]; this.sc = S.scene; W.show(k); S.begin(W, this.fx); S.run(0, 0, W); this.post.look(W.mood.cam); this.bt = 0; this.ci = -1; this.capI = 0; this.snap = true; }
  gate() { this.enter('bench'); this.i = -1; this.trT = 9; this.cutT = 9; this.post.F.uPix.value = 1; this.post.F.uQ.value = this.baseQ; this.post.S.uFade.value = 1; }
  start() { this.go(0); }
  // stop this clip and start another
  go(i) { const n = this.scenes.length; this.pend = ((i % n) + n) % n; this.trT = 0; this.swapped = false; }
  step(dir) { if (this.pend !== null && this.trT < .5) return; this.go((this.i < 0 ? 0 : this.i) + dir); }
  swap() { const i = this.pend; this.pend = null; this.swapped = true; this.i = i; this.enter(ORDER[i]); this.cutT = 9; this.hooks.scene && this.hooks.scene(i, this.sc); this.fx.sfx('rec'); this.track(); }
  // which angle we are on, and which line
  track() {
    const sc = this.sc, cs = sc.cams; let ci = Math.max(0, this.ci); while (ci + 1 < cs.length && this.bt >= cs[ci + 1].at) ci++;
    if (ci !== this.ci) { const first = this.ci < 0; this.ci = ci; this.snap = true; if (!first) this.cutT = 0; if (cs[ci].stamp && this.hooks.stamp) this.hooks.stamp(cs[ci].stamp); }
    while (this.capI < sc.caps.length && this.bt >= sc.caps[this.capI][0]) { this.hooks.caption && this.hooks.caption(sc.caps[this.capI][1]); this.capI++; }
  }
  update(dt) {
    this.t += dt; const F = this.post.F, U = this.post.S; let pix = 1, q = this.baseQ;
    // one clip stops and the next starts: dark for a moment, then the picture arrives in blocks
    if (this.trT < 3) {
      this.trT += dt; const T = this.trT, A = .14;
      if (!this.swapped && T >= A) this.swap();
      U.uFade.value = this.swapped ? sat((T - A) / .1) : 1 - sat(T / (A - .03));
      if (this.swapped) { const u = T - A; pix = steps(PIX, u); q = lerp(1, this.baseQ, smooth(u / 1.5)); }
    } else U.uFade.value = 1;
    if (this.i >= 0 && this.swapped) {
      if (!this.paused) { this.bt += dt; this.S.run(this.bt, dt, this.world); }
      this.track();
      if (this.auto && !this.paused && this.bt > this.sc.dur && this.pend === null) this.go(this.i + 1);
    }
    if (this.cutT < 1) { this.cutT += dt; pix = Math.max(pix, steps(BLIP, this.cutT)); q = Math.max(q, lerp(1, this.baseQ, smooth(this.cutT / .5))); }
    F.uPix.value = this.calm ? 1 : pix; F.uQ.value = q;
    this.updateCam(dt);
  }
  // a hand holding a phone: it follows him a little late, and is never quite still
  updateCam(dt) {
    const W = this.world, cam = W.cam, P = W.peng.root.position, k = this.calm ? .3 : 1, t = this.t;
    let c = this.i < 0 ? GATE : this.sc.cams[Math.max(0, this.ci)]; if (W.portrait) c = c._t;
    const u = sat((this.bt - c.at) / Math.max(.01, c.end - c.at)), e = c.ease ? smooth(u) : u;
    const a = c.rel || c.p, b = c.rel2 || c.p2 || a; _p.set(lerp(a[0], b[0], e), lerp(a[1], b[1], e), lerp(a[2], b[2], e)); if (c.rel) _p.add(P);
    if (c.on) { const o = c.lo, m = c.on === 'peng' ? P : this.S.marks[c.on]; _t.copy(m); if (c.on === 'peng') _t.y += .12; if (o) { _t.x += o[0]; _t.y += o[1]; _t.z += o[2]; } }
    else { const l = c.l, l2 = c.l2 || l; _t.set(lerp(l[0], l2[0], e), lerp(l[1], l2[1], e), lerp(l[2], l2[2], e)); }
    if (this.snap || !c.on) { this.lk.copy(_t); this.snap = false; } else this.lk.lerp(_t, kk(c.lag || 6, dt));
    if (this.i >= 0 && this.S.ground) _p.y = Math.max(_p.y, this.S.ground(_p.x, _p.z) + .05);
    let fov = c.fov2 ? lerp(c.fov, c.fov2, e) : c.fov;
    if (this.free) { const f = this.free; if (f.p) _p.set(...f.p); if (f.l) this.lk.set(...f.l); if (f.fov) fov = f.fov; }
    const d = _p.distanceTo(this.lk), s = d * .006 * k * (c.shake || 1);
    if (W.mood.flash) W.flash.intensity = W.mood.flash * clamp(Math.pow(d / .95, 1.6), .22, 1.6);          // the light on the phone: it sets itself by how near things are
    cam.position.set(_p.x + (Math.sin(t * .83) + Math.sin(t * 1.9 + 1) * .4) * s, _p.y + (Math.sin(t * .71 + 2) + Math.sin(t * 2.3) * .35) * s * .8, _p.z + Math.sin(t * .52 + 4) * s);
    _t.set(this.lk.x + Math.sin(t * .9 + 3) * s * .7, this.lk.y + Math.sin(t * 1.13 + 1) * s * .6, this.lk.z); cam.lookAt(_t);
    cam.rotateZ((Math.sin(t * .6 + 1) * .008 + Math.sin(t * 1.7) * .003) * k);
    if (cam.fov !== fov) { cam.fov = fov; cam.updateProjectionMatrix(); }
  }
  // for the checks: clip i at second t, got to by playing it through quickly with nothing drawn and nothing heard
  seek(i, t, step = 1 / 30) {
    const H = this.hooks, cap = H.caption; let last = ''; H.caption = s => { last = s; }; this.quiet = true;
    this.pend = null; this.swapped = true; this.trT = 9; this.i = i; this.enter(ORDER[i]); H.scene && H.scene(i, this.sc); this.track();
    while (this.bt < t - 1e-6) { const dt = Math.min(step, t - this.bt); this.t += dt; this.bt += dt; this.S.run(this.bt, dt, this.world); this.track(); this.updateCam(dt); this.world.update(dt, this.t); }
    this.quiet = false; H.caption = cap; cap && cap(last); this.cutT = 9; this.post.F.uPix.value = 1; this.post.F.uQ.value = this.baseQ; this.post.S.uFade.value = 1; this.updateCam(0);
  }
}
