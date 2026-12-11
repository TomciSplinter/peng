// peng — the four places, and what he does in each. Everything is a few plain shapes with textures drawn
// on a canvas; the camera is bad enough that this is all it takes.
// Each place gives: g (its group); begin(W) to set it up from the start; run(t, dt, W, fx) to play it at second t;
// update(dt, T, W) for what never stops (snow, steam); and scene: how long it is, the camera's angles, the lines.
import * as THREE from 'three';
import { ctex, dab, rng, TEX, clamp, lerp, smooth, ease, damp, SHARED } from './fx.js';

const lam = (color, o = {}) => new THREE.MeshLambertMaterial({ color, ...o });
const bas = (color, o = {}) => new THREE.MeshBasicMaterial({ color, ...o });
function M(geo, mat, x = 0, y = 0, z = 0, sh = 3) { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = !!(sh & 1); m.receiveShadow = !!(sh & 2); return m; }
function glow(color, size, op = 1) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: TEX.glow, color, transparent: true, opacity: op, blending: THREE.AdditiveBlending, depthWrite: false, fog: false })); s.scale.setScalar(size); return s; }
function tube(pts, r, mat, seg = 48) { const m = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(...p))), seg, r, 6), mat); m.castShadow = true; return m; }
const pick = (R, a) => a[(R() * a.length) | 0];
const sm = (a, b, x) => smooth((x - a) / (b - a));
const turn = (a, b, k) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * k;        // toward a heading, the short way round
const kk = (rate, dt) => 1 - Math.exp(-rate * dt);

// a line of points on the ground that he can be walked along: at(distance) gives the place and the heading
function mkPath(pts) {
  const L = [0]; for (let i = 1; i < pts.length; i++) L.push(L[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  const len = L[L.length - 1];
  return { len, pts, at(s, o) { s = clamp(s, 0, len); let i = 0; while (i < pts.length - 2 && L[i + 1] < s) i++; const u = (s - L[i]) / Math.max(1e-6, L[i + 1] - L[i]), a = pts[i], b = pts[i + 1];
    o.x = lerp(a[0], b[0], u); o.z = lerp(a[1], b[1], u); o.yaw = Math.atan2(b[0] - a[0], b[1] - a[1]); return o; } };
}
// several shapes as one, each with its own colour
function merge(parts) {
  let n = 0; const gs = parts.map(([g]) => { const q = g.index ? g.toNonIndexed() : g; n += q.attributes.position.count; return q; });
  const P = new Float32Array(n * 3), N = new Float32Array(n * 3), C = new Float32Array(n * 3), col = new THREE.Color(); let o = 0;
  gs.forEach((q, k) => { const c = q.attributes.position.count; P.set(q.attributes.position.array, o * 3); N.set(q.attributes.normal.array, o * 3); col.set(parts[k][1]); for (let i = 0; i < c; i++) { C[(o + i) * 3] = col.r; C[(o + i) * 3 + 1] = col.g; C[(o + i) * 3 + 2] = col.b; } o += c; });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 3)); g.setAttribute('color', new THREE.BufferAttribute(C, 3)); return g;
}
// pines under snow, all drawn in one go: list of [x, y, z, height, lean]
let PINE = null;
function pines(list) {
  if (!PINE) { const parts = [[new THREE.CylinderGeometry(.012, .02, .2, 6).translate(0, .1, 0), 0x3a2a20]];
    for (let k = 0; k < 4; k++) { const r = .2 - k * .042, y = .16 + k * .15; parts.push([new THREE.ConeGeometry(r, .24, 9).translate(0, y + .1, 0), 0x1f4a34], [new THREE.ConeGeometry(r * .93, .15, 9).translate(0, y + .165, 0), 0xf2f6ff]); }
    PINE = merge(parts); }
  const im = new THREE.InstancedMesh(PINE, lam(0xffffff, { vertexColors: true }), list.length), o = new THREE.Object3D();
  list.forEach((p, i) => { o.position.set(p[0], p[1], p[2]); o.scale.setScalar(p[3]); o.rotation.set(0, i * 2.4, p[4] || 0); o.updateMatrix(); im.setMatrixAt(i, o.matrix); });
  im.castShadow = true; im.receiveShadow = true; im.frustumCulled = false; return im;
}
// falling snow: a box of flakes that stays round the camera
function makeSnow(n, size, box = [6, 4.6, 6], seed = 77) {
  const R = rng(seed), pos = new Float32Array(n * 3), sp = []; for (let i = 0; i < n; i++) { pos[i * 3] = (R() - .5) * box[0]; pos[i * 3 + 1] = R() * box[1]; pos[i * 3 + 2] = (R() - .5) * box[2]; sp.push([.22 + R() * .3, R() * 6]); }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const pts = new THREE.Points(geo, new THREE.PointsMaterial({ map: TEX.disc, color: 0xffffff, size, transparent: true, opacity: .92, depthWrite: false, fog: false })); pts.frustumCulled = false;
  const wrap = (v, w) => ((v + w / 2) % w + w) % w - w / 2;
  return { pts, update(dt, t, cam, wind = .12, fall = 1) { const c = cam.position;
    for (let i = 0; i < n; i++) { const k = i * 3, s = sp[i]; pos[k] = c.x + wrap(pos[k] + (wind + Math.sin(t * .7 + s[1]) * .08) * dt - c.x, box[0]); pos[k + 1] = c.y - 1.3 + ((pos[k + 1] - s[0] * fall * dt - (c.y - 1.3)) % box[1] + box[1]) % box[1]; pos[k + 2] = c.z + wrap(pos[k + 2] + Math.cos(t * .5 + s[1]) * .05 * dt - c.z, box[2]); }
    geo.attributes.position.needsUpdate = true; } };
}
// a puff of snow thrown up: a few soft dabs that fly and fade
function makePuffs(n, color = 0xffffff) {
  const list = []; const g = new THREE.Group();
  for (let i = 0; i < n; i++) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: TEX.soft, color, transparent: true, opacity: 0, depthWrite: false })); s.visible = false; s.userData = { life: 0, v: new THREE.Vector3(), max: 1, size: .1 }; g.add(s); list.push(s); }
  let next = 0;
  return { g, emit(x, y, z, vx, vy, vz, size = .1, life = .6) { const s = list[next++ % n], u = s.userData; s.position.set(x, y, z); u.v.set(vx, vy, vz); u.life = u.max = life; u.size = size; s.visible = true; },
    update(dt) { for (const s of list) { const u = s.userData; if (u.life <= 0) continue; u.life -= dt; if (u.life <= 0) { s.visible = false; continue; } u.v.y -= 1.6 * dt; s.position.addScaledVector(u.v, dt); const k = u.life / u.max; s.scale.setScalar(u.size * (1.6 - k)); s.material.opacity = k * .8; } },
    clear() { for (const s of list) { s.userData.life = 0; s.visible = false; } } };
}
// small dents in the snow where his feet came down
function makePrints(n = 160) {
  const im = new THREE.InstancedMesh(new THREE.CircleGeometry(.013, 8).rotateX(-Math.PI / 2).scale(1, 1, 1.5), bas(0x9db0d0, { transparent: true, opacity: .62, depthWrite: false }), n), o = new THREE.Object3D(); im.count = 0; im.frustumCulled = false; let k = 0;
  return { im, add(x, y, z, yaw) { o.position.set(x, y + .006, z); o.rotation.set(0, yaw, 0); o.updateMatrix(); im.setMatrixAt(k % n, o.matrix); k++; im.count = Math.min(n, k); im.instanceMatrix.needsUpdate = true; }, clear() { k = 0; im.count = 0; } };
}
const _f = new THREE.Vector3(), _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), _n = new THREE.Vector3(), _v = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0), _o = { x: 0, z: 0, yaw: 0 };
const sat = x => clamp(x, 0, 1);
// how far he has got by second t, walking steadily and slowing over the last a seconds to stop at t1, len metres on
const cruise = (t, t1, len, a = .5) => { const v = len / (t1 - a / 2); if (t <= t1 - a) return Math.max(0, v * t); if (t >= t1) return len; const u = (t1 - t) / a; return len - v * a / 2 * u * u; };
// put him s metres along a path, on the ground, facing the way he is going; the feet keep up
function walk(S, P, path, s, dt, ground, rate = 6) {
  path.at(s, _o); const ds = s - S.s0; S.s0 = s;
  S.yaw = turn(S.yaw, _o.yaw, kk(rate, dt || 9)); P.root.position.set(_o.x, ground(_o.x, _o.z), _o.z); P.root.rotation.set(0, S.yaw, 0);
  P.walking = dt > 0 && ds / dt > .015; if (dt > 0) P.advance(ds);
}
// something that happens once in a clip
const once = (S, key, when) => { if (!when || S.f[key]) return false; S.f[key] = 1; return true; };
// a thin thing from a to b: a unit cylinder stretched between them
function span(m, a, b) { m.position.copy(a).add(b).multiplyScalar(.5); _v.subVectors(b, a); const len = _v.length(); m.scale.set(1, Math.max(len, 1e-4), 1); m.quaternion.setFromUnitVectors(UP, _v.divideScalar(len || 1)); }
// far hills as a painted wall: ridges that join up round the circle
function ridges(c, w, h, list) {
  for (const [base, amp, col, seed] of list) { const Q = rng(seed), ph = [Q() * 6, Q() * 6, Q() * 6, Q() * 6]; c.fillStyle = col; c.beginPath(); c.moveTo(0, h);
    for (let x = 0; x <= w; x += 6) { const u = x / w * Math.PI * 2; c.lineTo(x, base - amp * (Math.sin(u * 3 + ph[0]) * .5 + Math.sin(u * 7 + ph[1]) * .3 + Math.sin(u * 13 + ph[2]) * .14 + Math.sin(u * 29 + ph[3]) * .06 + .25)); }
    c.lineTo(w, h); c.closePath(); c.fill(); }
}

