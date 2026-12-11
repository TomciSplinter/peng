// peng — sound, all made in the browser, nothing downloaded.
// Each place has its own air (cicadas, wind over snow, a night market, mountain wind);
// a small lullaby leaks out of his earphones; the phone, the camera, the snow and the penguin make their own noises.
const mtof = m => 440 * Math.pow(2, (m - 69) / 12);
// a lullaby in three-four: [note, beats]
const TUNE = [[74, 1], [71, 1], [67, 1], [69, 2], [71, 1], [72, 1], [69, 1], [66, 1], [67, 3], [74, 1], [71, 1], [67, 1], [76, 2], [74, 1], [72, 1], [71, 1], [69, 1], [67, 3]];
// how loud each layer is in each place: cicadas, wind, high wind, crowd, sizzle, music, crickets, frogs, birds, snore
const MIX = {
  gate:  { cic: .5, wind: .12, hiss: 0, crowd: 0, siz: 0, mus: .75, crk: 0, frog: 0, bird: .8, snore: .6 },
  bench: { cic: .7, wind: .12, hiss: 0, crowd: 0, siz: 0, mus: .9, crk: 0, frog: 0, bird: 1, snore: 1 },
  lake:  { cic: 0, wind: .42, hiss: .22, crowd: 0, siz: 0, mus: 0, crk: 0, frog: 0, bird: .35, snore: 0 },
  stall: { cic: 0, wind: .14, hiss: 0, crowd: 1, siz: 1, mus: .42, crk: 0, frog: 0, bird: 0, snore: 0 },
  peak:  { cic: 0, wind: .62, hiss: .8, crowd: 0, siz: 0, mus: 0, crk: 0, frog: 0, bird: 0, snore: 0 },
};
export class Sound {
  constructor() { this.ctx = null; this.muted = false; this.started = false; this.scene = 'gate'; this.mix = MIX.gate; this.ni = 0; this.nextNote = 0; this.ev = {}; try { this.muted = localStorage.getItem('peng_mute') === '1'; } catch (e) { } }
  init() {
    if (this.ctx) return true; const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return false;
    const c = this.ctx = new AC();
    this.master = c.createGain(); this.master.gain.value = this.muted ? 0 : .9;
    const comp = c.createDynamicsCompressor(); comp.threshold.value = -18; comp.ratio.value = 3; comp.attack.value = .01; comp.release.value = .25;
    const lim = c.createDynamicsCompressor(); lim.threshold.value = -3; lim.knee.value = 2; lim.ratio.value = 20; lim.attack.value = .002; lim.release.value = .1;
    this.master.connect(comp); comp.connect(lim); lim.connect(c.destination);
    // a little air round everything
    const len = Math.floor(c.sampleRate * 1.4), ir = c.createBuffer(2, len, c.sampleRate);
    for (let ch = 0; ch < 2; ch++) { const d = ir.getChannelData(ch); let lp = 0; for (let i = 0; i < len; i++) { const t = i / len; lp += ((Math.random() * 2 - 1) - lp) * (.6 - .4 * t); d[i] = lp * Math.pow(1 - t, 3); } }
    this.rev = c.createConvolver(); this.rev.buffer = ir; const rg = c.createGain(); rg.gain.value = .3; this.rev.connect(rg); rg.connect(this.master);
    this.amb = c.createGain(); this.amb.gain.value = 0; this.amb.connect(this.master);
    this.sfx = c.createGain(); this.sfx.gain.value = 1.5; this.sfx.connect(this.master); this.sfx.connect(this.rev);
    // music comes out of something small: an earphone, a radio
    this.mus = c.createGain(); this.mus.gain.value = 0; const hp = c.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 620; const lp = this.musLP = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 3400;
    this.mus.connect(hp); hp.connect(lp); lp.connect(this.amb); lp.connect(this.rev);
    const n = c.sampleRate * 2, nb = this.noiseBuf = c.createBuffer(1, n, c.sampleRate), nd = nb.getChannelData(0); for (let i = 0; i < n; i++) nd[i] = Math.random() * 2 - 1;
    return true;
  }
  resume() { if (this.ctx && this.ctx.state !== 'running') this.ctx.resume(); }
  suspend() { if (this.ctx && this.ctx.state === 'running') this.ctx.suspend(); }
  setMuted(m) { this.muted = m; try { localStorage.setItem('peng_mute', m ? '1' : '0'); } catch (e) { } if (this.master) this.master.gain.setTargetAtTime(m ? 0 : .9, this.ctx.currentTime, .05); }
  noise(loop = true) { const s = this.ctx.createBufferSource(); s.buffer = this.noiseBuf; s.loop = loop; s.loopStart = Math.random(); return s; }
  lfo(f, depth, target) { const o = this.ctx.createOscillator(), g = this.ctx.createGain(); o.frequency.value = f; g.gain.value = depth; o.connect(g); g.connect(target); o.start(); return o; }
  /* ----- the air of each place: every layer runs all the time, turned up or down ----- */
  start() {
    if (!this.ctx || this.started) return; this.started = true; const c = this.ctx, t = c.currentTime, L = this.L = {};
    const layer = (name, build) => { const g = c.createGain(); g.gain.value = 0; g.connect(this.amb); build(g); L[name] = g; };
    layer('cic', (out) => { const s = this.noise(), f = c.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 5400; f.Q.value = 7; const f2 = c.createBiquadFilter(); f2.type = 'bandpass'; f2.frequency.value = 7200; f2.Q.value = 9; const a = c.createGain(); a.gain.value = .5; s.connect(f); s.connect(f2); f.connect(a); f2.connect(a); const sw = c.createGain(); sw.gain.value = .6; a.connect(sw); sw.connect(out); this.lfo(41, .5, a.gain); this.lfo(.11, .4, sw.gain); s.start(t); });
    layer('wind', (out) => { const s = this.noise(), f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 420; f.Q.value = .4; const a = c.createGain(); a.gain.value = .6; s.connect(f); f.connect(a); a.connect(out); this.lfo(.09, .3, a.gain); this.lfo(.23, 140, f.frequency); s.start(t); });
    layer('hiss', (out) => { const s = this.noise(), f = c.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 1500; f.Q.value = 2.2; const a = c.createGain(); a.gain.value = .5; s.connect(f); f.connect(a); a.connect(out); this.lfo(.17, .35, a.gain); this.lfo(.31, 600, f.frequency); s.start(t); });
    layer('crowd', (out) => { const a = c.createGain(); a.gain.value = .55; for (const [fr, q] of [[430, .9], [900, 1.3], [1700, 1.6]]) { const s = this.noise(), f = c.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = fr; f.Q.value = q; const g = c.createGain(); g.gain.value = .5; s.connect(f); f.connect(g); g.connect(a); this.lfo(2.3 + fr / 700, .3, g.gain); this.lfo(.31 + fr / 3000, fr * .2, f.frequency); s.start(t); } a.connect(out); });
    layer('siz', (out) => { const s = this.noise(), f = c.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = 5200; const a = c.createGain(); a.gain.value = .5; s.connect(f); f.connect(a); a.connect(out); this.lfo(13, .22, a.gain); this.lfo(7.3, .16, a.gain); this.lfo(.21, .2, a.gain); s.start(t); });
    this.setScene(this.scene, .1); this.amb.gain.setTargetAtTime(3, t, 1.2);
    this.nextNote = t + 1.2; for (const k of ['crk', 'frog', 'bird', 'snore', 'moto']) this.ev[k] = t + 1 + Math.random() * 3;
    this.tick();
  }
  // the levels, per layer, that make each place sound right together
  setScene(name, tc = .7) {
    this.scene = name; const m = this.mix = MIX[name] || MIX.bench; if (!this.started) return; const t = this.ctx.currentTime, L = this.L;
    const lv = { cic: .05, wind: .42, hiss: .1, crowd: .15, siz: .016 };
    for (const k in lv) L[k].gain.setTargetAtTime(lv[k] * m[k], t, tc);
    this.mus.gain.setTargetAtTime(m.mus * .5, t, tc); this.musLP.frequency.setTargetAtTime(name === 'stall' ? 1500 : 3400, t, tc);
  }
  tone(f, t, dur, vol, type = 'sine', dest = this.sfx, f2 = 0) { const c = this.ctx, o = c.createOscillator(), g = c.createGain(); o.type = type; o.frequency.setValueAtTime(f, t); if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + dur); g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + Math.min(.012, dur * .3)); g.gain.exponentialRampToValueAtTime(.0001, t + dur); o.connect(g); g.connect(dest); o.start(t); o.stop(t + dur + .02); return o; }
  burst(t, dur, vol, type, freq, q, dest = this.sfx, f2 = 0) { const c = this.ctx, s = this.noise(false), f = c.createBiquadFilter(), g = c.createGain(); f.type = type; f.frequency.setValueAtTime(freq, t); if (f2) f.frequency.exponentialRampToValueAtTime(f2, t + dur); f.Q.value = q; g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + Math.min(.01, dur * .3)); g.gain.exponentialRampToValueAtTime(.0001, t + dur); s.connect(f); f.connect(g); g.connect(dest); s.start(t); s.stop(t + dur + .05); }
  // a note of the lullaby: a small bell
  note(m, t, vol) { const f = mtof(m); this.tone(f, t, 1.1, vol, 'sine', this.mus); this.tone(f * 2, t, .5, vol * .3, 'sine', this.mus); this.tone(f * 3.01, t, .18, vol * .12, 'sine', this.mus); }
  tick() {
    if (!this.ctx) return; const c = this.ctx, now = c.currentTime, m = this.mix, E = this.ev, R = Math.random;
    while (this.nextNote < now + .4) { const [n, b] = TUNE[this.ni % TUNE.length]; if (m.mus > 0) this.note(n, this.nextNote, .2); this.nextNote += b * .66 + (this.ni % TUNE.length === TUNE.length - 1 ? 1.4 : 0); this.ni++; }
    if (now > E.crk) { E.crk = now + .52 + R() * .2; if (m.crk > 0) { const f = R() < .7 ? 4300 : 3800, v = .05 * m.crk * (.5 + R() * .5); for (let i = 0; i < 3; i++) this.tone(f, now + .05 + i * .045, .03, v, 'sine', this.amb); } }
    if (now > E.frog) { E.frog = now + 1.2 + R() * 3.2; if (m.frog > 0) { const t = now + .05, f = 150 + R() * 90, n = 2 + (R() * 3 | 0); for (let i = 0; i < n; i++) { const o = this.tone(f, t + i * .19, .13, .045 * m.frog, 'sawtooth', this.amb, f * .86); } } }
    if (now > E.bird) { E.bird = now + 1.6 + R() * 4; if (m.bird > 0) { const t = now + .05, f = 2500 + R() * 1500, n = 2 + (R() * 3 | 0); for (let i = 0; i < n; i++) this.tone(f, t + i * .11, .07, .016 * m.bird, 'sine', this.amb, f * (1.25 + R() * .3)); } }
    if (now > E.snore) { E.snore = now + 4.19; if (m.snore > 0) { const t = now + .05; this.burst(t, 1.5, .02 * m.snore, 'bandpass', 300, 1.2, this.amb, 520); this.tone(1250, t + 1.9, 1.1, .006 * m.snore, 'sine', this.amb, 980); } }
    if (now > E.moto) { E.moto = now + 9 + R() * 12; if (this.scene === 'stall') { const t = now + .1, o = c.createOscillator(), f = c.createBiquadFilter(), g = c.createGain(); o.type = 'sawtooth'; o.frequency.setValueAtTime(95, t); o.frequency.linearRampToValueAtTime(128, t + 1.6); o.frequency.linearRampToValueAtTime(84, t + 3.6); f.type = 'lowpass'; f.frequency.value = 520; g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(.05, t + 1.6); g.gain.exponentialRampToValueAtTime(.0001, t + 3.8); o.connect(f); f.connect(g); g.connect(this.amb); o.start(t); o.stop(t + 4); } }
    this.timer = setTimeout(() => this.tick(), 120);
  }
  /* ----- things that happen ----- */
  play(name) { if (this.ctx && this[name]) this[name](); }
  // long noises are kept track of, so that the next clip can cut them short
  keep(g, nodes, until) { (this.long = (this.long || []).filter(o => o.until > this.ctx.currentTime)).push({ g, nodes, until }); }
  hush() { if (!this.ctx || !this.long) return; const t = this.ctx.currentTime; for (const o of this.long) if (o.until > t) { try { o.g.gain.cancelScheduledValues(t); o.g.gain.setTargetAtTime(0, t, .03); for (const n of o.nodes) n.stop(t + .25); } catch (e) { } } this.long = []; }
  // an old camera phone starting to record: two notes
  rec() { const t = this.ctx.currentTime; this.tone(1568, t + .02, .07, .045, 'square'); this.tone(2093, t + .13, .1, .045, 'square'); }
  // his feet: in snow, and on a plastic table
  crunch() { const t = this.ctx.currentTime, f = 650 + Math.random() * 500; this.burst(t, .1, .085, 'bandpass', f, 1.1, this.sfx, f * .5); this.burst(t + .025, .05, .03, 'highpass', 3600, .7); }
  pat() { const t = this.ctx.currentTime; this.tone(250 + Math.random() * 70, t, .045, .06, 'sine', this.sfx, 140); this.burst(t, .02, .03, 'highpass', 2400, .7); }
  // his feet go: a squeak, and he is down
  slip() { const t = this.ctx.currentTime; this.tone(1300, t, .16, .11, 'triangle', this.sfx, 2300); this.tone(130, t + .2, .16, .2, 'sine', this.sfx, 60); this.burst(t + .2, .14, .11, 'lowpass', 600, .7); }
  // on his front down the snow and out over the ice
  whoosh() { const c = this.ctx, t = c.currentTime + .2, s = this.noise(true), f = c.createBiquadFilter(), g = c.createGain(); f.type = 'bandpass'; f.Q.value = 1.1; f.frequency.setValueAtTime(500, t); f.frequency.exponentialRampToValueAtTime(1900, t + 1.1); f.frequency.exponentialRampToValueAtTime(3200, t + 2); f.frequency.exponentialRampToValueAtTime(1400, t + 4.6);
    g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(.2, t + .7); g.gain.exponentialRampToValueAtTime(.07, t + 1.9); g.gain.exponentialRampToValueAtTime(.0001, t + 4.7); s.connect(f); f.connect(g); g.connect(this.sfx); s.start(t); s.stop(t + 4.8); this.keep(g, [s], t + 4.8); }
  // the float, and what took it
  blip() { const t = this.ctx.currentTime; this.tone(520, t, .06, .06, 'sine', this.sfx, 1150); }
  plop() { const t = this.ctx.currentTime; this.tone(300, t, .1, .16, 'sine', this.sfx, 950); this.tone(170, t + .02, .14, .12, 'sine', this.sfx, 90); }
  splash() { const t = this.ctx.currentTime; this.burst(t, .4, .09, 'highpass', 1800, .7); this.burst(t + .04, .25, .07, 'bandpass', 900, 1.2, this.sfx, 400); this.tone(260, t, .12, .1, 'sine', this.sfx, 800); }
  // into the snow
  thud() { const t = this.ctx.currentTime; this.tone(120, t, .2, .23, 'sine', this.sfx, 52); this.burst(t, .22, .13, 'lowpass', 520, .7); this.burst(t + .05, .3, .05, 'highpass', 2600, .7); }
  gust() { const c = this.ctx, t = c.currentTime, s = this.noise(false), f = c.createBiquadFilter(), g = c.createGain(); f.type = 'bandpass'; f.Q.value = .9; f.frequency.setValueAtTime(320, t); f.frequency.exponentialRampToValueAtTime(1250, t + .8); f.frequency.exponentialRampToValueAtTime(380, t + 1.9); g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(.42, t + .7); g.gain.exponentialRampToValueAtTime(.0001, t + 1.95); s.connect(f); f.connect(g); g.connect(this.sfx); s.start(t); s.stop(t + 1.98); this.keep(g, [s], t + 1.98); }
  // bamboo taking his weight as he turns over
  creak() { const t = this.ctx.currentTime; for (const [d, f] of [[0, 310], [.34, 250], [.9, 280]]) { this.burst(t + d, .16, .13, 'bandpass', f, 9, this.sfx, f * .82); this.tone(f * .5, t + d, .12, .035, 'triangle', this.sfx, f * .42); } this.burst(t + .2, .9, .03, 'lowpass', 900, .5); }
  key() { const t = this.ctx.currentTime; this.tone(941, t, .06, .05, 'sine'); this.tone(1336, t, .06, .05, 'sine'); }
  pop() { const t = this.ctx.currentTime; this.tone(620, t, .07, .12, 'sine', this.sfx, 1150); }
  // him
  squeak() { const c = this.ctx, t = c.currentTime, o = c.createOscillator(), g = c.createGain(), b = 1500 + Math.random() * 300; o.type = 'triangle'; o.frequency.setValueAtTime(b, t); o.frequency.exponentialRampToValueAtTime(b * 1.6, t + .07); o.frequency.exponentialRampToValueAtTime(b * 1.1, t + .19); const v = c.createOscillator(), vg = c.createGain(); v.frequency.value = 38; vg.gain.value = 90; v.connect(vg); vg.connect(o.frequency); g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(.2, t + .02); g.gain.exponentialRampToValueAtTime(.0001, t + .22); o.connect(g); g.connect(this.sfx); o.start(t); v.start(t); o.stop(t + .25); v.stop(t + .25); }
  slurp() { const t = this.ctx.currentTime; this.burst(t, 1.25, .22, 'bandpass', 420, 5, this.sfx, 2600); this.burst(t, 1.25, .085, 'bandpass', 900, 3, this.sfx, 3600); this.tone(380, t + 1.27, .05, .13, 'sine', this.sfx, 820); }
  bell() { const t = this.ctx.currentTime; for (const d of [0, .17]) { this.tone(2090, t + d, .7, .07, 'sine'); this.tone(3170, t + d, .5, .045, 'sine'); this.tone(5210, t + d, .2, .02, 'sine'); this.burst(t + d, .012, .1, 'highpass', 3000, 1); } }
  // the phone, on wood
  buzz() { const c = this.ctx, t = c.currentTime, o = c.createOscillator(), f = c.createBiquadFilter(), g = c.createGain(); o.type = 'square'; o.frequency.value = 162; f.type = 'lowpass'; f.frequency.value = 700; g.gain.setValueAtTime(.0001, t); g.gain.linearRampToValueAtTime(.09, t + .03); g.gain.setValueAtTime(.09, t + .38); g.gain.linearRampToValueAtTime(.0001, t + .42); o.connect(f); f.connect(g); g.connect(this.sfx); o.start(t); o.stop(t + .45);
    const s = this.noise(false), bf = c.createBiquadFilter(), ng = c.createGain(), am = c.createGain(); bf.type = 'bandpass'; bf.frequency.value = 2300; bf.Q.value = 2; ng.gain.value = 0; am.gain.value = .028; this.lfo2 = c.createOscillator(); this.lfo2.type = 'square'; this.lfo2.frequency.value = 162; this.lfo2.connect(am); am.connect(ng.gain); s.connect(bf); bf.connect(ng); ng.connect(this.sfx); s.start(t); s.stop(t + .42); this.lfo2.start(t); this.lfo2.stop(t + .42); }
  // the old story: a big chord, opening slowly
  legend() { const c = this.ctx, t = c.currentTime, f = c.createBiquadFilter(), g = c.createGain(); f.type = 'lowpass'; f.frequency.setValueAtTime(260, t); f.frequency.exponentialRampToValueAtTime(2400, t + 4.2); f.frequency.exponentialRampToValueAtTime(500, t + 9.5); g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(.04, t + 3.6); g.gain.setValueAtTime(.04, t + 6); g.gain.exponentialRampToValueAtTime(.0001, t + 10); f.connect(g); g.connect(this.sfx);
    const os = []; for (const m of [43, 50, 55, 59, 62, 67, 71]) for (const d of [-6, 5]) { const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = mtof(m); o.detune.value = d + (Math.random() - .5) * 4; o.connect(f); o.start(t); o.stop(t + 10.2); os.push(o); } this.keep(g, os, t + 10.2);
    const mg = c.createGain(); mg.connect(this.sfx); mg.connect(this.rev); this.keep(mg, [], t + 8);
    [[74, 2.2], [71, 3.0], [67, 3.8], [69, 4.6], [74, 6.0]].forEach(([m, d]) => { this.tone(mtof(m), t + d, 1.6, .03, 'triangle', mg); this.tone(mtof(m) * 2, t + d, .8, .009, 'sine', mg); }); }
}
