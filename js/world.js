/* The island: terrain, felt props, the places Pog spends his day, sky, water and lights. */
(function () {
  'use strict';
  if (!window.THREE) return;
  var T = THREE, PW = window.PW;
  var clamp = PW.clamp, lerp = PW.lerp, smooth = PW.smooth, damp = PW.damp, M = PW.mat, tint = PW.tint;
  var PI = Math.PI, D2R = PW.D2R;
  var WATER_Y = -0.32;
  var UP = new T.Vector3(0, 1, 0), XA = new T.Vector3(1, 0, 0);

  // ------------------------------------------------------------ terrain
  // A wide snowy valley: the old island is now the village green, the lake lies to the west,
  // the night market and paddies to the south-east, the sledging hill to the north-east.
  var KNOLL = { x: -4.6, z: 6.4, h: 1.15, s: 2.3 };
  var HILLC = { x: 46, z: -42, h: 18, r: 36 };
  var PAD = { x0: 34, x1: 75, z0: 32, z1: 65 };
  function lakeEdge(z) { return -11.9 - 0.03 * z * z; }
  function rectSoft(x, z, x0, x1, z0, z1, m) {
    return smooth((x - x0) / m) * smooth((x1 - x) / m) * smooth((z - z0) / m) * smooth((z1 - z) / m);
  }
  function groundY(x, z) {
    var r = Math.hypot(x, z);
    var y = 0.05 * Math.sin(x * 0.5 + 0.3) * Math.cos(z * 0.45 + 1.1) * (1 - smooth((r - 14) / 6));
    var d2 = ((x - KNOLL.x) * (x - KNOLL.x) + (z - KNOLL.z) * (z - KNOLL.z)) / (KNOLL.s * KNOLL.s);
    y += KNOLL.h * Math.exp(-d2);
    var t = (lakeEdge(z) + 2.2 - x) / 2.2;
    if (t > 0) y -= 0.42 * t * t;
    var d = Math.hypot(x - HILLC.x, z - HILLC.z);
    if (d < HILLC.r) y += HILLC.h * Math.pow(0.5 + 0.5 * Math.cos(PI * d / HILLC.r), 1.3);
    var flat = Math.max(rectSoft(x, z, PAD.x0 - 8, PAD.x1 + 4, PAD.z0 - 8, PAD.z1 + 4, 5), rectSoft(x, z, 4, 44, 8, 32, 5));
    y += smooth((r - 30) / 30) * (1 - flat) * (0.9 * Math.sin(x * 0.11 + 1.0) * Math.cos(z * 0.09 - 0.5) + 0.5);
    y += 0.17 * smooth((r - 16) / 8) * (1 - flat) * Math.sin(x * 0.83 + 1.4 * Math.sin(z * 0.29)) * Math.sin(z * 0.77 + x * 0.19);     // snow drifts
    var rim = smooth((r - 96) / 46);
    return Math.max(y, -1.6) + rim * rim * 30;
  }
  var DOCK = { x0: -16.4, x1: -10.7, z0: 0.55, z1: 1.85, y: 0.2 };
  function onLand(x, z, margin) { return x > lakeEdge(z) + margin && Math.hypot(x, z) < 104; }
  function canWalk(x, z) {
    if (onLand(x, z, 0.95)) return true;
    return x > DOCK.x0 + 0.12 && x < DOCK.x1 + 0.5 && z > DOCK.z0 + 0.14 && z < DOCK.z1 - 0.14;
  }
  function floorY(x, z) {
    var g = groundY(x, z);
    if (z > DOCK.z0 && z < DOCK.z1 && x < DOCK.x1 + 0.5) return lerp(g, DOCK.y, smooth((DOCK.x1 + 0.5 - x) / 0.6));
    return g;
  }
  /* how snowy a spot is: everything but the paddies */
  function snowAt(x, z) { return 1 - 0.97 * smooth((x - 26) / 8) * smooth((z - 26) / 6); }
  var SNOW = 0xe3e9f0;

  var C = {
    grass: [0x86a155, 0x7a9650, 0x97ad60, 0xa8b468],
    sand: 0xdccba5, wet: 0xb9a780,
    bark: 0x7b5b45, barkDark: 0x66493a,
    leaf: [0x5e7f3f, 0x6b8b45, 0x7a994c, 0x8ba655],
    pine: [0x4d6e48, 0x567a4e, 0x466443],
    wood: 0xa57b51, woodDark: 0x4c3125, woodPale: 0xc39a6b,
    soil: 0x6a4a36, terracotta: 0xc8714d,
    velvet: 0x8d1d2b, velvetDark: 0x6c1421,
    cream: 0xf1e6cf, white: 0xf5f1e6, butter: 0xe9c768, mustard: 0xd7a84a,
    pink: 0xe59a9a, rose: 0xd98d86, roseDark: 0xb9534f,
    blue: 0x6f93ad, teal: 0x4f8a8b, stone: 0x9a968c, metal: 0x3b3a3d,
    stripeRed: 0xb9564e, stripeBlue: 0x6f8fb0, popRed: 0xc23a36,
    red: 0xb9302a, gold: 0xd8a63f, tile: 0x566462, tileDark: 0x434e4d, bamboo: 0x86b25a, bambooDark: 0x5f8c44, clay: 0x9a5a40, blossom: [0xe35a74, 0xf090a6]
  };

  PW.World = function (scene, pog, opts) {
    opts = opts || {};
    var self = this;
    var rnd = PW.rng(20261212);
    this.groundY = floorY;
    this.canWalk = canWalk;
    this.colliders = [];
    this.spots = {};
    this.spotList = [];
    this.wanderC = { x: -0.8, z: 1.4 };
    this.night = 0;

    var updaters = [];
    // things the camera must not pass through: {x,z,r,h} posts and cones, or {box,x,z,hw,hd,cs,sn,h}
    this.blockers = [];
    function blk(b) { self.blockers.push(b); }
    function col(ax, az, r, bx, bz) {
      self.colliders.push({ ax: ax, az: az, bx: bx === undefined ? ax : bx, bz: bz === undefined ? az : bz, r: r });
    }

    var worldMat = PW.makeFelt({ vertexColors: true, attr: true, freq: 9, amt: 0.1, rim: 0.55, bump: 0.014, sparkle: true, tex: 0 });
    var B = new PW.Builder();

    function blob(x, y, z, rx, ry, rz, color, o) {
      o = o || {};
      B.add(PW.sphereGeo(o.ws || 9, o.hs || 6), M(x, y, z, o.tx || 0, o.yaw || 0, o.tz || 0, rx, ry, rz), color, o);
    }
    function cyl(rt, rb, h, seg, m, color, o) { B.add(new T.CylinderGeometry(rt, rb, h, seg || 8, 1), m, color, o); }
    function box(w, h, d, r, m, color, o) { B.add(PW.rbox(w, h, d, r), m, color, o); }
    function propMesh(builder) {
      var m = new T.Mesh(builder.build(), worldMat);
      m.castShadow = true; m.receiveShadow = true;
      return m;
    }
    function rodBetween(builder, a, b, r, color, o) {
      var d = new T.Vector3().subVectors(b, a), len = d.length();
      var q = new T.Quaternion().setFromUnitVectors(UP, d.clone().normalize());
      var m = new T.Matrix4().compose(new T.Vector3().addVectors(a, b).multiplyScalar(0.5), q, new T.Vector3(1, 1, 1));
      builder.add(new T.CylinderGeometry(r, r, len, 6, 1), m, color, o);
    }

    // red paper lanterns: caps and tassels are felt, the glowing bodies share one mesh
    var LB = new PW.Builder();
    var redLampMat = new T.MeshBasicMaterial({ color: 0xffffff });
    function redLantern(x, y, z, s, cord) {
      s = s || 1;
      LB.add(PW.sphereGeo(12, 8), M(x, y, z, 0, 0, 0, 0.17 * s, 0.145 * s, 0.17 * s), 0xffffff);
      cyl(0.075 * s, 0.075 * s, 0.045 * s, 8, M(x, y + 0.15 * s, z), C.gold, { felt: 0.3 });
      cyl(0.075 * s, 0.075 * s, 0.045 * s, 8, M(x, y - 0.15 * s, z), C.gold, { felt: 0.3 });
      cyl(0.016 * s, 0.022 * s, 0.2 * s, 5, M(x, y - 0.27 * s, z), C.red, { felt: 0.8 });
      if (cord) cyl(0.008, 0.008, cord, 4, M(x, y + 0.17 * s + cord / 2, z), C.metal, { felt: 0.2 });
    }
    // tiled hip roof with upturned corners
    function eaveRoof(cx, y, cz, yaw, w, d, h, snow) {
      var base = M(cx, y, cz, 0, yaw, 0);
      function at(l) { return base.clone().multiply(l); }
      var g = new T.CylinderGeometry(0.2, 0.7071, 1, 4, 1);
      g.rotateY(PI / 4);
      B.add(g, at(M(0, h / 2, 0, 0, 0, 0, w, h, d)), C.tile, { felt: 0.7 });
      box(Math.max(0.3, w * 0.26), 0.09, 0.11, 0.035, at(M(0, h + 0.02, 0)), C.tileDark, { felt: 0.6 });
      B.add(PW.sphereGeo(8, 6), at(M(0, h + 0.13, 0, 0, 0, 0, 0.07, 0.09, 0.07)), C.gold, { felt: 0.3 });
      [[1, 1], [1, -1], [-1, 1], [-1, -1]].forEach(function (c) {
        B.add(new T.ConeGeometry(0.07, 0.42, 6, 1), at(M(c[0] * w * 0.5, 0.1, c[1] * d * 0.5, 0.95, Math.atan2(c[0], c[1]), 0)), C.tile, { felt: 0.7 });
      });
      if (snow) B.add(g, at(M(0, h / 2 + 0.1, 0, 0, 0, 0, w * 0.965, h, d * 0.965)), SNOW);
    }
    function bamboo(x, z, n, s) {
      var gy = groundY(x, z);
      var sw = function (v) { return clamp((v.y - gy) / 4.2, 0, 1) * 0.9; };
      for (var i = 0; i < n; i++) {
        var a = rnd() * PI * 2, r = 0.1 + rnd() * 0.5;
        var h = (2.8 + rnd() * 1.6) * s;
        var m = M(x + Math.cos(a) * r, gy, z + Math.sin(a) * r, (rnd() - 0.5) * 0.16, rnd() * 6.28, 0);
        B.add(new T.CylinderGeometry(0.03, 0.05, h, 6, 1), m.clone().multiply(M(0, h / 2, 0)), tint(C.bamboo, rnd, 0.08), { sway: sw, felt: 0.5 });
        for (var k = 1; k < 5; k++) B.add(new T.CylinderGeometry(0.056, 0.056, 0.03, 6, 1), m.clone().multiply(M(0, h * k / 5, 0)), C.bambooDark, { sway: sw, felt: 0.5 });
        for (k = 0; k < 7; k++) {
          var ly = h * (0.5 + rnd() * 0.5), la = rnd() * 6.28;
          B.add(PW.sphereGeo(6, 4), m.clone().multiply(M(Math.sin(la) * 0.2, ly, Math.cos(la) * 0.2, 0.5 + rnd() * 0.5, la, 0, 0.05, 0.02, 0.26)), tint(0x7aa650, rnd, 0.1), { sway: sw });
        }
      }
      col(x, z, 0.55);
    }
    // a winter plum: dark crooked branches, pink blossom, a little snow
    function plumTree(x, z) {
      var base = new T.Vector3(x, groundY(x, z), z);
      [[[0, 0, 0], [0.15, 1.1, 0.05], 0.13], [[0.15, 1.1, 0.05], [-0.25, 1.9, -0.1], 0.1],
        [[0.15, 1.1, 0.05], [0.95, 1.75, 0.3], 0.075], [[-0.25, 1.9, -0.1], [-0.95, 2.45, 0.25], 0.06],
        [[-0.25, 1.9, -0.1], [0.3, 2.75, -0.45], 0.06], [[0.95, 1.75, 0.3], [1.5, 2.3, -0.1], 0.045],
        [[0.3, 2.75, -0.45], [0.9, 3.15, -0.2], 0.04], [[-0.95, 2.45, 0.25], [-1.35, 3.0, -0.15], 0.04]].forEach(function (p) {
        var a = new T.Vector3(p[0][0], p[0][1], p[0][2]).add(base), b = new T.Vector3(p[1][0], p[1][1], p[1][2]).add(base);
        rodBetween(B, a, b, p[2], 0x4a3a34, { felt: 0.8 });
        if (p[2] > 0.11) return;
        var n = Math.round(a.distanceTo(b) * 8);
        for (var i = 0; i < n; i++) {
          var q = new T.Vector3().lerpVectors(a, b, 0.2 + rnd() * 0.8);
          blob(q.x + (rnd() - 0.5) * 0.24, q.y + (rnd() - 0.2) * 0.2, q.z + (rnd() - 0.5) * 0.24, 0.08, 0.065, 0.08, C.blossom[i % 2], { ws: 6, hs: 5, sway: 0.25 });
        }
        var mid = new T.Vector3().lerpVectors(a, b, 0.55);
        blob(mid.x, mid.y + p[2] + 0.03, mid.z, 0.2, 0.05, 0.11, SNOW, { ws: 8, hs: 4, yaw: Math.atan2(b.x - a.x, b.z - a.z) + PI / 2 });
      });
      col(x, z, 0.3);
    }

    var hl0 = Math.hypot(HILLC.x, HILLC.z), RUN0 = [HILLC.x - HILLC.x / hl0 * 13, HILLC.z - HILLC.z / hl0 * 13], RUN1 = [HILLC.x - HILLC.x / hl0 * 34, HILLC.z - HILLC.z / hl0 * 34];
    var LANES = [
      [[-10, 1.2], [-0.8, 1.4], [4.5, 10.5], [9.6, 20]], [[39.5, 20], [42.5, 25], [44, 29.6]],
      [[-0.8, 1.4], [2.6, -2.4]], [[9.8, 23.4], [10.6, 33], [11.4, 40.5]], [[1.5, -0.5], [10, -10.5], RUN1, RUN0]
    ];
    // ------------------------------------------------------------- ground
    (function () {
      var g = new T.PlaneGeometry(2, 2, 200, 200);
      g.rotateX(-PI / 2);
      var P = g.attributes.position, cols = new Float32Array(P.count * 3);
      var cg = C.grass.map(function (h) { return new T.Color(h); });
      var cpath = new T.Color(0xa7b5cc);
      var cs = new T.Color(C.sand), cw = new T.Color(C.wet), cu = new T.Color(0x6b8f86), c = new T.Color(), csn = new T.Color(SNOW);
      for (var i = 0; i < P.count; i++) {
        var ux = P.getX(i), uz = P.getZ(i);
        var x = 150 * ux * Math.abs(ux), z = 150 * uz * Math.abs(uz), y = groundY(x, z);
        P.setXYZ(i, x, y, z);
        var n1 = Math.sin(x * 0.55 + 1.3) * Math.cos(z * 0.5 - 0.4) * 0.5 + 0.5;
        var n2 = Math.sin(x * 1.7 + z * 1.3) * Math.sin(z * 1.1 - x * 0.6) * 0.5 + 0.5;
        var n3 = Math.sin(x * 0.23 - z * 0.31 + 2.0) * 0.5 + 0.5;
        c.copy(cg[0]).lerp(cg[1], n1).lerp(cg[2], n2 * 0.55).lerp(cg[3], smooth((n3 - 0.55) / 0.4) * 0.6);
        c.lerp(cs, smooth((-0.03 - y) / 0.2));
        c.lerp(csn, snowAt(x, z) * 0.96);
        var pd = 9;                                  // trodden lanes between the places
        for (var pi = 0; pi < LANES.length; pi++) for (var pj = 1; pj < LANES[pi].length; pj++) {
          var p0 = LANES[pi][pj - 1], p1 = LANES[pi][pj], ex = p1[0] - p0[0], ez = p1[1] - p0[1];
          var tt = clamp(((x - p0[0]) * ex + (z - p0[1]) * ez) / (ex * ex + ez * ez), 0, 1);
          pd = Math.min(pd, Math.hypot(x - p0[0] - ex * tt, z - p0[1] - ez * tt));
        }
        c.lerp(cpath, (1 - smooth((pd - 0.5 - 0.25 * n2) / 1.1)) * 0.75 * snowAt(x, z));
        c.multiplyScalar(1 - 0.1 * (Math.sin(x * 0.07 + z * 0.05) * 0.5 + 0.5) * smooth((Math.hypot(x, z) - 20) / 20));
        c.lerp(cw, smooth((WATER_Y + 0.06 - y) / 0.2));
        c.lerp(cu, smooth((WATER_Y - 0.15 - y) / 0.6));
        cols[i * 3] = c.r; cols[i * 3 + 1] = c.g; cols[i * 3 + 2] = c.b;
      }
      g.setAttribute('color', new T.BufferAttribute(cols, 3));
      g.computeVertexNormals();
      var mesh = new T.Mesh(g, PW.makeFelt({ vertexColors: true, freq: 5, amt: 0.08, rim: 0.3, bump: 0.04, sparkle: true, tex: 1 }));
      mesh.receiveShadow = true;
      scene.add(mesh);
      self.ground = mesh;
    })();

    // -------------------------------------------------------------- trees
    function bigTree(x, z) {
      var gy = groundY(x, z);
      cyl(0.3, 0.48, 4.1, 10, M(x, gy + 2.0, z, 0.03, 0, -0.03), C.bark, { felt: 0.8 });
      var i, a;
      for (i = 0; i < 5; i++) {
        a = i * 1.3 + 0.4;
        blob(x + Math.cos(a) * 0.42, gy + 0.08, z + Math.sin(a) * 0.42, 0.24, 0.2, 0.3, C.barkDark, { yaw: -a, felt: 0.8 });
      }
      cyl(0.11, 0.2, 2.6, 7, M(x + 0.9, gy + 4.2, z + 0.5, 0, 0.5, -1.05), C.bark, { felt: 0.8 });
      cyl(0.1, 0.18, 2.4, 7, M(x - 0.7, gy + 4.3, z - 0.7, 0, 2.4, -1.0), C.bark, { felt: 0.8 });
      cyl(0.09, 0.16, 2.2, 7, M(x + 0.2, gy + 4.4, z - 0.9, 0, -1.4, -0.9), C.bark, { felt: 0.8 });
      for (i = 0; i < 34; i++) {
        a = rnd() * PI * 2;
        var rho = Math.sqrt(rnd()) * 3.7;
        var h = 4.25 + (1 - (rho / 3.7) * (rho / 3.7)) * 1.5 + (rnd() - 0.5) * 0.7;
        var rx = 0.42 + rnd() * 0.45, ry = 0.24 + rnd() * 0.16;
        blob(x + 0.2 + Math.cos(a) * rho, gy + h, z + 0.3 + Math.sin(a) * rho, rx, ry, rx * (0.75 + rnd() * 0.5),
          tint(C.leaf[i % 4], rnd, 0.1), { yaw: rnd() * 6, tx: (rnd() - 0.5) * 0.5, tz: (rnd() - 0.5) * 0.5, sway: 0.8 });
      }
      col(x, z, 0.5);
      blk({ x: x, z: z, r: 0.55, h: 4.3 });
    }
    function roundTree(x, z, s) {
      var gy = groundY(x, z);
      cyl(0.11 * s, 0.19 * s, 1.7 * s, 8, M(x, gy + 0.85 * s, z, 0, 0, 0.03), C.bark, { felt: 0.8 });
      var pts = [[0, 2.35, 0, 1.0], [0.6, 2.0, 0.2, 0.75], [-0.55, 2.05, 0.3, 0.72], [0.1, 2.0, -0.6, 0.78], [-0.2, 2.75, -0.1, 0.7], [0.3, 2.65, 0.35, 0.6], [-0.3, 1.8, -0.4, 0.6]];
      pts.forEach(function (p, i) {
        blob(x + p[0] * s, gy + p[1] * s, z + p[2] * s, p[3] * s, p[3] * 0.88 * s, p[3] * s, tint(C.leaf[(i + 1) % 4], rnd, 0.08), { ws: 12, hs: 8, sway: 0.5 });
        if (snowAt(x, z) > 0.5 && i < 5) blob(x + p[0] * s, gy + (p[1] + p[3] * 0.52) * s, z + p[2] * s, p[3] * 0.82 * s, p[3] * 0.42 * s, p[3] * 0.82 * s, SNOW, { ws: 12, hs: 7, sway: 0.5 });
      });
      col(x, z, 0.32 * s);
    }
    function bough(r, h, hs) {                     // a cone with drooping, uneven tips, like a snow-laden fir
      var g = new T.ConeGeometry(r, h, 14, hs), P = g.attributes.position;
      for (var i = 0; i < P.count; i++) {
        var x = P.getX(i), y = P.getY(i), z = P.getZ(i);
        if (Math.hypot(x, z) < 1e-4) continue;
        var k = Math.round(Math.atan2(z, x) / (PI / 7)), long = (k & 1) === 1, low = (h / 2 - y) / h;
        var sc = (long ? 1.12 : 0.74) * low + (1 - low);
        P.setXYZ(i, x * sc, y - (long ? 0.12 * h * low * low : 0), z * sc);
      }
      g.computeVertexNormals();
      return g;
    }
    function pine(x, z, s) {
      var gy = groundY(x, z);
      cyl(0.1 * s, 0.16 * s, 1.0 * s, 7, M(x, gy + 0.5 * s, z), C.barkDark, { felt: 0.8 });
      var tiers = [[1.05, 1.5, 1.35], [0.82, 1.3, 2.2], [0.58, 1.15, 3.0], [0.34, 0.9, 3.7]];
      tiers.forEach(function (t, i) {
        var yaw = rnd() * 3;
        B.add(bough(t[0] * s, t[1] * s, 2), M(x, gy + t[2] * s, z, 0, yaw, 0), tint(C.pine[i % 3], rnd, 0.07), { sway: 0.12 + i * 0.12 });
        B.add(bough(t[0] * s * 0.78, t[1] * s * 0.62, 1), M(x, gy + (t[2] + t[1] * 0.21) * s, z, 0, yaw, 0), SNOW, { sway: 0.12 + i * 0.12 });
      });
      col(x, z, 0.34 * s);
      blk({ x: x, z: z, r: 1.08 * s, h: 4.25 * s, cone: true });
    }
    function bush(x, z, s, berries) {
      var gy = groundY(x, z);
      [[0, 0.3, 0, 0.5], [0.38, 0.24, 0.1, 0.36], [-0.34, 0.24, -0.08, 0.38], [0.05, 0.22, 0.34, 0.33]].forEach(function (p, i) {
        blob(x + p[0] * s, gy + p[1] * s, z + p[2] * s, p[3] * s, p[3] * 0.8 * s, p[3] * s, tint(C.leaf[(i + 2) % 4], rnd, 0.08), { sway: 0.25 });
      });
      if (berries) for (var i = 0; i < 6; i++) {
        var a = rnd() * 6.28, e = 0.3 + rnd() * 0.9;
        blob(x + Math.cos(a) * Math.cos(e) * 0.5 * s, gy + (0.3 + Math.sin(e) * 0.42) * s, z + Math.sin(a) * Math.cos(e) * 0.5 * s, 0.05, 0.05, 0.05, C.popRed, { ws: 6, hs: 4, felt: 0.4 });
      }
    }
    var tuftGeo = new T.ConeGeometry(0.035, 0.26, 4, 1);
    function tuft(x, z, s) {
      var gy = groundY(x, z);
      for (var i = 0; i < 3; i++) {
        var a = rnd() * 6.28;
        B.add(tuftGeo, M(x + Math.cos(a) * 0.05, gy + 0.11 * s, z + Math.sin(a) * 0.05, 0.22 + rnd() * 0.3, a, 0, s),
          tint(C.grass[2 + (i & 1)], rnd, 0.1), { sway: function (v, l) { return (l.y + 0.13) * 2.4; } });
      }
    }
    function flower(x, z, color, h) {
      var gy = groundY(x, z);
      h = h || 0.3;
      cyl(0.012, 0.016, h, 4, M(x, gy + h / 2, z), 0x6f8f48, { sway: function (v, l) { return (l.y + h / 2) * 1.6; } });
      blob(x, gy + h + 0.03, z, 0.06, 0.05, 0.06, color, { ws: 7, hs: 5, sway: h * 1.7 });
      blob(x, gy + h + 0.055, z, 0.026, 0.02, 0.026, C.butter, { ws: 5, hs: 4, sway: h * 1.7 });
    }
    function rock(x, z, s, y) {
      var gy = y === undefined ? groundY(x, z) : y;
      blob(x, gy + 0.12 * s, z, 0.42 * s, 0.26 * s, 0.34 * s, tint(C.stone, rnd, 0.1), { yaw: rnd() * 3, ws: 8, hs: 6, felt: 0.7 });
    }

    bigTree(-7.2, -2.6);
    redLantern(-5.6, groundY(-5.6, -3.0) + 3.05, -3.0, 0.9, 0.9);
    redLantern(-7.7, groundY(-7.7, -4.4) + 3.3, -4.4, 0.8, 0.7);
    roundTree(-9.7, -6.2, 1.15);
    pine(-4.2, -9.4, 1.2);
    pine(-1.2, -10.3, 0.95);
    roundTree(1.9, -10.0, 1.0);
    pine(1.6, -5.6, 1.2);
    pine(5.6, -1.6, 1.15);
    plumTree(10.0, -2.6);
    roundTree(2.4, 10.2, 1.05);
    pine(8.4, 7.3, 1.1);
    roundTree(10.2, 3.2, 0.9);
    pine(-10.2, -1.9, 0.8);

    // --------------------------------------------------------- the garden
    var G = { x: 5.0, z: 5.2 };
    var GA = { x: 0.7071, z: -0.7071 }, GN = { x: 0.7071, z: 0.7071 };
    function gw(lx, lz) { return { x: G.x + GA.x * lx + GN.x * lz, z: G.z + GA.z * lx + GN.z * lz }; }
    var gyG = groundY(G.x, G.z);
    (function () {
      var base = M(G.x, gyG, G.z, 0, PI / 4, 0);
      function at(local) { return base.clone().multiply(local); }
      box(3.3, 0.3, 1.5, 0.12, at(M(0, 0.1, 0)), C.soil, { felt: 0.9 });
      box(3.5, 0.3, 0.1, 0.04, at(M(0, 0.13, 0.78)), C.wood, { felt: 0.35 });
      box(3.5, 0.3, 0.1, 0.04, at(M(0, 0.13, -0.78)), C.wood, { felt: 0.35 });
      box(0.1, 0.3, 1.6, 0.04, at(M(1.72, 0.13, 0)), C.woodPale, { felt: 0.35 });
      box(0.1, 0.3, 1.6, 0.04, at(M(-1.72, 0.13, 0)), C.woodPale, { felt: 0.35 });
      var i, p, top = gyG + 0.25;
      var blooms = [C.pink, C.butter, C.white, 0xe07f6e, C.pink, C.white];
      for (i = 0; i < 6; i++) {                       // tulips on the far row
        p = gw(-1.3 + i * 0.52, 0.38);
        var h = 0.5 + rnd() * 0.16;
        cyl(0.016, 0.02, h, 5, M(p.x, top + h / 2, p.z), 0x6f8f48, { sway: function (v, l) { return (l.y + 0.3) * 1.2; } });
        blob(p.x, top + h + 0.07, p.z, 0.085, 0.115, 0.085, blooms[i], { ws: 8, hs: 6, sway: 0.75 });
        blob(p.x + 0.07, top + h * 0.45, p.z + 0.02, 0.035, 0.13, 0.07, 0x7c9a4f, { ws: 6, hs: 5, tz: -0.5, sway: 0.4 });
        blob(p.x - 0.07, top + h * 0.4, p.z - 0.02, 0.035, 0.12, 0.07, 0x7c9a4f, { ws: 6, hs: 5, tz: 0.5, sway: 0.4 });
      }
      for (i = 0; i < 5; i++) {                       // lettuces and carrot tops up front
        p = gw(-1.25 + i * 0.62, -0.36);
        if (i % 2 === 0) {
          blob(p.x, top + 0.09, p.z, 0.2, 0.13, 0.2, 0x9cbb62, { ws: 9, hs: 6 });
          blob(p.x + 0.07, top + 0.15, p.z + 0.03, 0.12, 0.09, 0.12, 0xb2cc74, { ws: 8, hs: 5 });
          blob(p.x - 0.08, top + 0.13, p.z - 0.05, 0.11, 0.08, 0.11, 0xa7c46b, { ws: 8, hs: 5 });
        } else {
          blob(p.x, top + 0.02, p.z, 0.06, 0.05, 0.06, 0xe58a45, { ws: 7, hs: 5, felt: 0.6 });
          for (var k = 0; k < 4; k++) {
            B.add(tuftGeo, M(p.x, top + 0.14, p.z, 0.35, k * 1.6 + i, 0, 1.25), tint(0x7fa351, rnd, 0.08), { sway: function (v, l) { return (l.y + 0.13) * 2.0; } });
          }
        }
      }
      // terracotta pots
      function pot(x, z, s, plant) {
        var gy = groundY(x, z);
        var pts = [[0.001, 0], [0.2, 0], [0.3, 0.4], [0.335, 0.4], [0.335, 0.5], [0.27, 0.5], [0.25, 0.43], [0.001, 0.43]].map(function (q) { return new T.Vector2(q[0], q[1]); });
        B.add(new T.LatheGeometry(pts, 14), M(x, gy, z, 0, 0, 0, s), C.terracotta, { felt: 0.45 });
        blob(x, gy + 0.43 * s, z, 0.25 * s, 0.04 * s, 0.25 * s, C.soil, { ws: 9, hs: 4 });
        if (plant === 'shrub') {
          blob(x, gy + 0.72 * s, z, 0.34 * s, 0.3 * s, 0.34 * s, 0x6f9148, { ws: 10, hs: 7, sway: 0.2 });
          blob(x + 0.16 * s, gy + 0.9 * s, z + 0.08 * s, 0.22 * s, 0.2 * s, 0.22 * s, 0x82a352, { ws: 9, hs: 6, sway: 0.3 });
          blob(x - 0.17 * s, gy + 0.86 * s, z - 0.06 * s, 0.2 * s, 0.18 * s, 0.2 * s, 0x789a4c, { ws: 9, hs: 6, sway: 0.3 });
        } else {
          for (var j = 0; j < 3; j++) {
            var a = j * 2.1, fx = x + Math.cos(a) * 0.1 * s, fz = z + Math.sin(a) * 0.1 * s, fh = (0.3 + j * 0.07) * s;
            cyl(0.012, 0.015, fh, 4, M(fx, gy + 0.43 * s + fh / 2, fz), 0x6f8f48, { sway: 0.2 });
            blob(fx, gy + 0.43 * s + fh + 0.04, fz, 0.075 * s, 0.065 * s, 0.075 * s, plant, { ws: 7, hs: 5, sway: 0.45 });
          }
        }
        col(x, z, 0.3 * s);
      }
      p = gw(-2.45, 0.1); pot(p.x, p.z, 1.15, 'shrub');
      p = gw(-2.55, -0.75); pot(p.x, p.z, 0.75, C.butter);
      p = gw(2.5, -0.35); pot(p.x, p.z, 0.9, C.pink);
      var e1 = gw(-1.3, 0), e2 = gw(1.3, 0);
      col(e1.x, e1.z, 0.72, e2.x, e2.z);
    })();

    // ---------------------------------------------------------- the dock
    (function () {
      var zc = (DOCK.z0 + DOCK.z1) / 2, n = 11, len = DOCK.x1 - DOCK.x0, pw = len / n, i;
      for (i = 0; i < n; i++) {
        var x = DOCK.x0 + pw * (i + 0.5);
        box(pw - 0.035, 0.09, 1.34, 0.03, M(x, DOCK.y - 0.045, zc + (rnd() - 0.5) * 0.04, 0, (rnd() - 0.5) * 0.03, 0), tint(C.wood, rnd, 0.1), { felt: 0.35 });
      }
      box(len, 0.1, 0.09, 0.03, M((DOCK.x0 + DOCK.x1) / 2, DOCK.y - 0.13, DOCK.z0 + 0.12), C.woodDark, { felt: 0.3 });
      box(len, 0.1, 0.09, 0.03, M((DOCK.x0 + DOCK.x1) / 2, DOCK.y - 0.13, DOCK.z1 - 0.12), C.woodDark, { felt: 0.3 });
      [-16.2, -14.3, -12.4].forEach(function (px) {
        [DOCK.z0 + 0.02, DOCK.z1 - 0.02].forEach(function (pz) {
          cyl(0.085, 0.1, 1.7, 7, M(px, DOCK.y - 0.62, pz), C.woodDark, { felt: 0.4 });
          blob(px, DOCK.y + 0.25, pz, 0.095, 0.05, 0.095, C.wood, { ws: 7, hs: 4, felt: 0.4 });
        });
      });
      box(0.4, 0.22, 0.32, 0.04, M(-16.02, DOCK.y + 0.11, 1.62, 0, 0.2, 0), C.woodPale, { felt: 0.35 });   // tackle crate
      redLantern(-14.3, DOCK.y + 0.48, DOCK.z0 + 0.02, 0.6);
      redLantern(-14.3, DOCK.y + 0.48, DOCK.z1 - 0.02, 0.6);
      redLantern(-12.4, DOCK.y + 0.48, DOCK.z0 + 0.02, 0.6);
      redLantern(-12.4, DOCK.y + 0.48, DOCK.z1 - 0.02, 0.6);
      // reeds, rocks and lily pads around the landing
      for (i = 0; i < 16; i++) {
        var rx = -11.4 - rnd() * 1.2, rz = (rnd() < 0.5 ? -0.5 - rnd() * 1.6 : 2.5 + rnd() * 1.7), h = 0.7 + rnd() * 0.6;
        var gy = Math.max(groundY(rx, rz), WATER_Y - 0.1);
        cyl(0.014, 0.02, h, 4, M(rx, gy + h / 2, rz, (rnd() - 0.5) * 0.2, 0, (rnd() - 0.5) * 0.2), 0x8aa05a, { sway: function (v, l) { return (l.y + 0.5) * 1.1; } });
        if (i % 2 === 0) blob(rx, gy + h, rz, 0.035, 0.11, 0.035, 0x6e4a33, { ws: 6, hs: 5, sway: 0.9, felt: 0.8 });
      }
      [[-13.6, 3.2, 0.5], [-14.6, -0.9, 0.42], [-12.9, -1.8, 0.36], [-17.6, 3.0, 0.4], [-18.4, -0.4, 0.34], [-15.4, 3.9, 0.3]].forEach(function (l, k) {
        B.add(new T.CylinderGeometry(l[2], l[2], 0.02, 14, 1), M(l[0], WATER_Y + 0.012, l[1], 0, k, 0), tint(0x6f9a58, rnd, 0.08), { felt: 0.5 });
        if (k % 2 === 0) blob(l[0] + 0.08, WATER_Y + 0.07, l[1] - 0.05, 0.08, 0.06, 0.08, k === 0 ? C.pink : C.white, { ws: 7, hs: 5 });
      });
    })();

    // -------------------------------------------------------- the pictures
    var SD = { x: 0.7071, z: -0.7071 }, RD = { x: 0.7071, z: 0.7071 };
    var F = { x: 5.05, z: -5.05 };
    var SEAT_YAW = 3 * PI / 4, CUSHION = 0.62, ROW = 1.09;
    var gyF = groundY(F.x, F.z);
    var PROJ = { x: F.x - SD.x * 2.85, z: F.z - SD.z * 2.85, y: 0 };
    var SCREEN = { x: F.x + SD.x * 3.7, z: F.z + SD.z * 3.7, w: 4.0, h: 2.4, cy: 2.5 };
    PROJ.y = groundY(PROJ.x, PROJ.z) + 2.3;
    (function () {
      // rug
      box(4.6, 0.06, 4.3, 0.03, M(F.x - SD.x * 0.55, gyF + 0.02, F.z - SD.z * 0.55, 0, SEAT_YAW, 0), 0x7a2a33, { felt: 1 });
      function seat(cx, cz, lastInRow) {
        var base = M(cx, groundY(cx, cz), cz, 0, SEAT_YAW, 0);
        function at(l) { return base.clone().multiply(l); }
        var v = tint(C.velvet, rnd, 0.05);
        box(0.84, 0.42, 0.62, 0.08, at(M(0, 0.21, -0.02)), C.velvetDark);
        box(0.9, 0.24, 0.84, 0.1, at(M(0, 0.5, 0.06)), v);
        box(0.94, 1.5, 0.24, 0.11, at(M(0, 1.14, -0.43, -0.1, 0, 0)), v);
        box(0.9, 0.1, 0.28, 0.045, at(M(0, 1.92, -0.51, -0.1, 0, 0)), SNOW);
        box(0.13, 0.64, 0.66, 0.05, at(M(-0.545, 0.55, 0.0)), C.velvetDark);
        box(0.16, 0.13, 0.8, 0.055, at(M(-0.545, 0.91, 0.04)), C.woodDark, { felt: 0.15 });
        if (lastInRow) {
          box(0.13, 0.64, 0.66, 0.05, at(M(0.545, 0.55, 0.0)), C.velvetDark);
          box(0.16, 0.13, 0.8, 0.055, at(M(0.545, 0.91, 0.04)), C.woodDark, { felt: 0.15 });
        }
      }
      [0, 1].forEach(function (row) {
        var cx = F.x - SD.x * 1.35 * row, cz = F.z - SD.z * 1.35 * row;
        // local +x of a seat points along -RD, so walk the row that way
        for (var k = -1; k <= 1; k++) seat(cx - RD.x * ROW * k, cz - RD.z * ROW * k, k === 1);
        col(cx - RD.x * ROW, cz - RD.z * ROW, 0.56, cx + RD.x * ROW, cz + RD.z * ROW);
      });
      // screen frame on two legs
      var sy = groundY(SCREEN.x, SCREEN.z);
      var sb = M(SCREEN.x, sy, SCREEN.z, 0, -PI / 4, 0);       // local +z faces the seats
      function sat(l) { return sb.clone().multiply(l); }
      [-1, 1].forEach(function (s) {       // just a border, so the picture also glows through from behind
        box(SCREEN.w + 0.34, 0.17, 0.14, 0.05, sat(M(0, SCREEN.cy + s * (SCREEN.h / 2 + 0.085), 0)), C.woodDark, { felt: 0.3 });
        box(0.17, SCREEN.h + 0.02, 0.14, 0.05, sat(M(s * (SCREEN.w / 2 + 0.085), SCREEN.cy, 0)), C.woodDark, { felt: 0.3 });
      });
      [-1, 1].forEach(function (s) {
        box(0.15, SCREEN.cy - SCREEN.h / 2, 0.15, 0.04, sat(M(s * (SCREEN.w / 2 - 0.2), (SCREEN.cy - SCREEN.h / 2) / 2, 0)), C.red, { felt: 0.4 });
        box(0.2, 0.1, 0.9, 0.04, sat(M(s * (SCREEN.w / 2 - 0.2), 0.05, 0)), C.woodDark, { felt: 0.3 });
      });
      eaveRoof(SCREEN.x, sy + SCREEN.cy + SCREEN.h / 2 + 0.17, SCREEN.z, -PI / 4, SCREEN.w + 1.0, 1.15, 0.62, true);
      [-1, 1].forEach(function (s) { box(0.5, 0.05, 0.05, 0.02, sat(M(s * 2.47, SCREEN.cy + 0.93, 0)), C.gold, { felt: 0.3 }); box(0.03, 0.56, 0.03, 0.01, sat(M(s * 2.47, SCREEN.cy + 1.2, 0)), C.metal, { felt: 0.2 }); });
      var a1 = { x: SCREEN.x - RD.x * 1.8, z: SCREEN.z - RD.z * 1.8 }, a2 = { x: SCREEN.x + RD.x * 1.8, z: SCREEN.z + RD.z * 1.8 };
      col(a1.x, a1.z, 0.3, a2.x, a2.z);
      // projector on a tripod
      var pb = M(PROJ.x, PROJ.y, PROJ.z, 0, SEAT_YAW, 0);
      function pat(l) { return pb.clone().multiply(l); }
      box(0.42, 0.42, 0.8, 0.07, pat(M(0, 0, 0)), 0x5b6770, { felt: 0.25 });
      B.add(new T.CylinderGeometry(0.1, 0.13, 0.26, 12, 1), pat(M(0, 0, 0.5, PI / 2, 0, 0)), C.metal, { felt: 0.15 });
      box(0.3, 0.1, 0.3, 0.03, pat(M(0, -0.26, 0)), C.metal, { felt: 0.15 });
      for (var i = 0; i < 3; i++) {
        var a = i * 2.094 + 0.5, foot = new T.Vector3(PROJ.x + Math.cos(a) * 0.62, groundY(PROJ.x, PROJ.z), PROJ.z + Math.sin(a) * 0.62);
        rodBetween(B, new T.Vector3(PROJ.x, PROJ.y - 0.28, PROJ.z), foot, 0.035, C.woodDark, { felt: 0.3 });
      }
      col(PROJ.x, PROJ.z, 0.5);
      // spilled popcorn
      var kg = new T.IcosahedronGeometry(0.05, 0);
      [[0.7, 0.35], [0.95, -0.2], [0.5, 0.7], [1.15, 0.3], [0.78, -0.55]].forEach(function (k) {
        var kx = F.x + SD.x * k[0] + RD.x * k[1], kz = F.z + SD.z * k[0] + RD.z * k[1];
        B.add(kg, M(kx, groundY(kx, kz) + 0.1, kz, rnd() * 3, rnd() * 3, rnd() * 3, 1, 0.8, 1.1), tint(0xf6edd3, rnd, 0.05), { felt: 0.5 });
      });
      [[0.34, 0.3], [0.36, -0.28], [0.2, 0.36]].forEach(function (k) {
        var kx = F.x + SD.x * k[0] + RD.x * k[1], kz = F.z + SD.z * k[0] + RD.z * k[1];
        B.add(kg, M(kx, gyF + CUSHION + 0.04, kz, rnd() * 3, rnd() * 3, rnd() * 3, 1, 0.8, 1.1), tint(0xf6edd3, rnd, 0.05), { felt: 0.5 });
      });
    })();

    // a snowman keeps an eye on the back row
    (function () {
      var x = 8.3, z = -3.2, gy = groundY(x, z), a = Math.atan2(F.x - x, F.z - z);
      blob(x, gy + 0.36, z, 0.44, 0.4, 0.44, SNOW, { ws: 14, hs: 10 });
      blob(x, gy + 0.94, z, 0.31, 0.29, 0.31, SNOW, { ws: 14, hs: 10 });
      blob(x, gy + 1.38, z, 0.23, 0.22, 0.23, SNOW, { ws: 14, hs: 10 });
      B.add(new T.ConeGeometry(0.045, 0.22, 8, 1), M(x + Math.sin(a) * 0.3, gy + 1.38, z + Math.cos(a) * 0.3, PI / 2, a, 0), 0xe58a45, { felt: 0.6 });
      [-1, 1].forEach(function (s) {
        blob(x + Math.sin(a + s * 0.42) * 0.215, gy + 1.45, z + Math.cos(a + s * 0.42) * 0.215, 0.028, 0.028, 0.028, C.metal, { ws: 6, hs: 5, felt: 0.3 });
        rodBetween(B, new T.Vector3(x + Math.sin(a + s * 1.5) * 0.26, gy + 1.0, z + Math.cos(a + s * 1.5) * 0.26),
          new T.Vector3(x + Math.sin(a + s * 1.5) * 0.72, gy + 1.28, z + Math.cos(a + s * 1.5) * 0.72), 0.018, C.barkDark, { felt: 0.6 });
      });
      B.add(new T.TorusGeometry(0.2, 0.055, 6, 14), M(x, gy + 1.19, z, PI / 2, 0, 0), C.popRed);
      col(x, z, 0.42);
    })();

    // lamp posts beside the seats, with twin shades like an old cinema sconce
    var lampMat = new T.MeshBasicMaterial({ color: 0xffffff });
    var glowTex = PW.softDot(64, 0.2);
    var sconces = [];
    [1, -1].forEach(function (s) {
      var x = F.x + RD.x * 2.75 * s - SD.x * 0.55, z = F.z + RD.z * 2.75 * s - SD.z * 0.55, gy = groundY(x, z);
      cyl(0.05, 0.075, 2.3, 7, M(x, gy + 1.15, z), C.metal, { felt: 0.2 });
      blob(x, gy + 0.05, z, 0.2, 0.06, 0.2, C.metal, { ws: 8, hs: 4, felt: 0.2 });
      box(0.62, 0.05, 0.05, 0.02, M(x, gy + 2.22, z, 0, -PI / 4, 0), C.metal, { felt: 0.2 });
      var g = new T.Group();
      g.position.set(x, gy + 2.36, z);
      g.rotation.y = -PI / 4;
      [-0.28, 0.28].forEach(function (off) {
        var sh = new T.Mesh(new T.CylinderGeometry(0.15, 0.085, 0.22, 12, 1), lampMat);
        sh.position.x = off;
        g.add(sh);
      });
      var gl = new T.Sprite(new T.SpriteMaterial({ map: glowTex, blending: T.AdditiveBlending, depthWrite: false, transparent: true, color: 0xffb060, opacity: 0 }));
      gl.scale.setScalar(1.7);
      g.add(gl);
      scene.add(g);
      var light = new T.PointLight(0xffa85c, 0, 9, 1.6);
      light.position.set(x - SD.x * 0.1, gy + 2.2, z - SD.z * 0.1);
      scene.add(light);
      sconces.push({ light: light, glow: gl });
      col(x, z, 0.16);
    });

    // a string of red lanterns between the two pines behind the seats
    (function () {
      var p0 = new T.Vector3(1.6, groundY(1.6, -5.6) + 3.45, -5.6), p1 = new T.Vector3(5.6, groundY(5.6, -1.6) + 3.35, -1.6);
      var n = 11, prev = null;
      for (var i = 0; i <= n; i++) {
        var k = i / n, pt = new T.Vector3().lerpVectors(p0, p1, k);
        pt.y -= 0.62 * (1 - (2 * k - 1) * (2 * k - 1));
        if (prev) rodBetween(B, prev, pt, 0.012, C.metal, { felt: 0.2 });
        if (i > 0 && i < n) redLantern(pt.x, pt.y - 0.2, pt.z, 0.7);
        prev = pt;
      }
    })();

    // a small pavilion on the south shore, with a stone table and two drum stools
    var PV = { x: -0.6, z: 9.0 };
    (function () {
      var gy = groundY(PV.x, PV.z), yaw = 0.35;
      var base = M(PV.x, gy, PV.z, 0, yaw, 0);
      function at(l) { return base.clone().multiply(l); }
      B.add(new T.CylinderGeometry(1.3, 1.36, 0.18, 8, 1), at(M(0, 0.09, 0)), C.stone, { felt: 0.6 });
      [[1, 1], [1, -1], [-1, 1], [-1, -1]].forEach(function (c) {
        B.add(new T.CylinderGeometry(0.07, 0.08, 1.85, 8, 1), at(M(c[0] * 0.78, 1.1, c[1] * 0.78)), C.red, { felt: 0.4 });
        var lp = new T.Vector3(c[0] * 1.0, 1.62, c[1] * 1.0).applyMatrix4(base);
        redLantern(lp.x, lp.y, lp.z, 0.75, 0.22);
      });
      box(1.9, 0.12, 0.12, 0.04, at(M(0, 2.0, 0.78)), C.red, { felt: 0.4 });
      box(1.9, 0.12, 0.12, 0.04, at(M(0, 2.0, -0.78)), C.red, { felt: 0.4 });
      box(0.12, 0.12, 1.9, 0.04, at(M(0.78, 2.0, 0)), C.red, { felt: 0.4 });
      box(0.12, 0.12, 1.9, 0.04, at(M(-0.78, 2.0, 0)), C.red, { felt: 0.4 });
      eaveRoof(PV.x, gy + 2.06, PV.z, yaw, 2.8, 2.8, 0.95, false);
      B.add(new T.CylinderGeometry(0.34, 0.3, 0.42, 10, 1), at(M(0, 0.39, 0)), 0xa9a59b, { felt: 0.5 });
      [[0.62, 0.1], [-0.5, -0.4]].forEach(function (q) {
        B.add(new T.CylinderGeometry(0.15, 0.15, 0.3, 10, 1), at(M(q[0], 0.33, q[1])), 0xf1eee6, { felt: 0.25 });
        B.add(new T.CylinderGeometry(0.156, 0.156, 0.08, 10, 1), at(M(q[0], 0.33, q[1])), 0x4c6fa5, { felt: 0.25 });
      });
      col(PV.x, PV.z, 1.4);
      blk({ x: PV.x, z: PV.z, r: 2.0, h: 3.2 });
    })();
    // koi pond in front of the pavilion
    var PD = { x: -3.0, z: 9.3, r: 1.05, y: 0 };
    (function () {
      var y = groundY(PD.x, PD.z), i, a;
      for (i = 0; i < 12; i++) { a = i / 12 * PI * 2; y = Math.max(y, groundY(PD.x + Math.cos(a) * PD.r, PD.z + Math.sin(a) * PD.r)); }
      PD.y = y + 0.03;
      B.add(new T.CylinderGeometry(PD.r, PD.r + 0.05, 0.36, 22, 1), M(PD.x, PD.y - 0.18, PD.z), 0x3c7d86, { felt: 0.15 });
      for (i = 0; i < 14; i++) {
        a = i / 14 * PI * 2 + rnd() * 0.2;
        var rs = 0.16 + rnd() * 0.1;
        blob(PD.x + Math.cos(a) * (PD.r + 0.06), PD.y - 0.02, PD.z + Math.sin(a) * (PD.r + 0.06), rs * 1.2, rs * 0.75, rs, tint(C.stone, rnd, 0.1), { yaw: -a, ws: 8, hs: 6, felt: 0.7 });
      }
      [[0.45, 0.3, 0.27], [-0.5, -0.2, 0.22], [0.1, -0.62, 0.2], [-0.3, 0.6, 0.18]].forEach(function (l, k) {
        B.add(new T.CylinderGeometry(l[2], l[2], 0.02, 12, 1), M(PD.x + l[0], PD.y + 0.012, PD.z + l[1], 0, k, 0), tint(0x6f9a58, rnd, 0.08), { felt: 0.5 });
        if (k < 2) {
          blob(PD.x + l[0] + 0.05, PD.y + 0.09, PD.z + l[1], 0.1, 0.085, 0.1, 0xf2a0b5, { ws: 8, hs: 6 });
          blob(PD.x + l[0] + 0.05, PD.y + 0.15, PD.z + l[1], 0.045, 0.04, 0.045, 0xffe08a, { ws: 6, hs: 5 });
        }
      });
      col(PD.x, PD.z, PD.r + 0.12);
    })();
    // bamboo steamer of bao on the picnic blanket
    (function () {
      var x = KNOLL.x + 1.05, z = KNOLL.z + 0.2, y = groundY(x, z) + 0.04;
      cyl(0.2, 0.2, 0.1, 14, M(x, y + 0.05, z), 0xcda968, { felt: 0.5 });
      cyl(0.207, 0.207, 0.025, 14, M(x, y + 0.1, z), 0xa9824a, { felt: 0.5 });
      cyl(0.2, 0.2, 0.1, 14, M(x, y + 0.16, z), 0xcda968, { felt: 0.5 });
      cyl(0.207, 0.207, 0.025, 14, M(x, y + 0.21, z), 0xa9824a, { felt: 0.5 });
      for (var i = 0; i < 3; i++) blob(x + Math.cos(i * 2.094) * 0.09, y + 0.25, z + Math.sin(i * 2.094) * 0.09, 0.078, 0.064, 0.078, 0xf6f1e6, { ws: 8, hs: 6 });
      col(x, z, 0.2);
    })();
    bamboo(-8.9, -4.6, 7, 1);
    bamboo(-9.4, 6.4, 6, 0.95);
    bamboo(8.6, 5.0, 6, 1);

    // ------------------------------------------------------------ the hill
    var HYAW = PI / 4;
    var HILL = {
      sit: { x: KNOLL.x + 0.15, z: KNOLL.z + 0.15 },
      lie: { x: KNOLL.x + 0.4, z: KNOLL.z + 0.4 },
      lantern: { x: KNOLL.x + 0.14, z: KNOLL.z - 0.92 },
      teapot: { x: KNOLL.x + 1.2, z: KNOLL.z - 0.38 },
      cup: { x: KNOLL.x + 0.84, z: KNOLL.z - 0.62 }
    };
    (function () {
      // gingham blanket draped over the knoll
      var gx = 13, gz = 10, g = new T.PlaneGeometry(2.7, 2.0, gx, gz);
      g.rotateX(-PI / 2);
      g.applyMatrix4(M(KNOLL.x, 0, KNOLL.z, 0, HYAW, 0));
      var P = g.attributes.position;
      for (var i = 0; i < P.count; i++) P.setY(i, groundY(P.getX(i), P.getZ(i)) + 0.035);
      g.computeVertexNormals();
      var ni = g.toNonIndexed();
      var cc = [new T.Color(C.cream), new T.Color(C.rose), new T.Color(C.roseDark)];
      B.add(ni, null, C.cream, {
        colorFn: function (out, i2) {
          var cell = Math.floor(i2 / 6), ix = cell % gx, iz = Math.floor(cell / gx);
          out.copy(cc[(ix % 2) + (iz % 2)]);
        }
      });
      // cushion and teapot
      var hd = { x: KNOLL.x - 0.47, z: KNOLL.z - 0.47 };
      box(0.9, 0.24, 0.56, 0.11, M(hd.x, groundY(hd.x, hd.z) + 0.16, hd.z, -0.12, HYAW + PI, 0), C.mustard);
      var tp = HILL.teapot, ty = groundY(tp.x, tp.z) + 0.04;
      blob(tp.x, ty + 0.17, tp.z, 0.2, 0.17, 0.2, C.clay, { ws: 12, hs: 8, felt: 0.3 });
      blob(tp.x, ty + 0.34, tp.z, 0.11, 0.03, 0.11, 0x7d4630, { ws: 9, hs: 4, felt: 0.3 });
      blob(tp.x, ty + 0.38, tp.z, 0.035, 0.035, 0.035, C.cream, { ws: 6, hs: 5, felt: 0.3 });
      cyl(0.03, 0.045, 0.24, 6, M(tp.x + 0.15, ty + 0.2, tp.z - 0.15, 0, PI / 4, -0.95), C.clay, { felt: 0.3 });
      B.add(new T.TorusGeometry(0.1, 0.022, 6, 10, PI), M(tp.x - 0.13, ty + 0.18, tp.z + 0.13, 0, PI / 4, PI / 2), C.clay, { felt: 0.3 });
      col(tp.x, tp.z, 0.16);
    })();
    // lantern
    var lanternMat = new T.MeshBasicMaterial({ color: 0xffffff });
    var lantern = (function () {
      var x = HILL.lantern.x, z = HILL.lantern.z, gy = groundY(x, z) + 0.03;
      blob(x, gy + 0.03, z, 0.15, 0.035, 0.15, C.metal, { ws: 8, hs: 4, felt: 0.2 });
      blob(x, gy + 0.43, z, 0.15, 0.05, 0.15, C.metal, { ws: 8, hs: 4, felt: 0.2 });
      B.add(new T.TorusGeometry(0.07, 0.012, 5, 10), M(x, gy + 0.53, z), C.metal, { felt: 0.2 });
      for (var i = 0; i < 4; i++) {
        var a = i * PI / 2 + PI / 4;
        cyl(0.012, 0.012, 0.4, 4, M(x + Math.cos(a) * 0.12, gy + 0.23, z + Math.sin(a) * 0.12), C.metal, { felt: 0.2 });
      }
      var core = new T.Mesh(PW.rbox(0.17, 0.3, 0.17, 0.06), lanternMat);
      core.position.set(x, gy + 0.23, z);
      scene.add(core);
      var gl = new T.Sprite(new T.SpriteMaterial({ map: glowTex, blending: T.AdditiveBlending, depthWrite: false, transparent: true, color: 0xffb060, opacity: 0 }));
      gl.position.copy(core.position);
      gl.scale.setScalar(1.3);
      scene.add(gl);
      var light = new T.PointLight(0xffb573, 0, 8, 1.6);
      light.position.set(x, gy + 0.5, z);
      scene.add(light);
      col(x, z, 0.14);
      return { light: light, glow: gl };
    })();

    // ---------------------------------------------- scatter: bushes, tufts
    var keepOut = [
      { x: G.x, z: G.z, r: 2.7 }, { x: -5.9, z: -3.9, r: 2.6 }, { x: F.x + 0.4, z: F.z - 0.4, r: 4.4 },
      { x: KNOLL.x, z: KNOLL.z, r: 2.1 }, { x: -11.0, z: 1.2, r: 1.2 }, { x: PROJ.x, z: PROJ.z, r: 1.0 }, { x: PV.x, z: PV.z, r: 1.9 }, { x: PD.x, z: PD.z, r: 1.6 }
    ];
    function clear(x, z, extra) {
      for (var i = 0; i < keepOut.length; i++) if (Math.hypot(x - keepOut[i].x, z - keepOut[i].z) < keepOut[i].r + (extra || 0)) return false;
      for (i = 0; i < self.colliders.length; i++) {
        var c = self.colliders[i];
        if (Math.hypot(x - c.ax, z - c.az) < c.r + 0.5 + (extra || 0)) return false;
      }
      return true;
    }
    function scatter(n, margin, fn, extra) {
      var placed = 0, guard = 0;
      while (placed < n && guard++ < n * 30) {
        var a = rnd() * PI * 2, r = Math.sqrt(rnd()) * 13;
        var x = Math.cos(a) * r, z = Math.sin(a) * r;
        if (!onLand(x, z, margin) || !clear(x, z, extra)) continue;
        fn(x, z);
        placed++;
      }
    }
    [[-2.6, -6.6, 1.0, 1], [8.9, 1.2, 0.9, 0], [-9.6, 3.6, 0.95, 1], [5.4, 9.3, 1.0, 0], [-1.6, 9.6, 0.85, 1], [-11.0, -3.6, 0.8, 0], [0.4, -8.3, 0.8, 0]].forEach(function (b) {
      bush(b[0], b[1], b[2], b[3]);
      col(b[0], b[1], 0.42 * b[2]);
    });
    scatter(230, 1.3, function (x, z) { if (snowAt(x, z) < 0.4) tuft(x, z, 0.8 + rnd() * 0.7); });
    var fcols = [C.white, C.butter, C.pink, C.white, 0xcfa4d6];
    scatter(70, 1.5, function (x, z) { if (snowAt(x, z) < 0.4) flower(x, z, fcols[Math.floor(rnd() * fcols.length)], 0.2 + rnd() * 0.16); }, 0.2);
    scatter(9, 1.6, function (x, z) { rock(x, z, 0.5 + rnd() * 0.5); }, 0.6);
    for (var ri = 0; ri < 16; ri++) {                     // stones along the waterline
      var rz = -18 + rnd() * 36, rx = lakeEdge(rz) - 0.3 + rnd() * 0.5;
      if (Math.abs(rz - 1.2) < 1.6 && rx < -9) continue;
      rock(rx, rz, 0.5 + rnd() * 0.7);
    }
    // toadstools near the big tree
    [[-8.3, -1.2], [-8.6, -1.6], [-6.1, -1.3]].forEach(function (m, i) {
      var gy = groundY(m[0], m[1]), s = 0.8 + i * 0.25;
      cyl(0.035 * s, 0.045 * s, 0.16 * s, 6, M(m[0], gy + 0.08 * s, m[1]), C.cream);
      blob(m[0], gy + 0.17 * s, m[1], 0.11 * s, 0.07 * s, 0.11 * s, 0xc9584a, { ws: 8, hs: 5 });
    });

    // distant felt hills
    for (var hi = 0; hi < 18; hi++) {
      var ha = (hi / 18) * PI * 2 + rnd() * 0.25, hr = 150 + rnd() * 60;
      var hx = 40 + rnd() * 30, hy = 20 + rnd() * 20, hz = 34 + rnd() * 24, hyaw = rnd() * 3;
      blob(Math.cos(ha) * hr, 8, Math.sin(ha) * hr, hx, hy, hz, tint(0x5f7d62, rnd, 0.08), { ws: 12, hs: 7, yaw: hyaw });
      blob(Math.cos(ha) * hr, 8 + hy * 0.5, Math.sin(ha) * hr, hx * 0.62, hy * 0.56, hz * 0.62, SNOW, { ws: 12, hs: 7, yaw: hyaw });
    }

    // tall karst peaks on the horizon, as in a landscape scroll (kept clear of the sunrise, sunset and moon)
    for (var ki = 0; ki < 20; ki++) {
      var ka = (ki / 20) * PI * 2 + rnd() * 0.25;
      if (Math.abs(PW.wrapAngle(ka - PI)) < 0.2 || Math.abs(PW.wrapAngle(ka - 2.44)) < 0.2 || Math.abs(PW.wrapAngle(ka + 0.175)) < 0.2) continue;
      var kr = 122 + rnd() * 60, kw = 8 + rnd() * 9, kh = 34 + rnd() * 38;
      blob(Math.cos(ka) * kr, 4, Math.sin(ka) * kr, kw, kh, kw * (0.8 + rnd() * 0.4), tint(0x5b7b6c, rnd, 0.08), { ws: 10, hs: 8 });
      blob(Math.cos(ka) * kr, 4 + kh * 0.64, Math.sin(ka) * kr, kw * 0.58, kh * 0.38, kw * 0.58, SNOW, { ws: 10, hs: 6 });
    }

    // -------------------------------------------------------- the hammock
    var hammock = (function () {
      var Tt = { x: -7.2, z: -2.6 }, Pp = { x: -4.6, z: -5.2 };
      var gyT = groundY(Tt.x, Tt.z), gyP = groundY(Pp.x, Pp.z);
      cyl(0.085, 0.12, 2.2, 8, M(Pp.x, gyP + 1.08, Pp.z, 0.04, 0, 0.04), C.wood, { felt: 0.5 });
      blob(Pp.x, gyP + 2.2, Pp.z, 0.12, 0.07, 0.12, C.woodDark, { ws: 7, hs: 4, felt: 0.5 });
      var dxz = Math.hypot(Pp.x - Tt.x, Pp.z - Tt.z);
      var ux = (Pp.x - Tt.x) / dxz, uz = (Pp.z - Tt.z) / dxz;
      var A = new T.Vector3(Tt.x + ux * 0.36, gyT + 1.92, Tt.z + uz * 0.36);
      var Bq = new T.Vector3(Pp.x - ux * 0.07, gyP + 1.86, Pp.z - uz * 0.07);
      var g = new T.Group();
      g.position.copy(A);
      var xA = Bq.clone().sub(A), L = xA.length();
      xA.normalize();
      var zA = new T.Vector3().crossVectors(xA, UP).normalize();
      var yA = new T.Vector3().crossVectors(zA, xA);
      g.quaternion.setFromRotationMatrix(new T.Matrix4().makeBasis(xA, yA, zA));
      var swing = new T.Group();
      g.add(swing);
      scene.add(g);

      var SAG = 0.66, W = 0.96, U0 = 0.11, U1 = 0.89, CUP = 0.62;
      function yc(u) { return -SAG * (1 - (2 * u - 1) * (2 * u - 1)); }
      function hw(u) { return W * Math.pow(Math.sin(PI * (0.07 + 0.86 * clamp((u - U0) / (U1 - U0), 0, 1))), 0.7); }
      var nu = 24, nv = 18, pos = [], idx = [], iu, iv;
      for (iu = 0; iu <= nu; iu++) {
        var u = lerp(U0, U1, iu / nu), w = hw(u);
        for (iv = 0; iv <= nv; iv++) {
          var v = (iv / nv) * 2 - 1;
          pos.push(u * L, yc(u) + CUP * v * v * w, v * w);
        }
      }
      for (iu = 0; iu < nu; iu++) for (iv = 0; iv < nv; iv++) {
        var a = iu * (nv + 1) + iv, b = a + 1, c = a + nv + 1, d = c + 1;
        idx.push(a, b, c, b, d, c);
      }
      var cg = new T.BufferGeometry();
      cg.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
      cg.setIndex(idx);
      cg.computeVertexNormals();
      cg = cg.toNonIndexed();
      var stripes = ['c', 'c', 'r', 'c', 'b', 'b', 'c', 'c', 'c', 'c', 'c', 'c', 'b', 'b', 'c', 'r', 'c', 'c'];
      var sc = { c: new T.Color(0xefe3c8), r: new T.Color(C.stripeRed), b: new T.Color(C.stripeBlue) };
      var cc = new Float32Array(cg.attributes.position.count * 3);
      for (var i = 0; i < cg.attributes.position.count; i++) {
        var k = sc[stripes[Math.floor(i / 6) % nv]];
        cc[i * 3] = k.r; cc[i * 3 + 1] = k.g; cc[i * 3 + 2] = k.b;
      }
      cg.setAttribute('color', new T.BufferAttribute(cc, 3));
      var cloth = new T.Mesh(cg, PW.makeFelt({ vertexColors: true, side: T.DoubleSide, freq: 26, amt: 0.1, rim: 0.3 }));
      cloth.castShadow = true; cloth.receiveShadow = true;
      swing.add(cloth);
      // ropes
      var rb = new PW.Builder();
      [[U0, new T.Vector3(0, 0, 0)], [U1, new T.Vector3(L, 0, 0)]].forEach(function (e) {
        [-1, -0.5, 0, 0.5, 1].forEach(function (v2) {
          var w2 = hw(e[0]);
          rodBetween(rb, new T.Vector3(e[0] * L, yc(e[0]) + CUP * v2 * v2 * w2, v2 * w2), e[1], 0.012, 0xd9c9a4, { felt: 0.6 });
        });
      });
      swing.add(propMesh(rb));

      // the book, face down
      var book = new T.Group();
      var bb = new PW.Builder(), coverM = [];
      [1, -1].forEach(function (s) {
        var m = M(s * 0.165, -0.058, 0, 0, 0, -0.33 * s);
        coverM.push(m);
        bb.add(PW.rbox(0.36, 0.024, 0.5, 0.01), m, 0x7ea2c2, { felt: 0.2 });
        bb.add(PW.rbox(0.33, 0.045, 0.46, 0.012), m.clone().multiply(M(-s * 0.01, -0.03, 0)), 0xf3ead2, { felt: 0.3 });
      });
      book.add(propMesh(bb));
      var cv = document.createElement('canvas');
      cv.width = 96; cv.height = 128;
      var x2 = cv.getContext('2d');
      var sky = x2.createLinearGradient(0, 0, 0, 128);
      sky.addColorStop(0, '#8fb6d9'); sky.addColorStop(0.62, '#e6ecd9');
      x2.fillStyle = sky; x2.fillRect(0, 0, 96, 128);
      x2.fillStyle = '#9dbb6c'; x2.beginPath(); x2.ellipse(48, 132, 90, 52, 0, 0, PI * 2); x2.fill();
      x2.fillStyle = '#6d4c35'; x2.fillRect(58, 62, 5, 26);
      x2.fillStyle = '#5f8a48'; x2.beginPath(); x2.arc(60, 56, 17, 0, PI * 2); x2.fill();
      x2.beginPath(); x2.arc(49, 62, 10, 0, PI * 2); x2.fill();
      x2.strokeStyle = 'rgba(255,255,255,.65)'; x2.lineWidth = 3; x2.strokeRect(5, 5, 86, 118);
      var tex = new T.CanvasTexture(cv);
      tex.colorSpace = T.SRGBColorSpace;
      var pic = new T.Mesh(new T.PlaneGeometry(0.33, 0.46), new T.MeshLambertMaterial({ map: tex }));
      pic.matrixAutoUpdate = false;
      pic.matrix.copy(coverM[0].clone().multiply(M(0, 0.0135, 0, -PI / 2, 0, PI / 2)));
      pic.receiveShadow = true;
      book.add(pic);
      swing.add(book);

      var RL = new T.Vector3(L * 0.5 + 0.42, yc(0.62) + 0.15, 0);
      var bookRest = new T.Vector3(L * 0.5 - 0.15, yc(0.46) + 0.1, 0.06);
      var bookUse = new T.Vector3(RL.x - 0.41, RL.y + 0.61, 0);
      var qLocal = new T.Quaternion().setFromAxisAngle(UP, PI / 2).multiply(new T.Quaternion().setFromAxisAngle(XA, -66 * D2R));
      var H = { x: (Tt.x + Pp.x) / 2, z: (Tt.z + Pp.z) / 2 };
      col(A.x, A.z, 0.42, Bq.x, Bq.z);
      col(Pp.x, Pp.z, 0.16);

      return {
        id: 'hammock',
        approach: { x: H.x + zA.x * 1.32, z: H.z + zA.z * 1.32 },
        approachYaw: Math.atan2(-zA.x, -zA.z),
        focus: { x: H.x, z: H.z, r: 1.7 },
        anchor: new T.Vector3(H.x, 1.25, H.z),
        radius: 1.25, hop: 0.7, breathe: 1.1, wS: 0,
        settle: function (p, q) {
          swing.updateWorldMatrix(true, false);
          p.copy(RL).applyMatrix4(swing.matrixWorld);
          swing.getWorldQuaternion(q);
          q.multiply(qLocal);
        },
        pose: function (p, t) {
          p.eyes = 0; p.hat = 1; p.lL = -0.35; p.lR = -0.55;
          p.aLx = -0.8; p.aLz = -0.3;
          p.aRx = 0.3; p.aRz = 1.1;
          p.hr = 0.12; p.hp = -0.12 + Math.sin(t * 1.1) * 0.02; p.ear = 0.25;
        },
        update: function (dt, t, w) {
          this.wS = damp(this.wS, w, 3.5, dt);
          var k = smooth(this.wS);
          swing.rotation.x = Math.sin(t * 0.85) * (0.022 + 0.05 * k) * PW.U.uWind.value;
          book.position.lerpVectors(bookRest, bookUse, k);
          book.rotation.set(0, lerp(0.5, 0, k), lerp(0.08, -0.42, k));
        }
      };
    })();

    var places = PW.buildPlaces({ B: B, C: C, SNOW: SNOW, rnd: rnd, scene: scene, pog: pog, groundY: groundY, col: col, blob: blob, cyl: cyl, box: box,
      colliders: self.colliders, blk: blk, lakeEdge: lakeEdge, WATER_Y: WATER_Y, snowAt: snowAt,
      rodBetween: rodBetween, redLantern: redLantern, eaveRoof: eaveRoof, propMesh: propMesh, pine: pine, bamboo: bamboo, plumTree: plumTree, plate: plate,
      onLand: onLand, PAD: PAD, HILLC: HILLC, KNOLL: KNOLL });

    // ------------------------------------------- static world: one mesh
    var clouds = (function () {
      var cb = new PW.Builder(), cr = PW.rng(99);
      for (var i = 0; i < 9; i++) {
        var a = (i / 9) * PI * 2 + cr() * 0.4, r = 80 + cr() * 80, y = 34 + cr() * 18, s = 4.5 + cr() * 4.5;
        var cx = Math.cos(a) * r, cz = Math.sin(a) * r;
        [[0, 0, 0, 1], [1.1, -0.15, 0.2, 0.75], [-1.15, -0.1, -0.1, 0.8], [0.4, 0.35, -0.3, 0.7], [-0.5, 0.3, 0.3, 0.62], [1.9, -0.3, 0, 0.5], [-2.0, -0.28, 0.1, 0.52]].forEach(function (p) {
          cb.add(PW.sphereGeo(12, 8), M(cx + p[0] * s, y + p[1] * s, cz + p[2] * s, 0, cr() * 3, 0, p[3] * s, p[3] * s * 0.62, p[3] * s * 0.9), 0xf7f2e8);
        });
      }
      var m = new T.Mesh(cb.build(), worldMat);
      m.frustumCulled = false;
      scene.add(m);
      return m;
    })();

    scene.add(new T.Mesh(LB.build(), redLampMat));

    var staticMesh = new T.Mesh(B.build(), worldMat);
    staticMesh.castShadow = true;
    staticMesh.receiveShadow = true;
    staticMesh.frustumCulled = false;
    staticMesh.customDepthMaterial = PW.makeSwayDepth();
    scene.add(staticMesh);

    // -------------------------------------- painted plaques: couplets and 福
    function plate(w, h, text, vertical) {
      var c = document.createElement('canvas');
      c.width = w; c.height = h;
      var g = c.getContext('2d');
      var tex = new T.CanvasTexture(c);
      tex.colorSpace = T.SRGBColorSpace;
      var fam = '"DotGothic16", "PingFang TC", "Noto Sans TC", "Microsoft JhengHei", "Heiti TC", sans-serif';
      function draw() {
        g.fillStyle = '#b9302a'; g.fillRect(0, 0, w, h);
        g.strokeStyle = '#e2b24c'; g.lineWidth = Math.max(3, w * 0.05);
        g.strokeRect(w * 0.08, w * 0.08, w - w * 0.16, h - w * 0.16);
        g.fillStyle = '#f3cd6a'; g.textAlign = 'center'; g.textBaseline = 'middle';
        var n = text.length, size = vertical ? Math.min(w * 0.62, (h * 0.84) / n) : w * 0.62;
        g.font = Math.round(size) + 'px ' + fam;
        for (var i = 0; i < n; i++) g.fillText(text.charAt(i), w / 2, vertical ? h * 0.08 + (h * 0.84) * (i + 0.5) / n : h / 2 + size * 0.04);
        tex.needsUpdate = true;
      }
      draw();
      if (document.fonts && document.fonts.load) document.fonts.load('32px "DotGothic16"', text).then(draw, function () {});
      return tex;
    }
    (function () {
      var sy = groundY(SCREEN.x, SCREEN.z);
      [[-1, '平安喜樂'], [1, '萬事如意']].forEach(function (b) {
        var m = new T.Mesh(new T.PlaneGeometry(0.42, 1.9), new T.MeshLambertMaterial({ map: plate(96, 432, b[1], true), side: T.DoubleSide }));
        m.position.set(SCREEN.x + RD.x * 2.47 * b[0] - SD.x * 0.04, sy + SCREEN.cy - 0.05, SCREEN.z + RD.z * 2.47 * b[0] - SD.z * 0.04);
        m.rotation.y = -PI / 4;
        m.castShadow = true;
        scene.add(m);
      });
      var fu = new T.Mesh(new T.PlaneGeometry(0.56, 0.56), new T.MeshLambertMaterial({ map: plate(128, 128, '福', false), side: T.DoubleSide }));
      var yaw = 0.35;
      fu.position.set(PV.x - Math.sin(yaw) * 0.93, groundY(PV.x, PV.z) + 1.62, PV.z - Math.cos(yaw) * 0.93);
      fu.rotation.set(0, yaw + PI, PI / 4);
      scene.add(fu);
    })();

    // koi circling in the pond
    var koi = (function () {
      var n = 4, mesh = new T.InstancedMesh(PW.ellipsoid(0.14, 0.035, 0.05, 10, 6), new T.MeshLambertMaterial({ color: 0xffffff }), n);
      var cols = [0xe8692e, 0xf3efe6, 0xf08a3c, 0xd9481f], c = new T.Color(), m = new T.Matrix4(), q = new T.Quaternion(), p = new T.Vector3(), one = new T.Vector3(1, 1, 1);
      for (var i = 0; i < n; i++) mesh.setColorAt(i, c.set(cols[i]));
      mesh.frustumCulled = false;
      scene.add(mesh);
      return function (t) {
        for (var i = 0; i < n; i++) {
          var dir = i % 2 ? 1 : -1, ang = t * (0.32 + 0.09 * i) * dir + i * 1.7, rad = 0.28 + 0.17 * i;
          p.set(PD.x + Math.cos(ang) * rad, PD.y + 0.022, PD.z + Math.sin(ang) * rad);
          q.setFromAxisAngle(UP, Math.atan2(-Math.cos(ang) * dir, -Math.sin(ang) * dir) + Math.sin(t * 5 + i) * 0.12);
          m.compose(p, q, one);
          mesh.setMatrixAt(i, m);
        }
        mesh.instanceMatrix.needsUpdate = true;
      };
    })();

    // paper sky lanterns that drift up over the lake after dark
    var skyLanterns = (function () {
      var n = 14, seeds = [], m = new T.Matrix4(), q = new T.Quaternion(), sc = new T.Vector3(), p = new T.Vector3(), eu = new T.Euler();
      for (var i = 0; i < n; i++) seeds.push([rnd() * PI * 2, 13 + rnd() * 22, rnd() * 26, 0.7 + rnd() * 0.6, rnd() * 6]);
      var mat = new T.MeshBasicMaterial({ color: 0x000000 });
      var mesh = new T.InstancedMesh(new T.CylinderGeometry(0.27, 0.17, 0.48, 8, 1), mat, n);
      mesh.frustumCulled = false;
      mesh.count = 0;
      scene.add(mesh);
      return function (t, night) {
        var k = smooth((night - 0.55) / 0.3);
        if (k < 0.002) { mesh.count = 0; return; }
        mesh.count = n;
        mat.color.setRGB(3.4 * k, 1.45 * k, 0.5 * k);
        for (var i = 0; i < n; i++) {
          var s = seeds[i], y = (s[2] + t * 0.2 * s[3]) % 26, a = s[0] + t * 0.004 * (i % 2 ? 1 : -1);
          p.set(Math.cos(a) * s[1] + Math.sin(t * 0.2 + s[4]) * 0.5, 2.5 + y, Math.sin(a) * s[1] + Math.cos(t * 0.17 + s[4]) * 0.5);
          sc.setScalar(Math.max(0.001, smooth(y / 3) * smooth((26 - y) / 5)));
          q.setFromEuler(eu.set(Math.sin(t * 0.5 + s[4]) * 0.08, 0, Math.cos(t * 0.4 + s[4]) * 0.08));
          m.compose(p, q, sc);
          mesh.setMatrixAt(i, m);
        }
        mesh.instanceMatrix.needsUpdate = true;
      };
    })();

    // ------------------------------------------------ shared small things
    var zTex = (function () {
      var c = document.createElement('canvas');
      c.width = c.height = 64;
      var g = c.getContext('2d');
      g.fillStyle = '#fff';
      g.font = 'italic 700 54px Georgia, serif';
      g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText('z', 32, 30);
      var t = new T.CanvasTexture(c);
      t.colorSpace = T.SRGBColorSpace;
      return t;
    })();
    var zzz = [0, 1, 2].map(function () {
      var s = new T.Sprite(new T.SpriteMaterial({ map: zTex, transparent: true, depthWrite: false, color: 0xfff3d6, opacity: 0 }));
      s.visible = false;
      scene.add(s);
      return s;
    });
    var _hv = new T.Vector3();
    var zAmt = 0;
    function updateZzz(t, amt) {
      zAmt = Math.max(zAmt, amt);
    }
    function drawZzz(t) {
      pog.head.getWorldPosition(_hv);
      for (var i = 0; i < 3; i++) {
        var tau = (t * 0.2 + i / 3) % 1, s = zzz[i];
        s.visible = zAmt > 0.02;
        s.position.set(_hv.x + 0.25 + tau * 0.45 + Math.sin(tau * 7 + i) * 0.06, _hv.y + 0.5 + tau * 0.95, _hv.z + 0.1);
        s.material.opacity = Math.sin(PI * tau) * zAmt * 0.95;
        s.scale.setScalar(0.16 + tau * 0.2);
      }
      zAmt = 0;
    }

    // ------------------------------------------------- garden: the can
    var garden = (function () {
      var S = gw(-0.15, 1.38);
      var yawP = Math.atan2(-GN.x, -GN.z);
      var cb = new PW.Builder();
      cb.add(new T.CylinderGeometry(0.17, 0.19, 0.3, 14, 1), M(0, -0.24, 0), C.blue, { felt: 0.25 });
      cb.add(new T.CylinderGeometry(0.028, 0.045, 0.44, 8, 1), M(0, -0.17, 0.33, 0.96, 0, 0), C.blue, { felt: 0.25 });
      cb.add(new T.CylinderGeometry(0.08, 0.03, 0.07, 10, 1), M(0, -0.045, 0.515, 0.96, 0, 0), 0x8fb0c6, { felt: 0.25 });
      cb.add(new T.TorusGeometry(0.15, 0.022, 6, 12, PI), M(0, -0.09, 0, 0, PI / 2, 0), 0x5f839d, { felt: 0.25 });
      var can = propMesh(cb);
      can.rotation.order = 'YXZ';
      scene.add(can);
      var rest = { p: new T.Vector3(S.x + GA.x * 0.85, groundY(S.x + GA.x * 0.85, S.z + GA.z * 0.85) + 0.4, S.z + GA.z * 0.85), yaw: yawP + 0.9, tilt: 0 };
      var use = { p: new T.Vector3(S.x - GN.x * 0.5 + GA.x * 0.1, gyG + 0.84, S.z - GN.z * 0.5 + GA.z * 0.1), yaw: yawP };
      var tilt = 0, lift = 0;
      var ROSE = new T.Vector3(0, -0.02, 0.56);
      var N = 16;
      var drops = new T.InstancedMesh(new T.SphereGeometry(0.02, 6, 5), new T.MeshBasicMaterial({ color: new T.Color(1.5, 1.9, 2.3) }), N);
      drops.frustumCulled = false;
      drops.count = 0;
      scene.add(drops);
      var _m = new T.Matrix4(), _r = new T.Vector3(), _f = new T.Vector3();
      var seeds = [];
      for (var i = 0; i < N; i++) seeds.push([rnd() - 0.5, rnd() - 0.5, rnd()]);

      // two butterflies that keep the flowers company
      var bfs = [0xf2c14e, 0xe6e0f2].map(function (hex, i) {
        var g = new T.Group();
        var wm = new T.MeshLambertMaterial({ color: hex, side: T.DoubleSide });
        var wg = new T.CircleGeometry(0.075, 6);
        wg.scale(1, 1.25, 1);
        wg.rotateX(-PI / 2);
        wg.translate(0.07, 0, 0);
        var a = new T.Mesh(wg, wm), b = new T.Mesh(wg, wm);
        b.scale.x = -1;
        g.add(a); g.add(b);
        scene.add(g);
        return { g: g, a: a, b: b, ph: i * 2.3 };
      });

      return {
        id: 'garden',
        approach: { x: S.x, z: S.z }, approachYaw: yawP,
        focus: { x: G.x, z: G.z, r: 1.9 },
        anchor: new T.Vector3((S.x + G.x) / 2, 0.85, (S.z + G.z) / 2),
        radius: 1.25, hop: 0.12, wS: 0,
        settle: function (p, q) { p.set(S.x, groundY(S.x, S.z), S.z); q.setFromAxisAngle(UP, yawP); },
        pouring: function (t) { return (t % 7) < 4.4; },
        pose: function (p, t) {
          var pour = this.pouring(t);
          p.aLx = pour ? -1.3 : -0.95; p.aRx = pour ? -1.2 : -0.9;
          p.aLz = -0.16; p.aRz = -0.16;
          p.pitch = pour ? 0.13 : 0.03;
          p.hp = pour ? 0.2 : 0.02;
          p.hy = pour ? 0 : Math.sin(t * 0.6) * 0.35;
          p.ear = pour ? 0.12 : -0.05;
        },
        update: function (dt, t, w, st) {
          this.wS = damp(this.wS, w, 5, dt);
          var k = smooth(this.wS), pour = this.pouring(t) && w > 0.9;
          tilt = damp(tilt, pour ? 0.62 : 0.06, 4, dt);
          lift = damp(lift, pour ? 0.0 : -0.1, 4, dt);
          can.position.lerpVectors(rest.p, use.p, k);
          can.position.y += lift * k + Math.sin(Math.PI * k) * 0.25;
          can.rotation.set(tilt * k, PW.lerpAngle(rest.yaw, use.yaw, k), 0);
          // droplets
          if (pour && tilt > 0.45) {
            can.updateMatrixWorld();
            _r.copy(ROSE).applyMatrix4(can.matrixWorld);
            _f.set(-GN.x, 0, -GN.z);
            drops.count = N;
            for (var i = 0; i < N; i++) {
              var tau = (t * 1.25 + seeds[i][2]) % 1;
              _m.makeTranslation(
                _r.x + _f.x * tau * 0.42 + seeds[i][0] * 0.16 * (0.3 + tau),
                _r.y - tau * 0.12 - tau * tau * 0.52,
                _r.z + _f.z * tau * 0.42 + seeds[i][1] * 0.16 * (0.3 + tau));
              drops.setMatrixAt(i, _m);
            }
            drops.instanceMatrix.needsUpdate = true;
          } else drops.count = 0;
          // butterflies (daytime only)
          var day = 1 - st.night;
          bfs.forEach(function (b) {
            var tt = t * 0.32 + b.ph;
            b.g.visible = day > 0.35;
            b.g.position.set(G.x + Math.cos(tt) * 1.9 + Math.sin(tt * 2.3) * 0.4, gyG + 1.0 + Math.sin(tt * 3.1) * 0.28, G.z + Math.sin(tt * 1.3) * 1.5);
            b.g.rotation.y = -tt * 1.3;
            var fl = Math.sin(t * 15 + b.ph) * 0.9;
            b.a.rotation.z = fl; b.b.rotation.z = -fl;
          });
        }
      };
    })();

    // ------------------------------------------------ dock: rod and bobber
    var dock = (function () {
      var zc = (DOCK.z0 + DOCK.z1) / 2;
      var S = { x: DOCK.x0 + 0.3, z: zc };
      var rodG = new T.Group();
      rodG.rotation.order = 'YXZ';
      var rg = new T.CylinderGeometry(0.011, 0.028, 2.5, 6, 1);
      rg.rotateX(PI / 2);
      rg.translate(0, 0, 0.95);
      var rb = new PW.Builder();
      rb.add(rg, null, 0x8a6a45, { felt: 0.3 });
      rb.add(new T.CylinderGeometry(0.034, 0.034, 0.34, 7, 1), M(0, 0, -0.12, PI / 2, 0, 0), 0x55402f, { felt: 0.4 });
      rodG.add(propMesh(rb));
      scene.add(rodG);
      var use = { p: new T.Vector3(S.x - 0.27, DOCK.y + 0.44, zc), pitch: -0.5 };
      var rest = { p: new T.Vector3(DOCK.x0 + 0.42, DOCK.y + 0.27, 1.62), pitch: -0.22 };
      var TIP = new T.Vector3(0, 0, 2.2);
      var lineMat = new T.MeshBasicMaterial({ color: 0xffffff });
      var line = new T.Mesh(new T.CylinderGeometry(0.005, 0.005, 1, 4, 1), lineMat);
      scene.add(line);
      var bbd = new PW.Builder();
      bbd.add(new T.SphereGeometry(0.075, 10, 8), null, 0xffffff, {
        felt: 0.2,
        colorFn: function (out, i, v, l) { out.set(l.y > 0.005 ? C.popRed : 0xf4efe2); }
      });
      bbd.add(new T.CylinderGeometry(0.008, 0.008, 0.1, 4, 1), M(0, 0.1, 0), 0xf4efe2, { felt: 0.2 });
      var bob = propMesh(bbd);
      scene.add(bob);
      var ringMat = [0, 1].map(function () { return new T.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, depthWrite: false }); });
      var rgeo = new T.RingGeometry(0.46, 0.5, 30);
      rgeo.rotateX(-PI / 2);
      var rings = ringMat.map(function (m) { var r = new T.Mesh(rgeo, m); scene.add(r); return r; });
      var _tip = new T.Vector3(), _b = new T.Vector3(), _d = new T.Vector3();
      var nextNib = 6, nibT = 0;

      return {
        id: 'dock',
        approach: { x: DOCK.x0 + 1.1, z: zc }, approachYaw: -PI / 2,
        focus: { x: DOCK.x0 + 0.9, z: zc, r: 1.7 },
        anchor: new T.Vector3(S.x - 0.3, 0.95, zc),
        radius: 1.25, hop: 0.2, wS: 0, nib: 0,
        settle: function (p, q) { p.set(S.x, DOCK.y, S.z); q.setFromAxisAngle(UP, -PI / 2); },
        pose: function (p, t) {
          p.py = -0.22;
          p.lL = -0.6 + Math.sin(t * 1.25) * 0.2; p.lR = -0.6 + Math.sin(t * 1.25 + 2.1) * 0.2;
          p.aLx = -0.92; p.aRx = -0.92; p.aLz = -0.22; p.aRz = -0.22;
          p.hp = 0.06 + Math.sin(t * 0.4) * 0.04;
          p.hy = Math.sin(t * 0.23) * 0.22;
          if (this.nib > 0) { p.ear = -0.5; p.hp = -0.14; p.hy = 0; p.eyes = 1.25; p.aLx = -1.05; p.aRx = -1.05; }
        },
        update: function (dt, t, w, st) {
          this.wS = damp(this.wS, w, 4, dt);
          var k = smooth(this.wS);
          if (t > nextNib) { nibT = 1.5; nextNib = t + 8 + rnd() * 8; }
          nibT = Math.max(0, nibT - dt);
          this.nib = nibT;
          var tw = nibT > 0 ? Math.sin(t * 26) * 0.035 * Math.min(1, nibT) : 0;
          rodG.position.lerpVectors(rest.p, use.p, k);
          rodG.rotation.set(lerp(rest.pitch, use.pitch, k) + Math.sin(t * 0.9) * 0.012 + tw, lerp(-PI / 2 - 0.12, -PI / 2, k), 0);
          rodG.updateMatrixWorld();
          _tip.copy(TIP).applyMatrix4(rodG.matrixWorld);
          var dip = nibT > 0 ? (Math.sin(t * 20) * 0.03 - 0.05) * Math.min(1, nibT) : 0;
          _b.set(_tip.x - 0.3, WATER_Y + 0.015 + Math.sin(t * 1.6) * 0.012 + dip, _tip.z + 0.06);
          bob.position.copy(_b);
          bob.rotation.z = Math.sin(t * 1.3) * 0.12;
          _d.subVectors(_tip, _b);
          var len = _d.length();
          line.position.addVectors(_tip, _b).multiplyScalar(0.5);
          line.quaternion.setFromUnitVectors(UP, _d.normalize());
          line.scale.set(1, len, 1);
          var lv = 0.12 + (1 - st.night) * 0.75;
          lineMat.color.setRGB(lv, lv, lv * 0.95);
          for (var i = 0; i < 2; i++) {
            var tau = (t * 0.28 + i * 0.5) % 1;
            rings[i].position.set(_b.x, WATER_Y + 0.006, _b.z);
            rings[i].scale.setScalar(0.25 + tau * (nibT > 0 ? 1.7 : 1.1));
            ringMat[i].opacity = (1 - tau) * (nibT > 0 ? 0.5 : 0.2) * (0.35 + 0.65 * (1 - st.night));
          }
        }
      };
    })();

    // ------------------------------ pictures: bucket, screen, projector
    var filmU = { uTime: PW.U.uTime, uGain: { value: 1 }, uDay: { value: 1 }, uAmb: { value: new T.Color(1, 1, 1) } };
    var beamU = { uTime: PW.U.uTime, uA: { value: 0 } };
    var screenLight, lensFlare, reels = [];
    var pictures = (function () {
      var seat = { x: F.x + SD.x * 0.1, z: F.z + SD.z * 0.1 };
      // popcorn bucket
      var bk = new T.Group();
      var bb = new PW.Builder();
      var tub = new T.CylinderGeometry(0.27, 0.19, 0.46, 20, 1, true).toNonIndexed();
      var cr = new T.Color(C.popRed), cw = new T.Color(0xf7f1e3);
      bb.add(tub, null, 0xffffff, { felt: 0.1, colorFn: function (out, i) { out.copy(Math.floor(i / 6) % 2 ? cr : cw); } });
      bb.add(new T.CylinderGeometry(0.19, 0.19, 0.02, 14, 1), M(0, -0.225, 0), 0xf7f1e3, { felt: 0.1 });
      bb.add(PW.sphereGeo(12, 8), M(0, 0.2, 0, 0, 0, 0, 0.25, 0.1, 0.25), 0xf3e7c4, { felt: 0.5 });
      var kg = new T.IcosahedronGeometry(0.055, 0), kr = PW.rng(5);
      for (var i = 0; i < 16; i++) {
        var a = kr() * 6.28, r = Math.sqrt(kr()) * 0.2;
        bb.add(kg, M(Math.cos(a) * r, 0.26 + (0.2 - r) * 0.35 + kr() * 0.03, Math.sin(a) * r, kr() * 3, kr() * 3, kr() * 3, 1, 0.8, 1.1), tint(0xf6ecd0, kr, 0.06), { felt: 0.5 });
      }
      bk.add(propMesh(bb));
      scene.add(bk);
      var bRest = new T.Vector3(seat.x + SD.x * 0.2, gyF + CUSHION + 0.23, seat.z + SD.z * 0.2);
      var bUse = new T.Vector3(seat.x + SD.x * 0.36, gyF + CUSHION + 0.36, seat.z + SD.z * 0.36);
      // a kernel that travels to his mouth
      var bite = new T.Mesh(kg, PW.makeFelt({ color: 0xf6ecd0, rim: 0.3 }));
      bite.scale.set(1, 0.8, 1.1);
      bite.position.set(0, -0.06, 0.04);
      bite.visible = false;
      pog.handR.add(bite);

      // the screen and the film on it
      var film = new T.Mesh(new T.PlaneGeometry(SCREEN.w, SCREEN.h), new T.ShaderMaterial({
        uniforms: filmU, side: T.DoubleSide,
        vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
        fragmentShader: [
          'varying vec2 vUv; uniform float uTime; uniform float uGain; uniform float uDay; uniform vec3 uAmb;',
          'float h1(float n){ return fract(sin(n * 12.9898) * 43758.5453); }',
          'void main(){',
          '  vec2 uv = vUv; float t = uTime;',
          '  vec3 col = mix(vec3(0.98, 0.74, 0.5), vec3(0.34, 0.5, 0.82), smoothstep(0.12, 0.95, uv.y));',
          '  vec2 sc = vec2(0.5 + 0.26 * sin(t * 0.06), 0.6 + 0.1 * cos(t * 0.06));',
          '  float sd = length((uv - sc) * vec2(1.667, 1.0));',
          '  col += vec3(1.0, 0.8, 0.5) * 0.3 * smoothstep(0.45, 0.1, sd);',
          '  col = mix(col, vec3(1.0, 0.96, 0.84), smoothstep(0.125, 0.11, sd));',
          '  float c1 = smoothstep(0.1, 0.0, length((uv - vec2(fract(t * 0.012 + 0.2), 0.78)) * vec2(1.0, 3.2)));',
          '  float c2 = smoothstep(0.08, 0.0, length((uv - vec2(fract(t * 0.008 + 0.7), 0.66)) * vec2(1.0, 3.6)));',
          '  col = mix(col, vec3(1.0, 0.95, 0.9), max(c1, c2) * 0.8);',
          '  float hA = 0.36 + 0.06 * sin(uv.x * 5.0 + t * 0.05) + 0.03 * sin(uv.x * 11.0 + 1.0);',
          '  col = mix(col, vec3(0.42, 0.56, 0.5), smoothstep(hA + 0.008, hA - 0.008, uv.y));',
          '  float hB = 0.22 + 0.05 * sin(uv.x * 3.2 - t * 0.08 + 2.0) + 0.02 * sin(uv.x * 9.0 + t * 0.1);',
          '  col = mix(col, vec3(0.2, 0.34, 0.3), smoothstep(hB + 0.008, hB - 0.008, uv.y));',
          '  float fl = 0.9 + 0.1 * h1(floor(t * 16.0));',
          '  float scr = step(0.997, h1(floor(uv.x * 220.0) + floor(t * 9.0) * 7.0)) * 0.5;',
          '  vec2 q = uv - 0.5; float vig = 1.0 - dot(q, q) * 1.1;',
          '  col = (col + scr) * fl * vig;',
          '  vec3 dayc = vec3(0.92, 0.9, 0.84) * uAmb;',
          '  gl_FragColor = vec4(mix(col * uGain, dayc + col * 0.12, uDay), 1.0);',
          '}'
        ].join('\n')
      }));
      film.position.set(SCREEN.x, groundY(SCREEN.x, SCREEN.z) + SCREEN.cy, SCREEN.z);
      film.rotation.y = -PI / 4;
      scene.add(film);
      screenLight = new T.PointLight(0xbcd0ff, 0, 11, 1.4);
      screenLight.position.set(SCREEN.x - SD.x * 0.9, film.position.y + 0.1, SCREEN.z - SD.z * 0.9);
      scene.add(screenLight);

      // projector: reels, lens glow, beam
      var pg = new T.Group();
      pg.position.set(PROJ.x, PROJ.y, PROJ.z);
      pg.rotation.y = SEAT_YAW;
      scene.add(pg);
      var rgeo = new T.CylinderGeometry(0.24, 0.24, 0.05, 16, 1);
      rgeo.rotateZ(PI / 2);
      var rgb = new PW.Builder();
      rgb.add(rgeo, null, 0x45474b, { felt: 0.15 });
      for (var s2 = 0; s2 < 3; s2++) rgb.add(PW.rbox(0.07, 0.36, 0.05, 0.015), M(0.004, 0, 0, s2 * 1.047, 0, 0), 0x9aa0a6, { felt: 0.1 });
      var rgeoM = rgb.build();
      [[0.5, 0.2], [0.38, -0.34]].forEach(function (p) {
        var r = new T.Mesh(rgeoM, worldMat);
        r.position.set(0.24, p[0], p[1]);
        r.castShadow = true;
        pg.add(r);
        reels.push(r);
      });
      var dist = 2.85 + 3.7 - 0.06, dy = film.position.y - PROJ.y;
      var bp = [], bu = [];
      var nearZ = 0.64, nw = 0.07, nh = 0.045, fw = SCREEN.w / 2, fh = SCREEN.h / 2;
      function quad(a, b, c, d, ua, ub, uc, ud) { bp.push.apply(bp, a.concat(b, c, a, c, d)); bu.push(ua, ub, uc, ua, uc, ud); }
      var n = [[-nw, nh, nearZ], [nw, nh, nearZ], [nw, -nh, nearZ], [-nw, -nh, nearZ]];
      var f = [[-fw, dy + fh, dist], [fw, dy + fh, dist], [fw, dy - fh, dist], [-fw, dy - fh, dist]];
      for (var e = 0; e < 4; e++) quad(n[e], n[(e + 1) % 4], f[(e + 1) % 4], f[e], 0, 0, 1, 1);
      quad([-nw, 0, nearZ], [nw, 0, nearZ], [fw, dy, dist], [-fw, dy, dist], 0, 0, 1, 1);
      quad([0, nh, nearZ], [0, -nh, nearZ], [0, dy - fh, dist], [0, dy + fh, dist], 0, 0, 1, 1);
      var bgeo = new T.BufferGeometry();
      bgeo.setAttribute('position', new T.Float32BufferAttribute(bp, 3));
      bgeo.setAttribute('aU', new T.Float32BufferAttribute(bu, 1));
      var beam = new T.Mesh(bgeo, new T.ShaderMaterial({
        uniforms: beamU, transparent: true, depthWrite: false, side: T.DoubleSide, blending: T.AdditiveBlending,
        vertexShader: 'attribute float aU; varying float vU; varying vec3 vW; void main(){ vU = aU; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
        fragmentShader: [
          'varying float vU; varying vec3 vW; uniform float uTime; uniform float uA;',
          PW.NOISE_GLSL,
          'void main(){',
          '  float dust = 0.55 + 0.45 * pwNoise(vW * 2.6 + vec3(uTime * 0.12, -uTime * 0.08, uTime * 0.05));',
          '  float fl = 0.9 + 0.1 * fract(sin(floor(uTime * 16.0) * 12.9898) * 43758.5453);',
          '  float a = mix(0.85, 0.07, pow(vU, 0.5)) * dust * fl * uA;',
          '  gl_FragColor = vec4(vec3(0.62, 0.75, 1.0) * a, 1.0);',
          '}'
        ].join('\n')
      }));
      beam.frustumCulled = false;
      pg.add(beam);
      lensFlare = new T.Sprite(new T.SpriteMaterial({ map: glowTex, blending: T.AdditiveBlending, depthWrite: false, transparent: true, color: 0xcfe0ff, opacity: 0 }));
      lensFlare.position.set(0, 0, 0.66);
      lensFlare.scale.setScalar(1.05);
      pg.add(lensFlare);

      var gaspAt = 9, gasp = 0;
      return {
        id: 'pictures',
        approach: { x: F.x + SD.x * 1.0, z: F.z + SD.z * 1.0 }, approachYaw: SEAT_YAW + PI,
        focus: { x: F.x - SD.x * 0.5, z: F.z - SD.z * 0.5, r: 2.2 },
        anchor: new T.Vector3(seat.x, gyF + 1.45, seat.z),
        radius: 1.25, hop: 0.45, wS: 0,
        settle: function (p, q) { p.set(seat.x, gyF + CUSHION, seat.z); q.setFromAxisAngle(UP, SEAT_YAW); },
        eat: function (t) { return t % 5.6; },
        pose: function (p, t) {
          p.py = -0.22; p.lL = -1.36; p.lR = -1.3;
          p.aLx = -0.92; p.aLz = -0.34; p.aRx = -0.92; p.aRz = -0.34;
          p.hp = -0.1; p.hy = Math.sin(t * 0.19) * 0.06;
          var e = this.eat(t);
          if (e < 0.5) { p.aRx = -0.62; p.aRz = -0.5; }
          else if (e < 1.5) { p.aRx = -2.3; p.aRz = -0.62; p.hp = -0.02; }
          else if (e < 2.7) { p.hp = -0.1 + Math.sin(t * 13) * 0.035; }
          if (gasp > 0) { p.eyes = 1.25; p.ear = -0.5; p.pitch = 0.09; p.hp = -0.16; }
        },
        update: function (dt, t, w, st) {
          this.wS = damp(this.wS, w, 5, dt);
          var k = smooth(this.wS);
          bk.position.lerpVectors(bRest, bUse, k);
          bk.rotation.y = SEAT_YAW;
          pog.headKernels.visible = this.wS > 0.6;
          var e = this.eat(t);
          bite.visible = w > 0.95 && e > 0.4 && e < 1.35;
          if (t > gaspAt) { gasp = 1.3; gaspAt = t + 10 + rnd() * 9; }
          gasp = Math.max(0, gasp - dt);
          reels[0].rotation.x = t * 2.2; reels[1].rotation.x = t * 2.2 + 1;
        }
      };
    })();

    // ----------------------------------------------------- hill: the stars
    var steam = [0, 1, 2].map(function () {
      var s = new T.Sprite(new T.SpriteMaterial({ map: glowTex, transparent: true, depthWrite: false, color: 0xffffff, opacity: 0 }));
      scene.add(s);
      return s;
    });
    var hill = (function () {
      var qSit = new T.Quaternion().setFromAxisAngle(UP, PI / 2);
      var qLie = new T.Quaternion().setFromAxisAngle(UP, HYAW).multiply(new T.Quaternion().setFromAxisAngle(XA, -68 * D2R));
      var pSit = new T.Vector3(HILL.sit.x, groundY(HILL.sit.x, HILL.sit.z) + 0.045, HILL.sit.z);
      var pLie = new T.Vector3(HILL.lie.x, groundY(HILL.lie.x, HILL.lie.z) + 0.16, HILL.lie.z);
      var cb = new PW.Builder();
      cb.add(new T.CylinderGeometry(0.08, 0.057, 0.1, 10, 1), M(0, 0.05, 0), C.cream, { felt: 0.25 });
      cb.add(PW.sphereGeo(8, 4), M(0, 0.094, 0, 0, 0, 0, 0.066, 0.012, 0.066), 0xa9743f, { felt: 0.2 });
      cb.add(new T.CylinderGeometry(0.083, 0.072, 0.028, 10, 1), M(0, 0.07, 0), 0x4c6fa5, { felt: 0.25 });
      var cup = propMesh(cb);
      scene.add(cup);
      var cupRest = new T.Vector3(HILL.cup.x, groundY(HILL.cup.x, HILL.cup.z) + 0.04, HILL.cup.z);
      var sleepW = 0, sipAt = 7, sip = 0;
      var _a = new T.Vector3(), _b = new T.Vector3();
      return {
        id: 'hill',
        approach: { x: KNOLL.x + 1.0, z: KNOLL.z - 1.25 }, approachYaw: 2.7,
        focus: { x: KNOLL.x, z: KNOLL.z, r: 1.7 },
        radius: 1.25, hop: 0.3, wS: 0, sleep: false, breathe: 1.4,
        settle: function (p, q) {
          var k = smooth(sleepW);
          p.lerpVectors(pSit, pLie, k);
          p.y += Math.sin(PI * k) * 0.1;
          q.slerpQuaternions(qSit, qLie, k);
        },
        pose: function (p, t) {
          if (sleepW > 0.45) {                      // on his back, out like a light
            p.aLx = 0.3; p.aLz = 2.45; p.aRx = 0.3; p.aRz = 2.45;
            p.lL = -0.25; p.lR = -0.42;
            p.hp = -0.2; p.hy = 0.12; p.ear = 0.2; p.eyes = 0; p.hat = 1;
          } else {                                  // sitting up with his tea, looking at the sky
            p.py = -0.22; p.lL = -1.3; p.lR = -1.42; p.pitch = -0.16;
            p.aLx = -1.05; p.aRx = -1.05; p.aLz = -0.34; p.aRz = -0.34;
            p.hp = -0.4 + Math.sin(t * 0.23) * 0.06;
            p.hy = 0.28 + Math.sin(t * 0.13) * 0.3;
            p.ear = 0.06;
            if (sip > 0) { p.aLx = p.aRx = -1.72; p.hp = 0.0; p.hy = 0.1; }
          }
        },
        update: function (dt, t, w, st) {
          this.wS = damp(this.wS, w, 4, dt);
          sleepW = damp(sleepW, this.sleep ? 1 : 0, 2.0, dt);
          this.breathe = sleepW > 0.5 ? 1.05 : 1.4;
          if (t > sipAt) { sip = 1.5; sipAt = t + 9 + rnd() * 7; }
          sip = Math.max(0, sip - dt);
          if (sleepW > 0.9 && w > 0.95) updateZzz(t, 1);
          pog.handL.getWorldPosition(_a); pog.handR.getWorldPosition(_b);
          _a.add(_b).multiplyScalar(0.5); _a.y -= 0.03;
          var held = smooth(this.wS) * (1 - smooth(sleepW * 1.6));
          cup.position.lerpVectors(cupRest, _a, held);
          cup.rotation.y = lerp(0.6, PI / 2, held);
          for (var i = 0; i < 3; i++) {
            var tau = (t * 0.16 + i / 3) % 1;
            steam[i].position.set(cup.position.x + Math.sin(tau * 5 + i * 2) * 0.05, cup.position.y + 0.12 + tau * 0.5, cup.position.z);
            steam[i].scale.setScalar(0.1 + tau * 0.2);
            steam[i].material.opacity = Math.sin(PI * tau) * 0.28 * (0.4 + 0.6 * st.night);
          }
        }
      };
    })();

    [garden, hammock, dock, pictures, hill].concat(places.spots).forEach(function (s) { self.spots[s.id] = s; self.spotList.push(s); });

    // waypoints Pog can route through to get around the furniture
    this.nav = [
      { x: -0.8, z: 1.4 }, { x: 1.6, z: 0.4 }, { x: -2.6, z: -1.2 }, { x: -3.0, z: 3.2 }, { x: -2.6, z: 4.3 },
      gw(3.1, 0.85), gw(3.1, -0.95), gw(-3.25, 0.95), gw(-3.2, -1.1),
      { x: DOCK.x1 - 0.3, z: (DOCK.z0 + DOCK.z1) / 2 }, { x: -9.4, z: 1.2 },
      { x: F.x + RD.x * 1.95 + SD.x, z: F.z + RD.z * 1.95 + SD.z }, { x: F.x - RD.x * 1.95 + SD.x, z: F.z - RD.z * 1.95 + SD.z },
      { x: F.x + RD.x * 1.95 - SD.x * 2.2, z: F.z + RD.z * 1.95 - SD.z * 2.2 }, { x: F.x - RD.x * 1.95 - SD.x * 2.2, z: F.z - RD.z * 1.95 - SD.z * 2.2 },
      { x: -4.3, z: -2.3 }, { x: -3.5, z: -6.1 }, { x: -8.4, z: -1.3 }
    ];

    // ---------------------------------------------------------- fireflies
    var flyU = { uTime: PW.U.uTime, uA: { value: 0 }, uPx: { value: 600 } };
    (function () {
      var n = 70, pos = [], ph = [];
      for (var i = 0; i < n; i++) {
        var near = i < 26;
        var a = rnd() * PI * 2, r = near ? 1.2 + rnd() * 3.4 : Math.sqrt(rnd()) * 11;
        var x = (near ? KNOLL.x : 0) + Math.cos(a) * r, z = (near ? KNOLL.z : 0) + Math.sin(a) * r;
        pos.push(x, Math.max(groundY(x, z), WATER_Y) + 0.5 + rnd() * 1.6, z);
        ph.push(rnd() * 100);
      }
      var g = new T.BufferGeometry();
      g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
      g.setAttribute('aPh', new T.Float32BufferAttribute(ph, 1));
      var m = new T.ShaderMaterial({
        uniforms: flyU, transparent: true, depthWrite: false, blending: T.AdditiveBlending,
        vertexShader: [
          'attribute float aPh; uniform float uTime; uniform float uPx; varying float vB;',
          'void main(){',
          '  vec3 p = position + vec3(sin(uTime * 0.31 + aPh) * 0.9, sin(uTime * 0.47 + aPh * 1.7) * 0.45, cos(uTime * 0.27 + aPh * 2.3) * 0.9);',
          '  vB = smoothstep(0.1, 0.9, sin(uTime * 0.9 + aPh * 3.0) * 0.5 + 0.5);',
          '  vec4 mv = modelViewMatrix * vec4(p, 1.0);',
          '  gl_Position = projectionMatrix * mv;',
          '  gl_PointSize = clamp(0.11 * uPx / -mv.z, 1.5, uPx * 0.022);',
          '}'
        ].join('\n'),
        fragmentShader: 'varying float vB; uniform float uA; void main(){ float d = length(gl_PointCoord - 0.5); float a = smoothstep(0.5, 0.0, d); gl_FragColor = vec4(vec3(1.25, 1.35, 0.5) * a * a * vB * uA, 1.0); }'
      });
      var pts = new T.Points(g, m);
      pts.frustumCulled = false;
      scene.add(pts);
    })();

    // ----------------------------------------------------------- snowfall
    var snowU = { uTime: PW.U.uTime, uPx: { value: 600 }, uCol: { value: new T.Color(1, 1, 1) }, uA: { value: 1 } };
    (function () {
      var n = 700, pos = [], ph = [];
      for (var i = 0; i < n; i++) {
        var a = rnd() * PI * 2, r = Math.sqrt(rnd()) * 17;
        pos.push(Math.cos(a) * r, rnd() * 8, Math.sin(a) * r);
        ph.push(rnd() * 100);
      }
      var g = new T.BufferGeometry();
      g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
      g.setAttribute('aPh', new T.Float32BufferAttribute(ph, 1));
      var pts = new T.Points(g, new T.ShaderMaterial({
        uniforms: snowU, transparent: true, depthWrite: false,
        vertexShader: [
          'attribute float aPh; uniform float uTime; uniform float uPx; varying float vA;',
          'void main(){',
          '  vec3 p = position;',
          '  p.y = mod(p.y - uTime * (0.45 + fract(aPh) * 0.35), 8.0);',
          '  p.x += sin(uTime * 0.6 + aPh) * 0.35; p.z += cos(uTime * 0.47 + aPh * 1.7) * 0.35;',
          '  vA = smoothstep(0.0, 0.6, p.y) * smoothstep(8.0, 6.8, p.y);',
          '  vec4 mv = modelViewMatrix * vec4(p, 1.0);',
          '  gl_Position = projectionMatrix * mv;',
          '  gl_PointSize = clamp((0.05 + fract(aPh * 7.3) * 0.05) * uPx / -mv.z, 1.5, uPx * 0.03);',
          '}'
        ].join('\n'),
        fragmentShader: 'varying float vA; uniform vec3 uCol; uniform float uA; void main(){ float d = length(gl_PointCoord - 0.5); float a = smoothstep(0.5, 0.15, d) * vA * 0.9 * uA; gl_FragColor = vec4(uCol, a); }'
      }));
      pts.frustumCulled = false;
      scene.add(pts);
      self.snowPts = pts;
    })();

    // ---------------------------------------------------------------- sky
    var skyU = {
      uTop: { value: new T.Color() }, uHor: { value: new T.Color() }, uSunDir: { value: new T.Vector3(0, 1, 0) },
      uGlowCol: { value: new T.Color() }, uDiscCol: { value: new T.Color() }, uDiscCos: { value: 0.9985 },
      uStars: { value: 0 }, uTime: PW.U.uTime
    };
    var sky = new T.Mesh(new T.SphereGeometry(420, 32, 20), new T.ShaderMaterial({
      uniforms: skyU, side: T.BackSide, depthWrite: false, fog: false,
      vertexShader: 'varying vec3 vDir; void main(){ vDir = position; gl_Position = (projectionMatrix * modelViewMatrix * vec4(position, 1.0)).xyww; }',
      fragmentShader: [
        'varying vec3 vDir; uniform vec3 uTop; uniform vec3 uHor; uniform vec3 uSunDir; uniform vec3 uGlowCol; uniform vec3 uDiscCol;',
        'uniform float uDiscCos; uniform float uStars; uniform float uTime;',
        PW.NOISE_GLSL,
        'void main(){',
        '  vec3 d = normalize(vDir);',
        '  float h = d.y;',
        '  vec3 col = mix(uHor, uTop, pow(smoothstep(-0.03, 0.72, h), 0.75));',
        '  float sd = max(dot(d, uSunDir), 0.0);',
        '  col += uGlowCol * (pow(sd, 5.0) * 0.32 + pow(sd, 48.0) * 0.55);',
        '  col += uDiscCol * smoothstep(uDiscCos, uDiscCos + 0.0006, sd);',
        '  if (uStars > 0.003) {',
        '    vec3 p = d * 90.0; vec3 id = floor(p); vec3 f = fract(p) - 0.5;',
        '    float r = pwHash(id);',
        '    float s = step(0.955, r) * smoothstep(0.34, 0.0, length(f));',
        '    s *= 0.55 + 0.45 * sin(uTime * (0.8 + r * 2.5) + r * 60.0);',
        '    col += vec3(1.0, 0.96, 0.88) * s * uStars * (1.2 + 7.0 * pwHash(id + 9.0)) * smoothstep(0.02, 0.22, h);',
        '  }',
        '  gl_FragColor = vec4(col, 1.0);',
        '}'
      ].join('\n')
    }));
    sky.renderOrder = 50;          // drawn last at the far plane, so hidden sky costs nothing
    sky.frustumCulled = false;
    scene.add(sky);
    this.sky = sky;

    // -------------------------------------------------------------- water
    var waterU = T.UniformsUtils.merge([T.UniformsLib.fog, {
      uDeep: { value: new T.Color() }, uShallow: { value: new T.Color() }, uSkyTop: { value: new T.Color() }, uSkyHor: { value: new T.Color() },
      uSunDir: { value: new T.Vector3(0, 1, 0) }, uSunCol: { value: new T.Color() }, uFoam: { value: new T.Color() }
    }]);
    waterU.uTime = PW.U.uTime;
    var wgeo = new T.CircleGeometry(300, 72);
    wgeo.rotateX(-PI / 2);
    var water = new T.Mesh(wgeo, new T.ShaderMaterial({
      uniforms: waterU, fog: true,
      vertexShader: [
        'varying vec3 vW;',
        '#include <fog_pars_vertex>',
        'void main(){ vec4 wp = modelMatrix * vec4(position, 1.0); vW = wp.xyz; vec4 mvPosition = viewMatrix * wp; gl_Position = projectionMatrix * mvPosition;',
        '#include <fog_vertex>',
        '}'
      ].join('\n'),
      fragmentShader: [
        'uniform vec3 uDeep; uniform vec3 uShallow; uniform vec3 uSkyTop; uniform vec3 uSkyHor; uniform vec3 uSunDir; uniform vec3 uSunCol; uniform vec3 uFoam; uniform float uTime;',
        'varying vec3 vW;',
        '#include <fog_pars_fragment>',
        PW.NOISE_GLSL,
        'float edgeR(float th){ return 12.3 + 0.8 * cos(2.0 * (th + 0.7853982)) + 0.35 * sin(5.0 * th + 1.0) + 0.25 * sin(9.0 * th + 2.0); }',
        'float wh(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }',
        'float wn(vec2 x){ vec2 i = floor(x); vec2 f = fract(x); f = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);',
        '  return mix(mix(wh(i), wh(i + vec2(1.0, 0.0)), f.x), mix(wh(i + vec2(0.0, 1.0)), wh(i + vec2(1.0, 1.0)), f.x), f.y); }',
        'float wv(vec2 p, float t){ return wn(p * 0.9 + vec2(t * 0.12, t * 0.07)) + 0.5 * wn(p * 2.3 - vec2(t * 0.15, -t * 0.1)) + 0.22 * wn(p * 5.1 + vec2(-t * 0.2, t * 0.16)); }',
        'void main(){',
        '  vec2 p = vW.xz; float t = uTime;',
        '  vec3 V = normalize(cameraPosition - vW);',
        '  float dist = length(cameraPosition - vW);',
        '  float e = 0.22; float n0 = wv(p, t);',
        '  float chop = 0.75 / (1.0 + dist * 0.035);',
        '  vec3 N = normalize(vec3((n0 - wv(p + vec2(e, 0.0), t)) * chop, 1.0, (n0 - wv(p + vec2(0.0, e), t)) * chop));',
        '  float fres = pow(1.0 - max(dot(N, V), 0.0), 3.0);',
        '  vec3 R = reflect(-V, N);',
        '  vec3 skyc = mix(uSkyHor, uSkyTop, smoothstep(0.0, 0.7, R.y));',
        '  float th = atan(p.y, p.x); float r = length(p);',
        '  float shore = (-12.2 - 0.03 * p.y * p.y) - p.x;',
        '  vec3 base = mix(uShallow, uDeep, smoothstep(0.0, 2.8, shore));',
        '  vec3 col = mix(base, skyc, 0.2 + 0.8 * fres);',
        '  float sp = max(dot(R, uSunDir), 0.0);',
        '  col += uSunCol * (pow(sp, 220.0) * 3.2 + pow(sp, 20.0) * 0.12);',
        '  float foam = smoothstep(0.2, 0.0, abs(shore + 0.06 * sin(t * 0.8 + p.y * 1.3)));',
        '  col = mix(col, uFoam, foam * 0.5);',
        '  gl_FragColor = vec4(col, 1.0);',
        '  #include <fog_fragment>',
        '}'
      ].join('\n')
    }));
    water.position.y = WATER_Y;
    if (places.paddy) places.paddy.material = water.material;
    water.frustumCulled = false;
    scene.add(water);

    // ------------------------------------------------------------- lights
    var sun = new T.DirectionalLight(0xffffff, 3);
    sun.castShadow = true;
    var smap = opts.shadowSize || 2048;
    sun.shadow.mapSize.set(smap, smap);
    sun.shadow.camera.left = -17.5; sun.shadow.camera.right = 17.5; sun.shadow.camera.top = 17.5; sun.shadow.camera.bottom = -17.5;
    sun.shadow.camera.near = 5; sun.shadow.camera.far = 220;
    sun.shadow.bias = -0.0007;
    sun.shadow.normalBias = 0.03;
    sun.target.position.set(-2.5, 0, 0);
    scene.add(sun);
    scene.add(sun.target);
    var hemi = new T.HemisphereLight(0xffffff, 0xffffff, 1);
    scene.add(hemi);
    scene.fog = new T.FogExp2(0xffffff, 0.008);
    this.sun = sun;

    var _c = new T.Color(), _d = new T.Vector3(), _d2 = new T.Color();
    var warmOn = new T.Color(1.0, 0.66, 0.3), paper = new T.Color(0.86, 0.8, 0.66);

    /* e: one blended lighting keyframe (see CHAPTERS in main.js) */
    var sunDir = new T.Vector3(0, 1, 0);
    this.shadowAt = function (x, y, z, half) {
      sun.target.position.set(x, y, z);
      sun.position.copy(sunDir).multiplyScalar(90).add(sun.target.position);
      var sc = sun.shadow.camera;
      if (Math.abs(sc.right - half) > 0.5) { sc.left = -half; sc.right = half; sc.top = half; sc.bottom = -half; sc.updateProjectionMatrix(); }
    };
    this.setEnv = function (e) {
      PW.dirFromAzEl(e.sunAz, e.sunEl, _d);
      sunDir.copy(_d);
      sun.position.copy(_d).multiplyScalar(90).add(sun.target.position);
      sun.color.copy(e.sunCol); sun.intensity = e.sunI;
      hemi.color.copy(e.hemiS); hemi.groundColor.copy(e.hemiG); hemi.intensity = e.hemiI;
      scene.fog.color.copy(e.fog); scene.fog.density = e.fogD;
      skyU.uTop.value.copy(e.top); skyU.uHor.value.copy(e.hor); skyU.uSunDir.value.copy(_d);
      skyU.uGlowCol.value.copy(e.glowCol); skyU.uDiscCol.value.copy(e.discCol); skyU.uDiscCos.value = e.discCos;
      skyU.uStars.value = e.stars;
      waterU.uDeep.value.copy(e.deep); waterU.uShallow.value.copy(e.shallow);
      waterU.uSkyTop.value.copy(e.top); waterU.uSkyHor.value.copy(e.hor);
      waterU.uSunDir.value.copy(_d); waterU.uSunCol.value.copy(e.sunCol).multiplyScalar(e.glit);
      waterU.uFoam.value.copy(e.hemiS).multiplyScalar(0.3 + e.hemiI * 0.35);
      self.night = e.night;
      var on = e.lamps, amb = 0.22 + (1 - e.night) * 0.6;
      _c.copy(paper).multiplyScalar(amb).lerp(_d2.copy(warmOn).multiplyScalar(4.2), on);
      lampMat.color.copy(_c);
      lanternMat.color.copy(_c);
      redLampMat.color.setRGB(0.74, 0.15, 0.12).multiplyScalar(amb * 1.15).lerp(_d2.setRGB(3.6, 0.62, 0.3), on);
      places.setEnv(e, on, amb);
      snowU.uA.value = e.snow === undefined ? 1 : e.snow;
      sconces.forEach(function (s) { s.light.intensity = on * 4; s.glow.material.opacity = on * 0.5; });
      lantern.light.intensity = on * 3.2; lantern.glow.material.opacity = on * 0.5;
      filmU.uDay.value = 1 - smooth(on * 1.4);
      filmU.uGain.value = 1.25;
      filmU.uAmb.value.copy(e.hemiS).multiplyScalar(e.hemiI * 0.45).add(_d2.copy(e.sunCol).multiplyScalar(e.sunI * 0.12));
      beamU.uA.value = 0.025 + 0.2 * smooth(on * 1.3);
      lensFlare.material.opacity = 0.1 + 0.6 * on;
      self.filmOn = on;
      flyU.uA.value = 0;
      snowU.uCol.value.copy(e.hemiS).multiplyScalar(0.55 + e.hemiI * 0.5).add(_d2.copy(e.sunCol).multiplyScalar(e.sunI * 0.14)).add(_d2.copy(warmOn).multiplyScalar(on * 0.45));
    };

    this.update = function (dt, t, st) {
      for (var i = 0; i < self.spotList.length; i++) {
        var s = self.spotList[i];
        s.update(dt, t, pog.spot === s ? pog.w : 0, st);
      }
      if (hammock.wS > 0.9 && pog.spot === hammock && pog.w > 0.95) updateZzz(t, 1);
      drawZzz(t);
      // screen light flickers with the film
      var fl = 0.88 + 0.12 * Math.abs(Math.sin(Math.floor(t * 16) * 12.9898) * 43758.5453 % 1);
      screenLight.intensity = (self.filmOn || 0) * 26 * fl;
      clouds.rotation.y = t * 0.004;
      koi(t);
      skyLanterns(t, st.night);
      sky.position.copy(st.camera.position);
      places.update(dt, t, st);
      self.fade = places.fade;
      if (self.snowPts) { var sk = st.target ? 0.6 : 0, tg = st.target || st.camera.position; self.snowPts.position.set(lerp(st.camera.position.x, tg.x, sk), Math.max(0, Math.min(st.camera.position.y, tg.y) - 3.2), lerp(st.camera.position.z, tg.z, sk)); }
      flyU.uPx.value = st.px;
      snowU.uPx.value = st.px;
    };

    /* true when nothing solid lies between the subject (t) and the camera (c), and the camera itself is in the open */
    function inside(b, dx, dz, y, m) {
      if (y > b.h + m) return false;
      if (b.box) return Math.abs(dx * b.cs - dz * b.sn) < b.hw + m && Math.abs(dx * b.sn + dz * b.cs) < b.hd + m;
      var r = (b.cone ? b.r * clamp(1 - y / b.h, 0, 1) : b.r) + m;
      return dx * dx + dz * dz < r * r;
    }
    this.sightClear = function (tx, ty, tz, cx, cy, cz, line) {
      var bs = self.blockers, n = bs.length, len = Math.hypot(cx - tx, cy - ty, cz - tz);
      var steps = Math.max(5, Math.min(44, Math.ceil(len / 0.8)));
      for (var s = line ? 1 : steps; s <= steps; s++) {
        var k = s / steps;
        if (k * len < 1.3) continue;
        var x = tx + (cx - tx) * k, y = ty + (cy - ty) * k, z = tz + (cz - tz) * k, last = s === steps;
        var m = last ? 0.5 : 0.12;
        if (!last && y < Math.max(floorY(x, z), WATER_Y) + 0.12) return false;
        for (var i = 0; i < n; i++) {
          var b = bs[i];
          if (y > b.h + m) continue;
          var dx = x - b.x, dz = z - b.z;
          if (!last && inside(b, tx - b.x, tz - b.z, ty, 0.3)) continue;      // he is standing in or under it
          if (b.box) {
            if (Math.abs(dx * b.cs - dz * b.sn) < b.hw + m && Math.abs(dx * b.sn + dz * b.cs) < b.hd + m) return false;
          } else {
            var r = (b.cone ? b.r * clamp(1 - y / b.h, 0, 1) : b.r) + m;
            if (dx * dx + dz * dz < r * r) return false;
          }
        }
      }
      return true;
    };
    this.setShadowSize = function (n) {
      sun.shadow.mapSize.set(n, n);
      if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; }
    };
    this.WATER_Y = WATER_Y;
    this.lakeEdge = lakeEdge;
  };
})();