/* ---------- the keypad phone ---------- */
function makePhone() {
  const p = new THREE.Group();
  const face = ctex(128, 256, (c) => {
    c.fillStyle = '#1b1b1f'; c.fillRect(0, 0, 128, 256); c.fillStyle = '#0d0d10'; c.fillRect(12, 14, 104, 96); c.fillStyle = '#6f7d6c'; c.fillRect(18, 20, 92, 84);
    c.fillStyle = '#3c3c44'; c.fillRect(44, 120, 40, 22); c.fillStyle = '#2c2c33'; c.fillRect(12, 122, 26, 16); c.fillRect(90, 122, 26, 16);
    for (let r = 0; r < 4; r++) for (let k = 0; k < 3; k++) { const x = 12 + k * 36, y = 152 + r * 25; c.fillStyle = '#34343c'; c.fillRect(x, y, 32, 20); c.fillStyle = '#5a5a66'; c.fillRect(x, y, 32, 3); c.fillStyle = '#c9c9d2'; c.fillRect(x + 13, y + 8, 6, 6); }
  });
  const side = lam(0x18181b), body = M(new THREE.BoxGeometry(.05, .013, .112), [side, side, lam(0xffffff, { map: face }), side, side, side]); p.add(body);
  const chart = ctex(64, 64, (c) => {
    c.fillStyle = '#07120c'; c.fillRect(0, 0, 64, 64); c.fillStyle = '#12301e'; for (let y = 12; y < 64; y += 13) c.fillRect(0, y, 64, 1);
    const R = rng(5); let v = 52; for (let x = 4; x < 60; x += 6) { const up = R() < .82, d = 3 + R() * 9, o = v; v = clamp(v + (up ? -d : d * .6), 8, 56); c.fillStyle = up ? '#35f58a' : '#ff4d5e'; c.fillRect(x + 1, Math.min(o, v) - 2, 1, Math.abs(o - v) + 4); c.fillRect(x, Math.min(o, v), 3, Math.max(2, Math.abs(o - v))); }
    c.fillStyle = '#eafff2'; c.fillRect(2, 2, 26, 5); c.fillStyle = '#35f58a'; c.fillRect(44, 2, 18, 5);
  }); chart.magFilter = THREE.NearestFilter;
  const scr = p.userData.screen = M(new THREE.PlaneGeometry(.038, .035).rotateX(-Math.PI / 2), bas(0xffffff, { map: chart, fog: false }), 0, .0078, -.0288, 0); scr.visible = false; p.add(scr);
  const lg = p.userData.glow = glow(0xa8ffd0, .085, .0); lg.position.set(0, .02, -.03); p.add(lg);
  const li = p.userData.light = new THREE.PointLight(0xb4ffd8, 0, .6, 1.8); li.position.set(0, .06, -.03); p.add(li);
  return p;
}

/* =========================================================================================
   1. the bench: split bamboo, green behind and all round. He sleeps on his front with the phone.
      The phone starts; he has a look; he turns over.
========================================================================================= */
export function buildBench(W) {
  const g = new THREE.Group(), R = rng(11), TOP = .018;
  const bam = ctex(64, 512, (c, w, h) => {
    c.fillStyle = '#8a6a4c'; c.fillRect(0, 0, w, h);
    for (let i = 0; i < 300; i++) { c.fillStyle = `rgba(${R() < .55 ? '46,30,18' : '206,176,134'},${.05 + R() * .13})`; c.fillRect(R() * w, R() * h, 1 + R() * 3, 30 + R() * 140); }
    for (let y = 40; y < h; y += 90 + R() * 70) { c.fillStyle = 'rgba(30,18,10,.6)'; c.fillRect(0, y, w, 3); c.fillStyle = 'rgba(220,190,150,.28)'; c.fillRect(0, y + 3, w, 5); }
  }, { repeat: true });
  const N = 25, slats = new THREE.InstancedMesh(new THREE.CylinderGeometry(.018, .018, 1.9, 8, 1).rotateZ(Math.PI / 2), lam(0xffffff, { map: bam }), N); const o = new THREE.Object3D(), col = new THREE.Color();
  for (let i = 0; i < N; i++) { o.position.set((R() - .5) * .06, (R() - .5) * .003, -.48 + i * .04); o.rotation.set(R() * 6, (R() - .5) * .01, (R() - .5) * .005); o.updateMatrix(); slats.setMatrixAt(i, o.matrix); slats.setColorAt(i, col.setHSL(.065 + R() * .035, .22 + R() * .18, .4 + R() * .22)); }
  slats.castShadow = true; slats.receiveShadow = true; g.add(slats);
  const wood = lam(0x3b2a1e);
  for (const x of [-.7, .7]) g.add(M(new THREE.BoxGeometry(.07, .07, 1.05), wood, x, -.055, 0));
  g.add(M(new THREE.CylinderGeometry(.05, .055, 2.6, 10), wood, -.82, .75, -.56));
  g.add(M(new THREE.CylinderGeometry(.022, .022, 1.9, 8).rotateZ(Math.PI / 2), lam(0x6a4e36, { map: bam }), 0, .34, -.6));
  g.add(M(new THREE.PlaneGeometry(14, 14).rotateX(-Math.PI / 2), lam(0x2c3a22), 0, -.5, 0, 2));
  // everything behind is out of focus: leaves, and the sky coming through them
  const fol = ctex(1024, 512, (c, w, h) => {
    c.fillStyle = '#21401f'; c.fillRect(0, 0, w, h);
    for (let i = 0; i < 560; i++) dab(c, R() * w, R() * h, 18 + R() * 64, pick(R, ['46,98,46', '70,130,58', '108,168,78', '28,64,32', '140,190,96', '34,78,40', '168,206,110']), .45 + R() * .45);
    for (let i = 0; i < 6; i++) { c.fillStyle = 'rgba(30,22,14,.45)'; c.fillRect(R() * w, 0, 8 + R() * 18, h); }
    for (let i = 0; i < 150; i++) { const y = Math.pow(R(), 1.6) * h; dab(c, R() * w, y, 5 + R() * 22, R() < .7 ? '244,250,226' : '214,236,170', .5 + R() * .5); }
  });
  const back = M(new THREE.CylinderGeometry(3.6, 3.6, 3.4, 32, 1, true), bas(0xffffff, { map: fol, side: THREE.BackSide, fog: false }), 0, 1.15, 0, 0); g.add(back);
  // the phone under his flipper, and the earphones: one is in his ear until he turns over
  const ph = makePhone(); ph.userData.screen.visible = true; g.add(ph);
  const blk = lam(0x0c0c0e), lead = [[.18, TOP + .008, .092], [.23, TOP + .003, .13], [.2, TOP + .004, .24], [.06, TOP + .004, .3], [-.1, TOP + .004, .26]];
  const cabA = tube([...lead, [-.16, TOP + .004, .17], [-.12, TOP + .02, .12], [-.085, TOP + .06, .1]], .0026, blk, 70);
  const cabB = tube([...lead, [-.2, TOP + .004, .24], [-.29, TOP + .004, .16], [-.3, TOP + .004, .08]], .0026, blk, 70);
  g.add(cabA, cabB, tube([[.06, TOP + .004, .3], [.2, TOP + .004, .37], [.45, TOP + .004, .33], [.7, TOP + .003, .44]], .0026, blk, 30), M(new THREE.BoxGeometry(.03, .008, .011), blk, .075, TOP + .006, .303));
  const bud = M(new THREE.SphereGeometry(.016, 8, 6), blk, .105, .0, .03, 0);                         // a child of his head
  const bud2 = M(new THREE.SphereGeometry(.008, 8, 6), blk, -.3, TOP + .009, .075, 1); g.add(bud2);  // where it ends up

  const HOME = new THREE.Vector3(0, TOP, -.02), YAW = -.25, OVER = new THREE.Vector3(-Math.cos(YAW), 0, Math.sin(YAW));   // OVER: the way he rolls
  const BZ = 8.5, RT = 12.9, RD = 1.5;                                                                 // the phone starts; he starts to turn over; how long that takes
  const S = { g, mood: 'bench', marks: {},
    scene: { id: 'nap', name: 'the nap', snd: 'bench', dur: 20.8, stamp: '2009/08/14 14:02',
      cams: [
        { at: 0, p: [.44, .32, .66], p2: [.385, .29, .59], l: [.05, .035, .02], fov: 30, tall: { p: [.3, .46, .76], l: [-.04, .06, 0], fov: 43 } },
        { at: 4.2, p: [.14, .075, .52], p2: [.11, .08, .47], l: [-.03, .1, .09], fov: 30, tall: { p: [.13, .09, .62], l: [-.055, .1, .09] } },
        { at: 8.2, p: [.46, .26, .48], p2: [.44, .265, .46], l: [.035, .08, .07], fov: 28, tall: { p: [.5, .36, .64], l: [.045, .05, .07] } },
        { at: 12.2, p: [-.4, .6, -.6], on: 'peng', lo: [-.02, -.08, .02], lag: 3, fov: 30, tall: { p: [-.44, .8, -.74] } },
        { at: 16.5, p: [-.15, 1.0, -.16], p2: [-.15, .84, -.13], l: [-.15, 0, -.03], fov: 30, tall: { p: [-.15, 1.32, -.16] } },
      ],
      caps: [[.8, 'this is peng.'], [2.8, 'peng is asleep.'], [5, 'you can tap him. he will not like it.'], [9, 'the phone keeps buzzing.'], [11.2, 'something about a number going up.'], [14.9, 'peng does not check.']] },
    begin(W, fx) {
      S.fx = fx; S.f = {}; S.buzzed = 0; S.was = 0; const P = W.peng;
      P.setPose('prone', true); P.root.position.copy(HOME); P.root.rotation.set(0, YAW, 0); P.ryOver = 0;
      P.hc.add(bud); cabA.visible = true; cabB.visible = bud2.visible = false;
    },
    end(W) { bud.removeFromParent(); },
    run(t, dt, W) {
      const P = W.peng, u = ph.userData;
      // the phone: three short buzzes, a rest, again. Each buzz walks it a little across the slats.
      let on = 0; if (t > BZ) { const c = (t - BZ) % 3.4; on = (c < .42 || (c > .62 && c < 1.04) || (c > 1.24 && c < 1.66)) ? 1 : 0; }
      if (on && !S.was) { S.buzzed++; S.fx.sfx('buzz'); } S.was = on; const lit = t > BZ ? 1 : 0;
      u.screen.material.color.setScalar(lit ? 1.5 + on * 1.2 : 0); u.glow.material.opacity = on * .05; u.light.intensity = 0;
      ph.position.set(.135 + (on ? Math.sin(t * 190) * .0016 : 0) + Math.min(.06, S.buzzed * .0022), TOP + .007, .06 + Math.min(.03, S.buzzed * .001));
      ph.rotation.set(0, .95 + (on ? Math.sin(t * 173) * .012 : 0) + S.buzzed * .007, on ? Math.sin(t * 210) * .02 : 0);
      // him: a stretch in his sleep; then an eye opens, he has a look, and he turns his back on it
      const st = (t - 1.9) / .9, sb = st > 0 && st < 1 ? Math.sin(st * Math.PI) : 0; P.add.fa = sb * .3; P.add.hz = sb * Math.sin(t * 9) * .05;
      if (once(S, 'stir', t > 10.3)) P.stir();
      const v = (t - RT) / RD, a = t - RT - RD, r = v <= 0 ? 0 : v >= 1 ? 1 + Math.sin(a * 10) * .035 * Math.exp(-a * 4) : v * v * v * (v * (v * 6 - 15) + 10);
      P.ryOver = Math.PI * r; P.setPose(v > .4 ? 'back' : 'prone', false, 7);
      P.root.position.copy(HOME).addScaledVector(OVER, .14 * r); P.root.rotation.set(0, YAW, 0);
      if (once(S, 'creak', v > .05)) S.fx.sfx('creak');
      if (once(S, 'bud', v > .3)) { bud.removeFromParent(); cabA.visible = false; cabB.visible = bud2.visible = true; }
    },
    update(dt, T, W) { } };
  return S;
}

