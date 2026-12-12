// peng — boot, the start screen, input, captions and the date stamp, the two screens you read, the frame loop.
import * as THREE from 'three';
import { makeTextures, LoFi, SHARED, clamp } from './fx.js';
import { Sound } from './audio.js';
import { World } from './world.js';
import { Director } from './director.js';

window.PG_UP = 1; // tells js/boot.js that the scripts arrived

/* ======== edit these when the links are live ======== */
const CONFIG = {
  ca: '',    // contract address
  x: '',     // X (Twitter) profile link
  buy: '',   // where to buy
};
const PICS = [
  { img: 'img/p1.webp', cap: 'peng, outside.' },
  { img: 'img/p2.webp', cap: 'peng and the phone.' },
  { img: 'img/p3.webp', cap: 'peng, face up.' },
  { img: 'img/p4.webp', cap: 'the bowl is bigger than peng.' },
  { img: 'img/p5.webp', cap: 'peng does not pedal.' },
  { img: 'img/p6.webp', cap: 'everyone is shouting. peng is fine.' },
];
// what he says when prodded: asleep, awake, and in the middle of something
const LINES = { asleep: ['zzz.', '...', 'five more minutes.', 'no.', 'mm. noodles.'], awake: ['hello.', 'ok.', 'is it noodles?', 'peng saw nothing.', 'yes. it is a hat.'], busy: ['not now.', 'peng is busy.', 'watch.', '!'] };
const STATIONS = ['nap', 'about', 'pics'];

const $ = s => document.querySelector(s);
const gate = $('#gate'), pfill = $('#pfill'), psub = $('#psub'), prog = $('#prog'), gmsg = $('#gmsg'), grow = $('#grow');
const ui = $('#ui'), capEl = $('#cap'), bubbleEl = $('#bubble'), stampEl = $('#stamp'), countEl = $('#count'), recEl = $('#rec'), barsEl = $('#bars');
const navBtns = [...document.querySelectorAll('.keys [data-st]')], aboutW = $('#about'), picsW = $('#pics'), sndBtn = $('#snd');
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const sound = new Sound();

/* ---------- loader ---------- */
function setProgress(p) { const k = Math.round(clamp(p, 0, 1) * 100); pfill.style.transform = `scaleX(${k / 100})`; psub.textContent = k + '%'; prog.textContent = 'Loading ' + k + '%'; }

/* ---------- links, contract, sound ---------- */
function link(el, url, label) { if (!el || !url) return; el.href = url; el.target = '_blank'; el.rel = 'noopener'; el.removeAttribute('aria-disabled'); if (label) { el.setAttribute('aria-label', label); el.title = label; } }
link($('#xlink'), CONFIG.x, 'peng on X'); link($('#xbtn'), CONFIG.x); link($('#buy'), CONFIG.buy, 'Buy peng'); link($('#buybtn'), CONFIG.buy);
if (CONFIG.ca) {
  const b = $('#copy'); $('#ca').textContent = CONFIG.ca; b.disabled = false;
  b.onclick = () => { const done = () => { b.textContent = 'Copied'; setTimeout(() => b.textContent = 'Copy address', 1400); sound.play('key'); }; if (navigator.clipboard) navigator.clipboard.writeText(CONFIG.ca).then(done, () => { }); };
}
function syncSnd() { sndBtn.setAttribute('aria-pressed', String(!sound.muted)); sndBtn.setAttribute('aria-label', sound.muted ? 'Sound is off' : 'Sound is on'); sndBtn.title = sound.muted ? 'Turn sound on' : 'Turn sound off'; }
syncSnd(); sndBtn.onclick = () => { sound.init(); sound.setMuted(!sound.muted); sound.resume(); if (state !== 'gate') sound.start(); syncSnd(); };
// how many times you have woken him: kept on this device only
let pokes = 0; try { pokes = +localStorage.getItem('peng_pokes') || 0; } catch (e) { }
function showPokes() { $('#pokes').textContent = pokes === 0 ? 'not yet. you can tap him.' : pokes === 1 ? 'once, by you' : pokes + ' times, by you'; }
showPokes();

