/* Scroll-driven camera and daylight, input, and the frame loop. */
(function () {
  'use strict';
  if (!window.THREE) return;
  var T = THREE, PW = window.PW;
  var clamp = PW.clamp, lerp = PW.lerp, damp = PW.damp, smooth = PW.smooth;

  var TEST = !!window.__POG_TEST;
  var stage = document.getElementById('stage');
  var scroller = document.getElementById('scroller');
  var canvas = document.getElementById('world');
  var elClock = document.getElementById('clock');
  var elLoading = document.getElementById('loading');
  var elNoGl = document.getElementById('nogl');
  var elHint = document.getElementById('hint-move');
  var stick = document.getElementById('stick'), knob = document.getElementById('knob');
  var btnSound = document.getElementById('sound'), btnAgain = document.getElementById('again');
  var elCue = document.getElementById('cue'), elShi = document.getElementById('shi');
  var railBtns = Array.prototype.slice.call(document.querySelectorAll('#rail button'));
  var SHICHEN = '子丑寅卯辰巳午未申酉戌亥';
  var mq = function (q) { return !!(window.matchMedia && window.matchMedia(q).matches); };
  var reduce = mq('(prefers-reduced-motion: reduce)');
  var coarse = mq('(pointer: coarse)');

  function fail() {
    elLoading.hidden = true;
    elNoGl.hidden = false;
    document.documentElement.classList.add('no-gl');
  }

  var renderer;
  try {
    renderer = new T.WebGLRenderer({ canvas: canvas, antialias: false, alpha: false, depth: false, stencil: false, powerPreference: 'high-performance' });
  } catch (err) { fail(); return; }
  if (!renderer.capabilities.isWebGL2) { fail(); return; }
  PW.texOK = true;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFSoftShadowMap;
  renderer.toneMapping = T.NoToneMapping;
  renderer.shadowMap.autoUpdate = false;        // refreshed every other frame; nothing here moves fast
  canvas.addEventListener('webglcontextlost', function (ev) { ev.preventDefault(); });
  canvas.addEventListener('webglcontextrestored', function () { applySize(); });

  var scene = new T.Scene();
  var camera = new T.PerspectiveCamera(36, 1, 0.3, 900);
  var pog = new PW.Pog({ shells: coarse ? 7 : 9 });
  scene.add(pog.root);
  var world = new PW.World(scene, pog, { shadowSize: coarse ? 1536 : 2048 });
  PW.loadSurfaces('tex/surfaces.jpg');
  var fx = new PW.Fx(renderer);
  var penv = pog.env = { groundY: world.groundY, canWalk: world.canWalk, colliders: world.colliders, spots: world.spotList, nav: world.nav, wander: false, wanderC: world.wanderC, chapterSpot: null };
  var audio = PW.Audio ? new PW.Audio() : null;

  if (coarse) document.documentElement.classList.add('touch');
  if (elHint) elHint.textContent = coarse ? 'Drag sideways to look around. Tap the snow or use the stick to move peng.' : 'Drag to look around. Click the snow or use the arrow keys to move peng.';

  // -------------------------------------------------------------- chapters
  /* cam: az/el are where the camera sits relative to its target (compass degrees), o = target offset from
     the place Pog settles, pm = how much further back the camera stands on a tall phone screen.
     env: one lighting keyframe; colours are hex, *I keys scale them into HDR. */
  var CH = [
    { id: 'morning', spot: null, clock: 430,
      cam: { az: 248, el: 19, dist: 50, fov: 36, o: [9, 2, 3], pm: 1.3, follow: 0.3, dofK: 30 },
      env: { top: '#8fb4da', hor: '#f8d4b0', fog: '#f2d3ba', fogD: 0.0056, sunAz: 84, sunEl: 19, sunCol: '#ffc994', sunI: 3.0,
        hemiS: '#dbe6f5', hemiG: '#c9b6a4', hemiI: 1.55, glowCol: '#ffae6e', glowI: 1.0, discCol: '#fff0cc', discI: 7, discCos: 0.9987,
        stars: 0, night: 0, lamps: 0, deep: '#4d7d85', shallow: '#a6ccb6', glit: 0.9, fire: 0, mist: 0.5, snow: 0.7,
        exposure: 1.2, glow: 0.75, haze: 0.15, sat: 0.94, lift: '#1b2028', warm: '#fff0dc' } },
    { id: 'paddies', spot: 'basket', clock: 520,
      cam: { az: 318, el: 3.5, dist: 4.6, fov: 36, o: [0.1, 0.6, 0], pm: 1.25, follow: 1, dofK: 6, cd: 2.5, ce: 12 },
      env: { top: '#8dbbe4', hor: '#eef1e8', fog: '#e4ece8', fogD: 0.0052, sunAz: 108, sunEl: 24, sunCol: '#ffe4bc', sunI: 2.9,
        hemiS: '#e3edf7', hemiG: '#b9c79a', hemiI: 1.4, glowCol: '#ffe0b4', glowI: 0.6, discCol: '#fff6dd', discI: 6, discCos: 0.9987,
        stars: 0, night: 0, lamps: 0, deep: '#4d7d85', shallow: '#a6ccb6', glit: 0.9, fire: 0, mist: 1, snow: 0,
        exposure: 1.14, glow: 0.7, haze: 0.15, sat: 1.04, lift: '#1a2226', warm: '#fff6e6' } },
    { id: 'slope', spot: 'slide', clock: 690,
      cam: { az: 262, el: 6, dist: 6.6, fov: 36, o: [0, 0.6, 0], pm: 1.2, follow: 1, dofK: 9, cd: 0, ce: 0 },
      env: { top: '#5a98de', hor: '#cfe5fa', fog: '#d8e9f8', fogD: 0.0058, sunAz: 165, sunEl: 40, sunCol: '#fff2da', sunI: 2.9,
        hemiS: '#d2e3ff', hemiG: '#c4d2e8', hemiI: 1.35, glowCol: '#ffffff', glowI: 0.35, discCol: '#fffbee', discI: 7, discCos: 0.9987,
        stars: 0, night: 0, lamps: 0, deep: '#3f7890', shallow: '#9cc6cf', glit: 1.0, fire: 0, mist: 0, snow: 0.35,
        exposure: 1.02, glow: 0.6, haze: 0.1, sat: 1.04, lift: '#18202c', warm: '#f8fbff' } },
    { id: 'lake', spot: 'dock', clock: 1030,
      cam: { az: 84, el: 9, dist: 6.2, fov: 36, o: [-0.4, 0.8, 0], pm: 1.25, follow: 1, dofK: 7 },
      env: { top: '#6f8fc4', hor: '#ffbe84', fog: '#f3b98d', fogD: 0.0085, sunAz: 269, sunEl: 4.6, sunCol: '#ff9c52', sunI: 2.9,
        hemiS: '#c9c4dc', hemiG: '#b99a8a', hemiI: 1.0, glowCol: '#ff8a44', glowI: 1.5, discCol: '#ffd9a0', discI: 9, discCos: 0.9984,
        stars: 0, night: 0.12, lamps: 0, deep: '#4a6a80', shallow: '#c79a84', glit: 1.6, fire: 0, mist: 0.3, snow: 0.6,
        exposure: 1.14, glow: 0.95, haze: 0.18, sat: 0.96, lift: '#1e1b24', warm: '#ffeed6' } },
    { id: 'market', spot: 'noodles', clock: 1125,
      cam: { az: 174, el: 2.5, dist: 4.4, fov: 38, o: [0, 0.6, 0.3], pm: 1.25, follow: 1, dofK: 6, cd: 1.5, ce: 14 },
      env: { top: '#1a2758', hor: '#5a4f88', fog: '#3a3866', fogD: 0.0092, sunAz: 268, sunEl: 3, sunCol: '#8a86d0', sunI: 0.5,
        hemiS: '#525c9c', hemiG: '#3c3444', hemiI: 0.5, glowCol: '#c9708c', glowI: 0.6, discCol: '#000000', discI: 0, discCos: 0.9999,
        stars: 0.3, night: 0.8, lamps: 1, deep: '#141d38', shallow: '#2a3555', glit: 0.25, fire: 0, mist: 0, snow: 1,
        exposure: 1.3, glow: 1.05, haze: 0.13, sat: 1.0, lift: '#141624', warm: '#fff0de' } },
    { id: 'pictures', spot: 'pictures', clock: 1250,
      cam: { az: 37, el: 3, dist: 3.4, fov: 40, o: [0, 0.82, 0], pm: 1.15, follow: 1, dofK: 5, cd: 0.3, ce: 30 },
      env: { top: '#1b2550', hor: '#6a5a86', fog: '#3a3a62', fogD: 0.011, sunAz: 286, sunEl: 5, sunCol: '#8f86c8', sunI: 0.35,
        hemiS: '#49508c', hemiG: '#3a3348', hemiI: 0.34, glowCol: '#c9705c', glowI: 0.55, discCol: '#000000', discI: 0, discCos: 0.9999,
        stars: 0.45, night: 0.82, lamps: 1, deep: '#141d38', shallow: '#2a3555', glit: 0.2, fire: 0, mist: 0, snow: 0.8,
        exposure: 1.3, glow: 0.9, haze: 0.12, sat: 0.98, lift: '#141624', warm: '#fff0de' } },
    { id: 'fireworks', spot: 'hill', clock: 1400,
      cam: { az: 45, el: 1, dist: 5.6, fov: 38, o: [0, 1.25, 0], pm: 1.25, follow: 1, dofK: 2.6 },
      env: { top: '#0b1230', hor: '#27305e', fog: '#1c2448', fogD: 0.0085, sunAz: 230, sunEl: 12, sunCol: '#9fb6ff', sunI: 0.9,
        hemiS: '#4a5aa0', hemiG: '#2a3150', hemiI: 0.72, glowCol: '#6f86d8', glowI: 0.7, discCol: '#f2f1e4', discI: 3.6, discCos: 0.99926,
        stars: 1, night: 1, lamps: 1, deep: '#0b1228', shallow: '#18244a', glit: 0.7, fire: 1, mist: 0, snow: 0.5,
        exposure: 1.3, glow: 1.1, haze: 0.12, sat: 0.97, lift: '#131728', warm: '#f6f0ff' } },
    { id: 'goodnight', spot: 'hill', sleep: true, clock: 1445,
      cam: { az: 215, el: 20, dist: 26, fov: 36, o: [3.25, -0.2, -4.35], pm: 1.4, follow: 0.15, dofK: 9 },
      env: { top: '#090f2a', hor: '#222b58', fog: '#182044', fogD: 0.0085, sunAz: 229, sunEl: 30, sunCol: '#a6bcff', sunI: 0.85,
        hemiS: '#39478a', hemiG: '#20263e', hemiI: 0.55, glowCol: '#6f86d8', glowI: 0.7, discCol: '#f2f1e4', discI: 3.6, discCos: 0.99926,
        stars: 1, night: 1, lamps: 1, deep: '#0a1126', shallow: '#172248', glit: 0.35, fire: 0, mist: 0, snow: 0.9,
        exposure: 1.35, glow: 1.1, haze: 0.14, sat: 0.95, lift: '#131728', warm: '#f6f0ff' } }
  ];
  var COLOR_KEYS = ['top', 'hor', 'fog', 'sunCol', 'hemiS', 'hemiG', 'glowCol', 'discCol', 'deep', 'shallow', 'lift', 'warm'];
  var NUM_KEYS = ['fogD', 'sunAz', 'sunEl', 'sunI', 'hemiI', 'discCos', 'stars', 'night', 'lamps', 'glit', 'exposure', 'glow', 'haze', 'sat', 'fire', 'mist', 'snow'];
  var _p = new T.Vector3(), _q = new T.Quaternion();
  CH.forEach(function (c, i) {
    COLOR_KEYS.forEach(function (k) { c.env[k] = new T.Color(c.env[k]); });
    c.env.glowCol.multiplyScalar(c.env.glowI);
    c.env.discCol.multiplyScalar(c.env.discI);
    c.spotObj = c.spot ? world.spots[c.spot] : null;
    if (c.spotObj) { c.spotObj.settle(_p, _q, 0); c.home = _p.clone(); }
    else c.home = new T.Vector3(world.wanderC.x, 0, world.wanderC.z);
    c.target = c.home.clone().add(new T.Vector3(c.cam.o[0], c.cam.o[1], c.cam.o[2]));
    c.azU = i === 0 ? c.cam.az : CH[i - 1].azU + PW.wrapAngle((c.cam.az - CH[i - 1].azU) * PW.D2R) / PW.D2R;
  });
  var N = CH.length;
  var env = {};
  COLOR_KEYS.forEach(function (k) { env[k] = new T.Color(); });

  // ---------------------------------------------------------------- sizing
  var W = 1, H = 1, aspect = 1;
  var Q = { cap: coarse ? 1.5 : 1.75, scale: 1 };
  function applySize() {
    W = Math.max(1, stage.clientWidth); H = Math.max(1, stage.clientHeight);
    aspect = W / H;
    var pr = Math.min(window.devicePixelRatio || 1, Q.cap) * Q.scale;
    renderer.setPixelRatio(pr);
    renderer.setSize(W, H, false);
    fx.setSize(W * pr, H * pr);
    fx.u.uGrainSize.value = Math.max(1, pr * 1.25);
    camera.aspect = aspect;
    measure();
  }
  var tops = [];
  function measure() {
    tops = Array.prototype.map.call(scroller.querySelectorAll('.chapter'), function (el) { return el.offsetTop; });
    // if the opening text cannot fit above the scroll cue, drop the cue: the line above it already says to scroll
    var hero = document.getElementById('morning'), hint = hero && hero.querySelector('.hints');
    if (hint && elCue) {
      document.documentElement.classList.remove('tight');
      var hb = hint.getBoundingClientRect(), cb = elCue.getBoundingClientRect(), sb = scroller.getBoundingClientRect();
      var atTop = hb.bottom - (hero.getBoundingClientRect().top - sb.top);
      document.documentElement.classList.toggle('tight', !coarse && cb.height > 0 && atTop > cb.top - 6);
    }
  }

  // ---------------------------------------------------------------- scroll
  function readScroll() {
    var y = scroller.scrollTop, i = 0;
    while (i < tops.length - 2 && y >= tops[i + 1]) i++;
    var span = Math.max(1, tops[i + 1] - tops[i]);
    return clamp(i + (y - tops[i]) / span, 0, N - 1);
  }

  // ----------------------------------------------------------------- input
  var keys = {}, joy = { x: 0, y: 0, on: false };
  var movedOnce = false;
  function markMoved() { if (!movedOnce) { movedOnce = true; document.documentElement.classList.add('moved'); } }
  var MOVE_KEYS = { ArrowUp: 1, ArrowDown: 1, ArrowLeft: 1, ArrowRight: 1, w: 1, a: 1, s: 1, d: 1 };
  window.addEventListener('keydown', function (ev) {
    if (ev.metaKey || ev.ctrlKey || ev.altKey) return;
    var k = ev.key.length === 1 ? ev.key.toLowerCase() : ev.key;
    if (MOVE_KEYS[k]) { keys[k] = true; markMoved(); if (ev.key.indexOf('Arrow') === 0) ev.preventDefault(); }
    else if (k === 'Shift' || k === 'q' || k === 'e') keys[k] = true;
    else if (k === ' ' && !(ev.target.closest && ev.target.closest('button, a'))) { pog.jump(); ev.preventDefault(); }
    else if (k === '=' || k === '+') zoomBy(0.87);
    else if (k === '-' || k === '_') zoomBy(1.15);
    else if (k === 'Escape') setRoam(false);
  });
  window.addEventListener('keyup', function (ev) {
    var k = ev.key.length === 1 ? ev.key.toLowerCase() : ev.key;
    delete keys[k];
  });
  window.addEventListener('blur', function () { keys = {}; });

  // ------------------------------------------------- looking around, exploring
  var orb = { az: 0, el: 0, zoom: 1, idle: 99 };
  var roam = false, roamAz = 0, roamEl = 16, roamDist = 8.5, rewrap = false, lift = 0;
  var btnRoam = document.getElementById('roam'), btnJump = document.getElementById('jump'), elTip = document.getElementById('tip');
  function zoomBy(f) {
    if (roam) roamDist = clamp(roamDist * f, 3.2, 32);
    else { orb.zoom = clamp(orb.zoom * f, 0.5, 2.4); orb.idle = 0; }
  }
  function setRoam(on) {
    if (on === roam) return;
    roam = on;
    document.documentElement.classList.toggle('roam', on);
    if (btnRoam) { btnRoam.setAttribute('aria-pressed', on ? 'true' : 'false'); btnRoam.textContent = on ? 'Back' : 'Explore'; }
    if (on) {
      roamAz = sm.az + orb.az; roamEl = clamp(sm.el + orb.el + lift, 8, 38); roamDist = clamp(sm.dist * orb.zoom, 6.5, 12);
      orb.az = orb.el = 0; orb.zoom = 1;
      pog.goal = null;
    } else {
      orb.idle = 99; rewrap = true;
      if (active >= 0) setChapter(active, false);
    }
  }
  if (btnRoam) btnRoam.addEventListener('click', function () { setRoam(!roam); });
  if (btnJump) btnJump.addEventListener('click', function () { pog.jump(); });
  if (elTip) elTip.textContent = coarse ? 'Drag to look around, pinch to zoom, use the stick to walk. Push it all the way to run.'
    : 'Drag to look around, scroll to zoom. WASD or arrows to walk, Shift to run, Space to hop.';
  var ptrs = {}, nPtr = 0, dragged = false, pinch0 = 1, zoom0 = 1;
  function ptrList() { return Object.keys(ptrs).map(function (k) { return ptrs[k]; }); }
  scroller.addEventListener('pointerdown', function (ev) {
    if (ev.target.closest && ev.target.closest('button, a')) return;
    ptrs[ev.pointerId] = { x: ev.clientX, y: ev.clientY, sx: ev.clientX, sy: ev.clientY, mouse: ev.pointerType === 'mouse' };
    var l = ptrList(); nPtr = l.length;
    if (nPtr === 1) dragged = false;
    if (nPtr === 2) { pinch0 = Math.max(20, Math.hypot(l[0].x - l[1].x, l[0].y - l[1].y)); zoom0 = roam ? roamDist : orb.zoom; dragged = true; }
  });
  window.addEventListener('pointermove', function (ev) {
    var p = ptrs[ev.pointerId];
    if (!p) return;
    var dx = ev.clientX - p.x, dy = ev.clientY - p.y;
    p.x = ev.clientX; p.y = ev.clientY;
    if (nPtr >= 2) {
      var l = ptrList(), f = pinch0 / Math.max(20, Math.hypot(l[0].x - l[1].x, l[0].y - l[1].y));
      if (roam) roamDist = clamp(zoom0 * f, 3.2, 32); else { orb.zoom = clamp(zoom0 * f, 0.5, 2.4); orb.idle = 0; }
      return;
    }
    var free = p.mouse || roam;
    if (!dragged) {
      var mx = Math.abs(ev.clientX - p.sx), my = Math.abs(ev.clientY - p.sy);
      if (Math.max(mx, my) < 7) return;
      if (!free && my > mx) { delete ptrs[ev.pointerId]; nPtr = ptrList().length; return; }   // a vertical swipe scrolls the day
      dragged = true;
    }
    if (roam) { roamAz += dx * 0.3; roamEl = clamp(roamEl + dy * 0.22, 2, 72); }
    else { orb.az += dx * 0.3; if (free) orb.el = clamp(orb.el + dy * 0.2, -30, 60); orb.idle = 0; }
  });
  function ptrEnd(ev) { if (ptrs[ev.pointerId]) { delete ptrs[ev.pointerId]; nPtr = ptrList().length; } }
  window.addEventListener('pointerup', ptrEnd);
  window.addEventListener('pointercancel', ptrEnd);
  scroller.addEventListener('wheel', function (ev) {
    if (!roam) return;
    zoomBy(Math.exp(ev.deltaY * 0.0012));
    ev.preventDefault();
  }, { passive: false });

  function stickMove(ev) {
    var r = stick.getBoundingClientRect();
    var dx = ev.clientX - (r.left + r.width / 2), dy = ev.clientY - (r.top + r.height / 2);
    var max = r.width / 2 - 14, d = Math.hypot(dx, dy);
    if (d > max) { dx *= max / d; dy *= max / d; }
    joy.x = dx / max; joy.y = -dy / max;
    knob.style.transform = 'translate(' + dx.toFixed(1) + 'px,' + dy.toFixed(1) + 'px)';
  }
  function stickEnd() {
    joy.on = false; joy.x = joy.y = 0;
    knob.style.transform = '';
    stick.classList.remove('held');
  }
  stick.addEventListener('pointerdown', function (ev) {
    joy.on = true;
    stick.classList.add('held');
    try { stick.setPointerCapture(ev.pointerId); } catch (e) { /* older browsers */ }
    stickMove(ev);
    ev.preventDefault();
  });
  stick.addEventListener('pointermove', function (ev) { if (joy.on) stickMove(ev); });
  stick.addEventListener('pointerup', stickEnd);
  stick.addEventListener('pointercancel', stickEnd);

  // tap the world: walk there, or start whatever lives at that spot
  var ray = new T.Raycaster(), ndc = new T.Vector2(), _hit = new T.Vector3(), _c = new T.Vector3();
  var groundPlane = new T.Plane(new T.Vector3(0, 1, 0), 0);
  var mgeo = new T.RingGeometry(0.17, 0.24, 28);
  mgeo.rotateX(-Math.PI / 2);
  var marker = new T.Mesh(mgeo, new T.MeshBasicMaterial({ color: 0xfff1cf, transparent: true, opacity: 0, depthWrite: false }));
  marker.visible = false;
  scene.add(marker);
  var markT = 0;
  function tap(clientX, clientY) {
    var r = stage.getBoundingClientRect();
    ndc.set(((clientX - r.left) / r.width) * 2 - 1, -((clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    _c.copy(pog.root.position); _c.y += 0.65;
    if (ray.ray.distanceSqToPoint(_c) < 0.62 * 0.62) { pog.poke(); return; }
    var hits = ray.intersectObject(world.ground, false);
    if (hits.length) _hit.copy(hits[0].point);
    else if (!ray.ray.intersectPlane(groundPlane, _hit)) return;
    for (var i = 0; i < world.spotList.length; i++) {
      var s = world.spotList[i];
      if (Math.hypot(_hit.x - s.focus.x, _hit.z - s.focus.z) < s.focus.r) {
        pog.goToSpot(s);
        pog.userMoved = false;
        showMarker(s.approach.x, s.approach.z);
        return;
      }
    }
    markMoved();
    var x = _hit.x, z = _hit.z, guard = 0;
    while (!world.canWalk(x, z) && guard++ < 200) { x *= 0.97; z *= 0.97; }
    pog.walkTo(x, z);
    showMarker(x, z);
  }
  function showMarker(x, z) {
    marker.position.set(x, world.groundY(x, z) + 0.04, z);
    marker.visible = true;
    markT = 0.8;
  }
  scroller.addEventListener('click', function (ev) {
    if (ev.target.closest && ev.target.closest('button, a')) return;
    if (dragged) { dragged = false; return; }
    tap(ev.clientX, ev.clientY);
  });

  function goTo(i) {
    i = clamp(i, 0, N - 1);
    scroller.scrollTo({ top: tops[i] || 0, behavior: reduce ? 'auto' : 'smooth' });
  }
  if (btnAgain) btnAgain.addEventListener('click', function () { goTo(0); });
  if (elCue) elCue.addEventListener('click', function () { goTo(Math.floor(readScroll() + 0.02) + 1); });
  railBtns.forEach(function (b) { b.addEventListener('click', function () { setRoam(false); goTo(parseInt(b.getAttribute('data-i'), 10)); }); });
  if (btnSound) btnSound.addEventListener('click', function () {
    if (!audio) return;
    var on = audio.toggle();
    btnSound.setAttribute('aria-pressed', on ? 'true' : 'false');
    btnSound.textContent = on ? 'Sound on' : 'Sound off';
  });

  // ---------------------------------------------------------------- state
  var time = 0, first = true;
  var sm = { target: new T.Vector3(), az: 0, el: 0, dist: 10, fov: 36, follow: new T.Vector3(), focus: 10, dofK: 8 };
  var active = -1, pending = -1, pendingT = 0;
  var _f = new T.Vector3(), _r = new T.Vector3(), _t = new T.Vector3(), _dir = new T.Vector3(), _off = new T.Vector3(), _home = new T.Vector3();
  var st = { night: 0, camera: camera, px: 600 };
  var _vel = new T.Vector3(), _prev = new T.Vector3();
  var lastClock = '', railAt = 0;

  var blink = 0, blinkTo = null;        // a short dip to black while he is carried somewhere far away
  function arrive(c) {
    if (c.spotObj) pog.snapInto(c.spotObj);
    else { pog.warp(world.wanderC.x, world.wanderC.z, 2.2); pog.release(); }
  }
  function setChapter(i, instant) {
    active = i;
    var c = CH[i];
    world.spots.hill.sleep = !!c.sleep;
    orb.idle = 99;
    if (roam && !instant) return;
    var far = Math.hypot(pog.root.position.x - c.home.x, pog.root.position.z - c.home.z) > 15;
    if (instant) { arrive(c); blinkTo = null; }
    else if (far) blinkTo = c;
    else if (c.spotObj) pog.goToSpot(c.spotObj);
    else pog.release();
  }

  function clockText(min) {
    min = Math.round(min) % 1440;
    var h = Math.floor(min / 60), m = min % 60, ap = h >= 12 ? 'pm' : 'am';
    h = h % 12; if (h === 0) h = 12;
    return h + ':' + (m < 10 ? '0' : '') + m + ' ' + ap;
  }

  var _cp = new T.Vector3();
  function liftFor(t, az, el, dist, line) {
    for (var k = 0; k <= 14; k++) {
      var e2 = Math.min(86, el + k * 6);
      PW.dirFromAzEl(az, e2, _dir);
      _cp.copy(_dir).multiplyScalar(dist).add(t);
      if (world.sightClear(t.x, t.y, t.z, _cp.x, _cp.y, _cp.z, line)) return e2 - el;
      if (e2 >= 86) break;
    }
    return 86 - el;
  }

  // in explore mode the camera first tries stepping closer, then rising
  var CANDS = [[0, 1], [8, 1], [0, 0.75], [8, 0.75], [16, 1], [16, 0.75], [0, 0.55], [8, 0.55], [26, 0.75], [16, 0.55], [26, 0.55], [0, 0.4], [10, 0.4], [40, 0.7], [40, 0.5], [60, 0.6], [80, 0.6]];
  var squeeze = 1, needSq = 1, azNudge = 0;
  function fitRoam(t, az, el, dist) {
    for (var k = 0; k < CANDS.length; k++) {
      var e2 = Math.min(86, el + CANDS[k][0]);
      PW.dirFromAzEl(az, e2, _dir);
      _cp.copy(_dir).multiplyScalar(dist * CANDS[k][1]).add(t);
      if (world.sightClear(t.x, t.y, t.z, _cp.x, _cp.y, _cp.z, true)) { needSq = CANDS[k][1]; return e2 - el; }
    }
    needSq = 0.6;
    return 86 - el;
  }
  // boxed in (an alley, a wall behind him): look for an open side and swing round to it
  function openSide(t, az, el, dist) {
    var offs = [35, -35, 70, -70, 110, -110, 150, -150];
    for (var k = 0; k < offs.length; k++) {
      PW.dirFromAzEl(az + offs[k], Math.min(86, el + 8), _dir);
      _cp.copy(_dir).multiplyScalar(dist * 0.75).add(t);
      if (world.sightClear(t.x, t.y, t.z, _cp.x, _cp.y, _cp.z, true)) return offs[k];
    }
    return 0;
  }

  function step(dt) {
    time += dt;
    PW.U.uTime.value = time;
    PW.U.uWind.value = reduce ? 0.35 : 1;

    // where we are in the day
    var s = readScroll();
    var i = Math.min(N - 2, Math.floor(s)), f = s - i;
    var e = PW.smooth(clamp((f - 0.04) / 0.92, 0, 1));
    var a = CH[i], b = CH[i + 1];
    var near = Math.round(s);
    if (first) setChapter(near, true);
    else if (near !== active) {
      if (near !== pending) { pending = near; pendingT = 0; }
      pendingT += dt;
      if (pendingT > 0.22) setChapter(near, false);
    } else pending = -1;

    // light
    COLOR_KEYS.forEach(function (k) { env[k].copy(a.env[k]).lerp(b.env[k], e); });
    NUM_KEYS.forEach(function (k) { env[k] = lerp(a.env[k], b.env[k], e); });
    world.setEnv(env);
    st.night = env.night;
    var mins = lerp(a.clock, b.clock, e);
    var ct = clockText(mins);
    if (ct !== lastClock) {
      elClock.textContent = ct; lastClock = ct;
      if (elShi) elShi.textContent = SHICHEN.charAt(Math.floor(((Math.round(mins) + 60) % 1440) / 120));
    }
    if (elCue) elCue.classList.toggle('gone', s > 0.3);
    if (near !== railAt) {
      railAt = near;
      railBtns.forEach(function (b, k) { if (k === near) b.setAttribute('aria-current', 'true'); else b.removeAttribute('aria-current'); });
    }

    // input, relative to where the camera is looking
    var ix = (keys.ArrowRight || keys.d ? 1 : 0) - (keys.ArrowLeft || keys.a ? 1 : 0) + joy.x;
    var iy = (keys.ArrowUp || keys.w ? 1 : 0) - (keys.ArrowDown || keys.s ? 1 : 0) + joy.y;
    camera.getWorldDirection(_f); _f.y = 0;
    if (_f.lengthSq() < 1e-6) _f.set(0, 0, -1);
    _f.normalize(); _r.set(-_f.z, 0, _f.x);
    pog.input.x = _r.x * ix + _f.x * iy;
    pog.input.z = _r.z * ix + _f.z * iy;

    if (blinkTo) {
      blink = Math.min(1, blink + dt / (reduce ? 0.01 : 0.16));
      if (blink >= 1) { if (blinkTo === CH[active]) arrive(blinkTo); blinkTo = null; }
    } else blink = Math.max(0, blink - dt / 0.3);
    var cur = CH[active];
    penv.chapterSpot = roam ? null : cur.spotObj;
    penv.wander = !roam && !cur.spotObj;
    pog.boost = (roam ? 1.4 : 1) * ((keys.Shift || Math.hypot(joy.x, joy.y) > 0.93) ? 1.65 : 1);
    var rot = (keys.e ? 1 : 0) - (keys.q ? 1 : 0);
    if (rot) { if (roam) roamAz += rot * 85 * dt; else { orb.az += rot * 85 * dt; orb.idle = 0; } }
    orb.idle += dt;
    if (!roam && orb.idle > 3.5 && nPtr === 0) {          // the shot drifts back to where the story wants it
      if (Math.abs(orb.az) > 180) orb.az = PW.wrapAngle(orb.az * PW.D2R) / PW.D2R;
      var kd = reduce ? 30 : 1.5;
      orb.az = damp(orb.az, 0, kd, dt); orb.el = damp(orb.el, 0, kd, dt); orb.zoom = damp(orb.zoom, 1, kd, dt);
    }
    st.px = renderer.domElement.height / (2 * Math.tan(camera.fov * PW.D2R / 2));
    world.update(dt, time, st);
    pog.update(dt, time);

    // camera: blended shot, nudged to keep Pog in frame when he is away from his spot
    var portrait = clamp((1 - aspect) / 0.55, 0, 1);
    var ca = a.cam, cb = b.cam;
    _t.copy(a.target).lerp(b.target, e);
    _home.copy(cur.home);
    var follow = lerp(ca.follow, cb.follow, e);
    var settled = (pog.spot && pog.spot === cur.spotObj) ? PW.smoother(pog.w) : 0;
    var track = cur.spotObj && cur.spotObj.track ? 1 : 0;
    // only chase him while the shot is (nearly) on his chapter
    var span = a.home.distanceTo(b.home), onCh = cur === a ? 1 - e : (cur === b ? e : 0);
    var chase = span > 14 ? smooth((onCh - 0.55) / 0.4) : 1;
    _off.copy(pog.root.position).sub(_home).multiplyScalar(follow * (1 - settled * (1 - track)) * chase);
    if (_off.lengthSq() > 900) _off.setLength(30);
    if (dt > 0) {                      // lead a fast-moving subject so the shot does not trail behind him
      _vel.copy(pog.root.position).sub(_prev).multiplyScalar(1 / dt);
      if (track && !reduce && _vel.lengthSq() < 144) _off.addScaledVector(_vel, settled / 7);
    }
    _prev.copy(pog.root.position);
    _off.y *= track ? 1 : 0.5;
    var az = lerp(a.azU, b.azU, e), el = lerp(ca.el, cb.el, e);
    var dist = lerp(ca.dist, cb.dist, e) * lerp(1, lerp(ca.pm, cb.pm, e), portrait);
    // while he is out and about, crane up and back so the shot clears the furniture
    var dHome = Math.hypot(pog.root.position.x - _home.x, pog.root.position.z - _home.z);
    var away = smooth((dHome - 0.6) / 3.5) * (1 - settled) * clamp((follow - 0.3) / 0.7, 0, 1);
    el += away * lerp(ca.ce === undefined ? 20 : ca.ce, cb.ce === undefined ? 20 : cb.ce, e);
    dist += away * lerp(ca.cd === undefined ? 4.5 : ca.cd, cb.cd === undefined ? 4.5 : cb.cd, e);
    // long hops between places: rise and pull back so the valley passes underneath
    var hop = Math.sin(Math.PI * e) * smooth((span - 8) / 18);
    el += hop * 18; dist += hop * (9 + span * 0.22);
    var fov = lerp(ca.fov, cb.fov, e) + portrait * 5;
    var dofK = lerp(ca.dofK, cb.dofK, e);
    if (rewrap) { sm.az = az + PW.wrapAngle((sm.az - az) * PW.D2R) / PW.D2R; rewrap = false; }
    if (roam) {                                           // third-person: the camera simply stays with him
      _t.copy(pog.root.position); _t.y += 0.75; _off.set(0, 0, 0);
      az = roamAz; el = roamEl; dist = roamDist * (1 + 0.2 * portrait); fov = 38 + portrait * 5; dofK = 13; hop = 0;
    }
    var lam = reduce ? 30 : (roam ? 9 : 3.6), lf = reduce ? 30 : (track || roam ? 7 : 2.6);
    if (first) {
      sm.target.copy(_t); sm.follow.copy(_off); sm.az = az; sm.el = el; sm.dist = dist; sm.fov = fov; sm.dofK = dofK;
    } else {
      sm.target.x = damp(sm.target.x, _t.x, lam, dt); sm.target.y = damp(sm.target.y, _t.y, lam, dt); sm.target.z = damp(sm.target.z, _t.z, lam, dt);
      sm.follow.x = damp(sm.follow.x, _off.x, lf, dt); sm.follow.y = damp(sm.follow.y, _off.y, lf, dt); sm.follow.z = damp(sm.follow.z, _off.z, lf, dt);
      sm.az = damp(sm.az, az, lam, dt); sm.el = damp(sm.el, el, lam, dt);
      sm.dist = damp(sm.dist, dist, lam, dt); sm.fov = damp(sm.fov, fov, lam, dt); sm.dofK = damp(sm.dofK, dofK, lam, dt);
    }
    if ((world.fade || 0) > 0.9 || blink > 0.9) sm.follow.copy(_off);
    _t.copy(sm.target).add(sm.follow);
    var azF = sm.az + (roam ? 0 : orb.az), elF = clamp(sm.el + (roam ? 0 : orb.el), -4, 80), distF = sm.dist * (roam ? 1 : orb.zoom);
    // never look through a wall, a tree or a hillside: rise until the view of him is clear
    needSq = 1;
    var need = roam ? fitRoam(_t, azF, elF, distF) : liftFor(_t, azF, elF, distF, span <= 14 || onCh > 0.92);
    azNudge = (roam && need > 20) ? openSide(_t, azF, elF, distF) : 0;
    if (azNudge) roamAz += clamp(azNudge, -1, 1) * 110 * dt;
    squeeze = (first || needSq < squeeze) ? lerp(squeeze, needSq, first ? 1 : 0.45) : damp(squeeze, needSq, 1.4, dt);
    distF *= squeeze;
    lift = (first || need > lift) ? lerp(lift, need, first ? 1 : 0.45) : damp(lift, need, 1.4, dt);
    PW.dirFromAzEl(azF, Math.min(86, elF + lift), _dir);
    camera.position.copy(_dir).multiplyScalar(distF).add(_t);
    var floor = Math.max(world.groundY(camera.position.x, camera.position.z), world.WATER_Y) + 0.35;
    floor += hop * 7.5;
    if (camera.position.y < floor) camera.position.y = floor;
    camera.lookAt(_t);
    if (Math.abs(camera.fov - sm.fov) > 0.01) { camera.fov = sm.fov; }
    camera.updateProjectionMatrix();
    st.target = _t;
    world.shadowAt(_t.x, world.groundY(_t.x, _t.z), _t.z, clamp(sm.dist * 0.95, 13, 46));

    // film
    var u = fx.u;
    _c.copy(pog.root.position); _c.y += 0.6;
    var fd = camera.position.distanceTo(_c);
    sm.focus = first ? fd : damp(sm.focus, fd, 4, dt);
    u.uFocus.value = sm.focus;
    u.uDofK.value = sm.dofK;
    u.uExposure.value = env.exposure * (1 - Math.max(smooth(blink), world.fade || 0));
    u.uGlow.value = env.glow;
    u.uHaze.value = env.haze;
    u.uSat.value = env.sat;
    u.uLift.value.copy(env.lift).multiplyScalar(1.0);
    u.uWarm.value.copy(env.warm);
    if (reduce) { u.uSeed.value.set(3.1, 7.7); u.uFlick.value = 1; u.uWeave.value.set(0, 0); }
    else {
      var tick = Math.floor(time * 24);
      u.uSeed.value.set((tick * 12.9898) % 289, (tick * 78.233) % 173);
      u.uFlick.value = 1 + Math.sin(tick * 91.7) * 0.012;
      u.uWeave.value.set(Math.sin(time * 5.3) * 0.00035, Math.sin(time * 4.1 + 1.3) * 0.00045);
    }

    if (markT > 0) {
      markT -= dt;
      var k = 1 - markT / 0.8;
      marker.scale.setScalar(0.7 + k * 1.3);
      marker.material.opacity = (1 - k) * 0.75;
      if (markT <= 0) marker.visible = false;
    }
    if (audio) audio.update(dt, { night: env.night, dock: 1 - smooth((Math.hypot(pog.x + 14, pog.z - 1.2) - 2) / 6), film: (cur.id === 'pictures') ? 1 : 0, lamps: env.lamps });
    first = false;
  }

  var tick = 0;
  function render() {
    if (TEST || (tick++ & 1) === 0) renderer.shadowMap.needsUpdate = true;
    fx.ao = Q.scale >= 0.72;            // drop the contact-shadow pass when the device is struggling
    fx.render(scene, camera);
  }

  // ---------------------------------------------------------- frame loop
  var last = 0, slowT = 0, frames = 0, acc = 0, shown = false;
  function frame(now) {
    requestAnimationFrame(frame);
    var dt = last ? Math.min(0.05, (now - last) / 1000) : 0.016;
    var raw = last ? (now - last) / 1000 : 0.016;
    last = now;
    step(dt);
    render();
    if (!shown) { shown = true; elLoading.hidden = true; document.documentElement.classList.add('ready'); }
    // ease the resolution down if this device is struggling
    frames++; acc += Math.min(raw, 0.1);
    if (frames >= 45) {
      var avg = acc / frames;
      frames = 0; acc = 0;
      if (avg > 0.026 && time > 2) {
        slowT++;
        if (slowT >= 2 && Q.scale > 0.56) {
          Q.scale = Math.max(0.55, Q.scale * 0.84);
          if (Q.scale < 0.75) { pog.setShells(5); world.setShadowSize(1024); tick = 0; }
          if (Q.scale < 0.6) pog.setShells(3);
          applySize();
          slowT = 0;
        }
      } else slowT = 0;
    }
  }

  if (window.ResizeObserver) new ResizeObserver(applySize).observe(stage);
  window.addEventListener('resize', applySize);
  applySize();

  if (TEST) {
    window.__pog = {
      orb: orb, setRoam: setRoam, lift: function () { return lift; }, roam: function () { return { on: roam, az: roamAz, el: roamEl, dist: roamDist }; },
      step: function (n, dt) { for (var i = 0; i < n; i++) step(dt || 1 / 30); },
      render: function () { render(); elLoading.hidden = true; document.documentElement.classList.add('ready'); },
      scrollTo: function (s) {
        var i = Math.min(N - 2, Math.floor(s));
        scroller.scrollTop = tops[i] + (tops[i + 1] - tops[i]) * (s - i);
      },
      snap: function () { first = true; },
      project: function (x, y, z) { var v = new T.Vector3(x, y, z).project(camera); return [(v.x + 1) / 2, (1 - v.y) / 2]; },
      tap: tap, joy: joy, keys: keys, pog: pog, world: world, camera: camera, fx: fx, scene: scene, renderer: renderer, CH: CH, sm: sm, Q: Q, applySize: applySize,
      info: function () { return JSON.stringify(fx.sceneInfo) + ' progs:' + renderer.info.programs.length; }
    };
  } else {
    requestAnimationFrame(frame);
  }
})();