/* =========================================================================================
   2. the lake, frozen. A shelf of snow at the back, a slope down from it, the ice, and a hole in the ice.
      He comes along the shelf, loses his feet at the edge, goes down on his front and out over the ice;
      later he is by the hole with a rod, and is asleep when it matters.
========================================================================================= */
const LK = { cx: 0, cz: 2.2, rx: 3.4, rz: 2.9 };
function lakeH(x, z) {
  const dx = (x - LK.cx) / LK.rx, dz = (z - LK.cz) / LK.rz, an = Math.atan2(dz, dx), e = Math.hypot(dx, dz) + Math.sin(an * 5 + 1) * .035 + Math.sin(an * 11 + 2) * .018, o = Math.max(0, e - 1);
  const shore = sm(0, .5, o) * .3 + sm(.25, 1.6, o) * (.25 + .12 * Math.sin(x * .9 + 1.3) * Math.sin(z * .8 + .4)) + sm(1.4, 4.5, o) * 1.7;
  const hill = sm(-.7, -2.3, z) * .62;
  return Math.max(shore, hill) + (Math.sin(x * 2.3 + z * 1.1) * .012 + Math.sin(x * 5.1 - z * 3.7) * .006) * sm(0, .3, o);
}
export function buildLake(W) {
  const g = new THREE.Group(), R = rng(52);
  const terr = (size, seg, drop) => { const geo = new THREE.PlaneGeometry(size, size, seg, seg).rotateX(-Math.PI / 2), p = geo.attributes.position, col = new Float32Array(p.count * 3);
    for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i) + .5, k = .94 + .06 * Math.sin(x * 3.1 + z * 2.3) * Math.sin(z * 4.7 - x * 1.9); p.setXYZ(i, x, lakeH(x, z) - drop, z); col[i * 3] = .93 * k; col[i * 3 + 1] = .955 * k; col[i * 3 + 2] = k; }
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3)); geo.computeVertexNormals(); return M(geo, lam(0xffffff, { vertexColors: true }), 0, 0, 0, 2); };
  g.add(terr(13, 104, 0), terr(96, 64, .06));
  // the ice: grey-blue, scratched, with snow blown across it
  const iceT = ctex(512, 512, (c, w, h) => {
    c.fillStyle = '#9fbccf'; c.fillRect(0, 0, w, h);
    for (let i = 0; i < 70; i++) dab(c, R() * w, R() * h, 30 + R() * 90, pick(R, ['140,172,196', '184,208,224', '118,152,180']), .36);
    for (let i = 0; i < 80; i++) dab(c, R() * w, R() * h, 8 + R() * 36, '244,249,255', .25 + R() * .4);
    c.lineCap = 'round'; for (let i = 0; i < 16; i++) { c.strokeStyle = `rgba(${R() < .6 ? '236,246,255' : '96,130,160'},${.12 + R() * .16})`; c.lineWidth = 1 + R() * 1.2; c.beginPath(); let x = R() * w, y = R() * h; c.moveTo(x, y); for (let k = 0; k < 2; k++) { const x2 = x + (R() - .5) * 170, y2 = y + (R() - .5) * 170; c.quadraticCurveTo(x + (R() - .5) * 120, y + (R() - .5) * 120, x2, y2); x = x2; y = y2; } c.stroke(); }
  });
  const ice = M(new THREE.CircleGeometry(1, 56).rotateX(-Math.PI / 2), lam(0xffffff, { map: iceT }), LK.cx, .004, LK.cz, 2); ice.scale.set(LK.rx * 1.08, 1, LK.rz * 1.08); g.add(ice);
  // a rim of snow round the edge of the ice, so the join is soft
  const BN = 120, bk = new Float32Array((BN + 1) * 9), bi = [];
  for (let i = 0; i <= BN; i++) { const an = i / BN * Math.PI * 2, n = Math.sin(an * 5 + 1) * .035 + Math.sin(an * 11 + 2) * .018;
    [.972, 1.02, 1.1].forEach((E, k) => { const x = LK.cx + LK.rx * (E - n) * Math.cos(an), z = LK.cz + LK.rz * (E - n) * Math.sin(an); bk.set([x, k ? lakeH(x, z) + (k === 1 ? .024 : .006) : .006, z], i * 9 + k * 3); });
    if (i < BN) { const a = i * 3; bi.push(a, a + 3, a + 1, a + 1, a + 3, a + 4, a + 1, a + 4, a + 2, a + 2, a + 4, a + 5); } }
  const bkg = new THREE.BufferGeometry(); bkg.setAttribute('position', new THREE.BufferAttribute(bk, 3)); bkg.setIndex(bi); bkg.computeVertexNormals(); g.add(M(bkg, lam(0xeef2fb), 0, 0, 0, 2));
  // far off: white hills, and the dark line of a wood at their feet
  const mts = ctex(2048, 512, (c, w, h) => {
    ridges(c, w, h, [[300, 190, 'rgba(176,192,214,.9)', 4], [356, 140, 'rgba(206,217,232,.96)', 9], [410, 90, 'rgba(232,238,246,1)', 14]]);
    for (let i = 0; i < 70; i++) dab(c, R() * w, 300 + R() * 150, 50 + R() * 110, '236,241,248', .3);
    for (let x = 0; x < w; x += 5 + R() * 9) { const hh = 14 + R() * 26, y = 452 + R() * 10; c.fillStyle = `rgba(${R() < .5 ? '52,76,74' : '74,98,96'},.9)`; c.beginPath(); c.moveTo(x - hh * .28, y); c.lineTo(x, y - hh); c.lineTo(x + hh * .28, y); c.closePath(); c.fill(); }
    c.fillStyle = '#e6ecf4'; c.fillRect(0, 452, w, 60); for (let i = 0; i < 60; i++) dab(c, R() * w, 448 + R() * 10, 20 + R() * 40, '232,238,246', .5);
  });
  g.add(M(new THREE.CylinderGeometry(46, 46, 22, 48, 1, true), new THREE.MeshBasicMaterial({ map: mts, side: THREE.BackSide, transparent: true, fog: false, depthWrite: false }), 0, 7.6, 0, 0));
  // pines: a few small ones by the path, big ones behind and round the shore
  const tl = [[-1.7, -3.7, 1.5], [-.7, -3.5, 1.1], [.6, -3.25, 1.7], [1.05, -2.8, 1.0], [-2.3, -2.9, 1.2], [1.9, -3.3, 2.2],
    [-2.7, -4.7, 4.6], [-.5, -5.3, 5.6], [1.7, -4.6, 4.1], [3.3, -5.6, 6], [-4.3, -3.7, 5], [4.7, -2.6, 4.4], [-5.6, -.6, 5], [5.7, 1.1, 5.4], [-4.9, 3.6, 4.4], [5.1, 4.7, 5], [-1.2, -7.2, 6.5], [2.4, -7.6, 7], [-3.8, -6.4, 6]];
  for (let i = 0; i < 26; i++) { const a = R() * 6.28, d = 8 + R() * 13; tl.push([Math.cos(a) * d, 2 + Math.sin(a) * d, 4 + R() * 4]); }
  g.add(pines(tl.map(([x, z, s]) => [x, lakeH(x, z) - .03 * s, z, s, (R() - .5) * .08])));
  // the hole, a bucket, the rod, the float
  const HX = .3, HZ = 1.75, FX = .28, FZ = 1.52;
  g.add(M(new THREE.CircleGeometry(.066, 20).rotateX(-Math.PI / 2), bas(0x14303e), HX, .007, HZ, 0), M(new THREE.TorusGeometry(.076, .017, 6, 22).rotateX(Math.PI / 2), lam(0xf4f8ff), HX, .008, HZ, 2));
  const tin = lam(0x3b78b8, { side: THREE.DoubleSide });
  g.add(M(new THREE.CylinderGeometry(.05, .04, .075, 14, 1, true), tin, FX - .19, .04, FZ + .05), M(new THREE.CircleGeometry(.04, 14).rotateX(-Math.PI / 2), tin, FX - .19, .006, FZ + .05, 2), M(new THREE.TorusGeometry(.05, .003, 4, 14, Math.PI).rotateY(.6), lam(0x9aa0a8), FX - .19, .078, FZ + .05));
  const rod = new THREE.Group(); rod.add(M(new THREE.CylinderGeometry(.0028, .0046, .3, 6).rotateX(Math.PI / 2).translate(0, 0, .15), lam(0x6a4a2c))); g.add(rod);
  const line = M(new THREE.CylinderGeometry(.0013, .0013, 1, 4), bas(0x20242a), 0, 0, 0, 0); g.add(line);
  const bob = new THREE.Group(); bob.add(M(new THREE.SphereGeometry(.012, 10, 8), lam(0xd8412f)), M(new THREE.SphereGeometry(.0123, 10, 8, 0, 6.3, 0, 1.3), lam(0xffffff), 0, 0, 0, 0)); g.add(bob);
  const ring = M(new THREE.RingGeometry(.82, 1, 24).rotateX(-Math.PI / 2), bas(0xffffff, { transparent: true, opacity: 0, depthWrite: false }), HX, .009, HZ, 0); g.add(ring);
  // the way he comes, and the way he goes down
  const path = mkPath([[-1.25, -2.95], [-.6, -2.85], [-.15, -2.62], [0, -2.42]]), L0 = { x: 0, z: -2.42 }, E0 = { x: .2, z: 1.2 };
  const SL = Math.hypot(E0.x - L0.x, E0.z - L0.z), DX = (E0.x - L0.x) / SL, DZ = (E0.z - L0.z) / SL, SYAW = Math.atan2(DX, DZ);
  const TW = 9.6, TS = 10.75, SD = 5, TC = 17.6;                 // he gets to the edge; he goes; how long he slides; later, by the hole
  const GN = 40, GL = 1.75, gp = new Float32Array((GN + 1) * 6), gi = [];
  for (let i = 0; i <= GN; i++) { const d = .06 + i / GN * GL, x = L0.x + DX * d, z = L0.z + DZ * d, wd = .07 * Math.min(1, i / 3); gp.set([x - DZ * wd, lakeH(x - DZ * wd, z + DX * wd) + .009, z + DX * wd, x + DZ * wd, lakeH(x + DZ * wd, z - DX * wd) + .009, z - DX * wd], i * 6); if (i < GN) { const a = i * 2; gi.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } }
  const gg = new THREE.BufferGeometry(); gg.setAttribute('position', new THREE.BufferAttribute(gp, 3)); gg.setIndex(gi);
  const groove = new THREE.Mesh(gg, bas(0xc3d1e8, { transparent: true, opacity: .7, depthWrite: false, side: THREE.DoubleSide })); groove.frustumCulled = false; g.add(groove);
  const prints = makePrints(170), puffs = makePuffs(40), snow = makeSnow(420, .022, [7, 4.6, 7], 77); g.add(prints.im, puffs.g, snow.pts);

  const S = { g, mood: 'lake', ground: lakeH, shade: { at: [0, .3, -.6], r: 4.4 }, marks: { hole: new THREE.Vector3(HX, .02, HZ) },
    scene: { id: 'lake', name: 'the lake', snd: 'lake', dur: 30, stamp: '2009/12/21 15:10',
      cams: [
        { at: 0, p: [1.9, .9, -1.3], on: 'peng', lo: [.3, .02, 0], lag: 2.5, fov: 26, tall: { p: [1.25, .86, -1.7], lo: [.12, .0, 0], fov: 36 } },
        { at: 5, rel: [.46, .1, .52], rel2: [.4, .09, .47], on: 'peng', lo: [0, .01, 0], lag: 8, fov: 30, shake: 1.6, tall: { rel: [.52, .12, .62] } },
        { at: 9.2, p: [1.0, .72, -1.95], l: [0, .68, -2.32], fov: 30 },
        { at: 11.15, p: [.56, .17, -.3], on: 'peng', lo: [0, -.06, .04], lag: 14, fov: 40, tall: { p: [.95, .24, -.2], lo: [0, -.06, .03], lag: 40, fov: 44 } },
        { at: 13.6, p: [1.25, 1.25, 3.0], on: 'peng', lo: [0, -.08, .1], lag: 2, fov: 30 },
        { at: TC, stamp: '2009/12/21 15:52', p: [.82, .2, 2.75], p2: [.75, .2, 2.56], l: [.27, .13, 1.6], fov: 30 },
        { at: 22.8, p: [.66, .3, 2.02], l: [.3, .03, 1.73], fov: 30 },
        { at: 25.6, p: [.7, .2, 2.42], p2: [.63, .2, 2.24], l: [.27, .15, 1.58], fov: 30 },
      ],
      caps: [[.8, 'then it snowed.'], [3.4, 'peng went out anyway.'], [6.2, 'this is how peng walks.'], [11.3, 'this is faster.'], [15.9, 'peng meant to do that.'], [18.6, 'peng is fishing.'], [25.9, 'something took the rod.'], [28.2, 'peng will get another one. later.']] },
    begin(W, fx) {
      S.fx = fx; S.f = {}; S.s0 = 0; S.d0 = 0; S.acc = 0; S.pitch = 0; S.ringT = -9; const P = W.peng; S.yaw = path.at(0, _o).yaw;
      P.cap.visible = true; P.setPose('walk', true); prints.clear(); puffs.clear(); groove.geometry.setDrawRange(0, 0);
      for (let i = 0; i < 40; i++) { const d = -2.05 + i * .05, sd = i % 2 ? .03 : -.03, x = -1.25 + Math.cos(.13) * d - Math.sin(.13) * sd, z = -2.95 + Math.sin(.13) * d + Math.cos(.13) * sd; prints.add(x, lakeH(x, z), z, 1.42); }   // the way he came
      rod.visible = bob.visible = true; line.visible = false; rod.position.set(FX - .1, .009, FZ + .24); rod.lookAt(FX + .19, .012, FZ + .3); bob.position.set(FX + .2, .012, FZ + .27); ring.material.opacity = 0;
      P.onStep = (i) => { P.footPos(i, _f); if (_f.z < -.6) prints.add(_f.x, lakeH(_f.x, _f.z), _f.z, S.yaw); fx.sfx('crunch'); };
    },
    run(t, dt, W) {
      const P = W.peng, A = P.add, fx = S.fx;
      if (t < TW) { walk(S, P, path, cruise(t, TW, path.len, .5), dt, lakeH); P.setPose('walk'); }
      else if (t < TS) {                                                  // at the edge: he stops, and has a look down
        P.walking = false; S.yaw = turn(S.yaw, SYAW, kk(4, dt)); P.root.position.set(L0.x, lakeH(L0.x, L0.z), L0.z); P.root.rotation.set(0, S.yaw, 0);
        P.setPose(t < TW + .3 ? 'stand' : 'peer', false, 6); A.lean = sm(TS - .7, TS, t) * .22;
      } else if (t < TC) {                                                // and goes: down the slope on his front, out across the ice, turning slowly
        const q = sat((t - TS) / SD), d = (1 - Math.pow(1 - Math.pow(q, 1.35), 2.6)) * SL, x = L0.x + DX * d, z = L0.z + DZ * d, y = lakeH(x, z), e = .06;
        const v = sat((q - .28) / .72), spin = (1 - Math.pow(1 - Math.pow(v, 1.5), 2.2)) * 7.85, sp = dt > 0 ? (d - S.d0) / dt : 0; S.d0 = d;
        S.pitch = damp(S.pitch, -Math.atan2(lakeH(x + DX * e, z + DZ * e) - lakeH(x - DX * e, z - DZ * e), 2 * e), 14, dt);
        P.walking = false; P.setPose('slide', false, 14); A.lean = damp(A.lean, 0, 10, dt); P.root.position.set(x, y, z); P.root.rotation.set(S.pitch, SYAW + spin, 0);
        if (once(S, 'slip', true)) { fx.sfx('slip'); fx.sfx('whoosh'); P.hatV[0] -= 7; }
        if (z < -.62 && sp > .2) { S.acc += dt * 40; while (S.acc > 1) { S.acc--; puffs.emit(x + (R() - .5) * .12, y + .03, z + (R() - .5) * .1, (R() - .5) * .8, .25 + R() * .55, -.1 - R() * .35, .07 + R() * .09, .45 + R() * .3); } }
        if (once(S, 'ice', z > -.66)) for (let i = 0; i < 12; i++) puffs.emit(x + (R() - .5) * .16, .04, z, (R() - .5) * 1.5, .3 + R() * .7, .3 + R() * .7, .09 + R() * .1, .5 + R() * .35);
        groove.geometry.setDrawRange(0, 6 * Math.floor(sat((d - .1) / GL) * GN));
      } else {                                                            // later: by the hole, with the rod, asleep on his feet
        const tf = t - TC; P.walking = false; P.root.position.set(FX, 0, FZ); P.root.rotation.set(0, 0, 0); A.lean = 0;
        if (once(S, 'cut', true)) { P.setPose('fish', true); puffs.clear(); groove.geometry.setDrawRange(0, 6 * GN); }
        const pose = tf < 7.3 ? 'fish' : tf < 8.7 ? 'doze' : tf < 10.1 ? 'peer' : tf < 11.2 ? 'stand' : 'doze'; P.setPose(pose, false, pose === 'doze' && tf < 8.7 ? 2 : 5);
        const nd = (tf % 3.1) / 3.1; A.hx = P.asleep ? (nd < .86 ? smooth(nd / .86) : 1 - smooth((nd - .86) / .14)) * .2 : 0;       // nodding off
        // the float: two nibbles, then it goes under, and the rod goes after it tip first
        const nib = (a) => { const u = (tf - a) / .32; return u > 0 && u < 1 ? Math.sin(u * Math.PI) : 0; }, gone = sm(6.75, 6.9, tf);
        bob.position.set(HX + Math.sin(t * 1.3) * .004, .014 + Math.sin(t * 3.1) * .0015 - (nib(5.6) + nib(6.3)) * .012 - gone * .09, HZ + .004); bob.visible = gone < 1;
        const r = sm(6.9, 7.75, tf), r1 = sat(r / .45), r2 = sat((r - .45) / .55);
        _a.set(HX, lerp(.2, 0, r1) - r2 * .32, HZ);                                                                         // the tip
        _b.set(lerp(lerp(FX + .08, HX + .03, r1), HX, r2), lerp(lerp(.1, .2, r1), 0, r2), lerp(lerp(FZ + .04, HZ - .2, r1), HZ - .02, r2));   // somewhere along the handle
        _c.subVectors(_a, _b).normalize(); rod.position.copy(_a).addScaledVector(_c, -.3); rod.lookAt(_a); rod.visible = r < 1;
        line.visible = r < .4 && gone < 1; if (line.visible) span(line, _a, bob.position);
        if (once(S, 'n1', tf > 5.6) || once(S, 'n2', tf > 6.3)) { fx.sfx('blip'); S.ringT = t; }
        if (once(S, 'n3', tf > 6.78)) { fx.sfx('plop'); S.ringT = t; }
        if (once(S, 'n4', tf > 7.6)) { fx.sfx('splash'); S.ringT = t; for (let i = 0; i < 9; i++) puffs.emit(HX + (R() - .5) * .05, .03, HZ + (R() - .5) * .05, (R() - .5) * .5, .5 + R() * .6, (R() - .5) * .5, .035 + R() * .04, .4 + R() * .3); }
        const ru = (t - S.ringT) / .8; ring.material.opacity = ru > 0 && ru < 1 ? (1 - ru) * .6 : 0; ring.scale.setScalar(.05 + sat(ru) * .11);
      }
    },
    update(dt, T, W) { snow.update(dt, T, W.cam, .14, 1); puffs.update(dt); } };
  return S;
}