/* ---------- three ---------- */
let renderer, post, world, director, ready = false; const bars = [];
const canvas = $('#gl');
function fail(e, why) { console.error(e); gmsg.textContent = 'The camera would not start.'; const el = $('#err'); if (why) { el.textContent = why; $('#gretry').hidden = false; } el.hidden = false; $('.pbar').hidden = true; psub.hidden = true; gate.classList.add('failed'); prog.textContent = gmsg.textContent + ' ' + el.textContent; }
try {
  renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
  renderer.setPixelRatio(1); renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
} catch (e) { fail(e); }

const step = () => new Promise(r => setTimeout(r, 0));
async function load() {
  await Promise.race([Promise.all(['20px "Pixelify Sans"', 'bold 20px "Pixelify Sans"'].map(f => document.fonts.load(f))), new Promise(r => setTimeout(r, 2500))]).catch(() => { });
  setProgress(.2); await step();
  makeTextures(); post = new LoFi(renderer);
  world = new World(renderer); setProgress(.7); await step();
  director = new Director(world, post, {
    scene: (i, sc) => { sound.hush(); setCaption(''); stampEl.textContent = sc.stamp; countEl.textContent = (i + 1) + '/' + director.scenes.length; hideBubble(); sound.setScene(sc.snd); bars.forEach((b, k) => { b.classList.toggle('done', k < i); b.setAttribute('aria-current', k === i ? 'true' : 'false'); }); },
    caption: setCaption, stamp: s => { stampEl.textContent = s; }, sfx: n => sound.play(n),
  });
  director.calm = reduce;
  // one bar for each clip, along the top: it fills as the clip plays, and takes you there
  director.scenes.forEach((sc, i) => { const b = document.createElement('button'); b.type = 'button'; b.setAttribute('aria-label', 'Clip ' + (i + 1) + ': ' + sc.name); b.appendChild(document.createElement('i')); b.onclick = () => { if (state !== 'live') return; sound.play('key'); setStation(0); ui.classList.add('used'); director.go(i); }; barsEl.appendChild(b); bars.push(b); });
  resize(); addEventListener('resize', resize);
  director.gate(); director.update(.016); world.update(.016, 0);
  world.warm(); post.render(world.scene, world.cam); setProgress(1); await step();
  prog.textContent = 'Ready'; ready = true;
  gmsg.textContent = ''; $('.pbar').hidden = true; psub.hidden = true; grow.hidden = false; gate.classList.add('live'); $('#enter').focus({ preventScroll: true });
  requestAnimationFrame(frame);
}
if (renderer) load().catch(e => fail(e, 'It stopped while loading. Check your connection, then try again.'));

function resize() {
  const pr = Math.min(devicePixelRatio || 1, 2), w = Math.round(innerWidth * pr), h = Math.round(innerHeight * pr);
  renderer.setSize(w, h, false); post.setSize(w, h, innerWidth, innerHeight); world.resize(innerWidth, innerHeight);
}

/* ---------- state ---------- */
let state = 'gate', T = 0, tS = 0, last = 0, station = 0;
function begin() {
  if (!ready || state !== 'gate') return;
  if (sound.init()) { sound.setMuted(false); sound.resume(); sound.start(); syncSnd(); }
  gate.classList.add('off'); setTimeout(() => gate.hidden = true, 300);
  state = 'live'; tS = 0; last = performance.now(); ui.classList.add('on'); director.start();
}
$('#enter').onclick = () => begin();

function setStation(i) {
  if (state !== 'live') return; i = clamp(i, 0, 2); if (i === station) return;
  station = i; navBtns.forEach((b, k) => b.setAttribute('aria-pressed', String(k === i)));
  ui.classList.add('used'); ui.classList.toggle('side', i !== 0); director.paused = i !== 0; hideBubble();
  for (const w of [aboutW, picsW]) { const on = (w === aboutW && i === 1) || (w === picsW && i === 2); w.classList.toggle('on', on); w.setAttribute('aria-hidden', String(!on)); w.inert = !on; }
  if (i === 2) requestAnimationFrame(() => showPic(gi, true));
}
navBtns.forEach((b, k) => b.onclick = () => { sound.play('key'); setStation(k); });
document.querySelectorAll('[data-close]').forEach(b => b.onclick = () => { sound.play('key'); setStation(0); });
// scrolling does not skip a clip: forward only once it has played to its end (it moves on by itself then); back is always allowed
function advance(dir) { if (state !== 'live') return; if (station !== 0) { setStation(0); return; } if (dir > 0 && director.bt < director.dur) return; ui.classList.add('used'); director.step(dir); }

