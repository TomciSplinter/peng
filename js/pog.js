/* Pog: a small felted creature. Rig, poses, and the little brain that walks him
   between places and settles him into whatever there is to do there. */
(function () {
  'use strict';
  if (!window.THREE) return;
  var T = THREE, PW = window.PW;
  var clamp = PW.clamp, lerp = PW.lerp, damp = PW.damp;

  var COL = { down: 0xbcbbba, black: 0x2c2a28, white: 0xf5f3ee, beak: 0x3d3a38, eye: 0x141110, kernel: 0xf8f0df };
  var HIP = 0.3, SCALE = 0.85, RADIUS = 0.36;
  var Y_AXIS = new T.Vector3(0, 1, 0);

  PW.POSE0 = { py: 0, pitch: 0, roll: 0, hp: 0, hy: 0, hr: 0, aLx: 0, aLz: 0.22, aRx: 0, aRz: 0.22, lL: 0, lR: 0, ear: 0, eyes: 1, hat: 0, mouth: 0 };
  var KEYS = Object.keys(PW.POSE0);

  function ell(rx, ry, rz, ws, hs) { return PW.ellipsoid(rx, ry, rz, ws || 22, hs || 16); }

  function ptSeg(px, pz, x0, z0, x1, z1) {
    var dx = x1 - x0, dz = z1 - z0, l2 = dx * dx + dz * dz;
    var t = l2 > 0 ? clamp(((px - x0) * dx + (pz - z0) * dz) / l2, 0, 1) : 0;
    return Math.hypot(px - (x0 + dx * t), pz - (z0 + dz * t));
  }
  function segDist(ax, az, bx, bz, cx, cz, dx, dz) {
    var rx = bx - ax, rz = bz - az, sx = dx - cx, sz = dz - cz, den = rx * sz - rz * sx;
    if (Math.abs(den) > 1e-9) {
      var t = ((cx - ax) * sz - (cz - az) * sx) / den, u = ((cx - ax) * rz - (cz - az) * rx) / den;
      if (t >= 0 && t <= 1 && u >= 0 && u <= 1) return 0;
    }
    return Math.min(ptSeg(ax, az, cx, cz, dx, dz), ptSeg(bx, bz, cx, cz, dx, dz), ptSeg(cx, cz, ax, az, bx, bz), ptSeg(dx, dz, ax, az, bx, bz));
  }
  /* is the straight walk from a to b blocked by water or by something solid? */
  function blocked(env, ax, az, bx, bz) {
    var len = Math.hypot(bx - ax, bz - az), n = Math.ceil(len / 0.35), i;
    for (i = 1; i < n; i++) {
      var k = i / n;
      if (!env.canWalk(ax + (bx - ax) * k, az + (bz - az) * k)) return true;
    }
    for (i = 0; i < env.colliders.length; i++) {
      var c = env.colliders[i];
      if (segDist(ax, az, bx, bz, c.ax, c.az, c.bx, c.bz) < c.r + RADIUS * 0.8) return true;
    }
    return false;
  }
  PW.blocked = blocked;

  PW.Pog = function (opts) {
    opts = opts || {};
    var shells = opts.shells || 8;
    var self = this;

    var M = {
      down: PW.makeFelt({ color: COL.down, freq: 7, amt: 0.1, rim: 0.8 }),
      black: PW.makeFelt({ color: COL.black, freq: 8, amt: 0.12, rim: 1.3 }),
      white: PW.makeFelt({ color: COL.white, freq: 8, amt: 0.06, rim: 0.6 }),
      beak: PW.makeFelt({ color: COL.beak, freq: 10, amt: 0.1, rim: 0.5 }),
      kernel: PW.makeFelt({ color: COL.kernel, freq: 10, amt: 0.08, rim: 0.4 }),
      eye: new T.MeshStandardMaterial({ color: COL.eye, roughness: 0.22, metalness: 0 })
    };
    var F = {
      down: PW.makeFelt({ color: COL.down, freq: 7, amt: 0.1, rim: 0.9, shell: true, shells: shells, fuzzLen: 0.05, density: 56 }),
      black: PW.makeFelt({ color: COL.black, freq: 8, amt: 0.12, rim: 1.4, shell: true, shells: shells, fuzzLen: 0.036, density: 62 }),
      white: PW.makeFelt({ color: COL.white, freq: 8, amt: 0.06, rim: 0.7, shell: true, shells: shells, fuzzLen: 0.022, density: 70 })
    };
    this.fuzz = [];

    function part(geo, mat, fuzzMat, parent, x, y, z) {
      var m = new T.Mesh(geo, mat);
      m.position.set(x || 0, y || 0, z || 0);
      m.castShadow = true;
      m.receiveShadow = true;
      parent.add(m);
      if (fuzzMat) self.fuzz.push(PW.addFuzz(m, fuzzMat));
      return m;
    }
    function group(parent, x, y, z) {
      var g = new T.Group();
      g.position.set(x || 0, y || 0, z || 0);
      parent.add(g);
      return g;
    }

    var root = (this.root = new T.Group());
    root.name = 'pog';
    var sc = group(root);
    sc.scale.setScalar(SCALE);
    var pivot = (this.pivot = group(sc, 0, HIP, 0));

    // a round, downy chick's body with a stub of a tail
    this.body = part(ell(0.45, 0.5, 0.42, 26, 18), M.down, F.down, pivot, 0, 0.36, 0);
    this.tail = part(ell(0.1, 0.07, 0.15, 12, 9), M.down, F.down, pivot, 0, 0.07, -0.4);

    // head: black cap, white face in two patches that meet under the beak
    var head = (this.head = group(pivot, 0, 0.7, 0));
    part(ell(0.42, 0.38, 0.4, 26, 18), M.black, F.black, head, 0, 0.27, 0.02);
    var ck = [1, -1];
    ck.forEach(function (s) {
      var w = part(ell(0.2, 0.2, 0.06, 18, 12), M.white, F.white, head, s * 0.2, 0.275, 0.338);
      w.rotation.y = s * 0.52;
    });
    part(ell(0.22, 0.09, 0.06, 16, 10), M.white, F.white, head, 0, 0.13, 0.372);
    var peak = part(ell(0.04, 0.13, 0.03, 8, 8), M.black, null, head, 0, 0.345, 0.412);
    peak.castShadow = false;
    var beak = part(ell(0.07, 0.05, 0.085, 12, 8), M.beak, null, head, 0, 0.21, 0.44);
    beak.rotation.x = 0.15;
    // lower beak and a pink mouth, only seen when he opens up
    var jaw = part(ell(0.058, 0.03, 0.07, 10, 6), M.beak, null, head, 0, 0.19, 0.435);
    jaw.rotation.x = 0.15; jaw.castShadow = false;
    var gob = part(ell(0.05, 0.035, 0.05, 10, 6), PW.makeFelt({ color: 0xd8707c, freq: 10, amt: 0.08, rim: 0.3 }), null, head, 0, 0.2, 0.425);
    gob.castShadow = false; gob.visible = false;
    this.beak = beak; this.jaw = jaw; this.gob = gob;

    // eyes: a glossy bead when open, a small stitched arc when closed
    this.eyes = ck.map(function (s) {
      var g = group(head, s * 0.195, 0.3, 0.4);
      g.rotation.y = s * 0.42;
      var bead = part(ell(0.045, 0.05, 0.03, 12, 10), M.eye, null, g);
      bead.castShadow = false;
      var lid = part(new T.TorusGeometry(0.04, 0.009, 5, 12, Math.PI), M.eye, null, g, 0, 0.01, 0.012);
      lid.rotation.z = Math.PI;
      lid.castShadow = false;
      lid.visible = false;
      return { bead: bead, lid: lid };
    });

    // woven straw hat; it tips forward over his face when he sleeps
    var hat = (this.hat = group(head, 0, 0.27, 0.02));
    var hc = document.createElement('canvas');
    hc.width = 256; hc.height = 128;
    var hx = hc.getContext('2d'), hr = PW.rng(31);
    hx.fillStyle = '#dcab63'; hx.fillRect(0, 0, 256, 128);
    for (var cy = 0; cy < 16; cy++) for (var cx = 0; cx < 32; cx++) {
      var l = 0.9 + hr() * 0.2;
      hx.fillStyle = 'rgb(' + Math.round(220 * l) + ',' + Math.round(171 * l) + ',' + Math.round(99 * l) + ')';
      hx.fillRect(cx * 8, cy * 8, 8, 8);
    }
    hx.fillStyle = 'rgba(120,78,30,0.38)';
    for (cy = 0; cy <= 16; cy++) hx.fillRect(0, cy * 8 - 1, 256, 1.6);
    hx.fillStyle = 'rgba(120,78,30,0.26)';
    for (cx = 0; cx <= 32; cx++) hx.fillRect(cx * 8 - 1, 0, 1.4, 128);
    var straw = new T.CanvasTexture(hc);
    straw.colorSpace = T.SRGBColorSpace;
    straw.wrapS = T.RepeatWrapping;
    var hatMat = PW.makeFelt({ color: 0xffffff, freq: 14, amt: 0.05, rim: 0.25, side: T.DoubleSide });
    hatMat.map = straw;
    var cone = part(new T.ConeGeometry(0.64, 0.38, 30, 3, true), hatMat, null, hat, 0, 0.36, 0);
    cone.rotation.x = -0.06;

    // popcorn that lands on his hat at the pictures
    this.headKernels = group(hat, 0, 0, 0);
    var kg = new T.IcosahedronGeometry(0.05, 0);
    var kr = PW.rng(77);
    [[0.2, 0.5], [0.34, 2.7], [0.12, 4.5]].forEach(function (p) {
      var k = part(kg, M.kernel, null, self.headKernels, Math.cos(p[1]) * p[0], 0.585 - (p[0] / 0.64) * 0.38, Math.sin(p[1]) * p[0]);
      k.rotation.set(kr() * 3, kr() * 3, kr() * 3);
      k.scale.set(1, 0.8, 1.1);
    });
    this.headKernels.visible = false;

    // flippers
    this.arms = ck.map(function (s) {
      var g = group(pivot, s * 0.4, 0.56, 0.02);
      part(ell(0.065, 0.23, 0.13, 14, 12), M.down, F.down, g, 0, -0.18, 0);
      var hand = group(g, 0, -0.38, 0);
      return { g: g, hand: hand };
    });
    this.handL = this.arms[0].hand;
    this.handR = this.arms[1].hand;

    this.legs = ck.map(function (s) {
      var g = group(pivot, s * 0.19, -0.03, 0.02);
      part(ell(0.12, 0.13, 0.12, 14, 10), M.down, F.down, g, 0, -0.08, 0);
      part(ell(0.13, 0.06, 0.18, 14, 8), M.beak, null, g, 0, -0.21, 0.07);
      return g;
    });

    // ---- state
    this.x = 0; this.z = 0; this.yaw = 0;
    this.state = 'free';          // free | enter | in | exit
    this.w = 0;                   // how far into an activity he is (0..1)
    this.spot = null;             // activity he is entering / in / leaving
    this.goal = null;             // spot he is heading for
    this.path = [];               // waypoints to pass on the way
    this.target = null;           // plain walk target
    this.targetSpeed = 3;
    this.input = { x: 0, z: 0 };
    this.phase = 0; this.speedSm = 0; this.idleT = 0; this.stuckT = 0;
    this.userMoved = false; this.sitIdle = false;
    this.wanderWait = 1.5;
    this.ax = 0; this.az = 0; this.ayaw = 0;
    this.hopT = 0;
    this.blinkAt = 2; this.blinkT = 0;
    this.cur = Object.assign({}, PW.POSE0);
    this.tp = Object.assign({}, PW.POSE0);
    this.rnd = PW.rng(4242);
    this.moved = 0;
  };

  var P = PW.Pog.prototype;

  P.setShells = function (n) { this.fuzz.forEach(function (f) { f.count = n; }); };

  P.place = function (x, z, yaw) { this.x = x; this.z = z; if (yaw !== undefined) this.yaw = yaw; };

  /* shortest clear route to (tx, tz) over the island's waypoints (Dijkstra on a small visibility graph) */
  P.plan = function (tx, tz) {
    var env = this.env, free = this.state === 'free';
    var sx = free ? this.x : this.ax, sz = free ? this.z : this.az;
    if (!env || !blocked(env, sx, sz, tx, tz)) return [];
    var nodes = [{ x: sx, z: sz }].concat(env.nav, [{ x: tx, z: tz }]);
    var n = nodes.length, dist = [], prev = [], done = [], i, j;
    for (i = 0; i < n; i++) { dist.push(i === 0 ? 0 : 1e9); prev.push(-1); done.push(false); }
    for (;;) {
      var u = -1, best = 1e9;
      for (i = 0; i < n; i++) if (!done[i] && dist[i] < best) { best = dist[i]; u = i; }
      if (u < 0 || u === n - 1) break;
      done[u] = true;
      for (j = 1; j < n; j++) {
        if (done[j]) continue;
        var d = dist[u] + Math.hypot(nodes[j].x - nodes[u].x, nodes[j].z - nodes[u].z);
        if (d < dist[j] && !blocked(env, nodes[u].x, nodes[u].z, nodes[j].x, nodes[j].z)) { dist[j] = d; prev[j] = u; }
      }
    }
    var path = [];
    if (prev[n - 1] < 0) return path;
    for (i = prev[n - 1]; i > 0; i = prev[i]) path.unshift(nodes[i]);
    return path;
  };

  P.goToSpot = function (spot) {
    if (!spot) { this.release(); return; }
    if (this.spot === spot && (this.state === 'in' || this.state === 'enter')) { this.goal = spot; return; }
    this.goal = spot;
    this.target = null;
    this.sitIdle = false;
    this.userMoved = false;
    this.path = this.plan(spot.approach.x, spot.approach.z);
  };

  P.walkTo = function (x, z, speed) {
    this.goal = null;
    this.target = { x: x, z: z };
    this.targetSpeed = speed || 3.3;
    this.userMoved = !speed;
    this.sitIdle = false;
    this.path = this.plan(x, z);
  };

  P.release = function () { this.goal = null; this.path = []; this.userMoved = false; };

  /* drop him straight into an activity (used when the page opens mid-scroll) */
  P.snapInto = function (spot) {
    this.goal = spot; this.spot = spot; this.state = 'in'; this.w = 1;
    this.ax = spot.approach.x; this.az = spot.approach.z; this.ayaw = spot.approachYaw || 0;
    this.x = this.ax; this.z = this.az; this.yaw = this.ayaw;
    this.target = null; this.path = [];
  };

  /* put him down somewhere else entirely, standing and free */
  P.warp = function (x, z, yaw) {
    this.goal = null; this.spot = null; this.state = 'free'; this.w = 0;
    this.x = x; this.z = z; if (yaw !== undefined) this.yaw = yaw;
    this.target = null; this.path = []; this.userMoved = false; this.sitIdle = false; this.idleT = 0;
  };

  P.poke = function () { if (this.hopT <= 0) { this.hopT = this.hopDur = 0.5; this.hopH = 0.32; } };
  P.jump = function () { if (this.hopT <= 0 && this.state === 'free') { this.hopT = this.hopDur = 0.62; this.hopH = 0.85; } };

  P._collide = function (px, pz, env) {
    var cs = env.colliders;
    for (var i = 0; i < cs.length; i++) {
      var c = cs[i];
      var abx = c.bx - c.ax, abz = c.bz - c.az, l2 = abx * abx + abz * abz;
      var tt = l2 > 0 ? clamp(((px - c.ax) * abx + (pz - c.az) * abz) / l2, 0, 1) : 0;
      var cx = c.ax + abx * tt, cz = c.az + abz * tt;
      var dx = px - cx, dz = pz - cz, d = Math.hypot(dx, dz), R = c.r + RADIUS;
      if (d < R) {
        if (d < 1e-4) { dx = 1; dz = 0; d = 1; }
        px = cx + (dx / d) * R; pz = cz + (dz / d) * R;
      }
    }
    return [px, pz];
  };

  P._move = function (dx, dz, speed, dt, env) {
    var nx = this.x + dx * speed * dt, nz = this.z + dz * speed * dt;
    var r = this._collide(nx, nz, env);
    nx = r[0]; nz = r[1];
    if (!env.canWalk(nx, nz)) {
      if (env.canWalk(nx, this.z)) nz = this.z;
      else if (env.canWalk(this.x, nz)) nx = this.x;
      else { nx = this.x; nz = this.z; }
    }
    var dist = Math.hypot(nx - this.x, nz - this.z);
    this.x = nx; this.z = nz;
    this.phase += dist * 3.4;
    this.moved = dist;
    this.yaw = PW.dampAngle(this.yaw, Math.atan2(dx, dz), 11, dt);
    return dist;
  };

  P._beginEnter = function (spot) {
    this.spot = spot; this.state = 'enter'; this.w = 0;
    this.ax = this.x; this.az = this.z; this.ayaw = this.yaw;
    this.sitIdle = false;
  };

  P._think = function (dt, t, env) {
    var inp = this.input, mag = Math.hypot(inp.x, inp.z);
    var user = mag > 0.08;
    this.moved = 0;

    if (this.state === 'free') {
      if (user) {
        this.goal = null; this.path = []; this.target = null;
        this._move(inp.x / mag, inp.z / mag, 3.1 * Math.min(1, mag) * (this.boost || 1), dt, env);
        this.idleT = 0; this.userMoved = true; this.sitIdle = false;
        return;
      }
      var tgt = null, speed = 4.0, way = this.path.length > 0;
      if (this.goal) tgt = way ? this.path[0] : this.goal.approach;
      else if (this.target) { tgt = way ? this.path[0] : this.target; speed = this.targetSpeed; }
      if (tgt) {
        var dx = tgt.x - this.x, dz = tgt.z - this.z, d = Math.hypot(dx, dz);
        if (d < (way ? 0.4 : 0.14)) {
          if (way) this.path.shift();
          else if (this.goal) this._beginEnter(this.goal);
          else this.target = null;
        } else {
          if (this.goal) {                              // hurry a little when it is a long way
            var far = Math.hypot(this.goal.approach.x - this.x, this.goal.approach.z - this.z);
            speed += clamp((far - 7) / 7, 0, 1) * 2.4;
          }
          var sp = speed * (way ? 1 : Math.min(1, 0.3 + d * 0.9));
          var got = this._move(dx / d, dz / d, sp, dt, env);
          if (got < sp * dt * 0.25) {
            this.stuckT += dt;
            if (this.stuckT > 0.7) {
              this.stuckT = 0;
              this.stuckN = (this.stuckN || 0) + 1;
              var fin = this.goal ? this.goal.approach : this.target;
              if (this.stuckN === 1) this.path = this.plan(fin.x, fin.z);       // look for another way round
              else if (this.goal) {                                              // squeeze past
                var side = this.rnd() < 0.5 ? 1 : -1;
                var sx = this.x + (-dz / d) * 0.6 * side, sz = this.z + (dx / d) * 0.6 * side;
                if (env.canWalk(sx, sz)) { this.x = sx; this.z = sz; }
              } else { this.target = null; this.path = []; }
            }
          } else { this.stuckT = 0; this.stuckN = 0; }
          this.idleT = 0;
        }
        return;
      }
      // standing about
      this.idleT += dt;
      if (this.userMoved && this.idleT > 0.55) {
        this.userMoved = false;
        var best = null, bd = 1e9;
        for (var i = 0; i < env.spots.length; i++) {
          var s = env.spots[i];
          var ds = Math.hypot(s.approach.x - this.x, s.approach.z - this.z);
          if (ds < (s.radius || 1.25) && ds < bd) { bd = ds; best = s; }
        }
        if (best) { this.goToSpot(best); return; }
      }
      if (env.wander) {
        if (this.idleT > this.wanderWait) {
          var a = this.rnd() * Math.PI * 2, rr = 0.6 + this.rnd() * 2.6;
          this.walkTo(env.wanderC.x + Math.cos(a) * rr, env.wanderC.z + Math.sin(a) * rr, 1.45);
          this.wanderWait = 2.2 + this.rnd() * 4;
        }
      } else if (env.chapterSpot && this.idleT > 11) {
        this.goToSpot(env.chapterSpot);
      } else if (this.idleT > 3.5) {
        this.sitIdle = true;
      }
      return;
    }

    if (user) { this.goal = null; this.userMoved = true; }
    var leaving = this.goal !== this.spot || !!this.target;
    if (this.state === 'enter') {
      this.w = Math.min(1, this.w + dt / 0.95);
      if (leaving) this.state = 'exit';
      else if (this.w >= 1) this.state = 'in';
    } else if (this.state === 'in') {
      if (leaving) this.state = 'exit';
    } else if (this.state === 'exit') {
      this.w = Math.max(0, this.w - dt / 0.62);
      if (this.w <= 0) {
        this.x = this.ax; this.z = this.az; this.yaw = this.ayaw;
        this.spot = null; this.state = 'free'; this.idleT = 0;
      }
    }
  };

  var _sp = new T.Vector3(), _sq = new T.Quaternion(), _ap = new T.Vector3(), _aq = new T.Quaternion();

  P.update = function (dt, t) {
    var env = this.env;
    this._think(dt, t, env);

    // ---- root transform
    var root = this.root;
    var hop = 0;
    if (this.hopT > 0) { this.hopT -= dt; hop = Math.sin(Math.PI * clamp(1 - this.hopT / (this.hopDur || 0.5), 0, 1)) * (this.hopH || 0.32); }
    if (this.state === 'free') {
      root.position.set(this.x, env.groundY(this.x, this.z) + hop, this.z);
      root.quaternion.setFromAxisAngle(Y_AXIS, this.yaw);
    } else {
      var e = PW.smoother(this.w), sp = this.spot;
      sp.settle(_sp, _sq, t);
      _ap.set(this.ax, env.groundY(this.ax, this.az), this.az);
      _aq.setFromAxisAngle(Y_AXIS, this.ayaw);
      root.position.lerpVectors(_ap, _sp, e);
      root.position.y += Math.sin(Math.PI * e) * (sp.hop === undefined ? 0.4 : sp.hop) + hop;
      root.quaternion.slerpQuaternions(_aq, _sq, e);
      this.x = root.position.x; this.z = root.position.z;
    }

    // ---- pose
    var speed = dt > 0 ? this.moved / dt : 0;
    this.speedSm = damp(this.speedSm, speed, 10, dt);
    var tp = this.tp, k;
    for (var i = 0; i < KEYS.length; i++) tp[KEYS[i]] = PW.POSE0[KEYS[i]];
    var bob = 0, breathe = 1.7, quick = 10;

    if (this.state !== 'free' && this.w > 0.22) {
      this.spot.pose(tp, t, this);
      if (this.spot.breathe) breathe = this.spot.breathe;
    } else if (this.speedSm > 0.2) {
      k = clamp(this.speedSm / 3.0, 0.35, 1.2);
      var s = Math.sin(this.phase), c = Math.cos(this.phase);
      tp.lL = s * 0.75 * k; tp.lR = -s * 0.75 * k;
      tp.aLx = -s * 0.28 * k; tp.aRx = s * 0.28 * k;
      tp.aLz = tp.aRz = 0.55;
      tp.roll = s * 0.17 * k;
      tp.pitch = 0.07 * k;
      tp.hr = -s * 0.07 * k;
      tp.ear = Math.abs(c) * 0.3 * k - 0.05;
      bob = Math.abs(s) * 0.05 * k;
      quick = 18;
    } else if (this.sitIdle) {
      tp.py = -0.22; tp.lL = -1.32; tp.lR = -1.38;
      tp.aLz = 0.34; tp.aRz = 0.34; tp.aLx = -0.25; tp.aRx = -0.25;
      tp.hy = Math.sin(t * 0.33) * 0.45 + Math.sin(t * 0.14 + 1.3) * 0.2;
      tp.hp = -0.06 + Math.sin(t * 0.5) * 0.04;
      tp.ear = Math.sin(t * 0.9) * 0.04;
    } else {
      tp.hy = Math.sin(t * 0.37) * 0.36 + Math.sin(t * 0.15 + 1.3) * 0.22;
      tp.hp = Math.sin(t * 0.6) * 0.035;
      tp.aLx = Math.sin(t * 0.8) * 0.04; tp.aRx = -tp.aLx;
      tp.ear = Math.sin(t * 0.9) * 0.04;
    }
    if (this.hopT > 0) { tp.ear = -0.5; tp.aLz = 1.2; tp.aRz = 1.2; }

    // blinking (unless the pose already shut his eyes)
    if (t > this.blinkAt) { this.blinkT = 0.13; this.blinkAt = t + 2.2 + this.rnd() * 4.5; }
    if (this.blinkT > 0) { this.blinkT -= dt; tp.eyes = Math.min(tp.eyes, 0); }

    var cur = this.cur;
    for (i = 0; i < KEYS.length; i++) {
      var key = KEYS[i];
      cur[key] = damp(cur[key], tp[key], key === 'eyes' ? 32 : quick, dt);
    }

    var br = Math.sin(t * breathe);
    this.pivot.position.y = HIP + cur.py * 0.73 + bob;
    this.pivot.rotation.set(cur.pitch, 0, cur.roll);
    this.body.scale.set(1 + br * 0.012, 1 + br * 0.018, 1 + br * 0.03);
    this.head.rotation.set(cur.hp, cur.hy, cur.hr);
    this.head.position.y = 0.7 + br * 0.006;
    var flare = Math.max(0, -cur.ear) * 0.9;
    this.arms[0].g.rotation.set(cur.aLx, 0, cur.aLz + flare);
    this.arms[1].g.rotation.set(cur.aRx, 0, -(cur.aRz + flare));
    this.hat.rotation.x = cur.hat * 1.2;
    this.hat.rotation.z = cur.roll * -0.5;
    this.legs[0].rotation.x = cur.lL;
    this.legs[1].rotation.x = cur.lR;
    this.tail.position.x = Math.sin(t * 6) * 0.015 * clamp(this.speedSm, 0, 1);
    var mo = clamp(cur.mouth, 0, 1);
    this.beak.rotation.x = 0.15 - mo * 0.42;
    this.beak.position.y = 0.21 + mo * 0.022;
    this.jaw.rotation.x = 0.15 + mo * 0.6;
    this.jaw.position.y = 0.19 - mo * 0.045;
    this.gob.visible = mo > 0.12;
    this.gob.scale.set(1, 0.4 + mo * 1.0, 1);
    this.gob.position.y = 0.2 - mo * 0.012;
    var open = cur.eyes > 0.28;
    for (i = 0; i < 2; i++) {
      this.eyes[i].bead.visible = open;
      this.eyes[i].lid.visible = !open;
      this.eyes[i].bead.scale.y = clamp(cur.eyes, 0.3, 1.25);
    }
  };

  PW.POG_SCALE = SCALE;
})();