/* =========================================================================================
   3. the noodle stall, on a night of snow: a red plastic table, a bowl bigger than he is.
========================================================================================= */
export function buildStall(W) {
  const g = new THREE.Group(), R = rng(31), TT = .5125;
  const wet = ctex(256, 256, (c, w, h) => { c.fillStyle = '#17181c'; c.fillRect(0, 0, w, h); for (let i = 0; i < 260; i++) dab(c, R() * w, R() * h, 6 + R() * 26, pick(R, ['10,10,13', '34,36,44', '22,22,26']), .5); for (let i = 0; i < 400; i++) { c.fillStyle = `rgba(200,200,220,${R() * .07})`; c.fillRect(R() * w, R() * h, 1 + R() * 2, 1 + R() * 2); } }, { repeat: true }); wet.repeat.set(10, 10);
  g.add(M(new THREE.PlaneGeometry(40, 40).rotateX(-Math.PI / 2), lam(0xffffff, { map: wet }), 0, 0, 0, 2));
  const red = lam(0x8a181c), redD = lam(0x70121a), steel = lam(0x8d9096);
  // table and stools
  g.add(M(new THREE.BoxGeometry(.86, .025, .58), red, 0, TT - .0125, 0));
  for (const x of [-.37, .37]) for (const z of [-.23, .23]) g.add(M(new THREE.CylinderGeometry(.012, .012, .5, 6), steel, x, .25, z));
  const stoolG = new THREE.CylinderGeometry(.115, .165, 1, 4, 1).rotateY(Math.PI / 4);
  const stool = (x, z, h, ry = 0) => { const s = M(stoolG, red, x, h / 2, z); s.scale.y = h; s.rotation.y = ry; g.add(s); const top = M(new THREE.BoxGeometry(.17, .012, .17), redD, x, h + .004, z); top.rotation.y = ry; g.add(top); };
  stool(-.16, -.5, .43, .1); stool(.64, .1, .43, .5); stool(-.74, .26, .43, -.3);
  // the bowl
  const china = lam(0xf2f0ea), bowl = new THREE.Group(), BX = .15, BZ = .07; bowl.position.set(BX, TT, BZ); g.add(bowl);
  const bp = [[.001, .004], [.075, .004], [.085, .012], [.13, .05], [.175, .1], [.192, .13], [.186, .131], [.168, .1], [.12, .05], [.07, .02], [.001, .018]].map(p => new THREE.Vector2(p[0], p[1]));
  bowl.add(M(new THREE.LatheGeometry(bp, 32), new THREE.MeshLambertMaterial({ color: 0xf2f0ea, side: THREE.DoubleSide })));
  const soup = ctex(256, 256, (c, w, h) => {
    c.fillStyle = '#b8742a'; c.fillRect(0, 0, w, h); for (let i = 0; i < 40; i++) dab(c, R() * w, R() * h, 20 + R() * 40, pick(R, ['206,140,60', '150,84,30', '226,170,84']), .5);
    c.lineWidth = 7; c.lineCap = 'round'; for (let i = 0; i < 46; i++) { c.strokeStyle = pick(R, ['#f1dfa6', '#e9d290', '#f6e8ba']); c.beginPath(); let x = 40 + R() * 176, y = 40 + R() * 176; c.moveTo(x, y); for (let k = 0; k < 3; k++) { const x2 = x + (R() - .5) * 120, y2 = y + (R() - .5) * 120; c.quadraticCurveTo(x + (R() - .5) * 90, y + (R() - .5) * 90, x2, y2); x = x2; y = y2; } c.stroke(); }
    for (let i = 0; i < 26; i++) dab(c, 50 + R() * 156, 50 + R() * 156, 5 + R() * 9, R() < .7 ? '60,140,50' : '120,190,80', .95);
    for (let i = 0; i < 4; i++) { c.fillStyle = '#8a4a34'; c.beginPath(); c.ellipse(80 + R() * 100, 80 + R() * 100, 26, 15, R() * 3, 0, 7); c.fill(); c.fillStyle = 'rgba(190,120,96,.7)'; c.fillRect(0, 0, 0, 0); }
    for (let i = 0; i < 10; i++) dab(c, 60 + R() * 136, 60 + R() * 136, 4 + R() * 5, '214,40,30', .9);
  });
  bowl.add(M(new THREE.CircleGeometry(.172, 28).rotateX(-Math.PI / 2), lam(0xffffff, { map: soup }), 0, .104, 0, 2));
  const stick = lam(0xc9a56a); for (const k of [0, 1]) { const s = M(new THREE.CylinderGeometry(.0035, .0028, .34, 6).rotateZ(Math.PI / 2), stick, .02, .138, .12 + k * .014); s.rotation.y = .5 + k * .05; bowl.add(s); }
  // a small dish, a jar of chopsticks, a bottle: table clutter
  g.add(M(new THREE.CylinderGeometry(.05, .035, .018, 14), china, -.26, TT + .009, .17), M(new THREE.CylinderGeometry(.036, .03, .004, 12), lam(0x7a1c12), -.26, TT + .017, .17, 0));
  g.add(M(new THREE.CylinderGeometry(.034, .034, .1, 10), lam(0x3f7f86), .27, TT + .05, -.215)); for (let i = 0; i < 5; i++) { const s = M(new THREE.CylinderGeometry(.003, .003, .19, 5), stick, .27 + (R() - .5) * .03, TT + .1, -.215 + (R() - .5) * .03); s.rotation.set((R() - .5) * .3, 0, (R() - .5) * .3); g.add(s); }
  g.add(M(new THREE.CylinderGeometry(.022, .026, .12, 10), lam(0x5a2a12), .37, TT + .06, -.2), M(new THREE.CylinderGeometry(.009, .016, .05, 8), lam(0x5a2a12), .37, TT + .145, -.2), M(new THREE.CylinderGeometry(.011, .011, .012, 8), lam(0xd8c020), .37, TT + .176, -.2));
  // the one long noodle between the bowl and his beak
  const NS = 14, ng = new THREE.BufferGeometry(), np = new Float32Array((NS + 1) * 6), ni = []; for (let i = 0; i < NS; i++) { const a = i * 2; ni.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  ng.setAttribute('position', new THREE.BufferAttribute(np, 3)); ng.setIndex(ni);
  const noodle = new THREE.Mesh(ng, bas(0xf3e3ae, { side: THREE.DoubleSide })); noodle.frustumCulled = false; noodle.visible = false; g.add(noodle);
  // steam
  const steam = []; for (let i = 0; i < 14; i++) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: TEX.soft, color: 0x9aa0a8, transparent: true, opacity: 0, depthWrite: false, fog: false, blending: THREE.AdditiveBlending })); s.userData = { ph: i / 14, x: (R() - .5) * .16, z: (R() - .5) * .14, w: R() * 6 }; steam.push(s); g.add(s); }
  /* behind: the stall, a bare bulb, a string of lights, other tables, all out of focus */
  const far = new THREE.Group(); g.add(far);
  const awn = ctex(128, 64, (c, w, h) => { for (let x = 0; x < w; x += 16) { c.fillStyle = (x / 16) % 2 ? '#d8d2c4' : '#b0262a'; c.fillRect(x, 0, 16, h); } c.fillStyle = 'rgba(0,0,0,.25)'; c.fillRect(0, h - 10, w, 10); });
  const caseT = ctex(256, 96, (c, w, h) => { const gr = c.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#f6d58a'); gr.addColorStop(1, '#b0742c'); c.fillStyle = gr; c.fillRect(0, 0, w, h);
    for (let x = 8; x < w; x += 18 + R() * 16) { c.fillStyle = pick(R, ['rgba(60,30,10,.75)', 'rgba(120,40,20,.7)', 'rgba(40,60,30,.7)', 'rgba(230,220,200,.8)']); const hh = 20 + R() * 44; c.fillRect(x, h - hh, 8 + R() * 10, hh); } c.fillStyle = 'rgba(40,24,10,.8)'; c.fillRect(0, 0, w, 5); c.fillRect(0, h - 5, w, 5); c.fillRect(0, 0, 5, h); c.fillRect(w - 5, 0, 5, h); c.fillRect(w / 2 - 2, 0, 4, h); });
  far.add(M(new THREE.BoxGeometry(2.3, .95, .8), lam(0x3a424a), -2.2, .475, -5.4), M(new THREE.PlaneGeometry(1.7, .62), bas(0xffffff, { map: caseT, fog: true }), -2.2, 1.28, -4.99, 0));
  const aw = M(new THREE.PlaneGeometry(3.3, 1.5), lam(0xffffff, { map: awn, side: THREE.DoubleSide }), -2.2, 2.5, -4.7, 0); aw.rotation.x = -1.05; far.add(aw);
  for (const x of [-3.7, -.7]) far.add(M(new THREE.CylinderGeometry(.03, .03, 2.7, 6), steel, x, 1.35, -4.25));
  const bulb = M(new THREE.SphereGeometry(.055, 10, 8), bas(0xffe2b0, { fog: false }), -1.7, 2.0, -4.4, 0); far.add(bulb); const bg1 = glow(0xffb060, 1.5, .8); bg1.position.copy(bulb.position); far.add(bg1);
  const bl = new THREE.PointLight(0xffb060, 30, 14, 1.8); bl.position.copy(bulb.position); far.add(bl);
  const lights = []; const cols = [0xffc070, 0xff5a4a, 0x5ad6c8, 0xffe08a, 0xff8a3a, 0x8ab4ff];
  for (let i = 0; i < 16; i++) { const u = i / 15, x = -6 + u * 12, y = 2.5 - Math.sin(u * Math.PI) * .75 + (u - .5) * .3, z = -6.2 + u * 1.2, c = cols[i % cols.length];
    far.add(M(new THREE.SphereGeometry(.05, 6, 5), bas(c, { fog: false }), x, y, z, 0)); const s = glow(c, .9, .7); s.position.set(x, y, z); far.add(s); lights.push(s); }
  for (let i = 0; i < 34; i++) { const s = glow(pick(R, cols), 1.1 + R() * 2.2, .2 + R() * .24); s.position.set((R() - .5) * 26, .4 + R() * 4.6, -9 - R() * 9); far.add(s); lights.push(s); }
  // a sign with no words: a bowl, and three lines of steam
  const neon = ctex(256, 256, (c) => { c.lineCap = 'round'; c.shadowBlur = 18; c.lineWidth = 12; c.strokeStyle = '#ff5a8a'; c.shadowColor = '#ff2a6a'; c.beginPath(); c.arc(128, 120, 86, .12 * Math.PI, .88 * Math.PI); c.closePath(); c.stroke(); c.beginPath(); c.moveTo(88, 222); c.lineTo(168, 222); c.stroke();
    c.strokeStyle = '#7af0e0'; c.shadowColor = '#2ad6c4'; for (const x of [92, 128, 164]) { c.beginPath(); c.moveTo(x, 112); c.bezierCurveTo(x - 20, 86, x + 20, 62, x, 34); c.stroke(); } });
  const sign = M(new THREE.PlaneGeometry(1.25, 1.25), new THREE.MeshBasicMaterial({ map: neon, transparent: true, fog: false, depthWrite: false }), 1.9, 1.75, -6.4, 0); far.add(sign); const sg = glow(0xff4a8a, 3.2, .35); sg.position.set(1.9, 1.7, -6.3); far.add(sg);
  // the lights lying in the wet road
  for (let i = 0; i < 9; i++) { const c = cols[i % cols.length], s = M(new THREE.PlaneGeometry(.5, 3.4).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: TEX.glow, color: c, transparent: true, opacity: .2, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }), -5 + i * 1.25 + (R() - .5) * .5, .004, -2.6 - R() * 1.4, 0); far.add(s); }
  // other tables, and two people who are not looking
  const dim = lam(0x7a1418), person = lam(0x1b1c22);
  for (const [x, z] of [[2.1, -3.4], [3.6, -5.2], [-3.6, -2.6]]) { far.add(M(new THREE.BoxGeometry(.8, .03, .55), dim, x, .5, z)); for (const dx of [-.55, .55]) { const s = M(stoolG, dim, x + dx, .2, z + .1); s.scale.y = .4; far.add(s); } }
  for (const [x, z, ry] of [[1.55, -3.3, .4], [2.65, -3.5, -.5]]) { const p = new THREE.Group(); p.position.set(x, 0, z); p.rotation.y = ry; p.add(M(new THREE.CapsuleGeometry(.17, .42, 4, 10), person, 0, .78, 0), M(new THREE.SphereGeometry(.11, 10, 8), lam(0x6a5244), 0, 1.25, .03), M(new THREE.SphereGeometry(.115, 10, 8, 0, 6.3, 0, 1.5), lam(0x0c0c0e), 0, 1.27, .02)); far.add(p); }

  // winter: snow on the road, the table and the stools, and coming down; lights the other way up the street too
  const soupM = bowl.children[1], dregs = M(new THREE.CircleGeometry(.092, 20).rotateX(-Math.PI / 2), lam(0x8a5a22), 0, .036, 0, 2); dregs.visible = false; bowl.add(dregs);
  const drift = ctex(256, 256, (c, w, h) => { c.clearRect(0, 0, w, h); for (let i = 0; i < 44; i++) { const x = R() * w, y = R() * h, r = 12 + R() * 36, a = .3 + R() * .45; for (const dx of [-w, 0, w]) for (const dy of [-h, 0, h]) dab(c, x + dx, y + dy, r, '240,246,255', a); } }, { repeat: true }); drift.repeat.set(7, 7);
  g.add(M(new THREE.PlaneGeometry(40, 40).rotateX(-Math.PI / 2), lam(0xc2cce2, { map: drift, transparent: true, depthWrite: false }), 0, .003, 0, 2));
  const white = lam(0xf2f6ff), heap = new THREE.SphereGeometry(1, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2);                   // small heaps of it where nobody has put anything down
  for (const [x, z, r] of [[-.39, .25, .05], [-.33, .27, .034], [.4, .26, .04], [.39, -.26, .05], [.33, -.275, .03], [-.05, -.275, .045], [-.12, -.28, .03], [.41, .08, .03], [-.41, -.02, .028]]) { const m = M(heap, white, x, TT, z, 2); m.scale.set(r, r * .32, r * .8); g.add(m); }
  for (const [x, z, ry] of [[-.16, -.5, .1], [.64, .1, .5], [-.74, .26, -.3]]) { const c = M(new THREE.BoxGeometry(.168, .024, .168), white, x, .45, z); c.rotation.y = ry; g.add(c); }
  for (const [x, z] of [[2.1, -3.4], [3.6, -5.2], [-3.6, -2.6]]) far.add(M(new THREE.BoxGeometry(.8, .04, .55), white, x, .535, z));
  far.add(M(new THREE.BoxGeometry(3.3, .08, .5), white, -2.2, 2.92, -5.1));
  for (let i = 0; i < 26; i++) { const s = glow(pick(R, cols), 1.0 + R() * 2.4, .16 + R() * .22); s.position.set((R() - .5) * 28, .3 + R() * 4.8, 9 + R() * 9); far.add(s); lights.push(s); }
  const lamp = glow(0xffc27a, 2.4, .7); lamp.position.set(1.9, 2.7, 5.4); far.add(lamp, M(new THREE.CylinderGeometry(.04, .05, 2.7, 6), steel, 1.9, 1.35, 5.4));
  const snow = makeSnow(260, .016, [3.6, 2.8, 3.6], 91); snow.pts.material.color.set(0xc4cbdb); g.add(snow.pts);

  const way = mkPath([[-.385, -.245], [-.135, -.075]]), top = () => TT, cyc = 5.2;
  const T1 = 4.0, T2 = 8.8, TE = 12.4, TF = 20.0;                 // he sets off; he gets there; he starts to eat; later, full
  const S = { g, mood: 'stall', marks: { bowl: new THREE.Vector3(BX, TT + .1, BZ) },
    scene: { id: 'noodles', name: 'noodles', snd: 'stall', dur: 25, stamp: '2009/12/21 19:44',
      cams: [
        { at: 0, p: [.75, 1.02, 2.15], p2: [.63, .95, 1.86], l: [-.05, .6, 0], fov: 34 },
        { at: 4.6, p: [.02, TT + .09, .52], on: 'peng', lo: [.07, 0, 0], lag: 4, fov: 32, tall: { p: [.06, TT + .1, .66], lo: [.03, 0, 0], fov: 44 } },
        { at: 9.3, p: [.42, TT + .22, .3], p2: [.4, TT + .225, .285], l: [-.08, TT + .15, -.06], fov: 34, tall: { fov: 44 } },
        { at: 12.6, p: [.2, .78, .86], p2: [.17, .765, .78], l: [.02, .64, 0], fov: 36, tall: { p: [-.02, .8, 1.0], l: [-.045, .635, 0], fov: 48 } },
        { at: 16.6, p: [.07, TT + .2, .32], p2: [.05, TT + .2, .29], l: [-.09, TT + .165, -.04], fov: 32 },
        { at: TF, stamp: '2009/12/21 20:31', p: [-.14, TT + .7, .3], p2: [-.12, TT + .9, .36], l: [-.12, TT + .02, -.02], fov: 36, tall: { p: [-.17, TT + .74, .2], l: [-.17, TT + .02, -.05], fov: 46 } },
      ],
      caps: [[.8, 'it is cold. something smells good.'], [5.2, 'peng found noodles.'], [9.8, 'the bowl is bigger than peng.'], [14, 'one noodle at a time.'], [20.8, 'peng is full.']] },
    begin(W, fx) {
      S.fx = fx; S.f = {}; S.s0 = 0; S.slurp = 0; S.yaw = way.at(0, _o).yaw; const P = W.peng;
      P.cap.visible = true; P.setPose('stand', true); soupM.visible = true; dregs.visible = false; noodle.visible = false; S.hot = 1;
      P.onStep = () => fx.sfx('pat');
    },
    run(t, dt, W) {
      const P = W.peng, A = P.add; A.lean = A.hx = A.hy = A.beak = A.ff = A.fa = 0; noodle.visible = false;
      if (t < T2) {                                                       // at the corner of the table: he has seen it. Then along the table to it.
        walk(S, P, way, t < T1 ? 0 : cruise(t - T1, T2 - T1, way.len, .5), dt, top); P.setPose('walk');
        if (t < T1) { A.hx = Math.sin(t * 7) * .05 * sm(.4, 1, t) * (1 - sm(2.4, 2.8, t)) - .08; if (once(S, 'hop', t > 2.9) || once(S, 'hop2', t > 3.35)) { P.hop = 1; P.hatV[0] += 5; } }
      } else if (t < TF) {                                                // at the bowl: a look in, a look up, and then nothing but noodles
        P.walking = false; S.yaw = turn(S.yaw, .78, kk(4, dt)); P.root.position.set(-.135, TT, -.075); P.root.rotation.set(0, S.yaw, 0);
        P.setPose(t < 10.6 ? 'peer' : t < TE - .5 ? 'stand' : 'eat'); if (t > 10.8 && t < TE - .5) A.fa = Math.abs(Math.sin((t - 10.8) * 9)) * .35 * (1 - sm(11.3, 11.8, t));
        if (t > TE) {                                                     // lean in, take one noodle, lift, draw it up, chew, and again
          const c = ((t - TE) % cyc) / cyc, dip = smooth(c / .16) * (1 - smooth((c - .2) / .14)), pull = smooth((c - .3) / .34), chew = c > .66 && c < .92 ? 1 : 0;
          A.lean = dip * .34; A.hx = dip * .5 - pull * .12 * (1 - smooth((c - .7) / .1)); A.beak = dip * .7 + (c > .2 && c < .66 ? .28 : 0) + chew * (Math.sin(t * 17) * .5 + .5) * .5; A.ff = dip * .25;
          const on = c > .15 && c < .665; noodle.visible = on; const sl = on && c > .3 ? 1 : 0; if (sl && !S.slurp) S.fx.sfx('slurp'); S.slurp = sl;
          if (on) { P.beakTip(_b); _a.set(BX - .09, TT + .104, BZ - .03); const k = 1 - pull; _a.lerp(_b, 1 - k); _c.copy(_a).lerp(_b, .5); _c.y -= .05 * k * (1 - dip) + .012; _c.x += Math.sin(t * 21) * .006 * pull * (1 - pull) * 4;
            // a flat strip along the curve, turned to face the camera
            _n.subVectors(_b, _a).cross(_v.subVectors(W.cam.position, _c)).normalize().multiplyScalar(.0046);
            for (let i = 0; i <= NS; i++) { const u = i / NS, w0 = (1 - u) * (1 - u), w1 = 2 * u * (1 - u), w2 = u * u, x = _a.x * w0 + _c.x * w1 + _b.x * w2, y = _a.y * w0 + _c.y * w1 + _b.y * w2, z = _a.z * w0 + _c.z * w1 + _b.z * w2;
              np[i * 6] = x - _n.x; np[i * 6 + 1] = y - _n.y; np[i * 6 + 2] = z - _n.z; np[i * 6 + 3] = x + _n.x; np[i * 6 + 4] = y + _n.y; np[i * 6 + 5] = z + _n.z; }
            ng.attributes.position.needsUpdate = true; }
        }
      } else {                                                            // later: the bowl is empty and he is on his back beside it
        if (once(S, 'full', true)) { P.setPose('back', true); soupM.visible = false; dregs.visible = true; S.hot = 0; }
        P.walking = false; P.root.position.set(-.21, TT + .002, .0); P.root.rotation.set(0, Math.PI + .22, 0);
      }
    },
    update(dt, T, W) {
      for (const s of steam) { const u = s.userData, ph = (T * .16 + u.ph) % 1; s.position.set(BX + u.x * .8 + Math.sin(ph * 5 + u.w) * .025, TT + .12 + ph * .34, BZ + u.z * .8); s.scale.set(.05 + ph * .1, .09 + ph * .2, 1); s.material.opacity = Math.sin(ph * Math.PI) * .13 * S.hot; s.material.rotation = Math.sin(u.w + ph * 2) * .3; }
      for (let i = 0; i < lights.length; i++) lights[i].material.opacity = (i < 16 ? .7 : .26) * (.86 + Math.sin(T * (1.3 + i * .37) + i) * .14);
      snow.update(dt, T, W.cam, .1, .8);
    } };
  return S;
}