/* ---------- captions: written a word at a time ---------- */
let capNow = '';
function setCaption(t) {
  t = t || ''; if (t === capNow) return; capNow = t; capEl.setAttribute('aria-label', t); capEl.textContent = ''; capEl.classList.remove('in');
  t.split(' ').forEach((w, i) => { const s = document.createElement('span'); s.textContent = w; s.style.transitionDelay = (i * .09) + 's'; s.setAttribute('aria-hidden', 'true'); capEl.appendChild(s); capEl.appendChild(document.createTextNode(' ')); });
  requestAnimationFrame(() => requestAnimationFrame(() => capEl.classList.add('in')));
}
/* ---------- what he says ---------- */
let bubbleT = 0;
function showBubble(text) { bubbleEl.textContent = text; bubbleEl.classList.add('on'); bubbleT = 2.6; }
function hideBubble() { bubbleEl.classList.remove('on'); bubbleT = 0; }
function prod() {
  const L = LINES[world.peng.mood]; world.peng.poke(); sound.play('squeak'); showBubble(L[(Math.random() * L.length) | 0]);
  pokes++; try { localStorage.setItem('peng_pokes', String(pokes)); } catch (e) { } showPokes(); ui.classList.add('used');
}

/* ---------- pics: a strip you swipe ---------- */
const roll = $('#roll'), picCap = $('#piccap'), picN = $('#picn'); let gi = 0;
PICS.forEach((m, i) => { const f = document.createElement('figure'), im = document.createElement('img'); im.src = m.img; im.alt = m.cap; im.loading = i ? 'lazy' : 'eager'; im.decoding = 'async'; im.draggable = false; f.appendChild(im); roll.appendChild(f); });
function showPic(i, jump) { gi = (i + PICS.length) % PICS.length; roll.scrollTo({ left: gi * roll.clientWidth, behavior: jump || reduce ? 'auto' : 'smooth' }); labelPic(); }
function labelPic() { picCap.textContent = PICS[gi].cap; picN.textContent = (gi + 1) + '/' + PICS.length; }
roll.addEventListener('scroll', () => { const i = Math.round(roll.scrollLeft / Math.max(1, roll.clientWidth)); if (i !== gi && i >= 0 && i < PICS.length) { gi = i; labelPic(); } }, { passive: true });
labelPic(); $('#prev').onclick = () => { sound.play('key'); showPic(gi - 1); }; $('#next').onclick = () => { sound.play('key'); showPic(gi + 1); };

