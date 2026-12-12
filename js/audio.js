/* A small generative soundtrack: breeze, a slow music box, birds by day, crickets by night.
   Nothing plays until the Sound button is pressed. */
(function () {
  'use strict';
  if (!window.PW) return;
  var PW = window.PW;

  PW.Audio = function () {
    var ctx = null, master, on = false, started = false;
    var windFilter, cricketGain, waterGain, filmGain, chimeBus;
    var noteT = 1.2, birdT = 4, idx = 3;
    var SCALE = [196.0, 220.0, 261.63, 293.66, 329.63, 392.0, 440.0, 523.25, 587.33, 659.25];

    function brown(sec) {
      var b = ctx.createBuffer(1, Math.floor(ctx.sampleRate * sec), ctx.sampleRate), d = b.getChannelData(0), v = 0;
      for (var i = 0; i < d.length; i++) { v = (v + 0.02 * (Math.random() * 2 - 1)) / 1.02; d[i] = v * 3.5; }
      return b;
    }
    function gain(v) { var g = ctx.createGain(); g.gain.value = v; return g; }
    function filter(type, f, q) { var b = ctx.createBiquadFilter(); b.type = type; b.frequency.value = f; if (q) b.Q.value = q; return b; }
    function lfo(freq, depth, param, type) {
      var o = ctx.createOscillator(); o.type = type || 'sine'; o.frequency.value = freq;
      var g = gain(depth); o.connect(g); g.connect(param); o.start();
    }

    function start() {
      var AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      ctx = new AC();
      master = gain(0);
      master.connect(ctx.destination);

      var src = ctx.createBufferSource();
      src.buffer = brown(5); src.loop = true; src.start();

      // breeze
      windFilter = filter('lowpass', 480);
      var wg = gain(0.55);
      src.connect(windFilter); windFilter.connect(wg); wg.connect(master);
      lfo(0.11, 0.2, wg.gain);

      // water against the dock
      var wf = filter('bandpass', 420, 0.8), wl = gain(0.5);
      waterGain = gain(0);
      src.connect(wf); wf.connect(wl); wl.connect(waterGain); waterGain.connect(master);
      lfo(0.33, 0.45, wl.gain);

      // projector whirr
      var pf = filter('bandpass', 1100, 1.2), pl = gain(0.5);
      filmGain = gain(0);
      src.connect(pf); pf.connect(pl); pl.connect(filmGain); filmGain.connect(master);
      lfo(24, 0.5, pl.gain, 'square');

      // crickets
      var co = ctx.createOscillator(); co.type = 'sine'; co.frequency.value = 4350; co.start();
      var ca = gain(0.5), cb = gain(0.5);
      cricketGain = gain(0);
      co.connect(ca); ca.connect(cb); cb.connect(cricketGain); cricketGain.connect(master);
      lfo(23, 0.5, ca.gain, 'square');
      lfo(0.9, 0.5, cb.gain, 'sine');

      // music box, with a soft echo
      chimeBus = gain(1);
      var delay = ctx.createDelay(1.5); delay.delayTime.value = 0.46;
      var fb = gain(0.36), lp = filter('lowpass', 1700);
      chimeBus.connect(master);
      chimeBus.connect(delay); delay.connect(lp); lp.connect(fb); fb.connect(delay); lp.connect(master);
      return true;
    }

    function chime(freq, when, vol) {
      var o = ctx.createOscillator(); o.type = 'sine'; o.frequency.value = freq;
      var o2 = ctx.createOscillator(); o2.type = 'triangle'; o2.frequency.value = freq * 2;
      var g = gain(0), g2 = gain(0.16);
      g.gain.setValueAtTime(0.0001, when);
      g.gain.linearRampToValueAtTime(vol, when + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, when + 2.8);
      o.connect(g); o2.connect(g2); g2.connect(g); g.connect(chimeBus);
      o.start(when); o2.start(when); o.stop(when + 3); o2.stop(when + 3);
    }
    function chirp(when) {
      var o = ctx.createOscillator(); o.type = 'sine';
      var g = gain(0), base = 2500 + Math.random() * 900, n = 2 + Math.floor(Math.random() * 3);
      for (var i = 0; i < n; i++) {
        var t0 = when + i * 0.13;
        o.frequency.setValueAtTime(base, t0);
        o.frequency.linearRampToValueAtTime(base * 1.35, t0 + 0.05);
        o.frequency.linearRampToValueAtTime(base * 1.1, t0 + 0.09);
        g.gain.setValueAtTime(0.0001, t0);
        g.gain.linearRampToValueAtTime(0.022, t0 + 0.02);
        g.gain.linearRampToValueAtTime(0.0001, t0 + 0.1);
      }
      o.connect(g); g.connect(master);
      o.start(when); o.stop(when + n * 0.13 + 0.1);
    }

    this.toggle = function () {
      if (!started) {
        try { if (!start()) return false; } catch (e) { return false; }
        started = true;
      }
      on = !on;
      if (ctx.state === 'suspended' && ctx.resume) ctx.resume();
      master.gain.cancelScheduledValues(ctx.currentTime);
      master.gain.setTargetAtTime(on ? 0.6 : 0, ctx.currentTime, 0.35);
      return on;
    };

    this.update = function (dt, m) {
      if (!started || !on) return;
      var t = ctx.currentTime;
      windFilter.frequency.setTargetAtTime(380 + 240 * (0.5 + 0.5 * Math.sin(t * 0.19)), t, 0.6);
      cricketGain.gain.setTargetAtTime(0.018 * PW.smooth((m.night - 0.45) / 0.4), t, 0.8);
      waterGain.gain.setTargetAtTime(0.5 * PW.clamp(m.dock, 0, 1), t, 0.8);
      filmGain.gain.setTargetAtTime(0.1 * m.film * m.lamps, t, 0.8);
      noteT -= dt;
      if (noteT <= 0) {
        idx = PW.clamp(idx + Math.round((Math.random() - 0.5) * 4), 0, SCALE.length - 1);
        var low = m.night > 0.6 ? 0.5 : 1;
        chime(SCALE[idx] * low * 2, t + 0.05, 0.085);
        if (Math.random() < 0.35) chime(SCALE[PW.clamp(idx + 2, 0, SCALE.length - 1)] * low * 2, t + 0.3, 0.06);
        noteT = (m.night > 0.6 ? 2.6 : 1.9) + Math.random() * 2.8;
      }
      birdT -= dt;
      if (birdT <= 0) {
        if (m.night < 0.35) chirp(t + 0.05);
        birdT = 4 + Math.random() * 8;
      }
    };
  };
})();