/* =========================================================================================
   4. the mountain, at first light: an old story says Peng is a bird whose wings cover the sky.
      He walks up to the top to see about it; behind him two clouds do their best; the wind does the rest.
========================================================================================= */
function peakH(x, z) { const r2 = x * x + z * z, r = Math.sqrt(r2); return -.62 * r2 / (r2 + 1.1) + (Math.sin(x * 3.1 + z * 1.7) * .02 + Math.sin(z * 4.3 - x * 2.2) * .014) * sm(.25, .9, r) - sm(1.7, 3.4, r) * 2.8; }
export function buildPeak(W) {
  const g = new THREE.Group(), R = rng(41);
  const tg = new THREE.PlaneGeometry(8, 8, 96, 96).rotateX(-Math.PI / 2), tp = tg.attributes.position; for (let i = 0; i < tp.count; i++) tp.setY(i, peakH(tp.getX(i), tp.getZ(i)));
  tg.computeVertexNormals(); g.add(M(tg, lam(0xeef3ff), 0, 0, 0, 2));
  const rock = lam(0x4a4650); for (const [x, z, s] of [[-.95, -.3, .3], [1.05, -.1, .36], [.55, .95, .28], [-.6, -1.05, .46], [1.3, .8, .3]]) { const r = M(new THREE.DodecahedronGeometry(s, 0), rock, x, peakH(x, z) - s * .25, z); r.rotation.set(R() * 3, R() * 3, R() * 3); r.scale.y = .7; g.add(r); }
  g.add(pines([[-.62, -.42, .9], [.78, -.6, 1.25], [-1.0, -.95, .7]].map(([x, z, s]) => [x, peakH(x, z) - .02, z, s, (R() - .5) * .1])));
  // the sea of cloud below, and banks of it standing up out of it
  const sea = ctex(256, 256, (c, w, h) => { c.fillStyle = '#f0c4b0'; c.fillRect(0, 0, w, h); for (let i = 0; i < 160; i++) { const x = R() * w, y = R() * h, r = 14 + R() * 34, col = pick(R, ['255,236,214', '236,176,160', '255,214,180', '206,150,164']); for (const dx of [-w, 0, w]) for (const dy of [-h, 0, h]) dab(c, x + dx, y + dy, r, col, .55); } }, { repeat: true }); sea.repeat.set(18, 18);
  g.add(M(new THREE.PlaneGeometry(700, 700).rotateX(-Math.PI / 2), bas(0xffffff, { map: sea }), 0, -3.4, 0, 0));
  const banks = []; for (let i = 0; i < 42; i++) { const a = R() * 6.28, d = 7 + Math.pow(R(), .7) * 70, s = new THREE.Sprite(new THREE.SpriteMaterial({ map: TEX.soft, color: pick(R, [0xffe6d2, 0xf6c2b0, 0xffd6b6]), transparent: true, opacity: .85, depthWrite: false })); s.scale.setScalar(5 + R() * 13 + d * .16); s.position.set(Math.cos(a) * d, -3.2 + R() * 1.6, Math.sin(a) * d); s.userData = { a, d, w: R() * 6 }; g.add(s); banks.push(s); }
  const sun = glow(0xffd9a0, 60, .9); g.add(sun); const sun2 = glow(0xffffff, 16, 1); g.add(sun2);
  // the wings: each a fan of long soft feathers, lit from below
  const wing = ctex(1024, 640, (c, w, h) => {
    const feather = (x, y, len, wid, ang, col, a) => { c.save(); c.translate(x, y); c.rotate(ang); c.scale(len / wid, 1); dab(c, 0, 0, wid, col, a); c.restore(); };
    const arm = (s) => { const u = 1 - s; return [u * u * 70 + 2 * u * s * 300 + s * s * 990, u * u * 520 + 2 * u * s * 110 + s * s * 70]; };
    // three layers, longest underneath: the flight feathers, then two rows of shorter ones over their roots
    for (const [n, kl, wd, col, sh, a] of [[30, 1, 40, '255,226,204', '170,118,150', .8], [24, .56, 36, '255,240,226', '196,140,160', .85], [18, .3, 34, '255,252,246', '226,176,180', .9]]) {
      for (let i = 0; i < n; i++) { const s = (i + .5) / n, [ax, ay] = arm(s), ang = lerp(1.72, .28, Math.pow(s, .85)) + (R() - .5) * .06, len = (130 + 330 * Math.pow(Math.sin(Math.PI * Math.min(1, s * 1.08 + .06)), .7)) * kl * (.92 + R() * .16);
        const ex = ax + Math.cos(ang) * len * .5, ey = ay + Math.sin(ang) * len * .5;
        feather(ex + 6, ey + 12, len * .54, wd, ang, sh, .4); feather(ex, ey, len * .52, wd * .86, ang, col, a); feather(ex - 5, ey - 6, len * .4, wd * .4, ang, '255,255,255', .5); } }
    for (let i = 0; i < 40; i++) { const [ax, ay] = arm(R()); dab(c, ax + (R() - .5) * 50, ay + R() * 50, 30 + R() * 50, '255,250,244', .5); }
    for (let i = 0; i < 16; i++) dab(c, 40 + R() * 130, 470 + R() * 120, 40 + R() * 50, '255,236,220', .6);
  });
  const wings = new THREE.Group(); wings.position.set(0, .5, -11); g.add(wings); const wl = [];
  for (const sd of [1, -1]) { const piv = new THREE.Group(); const m = new THREE.Mesh(new THREE.PlaneGeometry(9.6, 6).translate(4.6, 2.3, 0), new THREE.MeshBasicMaterial({ map: wing, color: 0xf0e2e2, transparent: true, depthWrite: false, fog: false, side: THREE.DoubleSide })); m.scale.x = sd; piv.add(m); wings.add(piv); wl.push(piv); }
  const snow = makeSnow(240, .017, [6, 3.4, 6], 43), puffs = makePuffs(24), prints = makePrints(90); g.add(snow.pts, puffs.g, prints.im);

  const way = mkPath([[-1.15, .55], [-.7, .5], [-.3, .25], [0, 0]]);
  const TU = 12.2, TP = 14.2, TG = 20.9, TD = 21.7;                 // he is up; he does the wings; the wind gets up; he goes over
  const S = { g, mood: 'peak', ground: peakH, shade: { at: [0, -.1, 0], r: 2.3 }, marks: {}, sun: new THREE.Vector3(.42, .1, -1).normalize(), a: 1, w: 0, apart: 0,
    scene: { id: 'mountain', name: 'the mountain', snd: 'peak', dur: 27, stamp: '2009/12/22 06:58',
      cams: [
        { at: 0, p: [2.0, -.02, 2.5], on: 'peng', lo: [.5, .12, 0], lag: 1.5, fov: 36, tall: { p: [1.3, 0, 1.9], fov: 46 } },
        { at: 5.2, rel: [.58, .12, -.22], on: 'peng', lo: [0, .035, 0], lag: 8, fov: 32, shake: 1.5 },
        { at: 10, p: [-.62, -.16, .78], on: 'peng', lo: [0, .04, 0], lag: 3, fov: 34 },
        { at: 13.4, p: [0, .08, 1.15], p2: [0, .085, .96], l: [0, .17, 0], fov: 50, tall: { p: [0, .07, 1.0], p2: [0, .075, .9], l: [0, .25, 0], fov: 62 } },
        { at: 17.7, p: [-.4, .16, .5], p2: [-.36, .17, .46], l: [0, .2, 0], fov: 36 },
        { at: 20.6, p: [.12, .16, .98], p2: [.26, .74, .95], l: [0, .07, -.07], fov: 44, ease: 1, tall: { fov: 56 } },
      ],
      caps: [[.8, 'an old story says peng is a bird so big its wings cover the sky.'], [7.4, 'peng went up to look.'], [14.6, 'this is that peng. probably.'], [23.2, 'goodnight, peng.']] },
    resize(a) { S.a = a; },
    begin(W, fx) {
      S.fx = fx; S.f = {}; S.s0 = 0; S.w = 0; S.apart = 0; S.yaw = way.at(0, _o).yaw; const P = W.peng;
      P.cap.visible = true; P.setPose('walk', true); P.wind = 1; P.zzz = 0; prints.clear(); puffs.clear();
      P.onStep = (i) => { P.footPos(i, _f); prints.add(_f.x, peakH(_f.x, _f.z), _f.z, S.yaw); fx.sfx('crunch'); };
    },
    run(t, dt, W) {
      const P = W.peng, A = P.add; S.w = sm(TP + .2, TP + 3, t); S.apart = sm(TG, TG + 5, t); P.wind = 1 + sm(TG - .2, TG + .4, t) * (1 - sm(TD + .6, TD + 2.5, t)) * 1.6;
      if (t < TU) { walk(S, P, way, cruise(t, TU, way.len, .6), dt, peakH); P.setPose('walk'); A.lean = .1; A.fa = .12 + Math.sin(t * 2.3) * .06; }
      else if (t < TD) {                                                  // on the top: he turns round, and tries it
        const turning = t > TU + .4 && Math.abs(S.yaw) > .06; if (t > TU + .4) S.yaw = turn(S.yaw, 0, kk(3.2, dt));
        P.root.position.set(0, 0, 0); P.root.rotation.set(0, S.yaw, 0); P.walking = turning; if (turning) P.advance(dt * .07);
        P.setPose(t < TP ? 'stand' : 'proud', false, 4); if (once(S, 'legend', t > TP - .5)) S.fx.sfx('legend');
        const gs = sm(TG, TD, t); if (once(S, 'gust', t > TG - .15)) { S.fx.sfx('gust'); P.hatV[0] -= 9; P.hatV[1] += 5; }
        A.lean = damp(A.lean, -gs * .34 + Math.sin(t * 13) * .03 * gs, 8, dt); A.fa = t > TP ? Math.sin(t * 1.1) * .05 + Math.sin(t * 16) * .1 * gs : 0; A.hz = Math.sin(t * .6) * .03;
      } else {                                                            // over he goes, into the snow, and stays there
        P.walking = false; P.root.position.set(0, 0, -.03 * sm(TD, TD + .4, t)); P.root.rotation.set(0, 0, 0); P.setPose('supine', false, 7); A.lean = damp(A.lean, 0, 6, dt); A.fa = 0; A.hz = 0; P.zzz = t > TD + 1.6 ? 1 : 0;
        if (once(S, 'thud', t > TD + .32)) { S.fx.sfx('thud'); for (let i = 0; i < 12; i++) { const a = R() * 6.28; puffs.emit(Math.cos(a) * .13, .02, -.12 + Math.sin(a) * .12, Math.cos(a) * (.4 + R() * .5), .3 + R() * .45, Math.sin(a) * (.4 + R() * .5) - .15, .04 + R() * .05, .4 + R() * .35); } }
      }
    },
    update(dt, T, W) {
      sun.position.copy(S.sun).multiplyScalar(230); sun2.position.copy(sun.position); sun.position.y -= 2;
      const tall = S.a < 1, up = tall ? .76 : .3, k = tall ? .92 : 1.1, w = S.w, e = ease(w);       // on a tall screen the wings go up; on a wide one, out
      for (let i = 0; i < 2; i++) { const sd = i ? -1 : 1; wl[i].rotation.z = sd * (up - (1 - e) * 1.25 - S.apart * .22 + Math.sin(T * .5 + i * .6) * .035); wl[i].scale.setScalar(k * (.3 + .7 * e)); wl[i].position.x = sd * S.apart * 1.6; wl[i].children[0].material.opacity = sm(0, .5, w) * (1 - S.apart * .7); }
      wings.visible = w > 0; wings.position.y = (tall ? -.6 : .1) + Math.sin(T * .4) * .06 - (1 - e) * 1.2;
      for (const s of banks) { const u = s.userData; s.position.x = Math.cos(u.a) * u.d + Math.sin(T * .05 + u.w) * 1.5; }
      sea.offset.x = T * .002; snow.update(dt, T, W.cam, 1.5 * W.peng.wind, .35); puffs.update(dt);
    } };
  return S;
}