/* ---------- input ---------- */
let wAcc = 0, wLock = 0;
addEventListener('wheel', e => {
  if (state !== 'live' || e.target.closest('.sheet')) return; const now = performance.now();
  const d = e.deltaMode === 1 ? e.deltaY * 33 : e.deltaMode === 2 ? e.deltaY * innerHeight : e.deltaY;
  if (now < wLock) { wAcc = 0; return; }
  wAcc += d; if (Math.abs(wAcc) > 40) { advance(Math.sign(wAcc)); wAcc = 0; wLock = now + 900; }
}, { passive: true });
let ty = 0, tx = 0, tEl = null;
addEventListener('touchstart', e => { const p = e.touches[0]; ty = p.clientY; tx = p.clientX; tEl = e.target; }, { passive: true });
addEventListener('touchend', e => {
  if (state !== 'live') return; const p = e.changedTouches[0], dy = ty - p.clientY, dx = tx - p.clientX;
  if (tEl && tEl.closest && (tEl.closest('.sheet') || tEl.closest('.keys'))) return;
  if (Math.abs(dy) > 50 && Math.abs(dy) > Math.abs(dx) * 1.2) advance(Math.sign(dy));
}, { passive: true });
addEventListener('keydown', e => {
  if (state === 'gate') return;
  if (e.key === 'Escape') { setStation(0); return; }
  if (e.target.closest && e.target.closest('button, a')) { if (e.key === ' ' || e.key === 'Enter') return; }
  if (station === 2) { if (e.key === 'ArrowRight') { e.preventDefault(); showPic(gi + 1); } if (e.key === 'ArrowLeft') { e.preventDefault(); showPic(gi - 1); } return; }
  if (station === 1) return;
  if (['ArrowDown', 'PageDown', ' ', 'ArrowRight'].includes(e.key)) { e.preventDefault(); advance(1); }
  if (['ArrowUp', 'PageUp', 'ArrowLeft'].includes(e.key)) { e.preventDefault(); advance(-1); }
});
const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
function hitPeng(e) { const r = canvas.getBoundingClientRect(); ndc.set((e.clientX - r.left) / r.width * 2 - 1, -(e.clientY - r.top) / r.height * 2 + 1); ray.setFromCamera(ndc, world.cam); return world.peng.hit(ray.ray); }
let downAt = null;
canvas.addEventListener('pointermove', e => { if (state === 'live' && station === 0) canvas.style.cursor = hitPeng(e) ? 'pointer' : ''; });
canvas.addEventListener('pointerdown', e => { downAt = { x: e.clientX, y: e.clientY }; });
canvas.addEventListener('pointerup', e => {
  if (!downAt) return; const moved = Math.hypot(e.clientX - downAt.x, e.clientY - downAt.y); downAt = null;
  if (state !== 'live' || moved > 12) return;
  if (station !== 0) { setStation(0); return; }
  if (hitPeng(e)) prod();
});
document.addEventListener('visibilitychange', () => { if (document.hidden) sound.suspend(); else if (state !== 'gate') sound.resume(); });

/* ---------- frame ---------- */
const _h = new THREE.Vector3(); let recS = -1;
// what the camera writes on its own screen: how long this clip has run, and how far through it is
function hud() {
  if (director.i < 0) return; const bt = Math.min(director.bt, director.dur), s = Math.floor(bt);
  if (s !== recS) { recS = s; recEl.textContent = '00:' + String(s).padStart(2, '0'); }
  bars[director.i].firstChild.style.transform = `scaleX(${(bt / director.dur).toFixed(3)})`;
}
function draw(dt) {
  if (bubbleT > 0) {
    bubbleT -= dt; if (bubbleT <= 0) hideBubble();
    world.peng.headPos(_h); _h.y += .09; _h.project(world.cam);
    const bx = clamp((_h.x * .5 + .5) * innerWidth + 14, 24, innerWidth - 170), by = clamp((-_h.y * .5 + .5) * innerHeight - 4, 90, innerHeight - 140);
    bubbleEl.style.left = bx + 'px'; bubbleEl.style.top = by + 'px';
  }
  hud(); post.render(world.scene, world.cam);
}
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(window.PG_DTMAX || .05, Math.max(0, (now - last) / 1000)); last = now;
  if (!ready || window.PG_MANUAL) return;
  T += dt; SHARED.uTime.value = T; if (state !== 'gate') tS += dt;
  director.update(dt); world.update(dt, T); draw(dt);
}

// tiny hook for automated checks
window.PG = { THREE, get state() { return state; }, get t() { return tS; }, get station() { return station; }, get beat() { return director ? director.beat : -1; }, get world() { return world; }, get director() { return director; },
  get renderer() { return renderer; }, get post() { return post; }, get sound() { return sound; },
  go: i => setStation(i), next: () => advance(1), prev: () => advance(-1), tap: () => prod(), enter: () => begin(), beatTo: i => director.go(i),
  // with window.PG_MANUAL set nothing moves by itself: seek(clip, second, {p, l, fov}) plays that far unseen and draws one frame; step(dt) draws the next
  seek(i, t, free) { if (state === 'gate') begin(); director.free = free || null; director.seek(i, t); T = director.t; SHARED.uTime.value = T; world.update(1e-4, T); draw(0); return [director.i, +director.bt.toFixed(2), director.ci]; },
  step(dt) { T += dt; SHARED.uTime.value = T; director.update(dt); world.update(dt, T); draw(dt); return +director.bt.toFixed(2); },
  draw() { world.update(1e-4, T); draw(0); } };
