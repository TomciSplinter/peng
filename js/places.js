/* The wider valley around the village green: the night market, the rice paddies,
   the sledging slope, the pine woods and the fireworks over the lake. */
(function () {
  'use strict';
  if (!window.THREE) return;
  var T = THREE, PW = window.PW;
  var clamp = PW.clamp, lerp = PW.lerp, smooth = PW.smooth, damp = PW.damp, M = PW.mat, tint = PW.tint, PI = Math.PI;
  var UP = new T.Vector3(0, 1, 0), XA = new T.Vector3(1, 0, 0);

  PW.buildPlaces = function (c) {
    var B = c.B, C = c.C, SNOW = c.SNOW, rnd = c.rnd, scene = c.scene, pog = c.pog, groundY = c.groundY, col = c.col;
    var blob = c.blob, cyl = c.cyl, box = c.box, rod = c.rodBetween, redLantern = c.redLantern, eaveRoof = c.eaveRoof, propMesh = c.propMesh;
    var KN0 = c.KNOLL;
    var WB = new PW.Builder();                       // things that glow warm after dark: windows, bulbs
    var warmMat = new T.MeshBasicMaterial({ color: 0xffffff });
    var dot = PW.softDot(64, 0.2);
    var out = { spots: [], fade: 0 };
    function at(base) { return function (l) { return base.clone().multiply(l); }; }
    function sprite(color, add) {
      var s = new T.Sprite(new T.SpriteMaterial({ map: dot, transparent: true, depthWrite: false, color: color, opacity: 0, blending: add ? T.AdditiveBlending : T.NormalBlending }));
      scene.add(s);
      return s;
    }
    function stick(color, r) {                       // a unit rod that can be stretched between two points
      var g = new T.CylinderGeometry(r, r, 1, 5, 1);
      g.translate(0, 0.5, 0);
      var m = new T.Mesh(g, new T.MeshLambertMaterial({ color: color }));
      m.visible = false;
      scene.add(m);
      return m;
    }
    var _sd = new T.Vector3();
    function span(m, a, b) {
      _sd.subVectors(b, a);
      var len = _sd.length();
      m.visible = len > 0.02;
      if (!m.visible) return;
      m.position.copy(a);
      m.quaternion.setFromUnitVectors(UP, _sd.multiplyScalar(1 / len));
      m.scale.set(1, len, 1);
    }
    function lanternString(p0, p1, n, sag, s) {
      var prev = null;
      for (var i = 0; i <= n; i++) {
        var k = i / n, pt = new T.Vector3().lerpVectors(p0, p1, k);
        pt.y -= sag * (1 - (2 * k - 1) * (2 * k - 1));
        if (prev) rod(B, prev, pt, 0.012, C.metal, { felt: 0.2 });
        if (i > 0 && i < n) redLantern(pt.x, pt.y - 0.2 * s, pt.z, s);
        prev = pt;
      }
    }
    function stool(x, z, yaw) {
      var gy = groundY(x, z), A = at(M(x, gy, z, 0, yaw || 0, 0));
      box(0.36, 0.05, 0.36, 0.02, A(M(0, 0.3, 0)), C.popRed, { felt: 0.25 });
      [[1, 1], [1, -1], [-1, 1], [-1, -1]].forEach(function (q) {
        cyl(0.022, 0.028, 0.3, 5, A(M(q[0] * 0.15, 0.15, q[1] * 0.15, q[1] * 0.1, 0, -q[0] * 0.1)), C.popRed, { felt: 0.25 });
      });
    }
    function table(x, z, w, d, h) {
      var gy = groundY(x, z);
      box(w, 0.05, d, 0.02, M(x, gy + h, z), C.woodPale, { felt: 0.3 });
      [[1, 1], [1, -1], [-1, 1], [-1, -1]].forEach(function (q) {
        cyl(0.02, 0.02, h, 5, M(x + q[0] * (w / 2 - 0.06), gy + h / 2, z + q[1] * (d / 2 - 0.06)), C.metal, { felt: 0.2 });
      });
      col(x - w / 2 + 0.2, z, 0.3, x + w / 2 - 0.2, z);
    }

    // =============================================================== the night market
    var steamPots = [], smokeAt = [], signMat = {};
    function house(x, z, yaw, w, d, h, o) {
      o = o || {};
      var gy = groundY(x, z), b = M(x, gy, z, 0, yaw, 0), A = at(b), dx = o.door || 0;
      box(w, h, d, 0.06, A(M(0, h / 2, 0)), tint(0xece7dc, rnd, 0.03), { felt: 0.5 });
      box(w + 0.08, 0.5, d + 0.08, 0.04, A(M(0, 0.25, 0)), 0x8f8a82, { felt: 0.6 });
      box(0.9, 1.5, 0.08, 0.03, A(M(dx, 0.75, d / 2 + 0.02)), C.woodDark, { felt: 0.3 });
      box(0.16, 1.2, 0.03, 0.01, A(M(dx - 0.62, 0.95, d / 2 + 0.05)), C.red, { felt: 0.4 });
      box(0.16, 1.2, 0.03, 0.01, A(M(dx + 0.62, 0.95, d / 2 + 0.05)), C.red, { felt: 0.4 });
      box(1.1, 0.22, 0.03, 0.01, A(M(dx, 1.68, d / 2 + 0.05)), C.red, { felt: 0.4 });
      (o.win || []).forEach(function (wx) {
        WB.add(PW.rbox(0.74, 0.74, 0.06, 0.02), A(M(wx, h * 0.62, d / 2 + 0.01)), 0xffffff);
        box(0.84, 0.06, 0.1, 0.02, A(M(wx, h * 0.62, d / 2 + 0.03)), C.woodDark, { felt: 0.3 });
        box(0.06, 0.84, 0.1, 0.02, A(M(wx, h * 0.62, d / 2 + 0.03)), C.woodDark, { felt: 0.3 });
        box(0.96, 0.07, 0.16, 0.02, A(M(wx, h * 0.62 - 0.44, d / 2 + 0.05)), SNOW);
      });
      eaveRoof(x, gy + h, z, yaw, w + 1.2, d + 1.2, o.rh || 1.3, true);
      var lp = new T.Vector3(dx + 0.95, 2.0, d / 2 + 0.4).applyMatrix4(b);
      redLantern(lp.x, lp.y, lp.z, 0.8, 0.22);
      var e1 = new T.Vector3(-(w - d) / 2, 0, 0).applyMatrix4(b), e2 = new T.Vector3((w - d) / 2, 0, 0).applyMatrix4(b);
      col(e1.x, e1.z, d / 2 + 0.15, e2.x, e2.z);
      c.blk({ box: true, x: x, z: z, hw: w / 2 + 0.6, hd: d / 2 + 0.6, cs: Math.cos(yaw), sn: Math.sin(yaw), h: h + (o.rh || 1.3) + 0.25 });
      function L(lx, ly, lz) { return new T.Vector3(lx, ly, lz).applyMatrix4(b); }
      var i2, q;
      // timber frame
      [-1, 1].forEach(function (s2) {
        box(0.17, h, 0.17, 0.03, A(M(s2 * (w / 2 - 0.03), h / 2, d / 2 - 0.02)), C.woodDark, { felt: 0.4 });
        box(0.17, h, 0.17, 0.03, A(M(s2 * (w / 2 - 0.03), h / 2, -d / 2 + 0.02)), C.woodDark, { felt: 0.4 });
      });
      box(w + 0.12, 0.17, 0.15, 0.03, A(M(0, h - 0.1, d / 2)), C.woodDark, { felt: 0.4 });
      box(0.15, 0.17, d + 0.12, 0.03, A(M(w / 2, h - 0.1, 0)), C.woodDark, { felt: 0.4 });
      box(0.15, 0.17, d + 0.12, 0.03, A(M(-w / 2, h - 0.1, 0)), C.woodDark, { felt: 0.4 });
      box(0.02, 1.46, 0.03, 0.005, A(M(dx, 0.75, d / 2 + 0.065)), 0x2a1c16, { felt: 0.3 });
      B.add(new T.TorusGeometry(0.05, 0.012, 5, 10), A(M(dx - 0.12, 0.85, d / 2 + 0.07)), C.gold, { felt: 0.2 });
      B.add(new T.TorusGeometry(0.05, 0.012, 5, 10), A(M(dx + 0.12, 0.85, d / 2 + 0.07)), C.gold, { felt: 0.2 });
      box(1.3, 0.12, 0.5, 0.03, A(M(dx, 0.06, d / 2 + 0.3)), 0x8f8a82, { felt: 0.6 });               // doorstep
      // icicles and soft lumps of snow along the eaves
      [1, -1].forEach(function (side) {
        for (i2 = 0; i2 < Math.round(w * 1.9); i2++) {
          var ix = -w / 2 - 0.45 + rnd() * (w + 0.9), il = 0.1 + rnd() * 0.26;
          B.add(new T.ConeGeometry(0.026, il, 5, 1), A(M(ix, h + 0.07 - il / 2, side * (d / 2 + 0.57), PI, 0, 0)), 0xeaf2fa, { felt: 0.1 });
        }
        for (i2 = 0; i2 < 4; i2++) {
          q = L(-w / 2 + (i2 + 0.5) * w / 4 + (rnd() - 0.5) * 0.5, h + 0.2, side * (d / 2 + 0.42));
          blob(q.x, q.y, q.z, 0.36 + rnd() * 0.3, 0.1 + rnd() * 0.05, 0.22, SNOW, { yaw: yaw, ws: 8, hs: 5 });
        }
      });
      // chillies and corn hung up to dry by the door
      [[dx - 1.0, 0xc8281e], [dx + 1.0, 0xe7b63a]].forEach(function (hc) {
        for (i2 = 0; i2 < 7; i2++) {
          q = L(hc[0] + (i2 % 2 ? 0.04 : -0.04), 1.7 - i2 * 0.085, d / 2 + 0.12);
          blob(q.x, q.y, q.z, 0.045, 0.062, 0.045, tint(hc[1], rnd, 0.08), { ws: 6, hs: 5, felt: 0.4 });
        }
      });
      if (o.smoke) {
        var cx = w * 0.24, cy = h + (o.rh || 1.3) * 0.62;
        box(0.5, 1.0, 0.5, 0.04, A(M(cx, cy, -d * 0.12)), 0x8f8a82, { felt: 0.7 });
        box(0.6, 0.1, 0.6, 0.04, A(M(cx, cy + 0.53, -d * 0.12)), SNOW);
        smokeAt.push(L(cx, cy + 0.65, -d * 0.12));
      }
      if (o.wood) {                                  // firewood stacked under the eaves
        for (i2 = 0; i2 < 21; i2++) {
          var wr = Math.floor(i2 / 7), wc = i2 % 7;
          cyl(0.075, 0.075, 0.55, 6, A(M(o.wood * (w / 2 + 0.36), 0.09 + wr * 0.14, -0.7 + wc * 0.155 + (wr % 2) * 0.07, 0, 0, PI / 2)), tint(wr === 2 ? C.woodPale : C.bark, rnd, 0.1), { felt: 0.6 });
        }
        box(0.62, 0.07, 1.2, 0.03, A(M(o.wood * (w / 2 + 0.36), 0.5, -0.2)), SNOW);
      }
      if (o.jars) [[0.0, 0.3], [0.5, 0.24], [0.2, 0.2]].forEach(function (j, k3) {
        q = L(o.jars + j[0] * (k3 ? 1 : 0), 0, d / 2 + 0.45 + (k3 === 2 ? 0.42 : 0));
        blob(q.x, q.y + j[1] * 1.05, q.z, j[1], j[1] * 1.1, j[1], tint(0x6b4a3a, rnd, 0.08), { ws: 10, hs: 8, felt: 0.25 });
        blob(q.x, q.y + j[1] * 2.1, q.z, j[1] * 0.55, 0.035, j[1] * 0.55, 0x8a2f26, { ws: 8, hs: 4, felt: 0.4 });
        blob(q.x, q.y + j[1] * 2.16, q.z, j[1] * 0.45, 0.04, j[1] * 0.45, SNOW, { ws: 8, hs: 4 });
      });
    }
    var SIGN = { tang: '糖', bao: '包', noodle: '麵', fruit: '果', lantern: '燈', tea: '茶' };
    function bird(x, y, z, yaw, col2) {
      var f = { x: Math.sin(yaw), z: Math.cos(yaw) };
      blob(x, y + 0.06, z, 0.06, 0.055, 0.085, col2 || 0x8a6a4e, { yaw: yaw, ws: 8, hs: 6 });
      blob(x + f.x * 0.05, y + 0.062, z + f.z * 0.05, 0.045, 0.04, 0.05, 0xd9c9ad, { yaw: yaw, ws: 7, hs: 5 });
      blob(x + f.x * 0.07, y + 0.12, z + f.z * 0.07, 0.042, 0.04, 0.042, col2 || 0x8a6a4e, { ws: 7, hs: 5 });
      B.add(new T.ConeGeometry(0.012, 0.035, 4, 1), M(x + f.x * 0.118, y + 0.118, z + f.z * 0.118, PI / 2, yaw, 0), 0x3d3a38, { felt: 0.2 });
      blob(x - f.x * 0.09, y + 0.07, z - f.z * 0.09, 0.02, 0.012, 0.06, 0x5e4838, { yaw: yaw, ws: 5, hs: 4 });
    }
    function stall(x, z, yaw, cA, cB, kind) {
      var gy = groundY(x, z), b = M(x, gy, z, 0, yaw, 0), A = at(b), i;
      for (i = 0; i < 6; i++) box(0.02, 0.8, 0.02, 0.004, A(M(-0.95 + i * 0.38, 0.43, 0.755)), 0x5a3d2a, { felt: 0.3 });
      var sg = new T.Mesh(new T.PlaneGeometry(0.5, 0.5), signMat[kind] || (signMat[kind] = new T.MeshLambertMaterial({ map: c.plate(96, 96, SIGN[kind], false) })));
      sg.position.copy(new T.Vector3(-1.52, 1.5, 0.78).applyMatrix4(b)); sg.rotation.y = yaw;
      scene.add(sg);
      box(0.56, 0.03, 0.03, 0.01, A(M(-1.4, 1.79, 0.76)), C.woodDark, { felt: 0.3 });
      function W(lx, ly, lz) { return new T.Vector3(lx, ly, lz).applyMatrix4(b); }
      [[-1.15, -0.6], [1.15, -0.6], [-1.15, 0.75], [1.15, 0.75]].forEach(function (p) {
        cyl(0.045, 0.05, 2.2, 6, A(M(p[0], 1.1, p[1])), C.woodDark, { felt: 0.3 });
      });
      box(2.3, 0.85, 0.7, 0.05, A(M(0, 0.43, 0.4)), tint(C.wood, rnd, 0.06), { felt: 0.4 });
      box(2.44, 0.06, 0.82, 0.02, A(M(0, 0.88, 0.4)), C.woodPale, { felt: 0.3 });
      for (i = 0; i < 7; i++) box(0.37, 0.05, 2.0, 0.02, A(M(-1.11 + i * 0.37, 2.22, 0.15, 0.2, 0, 0)), i % 2 ? cA : cB, { felt: 0.9 });
      box(2.5, 0.08, 1.3, 0.035, A(M(0, 2.33, -0.2, 0.2, 0, 0)), SNOW);
      for (i = 0; i < 6; i++) WB.add(PW.sphereGeo(6, 4), A(M(-1.0 + i * 0.4, 1.93, 1.1, 0, 0, 0, 0.05, 0.05, 0.05)), 0xffffff);
      var l1 = W(-1.3, 1.72, 1.1), l2 = W(1.3, 1.72, 1.1);
      redLantern(l1.x, l1.y, l1.z, 0.7, 0.2); redLantern(l2.x, l2.y, l2.z, 0.7, 0.2);
      var p, k;
      if (kind === 'noodle') {
        cyl(0.27, 0.24, 0.36, 12, A(M(-0.6, 1.09, 0.38)), 0x6d747a, { felt: 0.15 });
        p = W(-0.6, 1.3, 0.38); steamPots.push(p);
        for (i = 0; i < 5; i++) cyl(0.13, 0.08, 0.05, 10, A(M(0.35, 0.94 + i * 0.045, 0.42)), 0xf4f1e8, { felt: 0.2 });
        for (i = 0; i < 4; i++) cyl(0.13, 0.08, 0.05, 10, A(M(0.75, 0.94 + i * 0.045, 0.32)), 0xf4f1e8, { felt: 0.2 });
      } else if (kind === 'bao') {
        [-0.7, 0, 0.7].forEach(function (sx, j) {
          for (k = 0; k < 2 + (j % 2); k++) {
            cyl(0.22, 0.22, 0.1, 12, A(M(sx, 0.96 + k * 0.115, 0.4)), 0xcda968, { felt: 0.5 });
            cyl(0.228, 0.228, 0.025, 12, A(M(sx, 1.01 + k * 0.115, 0.4)), 0xa9824a, { felt: 0.5 });
          }
          var ty = 1.03 + (1 + (j % 2)) * 0.115;
          for (k = 0; k < 3; k++) { var q0 = W(sx + Math.cos(k * 2.094) * 0.1, ty, 0.4 + Math.sin(k * 2.094) * 0.1); blob(q0.x, q0.y, q0.z, 0.085, 0.07, 0.085, 0xf6f1e6, { ws: 8, hs: 6 }); }
        });
        p = W(0, 1.35, 0.4); steamPots.push(p);
      } else if (kind === 'fruit') {
        [-0.6, 0.55].forEach(function (sx) {
          box(0.95, 0.16, 0.6, 0.03, A(M(sx, 0.98, 0.4, 0.12, 0, 0)), C.woodPale, { felt: 0.4 });
          for (k = 0; k < 16; k++) {
            var q = W(sx - 0.34 + (k % 4) * 0.22 + (rnd() - 0.5) * 0.04, 1.1 + Math.floor(k / 8) * 0.1, 0.24 + (Math.floor(k / 4) % 2) * 0.24 + (rnd() - 0.5) * 0.04);
            blob(q.x, q.y, q.z, 0.085, 0.075, 0.085, sx < 0 ? tint(0xee8a2c, rnd, 0.08) : tint(0xc23a36, rnd, 0.08), { ws: 8, hs: 6, felt: 0.5 });
          }
        });
      } else if (kind === 'tang') {              // candied hawthorn on sticks
        cyl(0.2, 0.2, 0.5, 10, A(M(0, 1.16, 0.4)), 0xd8bf7c, { felt: 0.9 });
        for (i = 0; i < 9; i++) {
          var a = i / 9 * PI * 2, tl = 0.35 + (i % 3) * 0.14;
          var s0 = W(Math.cos(a) * 0.1, 1.38, 0.4 + Math.sin(a) * 0.1), s1 = W(Math.cos(a) * tl, 1.38 + 0.62, 0.4 + Math.sin(a) * tl);
          rod(B, s0, s1, 0.008, C.woodPale, { felt: 0.3 });
          for (k = 0; k < 5; k++) { var q2 = new T.Vector3().lerpVectors(s0, s1, 0.45 + k * 0.13); blob(q2.x, q2.y, q2.z, 0.05, 0.05, 0.05, 0xd2262b, { ws: 7, hs: 5, felt: 0.25 }); }
        }
      } else if (kind === 'lantern') {
        for (i = 0; i < 5; i++) { p = W(-0.9 + i * 0.45, 1.55 - (i % 2) * 0.22, 0.75); redLantern(p.x, p.y, p.z, 0.75, 0.3 + (i % 2) * 0.22); }
        for (i = 0; i < 4; i++) { p = W(-0.7 + i * 0.45, 1.0, 0.4); redLantern(p.x, p.y + 0.06, p.z, 0.55); }
      } else {                                   // tea
        for (i = 0; i < 3; i++) {
          p = W(-0.7 + i * 0.6, 1.06, 0.36);
          blob(p.x, p.y, p.z, 0.17, 0.145, 0.17, i === 1 ? 0x4c6fa5 : C.clay, { ws: 10, hs: 7, felt: 0.3 });
          blob(p.x, p.y + 0.15, p.z, 0.09, 0.03, 0.09, 0x7d4630, { ws: 8, hs: 4, felt: 0.3 });
        }
        for (i = 0; i < 5; i++) cyl(0.05, 0.036, 0.06, 8, A(M(0.55 + (i % 3) * 0.13, 0.94, 0.25 + Math.floor(i / 3) * 0.16)), 0xf4f1e8, { felt: 0.2 });
        p = W(-0.1, 1.3, 0.36); steamPots.push(p);
      }
      var e1 = W(-0.85, 0, 0.2), e2 = W(0.85, 0, 0.2);
      col(e1.x, e1.z, 0.72, e2.x, e2.z);
      var bc = W(0, 0, 0.15);
      c.blk({ box: true, x: bc.x, z: bc.z, hw: 1.4, hd: 1.2, cs: Math.cos(yaw), sn: Math.sin(yaw), h: 2.55 });
      // crates and a sack beside the stall
      var cr = W(1.75, 0, 0.1);
      box(0.5, 0.36, 0.42, 0.03, M(cr.x, gy + 0.18, cr.z, 0, yaw + 0.2, 0), tint(C.woodPale, rnd, 0.08), { felt: 0.5 });
      if (rnd() < 0.6) box(0.44, 0.32, 0.4, 0.03, M(cr.x + 0.03, gy + 0.52, cr.z, 0, yaw - 0.15, 0), tint(C.wood, rnd, 0.08), { felt: 0.5 });
      else blob(cr.x, gy + 0.56, cr.z, 0.26, 0.2, 0.22, 0xd8caa4, { ws: 9, hs: 7, felt: 1 });
    }

    var STZ = 20;
    // paving
    (function () {
      for (var i = 0; i < 16; i++) for (var j = 0; j < 3; j++) {
        var x = 10 + i * 2.0, z = STZ - 2.0 + j * 2.0;
        box(1.975, 0.06, 1.975, 0.03, M(x + (rnd() - 0.5) * 0.04, groundY(x, z) + 0.0 + rnd() * 0.012, z, 0, (rnd() - 0.5) * 0.02, 0), tint(0x9a988f, rnd, 0.06), { felt: 0.7 });
      }
    })();
    var awn = [[0xc23a36, 0xf1e6cf], [0x4c6fa5, 0xf1e6cf], [0xd7a84a, 0xb9302a], [0x4f8a8b, 0xf1e6cf], [0xb9302a, 0xe9c768], [0x6f8fb0, 0xf5f1e6]];
    [['tang', 13.2], ['bao', 17.6], ['noodle', 22.0], ['fruit', 26.4], ['lantern', 30.8], ['tea', 35.2]].forEach(function (s, i) {
      stall(s[1], 16.6, 0, awn[i][0], awn[i][1], s[0]);
    });
    stall(14.6, 23.6, PI, awn[4][0], awn[4][1], 'fruit');
    stall(30.2, 23.6, PI, awn[1][0], awn[1][1], 'bao');
    stall(35.0, 23.6, PI, awn[0][0], awn[0][1], 'lantern');
    house(13.4, 12.0, 0, 6.0, 4.0, 2.9, { door: -1.2, win: [1.4], smoke: 1, jars: 0.4 });
    house(20.6, 11.6, 0, 5.4, 4.0, 3.5, { door: 1.0, win: [-1.2], rh: 1.5 });
    house(27.6, 12.0, 0, 6.6, 4.2, 2.8, { door: 0, win: [-2.2, 2.2], smoke: 1, wood: 1 });
    house(34.8, 11.7, 0, 5.8, 4.0, 3.3, { door: -1.3, win: [1.3], rh: 1.45 });
    house(13.6, 28.0, PI, 5.2, 3.8, 2.9, { door: 0.9, win: [-1.2], wood: -1 });
    house(31.2, 28.2, PI, 6.2, 4.0, 3.2, { door: -1.4, win: [1.4], rh: 1.4, smoke: 1, jars: 0.2 });
    // gate at the west end of the street
    (function () {
      var x = 9.6, gy = groundY(x, STZ);
      [-2.5, 2.5].forEach(function (dz) {
        cyl(0.16, 0.18, 3.7, 10, M(x, gy + 1.85, STZ + dz), C.red, { felt: 0.4 });
        box(0.5, 0.3, 0.5, 0.05, M(x, gy + 0.15, STZ + dz), 0x8f8a82, { felt: 0.6 });
        redLantern(x, gy + 1.9, STZ + dz * 0.72, 0.95, 0.3);
        col(x, STZ + dz, 0.3);
      });
      box(0.26, 0.26, 6.0, 0.05, M(x, gy + 3.5, STZ), C.red, { felt: 0.4 });
      box(0.22, 0.22, 5.4, 0.05, M(x, gy + 2.3, STZ), C.red, { felt: 0.4 });
      box(0.1, 0.9, 5.0, 0.03, M(x, gy + 2.9, STZ), 0x2f4a5c, { felt: 0.5 });
      eaveRoof(x, gy + 3.63, STZ, PI / 2, 7.0, 1.5, 0.75, true);
      c.blk({ box: true, x: x, z: STZ, hw: 0.7, hd: 3.6, cs: 1, sn: 0, h: 4.7 });
      [-1, 1].forEach(function (s) {
        var m = new T.Mesh(new T.PlaneGeometry(0.62, 1.16), new T.MeshLambertMaterial({ map: c.plate(96, 180, '夜市', true) }));
        m.position.set(x + s * 0.07, gy + 2.9, STZ);
        m.rotation.y = s * PI / 2;
        scene.add(m);
      });
    })();
    // lanterns zig-zagging over the street
    (function () {
      var pts = [];
      for (var k = 0; k < 7; k++) {
        var x = 12.0 + k * 4.3, z = k % 2 ? 22.5 : 17.75, gy = groundY(x, z);
        cyl(0.04, 0.05, 3.3, 6, M(x, gy + 1.65, z), C.woodDark, { felt: 0.3 });
        col(x, z, 0.12);
        pts.push(new T.Vector3(x, gy + 3.25, z));
      }
      for (k = 0; k < 6; k++) lanternString(pts[k], pts[k + 1], 6, 0.5, 0.72);
    })();
    // somewhere to sit
    table(18.7, 19.5, 0.9, 0.6, 0.5); stool(18.1, 20.2, 0.3); stool(19.4, 20.25, -0.2); stool(18.7, 18.75, 0.1);
    table(25.6, 19.6, 0.9, 0.6, 0.5); stool(25.0, 20.3, 0.2); stool(26.3, 20.2, 0.5);
    table(21.0, 23.2, 0.9, 0.6, 0.5); stool(20.3, 23.5, 0.4); stool(21.6, 23.9, 0);
    c.plumTree(7.9, 16.2);
    c.plumTree(8.1, 24.2);
    c.bamboo(41.4, 14.6, 7, 1.15);
    c.bamboo(42.2, 25.4, 6, 1.1);
    c.bamboo(9.4, 29.6, 6, 1.05);

    // stone lamps along the lanes
    function stoneLamp(x, z) {
      var gy = groundY(x, z);
      box(0.42, 0.14, 0.42, 0.04, M(x, gy + 0.07, z), 0x8f8a82, { felt: 0.7 });
      cyl(0.085, 0.11, 0.72, 8, M(x, gy + 0.5, z), 0x9a968c, { felt: 0.7 });
      box(0.4, 0.07, 0.4, 0.03, M(x, gy + 0.88, z), 0x8f8a82, { felt: 0.7 });
      WB.add(PW.rbox(0.2, 0.24, 0.2, 0.03), M(x, gy + 1.03, z), 0xffffff);
      [[1, 1], [1, -1], [-1, 1], [-1, -1]].forEach(function (q) { box(0.05, 0.26, 0.05, 0.01, M(x + q[0] * 0.13, gy + 1.04, z + q[1] * 0.13), 0x8f8a82, { felt: 0.7 }); });
      var g = new T.CylinderGeometry(0.06, 0.34, 0.2, 4, 1); g.rotateY(PI / 4);
      B.add(g, M(x, gy + 1.27, z), 0x7d7a73, { felt: 0.7 });
      blob(x, gy + 1.36, z, 0.2, 0.07, 0.2, SNOW, { ws: 8, hs: 5 });
      col(x, z, 0.24);
    }
    [[-5.6, 2.6], [1.6, 4.2], [3.4, 10.9], [6.3, 16.2], [42.6, 21.4], [44.4, 26.6], [47.6, 29.2], [12.4, -11.2], [18.6, -15.4]].forEach(function (l) { stoneLamp(l[0], l[1]); });
    // a low bamboo fence between the lane and the fields
    (function () {
      for (var x = 34.6; x < 76.5; x += 1.3) cyl(0.035, 0.04, 0.8, 5, M(x, 0.4, 31.55, (rnd() - 0.5) * 0.08, 0, (rnd() - 0.5) * 0.08), tint(0xb7a05e, rnd, 0.08), { felt: 0.5 });
      [0.3, 0.6].forEach(function (y) { cyl(0.022, 0.022, 41.9, 5, M(55.55, y, 31.55, 0, 0, PI / 2), 0xa8914f, { felt: 0.5 }); });
    })();
    // sparrows keeping an eye on things
    bird(39.6, 0.62, 31.55, 2.6); bird(39.95, 0.62, 31.55, 3.4); bird(52.4, 0.62, 31.55, 0.4, 0x6f5a48);
    bird(9.6, groundY(9.6, 20) + 3.63, 18.3, -1.2); bird(20.3, 0.52, 23.2, 1.0, 0x6f5a48);
    // thin ice along the lake shore
    (function () {
      for (var i = 0; i < 20; i++) {
        var z = -24 + rnd() * 50, x = c.lakeEdge(z) - 1.4 - rnd() * 5.5, r = 0.5 + rnd() * 1.3;
        if (z > -1.5 && z < 4) continue;
        B.add(new T.CylinderGeometry(r, r * 0.96, 0.035, 9, 1), M(x, c.WATER_Y + 0.012, z, 0, rnd() * 3, 0, 1, 1, 0.6 + rnd() * 0.4), tint(0xdfe9f3, rnd, 0.03), { felt: 0.2 });
        if (i % 2) blob(x + r * 0.15, c.WATER_Y + 0.04, z, r * 0.45, 0.035, r * 0.3, SNOW, { ws: 8, hs: 4 });
      }
    })();

    // --- the noodles
    var NS = { x: 22.0, z: 18.85 }, NT = { x: 22.0, z: 19.62 };
    var gyN = groundY(NS.x, NS.z);
    stool(NS.x, NS.z, 0);
    table(NT.x, NT.z, 0.95, 0.62, 0.46);
    var bowlTop = new T.Vector3(NT.x, groundY(NT.x, NT.z) + 0.485 + 0.2, NT.z - 0.02);
    (function () {
      var by = groundY(NT.x, NT.z) + 0.485;
      var pts = [[0.001, 0], [0.15, 0], [0.19, 0.03], [0.33, 0.2], [0.34, 0.225], [0.31, 0.225], [0.17, 0.05], [0.001, 0.05]].map(function (q) { return new T.Vector2(q[0], q[1]); });
      B.add(new T.LatheGeometry(pts, 20), M(NT.x, by, NT.z), 0xf4f1e8, { felt: 0.2 });
      B.add(new T.TorusGeometry(0.325, 0.014, 5, 22), M(NT.x, by + 0.21, NT.z, PI / 2, 0, 0), 0x4c6fa5, { felt: 0.2 });
      B.add(new T.TorusGeometry(0.2, 0.012, 5, 18), M(NT.x, by + 0.05, NT.z, PI / 2, 0, 0), 0x4c6fa5, { felt: 0.2 });
      cyl(0.285, 0.26, 0.03, 18, M(NT.x, by + 0.17, NT.z), 0xc58a44, { felt: 0.15 });
      for (var i = 0; i < 9; i++) {
        var a = i * 0.7, r = 0.05 + (i % 3) * 0.045;
        B.add(new T.TorusGeometry(0.07 + (i % 2) * 0.03, 0.014, 5, 12), M(NT.x + Math.cos(a) * r, by + 0.19 + (i % 3) * 0.012, NT.z + Math.sin(a) * r, PI / 2 + (rnd() - 0.5) * 0.5, a, 0), tint(0xf0dfa0, rnd, 0.05), { felt: 0.4 });
      }
      blob(NT.x + 0.17, by + 0.2, NT.z + 0.08, 0.07, 0.03, 0.055, 0xfbf8ee, { ws: 8, hs: 5, felt: 0.3 });
      blob(NT.x + 0.17, by + 0.222, NT.z + 0.08, 0.035, 0.015, 0.03, 0xf0b23c, { ws: 6, hs: 4, felt: 0.3 });
      for (i = 0; i < 7; i++) blob(NT.x - 0.16 + rnd() * 0.14, by + 0.2, NT.z - 0.12 + rnd() * 0.24, 0.018, 0.01, 0.018, 0x7fb04f, { ws: 5, hs: 4 });
      blob(NT.x - 0.2, by + 0.2, NT.z + 0.13, 0.05, 0.012, 0.035, 0xb5533c, { ws: 6, hs: 4, yaw: 0.5 });
      cyl(0.045, 0.045, 0.14, 8, M(NT.x + 0.36, by + 0.07, NT.z - 0.2), C.popRed, { felt: 0.2 });       // chilli oil
    })();
    var noodles = (function () {
      var strands = [0, 1, 2].map(function () { return stick(0xf1dfa2, 0.011); });
      var chop = [stick(0x6a4a36, 0.008), stick(0x6a4a36, 0.008)];
      var steam = [0, 1, 2, 3].map(function () { return sprite(0xffffff); });
      var pSit = new T.Vector3(NS.x, gyN + 0.3, NS.z), qSit = new T.Quaternion();
      var _beak = new T.Vector3(), _h = new T.Vector3(), _a = new T.Vector3(), _b = new T.Vector3(), cyc = 0;
      return {
        id: 'noodles',
        approach: { x: NS.x - 1.25, z: NS.z + 0.15 }, approachYaw: PI / 2,
        focus: { x: NS.x, z: NS.z + 0.3, r: 1.3 },
        radius: 1.2, hop: 0.34, wS: 0, breathe: 1.3,
        settle: function (p, q) { p.copy(pSit); q.copy(qSit); },
        pose: function (p, t) {
          p.py = -0.2; p.lL = -1.25; p.lR = -1.36;
          p.aLx = -0.75; p.aLz = -0.2; p.aRx = -1.0; p.aRz = -0.3;
          if (cyc < 1.3) {                               // leans in for the next mouthful
            var k = Math.sin(PI * clamp(cyc / 1.3, 0, 1));
            p.pitch = 0.06 + 0.12 * k; p.hp = 0.02 + 0.14 * k; p.aRx = -1.25; p.eyes = 1.1; p.mouth = 0.2 * k;
          } else if (cyc < 3.3) {                        // slurp
            p.pitch = 0.02; p.hp = -0.2 + Math.sin(t * 17) * 0.02; p.aRx = -1.75; p.aRz = -0.42; p.mouth = 1; p.eyes = 1.2; p.ear = -0.25;
          } else {                                       // chews, very pleased
            p.pitch = 0; p.hp = -0.14 + Math.sin(t * 9) * 0.035; p.hr = Math.sin(t * 4.5) * 0.06; p.eyes = 0.3; p.mouth = 0.18 + 0.18 * Math.sin(t * 11);
            p.aRx = -0.9;
          }
          p.hy = Math.sin(t * 0.21) * 0.1; p.hat = -0.2;
        },
        update: function (dt, t, w, st) {
          this.wS = damp(this.wS, w, 4, dt);
          var on = this.wS > 0.9;
          cyc = on ? (cyc + dt) % 5.4 : 0;
          var i;
          if (on) {
            pog.head.updateWorldMatrix(true, false);
            _beak.set(0, 0.17, 0.5).applyMatrix4(pog.head.matrixWorld);
            pog.handR.getWorldPosition(_h);
            var a = smooth((cyc - 0.75) / 0.55), b = smooth((cyc - 1.85) / 1.35), vis = a > 0.02 && b < 0.98;
            for (i = 0; i < 3; i++) {
              _a.lerpVectors(bowlTop, _beak, b); _b.lerpVectors(bowlTop, _beak, a);
              _a.x += (i - 1) * 0.035 * (1 - b); _a.z += Math.sin(t * 13 + i * 2) * 0.012 * (1 - b);
              _b.x += (i - 1) * 0.012;
              if (vis) span(strands[i], _a, _b); else strands[i].visible = false;
            }
            _b.lerpVectors(bowlTop, _beak, 0.25 + 0.6 * a);
            for (i = 0; i < 2; i++) { _a.copy(_h); _a.y += 0.05; _b.x += i * 0.03; span(chop[i], _a, _b); }
          } else {
            for (i = 0; i < 3; i++) strands[i].visible = false;
            chop[0].visible = chop[1].visible = false;
          }
          for (i = 0; i < 4; i++) {
            var tau = (t * 0.2 + i / 4) % 1;
            steam[i].position.set(bowlTop.x + 0.12 + Math.sin(tau * 5 + i * 2) * 0.1 + tau * 0.25, bowlTop.y + 0.03 + tau * 0.75, bowlTop.z - 0.1 + Math.cos(tau * 4 + i) * 0.06);
            steam[i].scale.setScalar(0.18 + tau * 0.4);
            steam[i].material.opacity = Math.sin(PI * tau) * (0.13 + 0.15 * st.night);
          }
        }
      };
    })();
    var smoke = [];
    smokeAt.forEach(function (p) { for (var i = 0; i < 3; i++) smoke.push({ s: sprite(0xffffff), p: p, o: i / 3 + rnd() }); });
    // his footprints in the snow
    var NF = 46, fpI = 0, fpD = 0, fpSide = 1, fpX = 0, fpZ = 0;
    var fpGeo = new T.CircleGeometry(0.075, 8); fpGeo.rotateX(-PI / 2);
    var fpMat = new T.MeshBasicMaterial({ color: 0x9fb0c8, transparent: true, opacity: 0.5, depthWrite: false });
    var prints = new T.InstancedMesh(fpGeo, fpMat, NF);
    var _fm = new T.Matrix4(), _fq = new T.Quaternion(), _fs = new T.Vector3(), _fp = new T.Vector3();
    (function () { _fm.makeScale(0, 0, 0); for (var i = 0; i < NF; i++) prints.setMatrixAt(i, _fm); })();
    prints.frustumCulled = false; prints.renderOrder = 2;
    scene.add(prints);
    var potSteam = [];
    steamPots.forEach(function (p) { for (var i = 0; i < 2; i++) potSteam.push({ s: sprite(0xffffff), p: p, o: i / 2 + rnd() }); });
    var mkLights = [[22.5, 1.3, 21.4, 0xffb478], [29.5, 2.6, 20.2, 0xffa860], [15.5, 2.6, 20.2, 0xffa860]].map(function (l) {
      var pl = new T.PointLight(l[3], 0, 15, 1.5);
      pl.position.set(l[0], groundY(l[0], l[2]) + l[1], l[2]);
      scene.add(pl);
      return pl;
    });

    // ================================================================== the paddies
    var PAD = c.PAD;
    var paddyMat = new T.MeshBasicMaterial({ color: 0x9fc0d0 });
    var mist = [];
    (function () {
      var geos = [], i, j, k;
      var cw = 9.4, cd = 10.1, sx = 10.2, sz = 10.9;
      for (i = 0; i < 4; i++) for (j = 0; j < 3; j++) {
        var x0 = PAD.x0 + 1 + i * sx, z0 = PAD.z0 + 1 + j * sz;
        var g = new T.PlaneGeometry(cw, cd);
        g.rotateX(-PI / 2);
        g.translate(x0 + cw / 2, 0.05, z0 + cd / 2);
        geos.push(g);
        for (k = 0; k < 72; k++) {                     // rice in rows
          var rx = x0 + 0.6 + (k % 9) * 1.03 + (rnd() - 0.5) * 0.14, rz = z0 + 0.7 + Math.floor(k / 9) * 1.24 + (rnd() - 0.5) * 0.14;
          for (var n = 0; n < 4; n++) {
            var a = rnd() * 6.28;
            B.add(new T.ConeGeometry(0.055, 0.78, 4, 1), M(rx + Math.cos(a) * 0.07, 0.42, rz + Math.sin(a) * 0.07, 0.16 + rnd() * 0.22, a, 0), tint(0x8fc653, rnd, 0.1),
              { sway: function (v, l) { return (l.y + 0.39) * 1.3; } });
          }
        }
      }
      var pos = [], nor = [], idx = [], off = 0;
      geos.forEach(function (g2) {
        var P = g2.attributes.position, I = g2.index;
        for (var q = 0; q < P.count; q++) { pos.push(P.getX(q), P.getY(q), P.getZ(q)); nor.push(0, 1, 0); }
        for (q = 0; q < I.count; q++) idx.push(I.getX(q) + off);
        off += P.count;
      });
      var mg = new T.BufferGeometry();
      mg.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
      mg.setAttribute('normal', new T.Float32BufferAttribute(nor, 3));
      mg.setIndex(idx);
      out.paddy = new T.Mesh(mg, paddyMat);
      scene.add(out.paddy);
      // dikes between the fields
      for (i = 0; i <= 4; i++) box(0.9, 0.3, 3 * sz + 0.9, 0.12, M(PAD.x0 + 0.6 + i * sx, 0.02, PAD.z0 + 0.6 + 1.5 * sz), tint(0x7c9a52, rnd, 0.05), { felt: 1 });
      for (j = 0; j <= 3; j++) box(4 * sx + 0.9, 0.3, 0.9, 0.12, M(PAD.x0 + 0.6 + 2 * sx, 0.02, PAD.z0 + 0.6 + j * sz), tint(0x7c9a52, rnd, 0.05), { felt: 1 });
      // the lane along the top of the fields
      box(50, 0.05, 1.7, 0.02, M(53, 0.012, 30.3), 0xb39d78, { felt: 0.9 });
      // a scarecrow in a straw hat
      var sxp = 50.2, szp = 38.4;
      cyl(0.035, 0.04, 1.7, 6, M(sxp, 0.85, szp), C.woodDark, { felt: 0.4 });
      cyl(0.03, 0.03, 1.3, 6, M(sxp, 1.25, szp, 0, 0, PI / 2), C.woodDark, { felt: 0.4 });
      blob(sxp, 1.56, szp, 0.17, 0.18, 0.17, 0xe8dcc0, { ws: 10, hs: 8 });
      B.add(new T.ConeGeometry(0.42, 0.22, 14, 1), M(sxp, 1.8, szp), 0xd8bf7c, { felt: 0.9 });
      box(0.5, 0.5, 0.12, 0.05, M(sxp, 1.12, szp), 0x4c6fa5);
      B.add(new T.TorusGeometry(0.14, 0.04, 6, 12), M(sxp, 1.4, szp, PI / 2, 0, 0), C.popRed);
      for (i = 0; i < 6; i++) {
        var s = sprite(0xffffff);
        s.position.set(44 + rnd() * 30, 1.6 + rnd() * 1.2, 52 + rnd() * 22);
        s.scale.set(22 + rnd() * 12, 3.2 + rnd() * 1.6, 1);
        mist.push(s);
      }
      // karst peaks beyond the fields
      [[96, 58, 9, 40], [86, 86, 11, 52], [66, 100, 8, 36], [110, 34, 10, 46], [46, 106, 9, 44], [114, 80, 12, 58], [100, 108, 10, 40], [78, 118, 12, 50]].forEach(function (k2) {
        blob(k2[0], 2, k2[1], k2[2], k2[3], k2[2] * (0.8 + rnd() * 0.4), tint(0x5b7b6c, rnd, 0.08), { ws: 10, hs: 8 });
        blob(k2[0], 2 + k2[3] * 0.64, k2[1], k2[2] * 0.58, k2[3] * 0.38, k2[2] * 0.58, SNOW, { ws: 10, hs: 6 });
      });
      [[33, 31.4, 1.4], [79.5, 40, 1.9], [80.5, 55, 1.6], [64, 68.6, 1.8], [44, 69, 1.5], [30.5, 52, 1.7]].forEach(function (p) { c.pine(p[0], p[1], p[2]); });
    })();
    // --- the bicycle
    var BK = { x: 44.0, z: 30.35 };
    var basket = (function () {
      var gy = groundY(BK.x, BK.z), b = M(BK.x, gy, BK.z, 0, -PI / 2, 0.05);
      var A = at(b);
      function W(x, y, z) { return new T.Vector3(x, y, z).applyMatrix4(b); }
      var fr = 0x4f8a8b, R = 0.36;
      [-0.58, 0.58].forEach(function (wz) {
        B.add(new T.TorusGeometry(R - 0.03, 0.032, 6, 22), A(M(0, R, wz, 0, PI / 2, 0)), 0x34363a, { felt: 0.3 });
        B.add(new T.TorusGeometry(R - 0.07, 0.012, 4, 20), A(M(0, R, wz, 0, PI / 2, 0)), 0xb9bcc0, { felt: 0.1 });
        for (var k = 0; k < 6; k++) cyl(0.005, 0.005, (R - 0.07) * 2, 3, A(M(0, R, wz, k * PI / 6, 0, 0)), 0xb9bcc0, { felt: 0.1 });
        blob.apply(null, (function () { var q = W(0, R, wz); return [q.x, q.y, q.z, 0.05, 0.05, 0.05, 0x6d747a, { ws: 6, hs: 5, felt: 0.1 }]; })());
      });
      var rr = W(0, R, -0.58), bb = W(0, 0.32, -0.1), st = W(0, 0.9, -0.32), hd = W(0, 0.92, 0.36), ff = W(0, R, 0.58), hb = W(0, 1.1, 0.3);
      [[rr, bb], [bb, st], [st, rr], [bb, hd], [st, hd], [hd, ff], [hd, hb]].forEach(function (p) { rod(B, p[0], p[1], 0.026, fr, { felt: 0.25 }); });
      rod(B, W(-0.3, 1.1, 0.26), W(0.3, 1.1, 0.26), 0.02, 0xb9bcc0, { felt: 0.1 });
      [-0.3, 0.3].forEach(function (hx) { var q = W(hx, 1.1, 0.26); blob(q.x, q.y, q.z, 0.045, 0.045, 0.045, 0x4a3a34, { ws: 6, hs: 5 }); });
      var se = W(0, 0.96, -0.36); blob(se.x, se.y, se.z, 0.19, 0.05, 0.11, 0x6a4a36, { ws: 8, hs: 5, felt: 0.4 });
      rod(B, bb, W(0.24, 0.0, -0.3), 0.014, 0x6d747a, { felt: 0.1 });
      B.add(new T.TorusGeometry(R + 0.02, 0.022, 4, 12, PI), A(M(0, R, -0.58, 0, PI / 2, 0)), fr, { felt: 0.25 });
      // the basket
      var bz = 0.86, by = 0.78;
      var pts = [[0.001, 0], [0.42, 0], [0.54, 0.52], [0.575, 0.52], [0.575, 0.565], [0.52, 0.565], [0.4, 0.05], [0.001, 0.05]].map(function (q) { return new T.Vector2(q[0], q[1]); });
      B.add(new T.LatheGeometry(pts, 18), A(M(0, by, bz)), 0xba8b52, { felt: 0.95 });
      [0.12, 0.27, 0.42].forEach(function (h, k) { B.add(new T.TorusGeometry(0.435 + h * 0.23, 0.018, 4, 20), A(M(0, by + h, bz, PI / 2, 0, 0)), k % 2 ? 0xa2743f : 0x8d6435, { felt: 0.9 }); });
      rod(B, hd, W(0, by, bz - 0.2), 0.016, 0x6d747a, { felt: 0.1 });
      rod(B, ff, W(0, by, bz + 0.1), 0.012, 0x6d747a, { felt: 0.1 });
      col(BK.x - 0.7, BK.z, 0.4, BK.x + 0.6, BK.z);
      var pIn = W(0, by + 0.06, bz), qIn = new T.Quaternion().setFromAxisAngle(UP, -2.3);
      return {
        id: 'basket',
        approach: { x: pIn.x - 0.25, z: pIn.z - 1.35 }, approachYaw: 0,
        focus: { x: BK.x - 0.3, z: BK.z, r: 1.5 },
        radius: 1.4, hop: 0.95, wS: 0, breathe: 1.3,
        settle: function (p, q) { p.copy(pIn); q.copy(qIn); },
        pose: function (p, t) {
          p.py = -0.1; p.lL = -0.5; p.lR = -0.56;
          p.aLx = -0.4; p.aRx = -0.4; p.aLz = 1.05; p.aRz = 1.05;
          p.hy = Math.sin(t * 0.3) * 0.5 + Math.sin(t * 0.11) * 0.2;
          p.hp = -0.12 + Math.sin(t * 0.23) * 0.1;
          p.roll = Math.sin(t * 0.8) * 0.03;
          p.eyes = 1.05; p.mouth = 0.25 + 0.25 * smooth(Math.sin(t * 0.37) * 2);
          p.ear = -0.15;
        },
        update: function (dt, t, w) { this.wS = damp(this.wS, w, 4, dt); }
      };
    })();

    // ==================================================================== the slope
    var HC = c.HILLC, hl = Math.hypot(HC.x, HC.z);
    var DIR = { x: -HC.x / hl, z: -HC.z / hl };
    var S0 = { x: HC.x + DIR.x * 13, z: HC.z + DIR.z * 13 }, RL = 21;
    var S1 = { x: S0.x + DIR.x * RL, z: S0.z + DIR.z * RL };
    function runAt(al, la) { return { x: S0.x + DIR.x * al - DIR.z * la, z: S0.z + DIR.z * al + DIR.x * la }; }
    (function () {
      var i, p;
      for (i = 0; i <= 5; i++) [-2.4, 2.4].forEach(function (la, k) {
        p = runAt(i * 4.2, la);
        var gy = groundY(p.x, p.z);
        cyl(0.02, 0.025, 1.2, 5, M(p.x, gy + 0.6, p.z), C.woodDark, { felt: 0.3 });
        B.add(new T.ConeGeometry(0.13, 0.36, 3, 1), M(p.x + DIR.x * 0.18, gy + 1.05, p.z + DIR.z * 0.18, 0, Math.atan2(DIR.x, DIR.z) - PI / 2, PI / 2, 1, 1, 0.15), (i + k) % 2 ? C.popRed : C.butter, { sway: 0.5 });
      });
      for (i = 0; i < 9; i++) [-1, 1].forEach(function (s) {
        p = runAt(-4 + i * 3.6 + rnd() * 1.6, s * (6.5 + rnd() * 5.5));
        c.pine(p.x, p.z, 1.3 + rnd() * 1.1);
      });
      // a snowman waits at the bottom
      p = runAt(RL + 1.2, -3.4);
      var x = p.x, z = p.z, gy2 = groundY(x, z);
      blob(x, gy2 + 0.42, z, 0.52, 0.47, 0.52, SNOW, { ws: 14, hs: 10 });
      blob(x, gy2 + 1.1, z, 0.36, 0.34, 0.36, SNOW, { ws: 14, hs: 10 });
      blob(x, gy2 + 1.6, z, 0.26, 0.25, 0.26, SNOW, { ws: 14, hs: 10 });
      B.add(new T.ConeGeometry(0.3, 0.16, 12, 1), M(x, gy2 + 1.9, z), 0xd8bf7c, { felt: 0.9 });
      B.add(new T.TorusGeometry(0.23, 0.06, 6, 14), M(x, gy2 + 1.38, z, PI / 2, 0, 0), C.popRed);
      col(x, z, 0.5);
      // a little wooden sign at the top
      p = runAt(-1.4, 2.2);
      cyl(0.04, 0.05, 1.3, 6, M(p.x, groundY(p.x, p.z) + 0.65, p.z), C.woodDark, { felt: 0.3 });
      redLantern(p.x, groundY(p.x, p.z) + 1.45, p.z, 0.8);
      col(p.x, p.z, 0.15);
    })();
    var slide = (function () {
      var yawDown = Math.atan2(DIR.x, DIR.z), yawCam = yawDown - 0.55;
      var tau = 0, u = 0, k = 0, speed = 0, cheer = 0, yaw = yawDown;
      var spray = [0, 1, 2, 3, 4].map(function () { return sprite(0xffffff); });
      var _q1 = new T.Quaternion(), _q2 = new T.Quaternion(), _p = new T.Vector3();
      function place(p, q) {
        var x = S0.x + DIR.x * RL * u, z = S0.z + DIR.z * RL * u;
        var g0 = groundY(x - DIR.x * 0.4, z - DIR.z * 0.4), g1 = groundY(x + DIR.x * 0.4, z + DIR.z * 0.4);
        var al = Math.atan2(g0 - g1, 0.8);
        p.set(x, groundY(x, z) + 0.3 * k, z);
        _q1.setFromAxisAngle(UP, yaw);
        _q2.setFromAxisAngle(XA, k * (1.34 + al));
        q.copy(_q1).multiply(_q2);
      }
      var top = runAt(-0.2, 1.6);
      return {
        id: 'slide', track: true,
        approach: { x: top.x, z: top.z }, approachYaw: yawDown + 1.2,
        focus: { x: S0.x, z: S0.z, r: 1.6 },
        radius: 1.3, hop: 0.3, wS: 0, breathe: 1.3,
        settle: place,
        pose: function (p, t) {
          if (k > 0.5) {                               // on his belly, flippers back, shouting all the way down
            p.aLx = 0.5; p.aRx = 0.5; p.aLz = 1.25 + Math.sin(t * 9) * 0.1; p.aRz = 1.25 - Math.sin(t * 9) * 0.1;
            p.lL = 0.5 + Math.sin(t * 8) * 0.12; p.lR = 0.5 - Math.sin(t * 8) * 0.12;
            p.hp = -1.45; p.mouth = 1; p.eyes = 0.32; p.ear = -0.4; p.hat = -0.3;
            p.roll = Math.sin(t * 2.3) * 0.07;
          } else if (cheer > 0.05) {                   // that was brilliant
            p.aLz = 2.3 + Math.sin(t * 12) * 0.25; p.aRz = 2.3 - Math.sin(t * 12) * 0.25;
            p.py = Math.abs(Math.sin(t * 6)) * 0.12; p.hp = -0.3; p.mouth = 0.8; p.eyes = 0.35;
          } else {                                     // a wiggle at the top before he goes
            p.aLz = 0.6 + Math.sin(t * 7) * 0.2; p.aRz = 0.6 - Math.sin(t * 7) * 0.2;
            p.pitch = 0.18; p.hp = 0.12; p.eyes = 1.15; p.mouth = 0.3;
            p.roll = Math.sin(t * 7) * 0.06;
          }
        },
        update: function (dt, t, w) {
          this.wS = damp(this.wS, w, 4, dt);
          var pu = u, i;
          if (w > 0.97) tau += dt; else tau = 0;
          var sl = clamp((tau - 1.9) / 5.2, 0, 1);
          u = lerp(sl * sl, smooth(sl), 0.6);
          k = smooth((tau - 1.3) / 0.6) * (1 - smooth((tau - 7.5) / 0.7));
          cheer = smooth((tau - 8.1) / 0.3) * (1 - smooth((tau - 10.4) / 0.3));
          yaw = lerp(yawDown, yawCam, smooth((tau - 7.6) / 0.8));
          out.fade = tau > 10.3 ? smooth((tau - 10.3) / 0.45) : smooth((0.5 - tau) / 0.45) * (w > 0.97 && tau > 0 && this.looped ? 1 : 0);
          if (tau > 10.8) { tau = 0; this.looped = true; u = 0; k = 0; }
          if (w < 0.5) this.looped = false;
          speed = dt > 0 ? damp(speed, (u - pu) * RL / dt, 8, dt) : speed;
          var sp = clamp(speed / 5, 0, 1) * (w > 0.9 ? 1 : 0);
          place(_p, _q1);
          for (i = 0; i < 5; i++) {
            var ph = (t * 2.2 + i / 5) % 1;
            spray[i].position.set(_p.x - DIR.x * (0.2 + ph * 1.5) + Math.sin(i * 2.4) * 0.3 * ph, _p.y + 0.1 + ph * 0.5, _p.z - DIR.z * (0.2 + ph * 1.5) + Math.cos(i * 2.4) * 0.3 * ph);
            spray[i].scale.setScalar(0.35 + ph * 0.9);
            spray[i].material.opacity = Math.sin(PI * ph) * 0.55 * sp;
          }
        }
      };
    })();

    // ================================================================= the hamlet
    function well(x, z) {
      var gy = groundY(x, z);
      cyl(0.62, 0.68, 0.62, 12, M(x, gy + 0.31, z), 0x9a968c, { felt: 0.7 });
      cyl(0.5, 0.5, 0.04, 12, M(x, gy + 0.5, z), 0x24323c, { felt: 0.1, mat: 10 });
      [-0.72, 0.72].forEach(function (dx) { cyl(0.05, 0.06, 1.7, 6, M(x + dx, gy + 0.85, z), C.woodDark, { felt: 0.3 }); });
      cyl(0.045, 0.045, 1.5, 6, M(x, gy + 1.45, z, 0, 0, PI / 2), C.wood, { felt: 0.3 });
      cyl(0.008, 0.008, 0.5, 4, M(x + 0.1, gy + 1.2, z), 0x6d747a, { felt: 0.1 });
      cyl(0.12, 0.095, 0.17, 9, M(x + 0.1, gy + 0.92, z), C.woodPale, { felt: 0.4 });
      eaveRoof(x, gy + 1.68, z, 0, 2.1, 1.5, 0.5, true);
      col(x, z, 0.8); c.blk({ x: x, z: z, r: 1.15, h: 2.4 });
    }
    function barrel(x, z, s) {
      var gy = groundY(x, z);
      cyl(0.24 * s, 0.21 * s, 0.62 * s, 10, M(x, gy + 0.31 * s, z), tint(C.wood, rnd, 0.06), { felt: 0.4 });
      blob(x, gy + 0.31 * s, z, 0.265 * s, 0.26 * s, 0.265 * s, tint(C.wood, rnd, 0.06), { ws: 10, hs: 6, felt: 0.4 });
      [0.14, 0.48].forEach(function (h) { B.add(new T.TorusGeometry(0.245 * s, 0.014, 4, 12), M(x, gy + h * s, z, PI / 2, 0, 0), 0x3b3a3d, { felt: 0.1 }); });
      blob(x, gy + 0.63 * s, z, 0.22 * s, 0.05, 0.22 * s, SNOW, { ws: 8, hs: 4 });
      col(x, z, 0.28 * s);
    }
    function cart(x, z, yaw) {
      var gy = groundY(x, z), b = M(x, gy, z, 0, yaw, 0), A = at(b);
      function W(lx, ly, lz) { return new T.Vector3(lx, ly, lz).applyMatrix4(b); }
      box(1.4, 0.08, 0.86, 0.02, A(M(0, 0.5, 0)), C.woodPale, { felt: 0.4 });
      [-0.43, 0.43].forEach(function (dz) {
        box(1.4, 0.3, 0.05, 0.015, A(M(0, 0.68, dz)), C.wood, { felt: 0.4 });
        B.add(new T.TorusGeometry(0.31, 0.035, 5, 16), A(M(-0.1, 0.34, dz * 1.16)), C.woodDark, { felt: 0.4 });
        for (var k = 0; k < 4; k++) cyl(0.014, 0.014, 0.6, 4, A(M(-0.1, 0.34, dz * 1.16, 0, 0, k * PI / 4)), C.woodDark, { felt: 0.4 });
        rod(B, W(0.7, 0.52, dz * 0.8), W(1.55, 0.72, dz * 0.8), 0.025, C.wood, { felt: 0.4 });
      });
      box(0.05, 0.3, 0.86, 0.015, A(M(-0.68, 0.68, 0)), C.wood, { felt: 0.4 });
      cyl(0.03, 0.03, 0.5, 5, A(M(1.1, 0.25, 0, 0, 0, 0.25)), C.woodDark, { felt: 0.4 });
      [[-0.3, 0.1, 0xd8caa4], [0.15, -0.12, 0xcdbf9a], [0.28, 0.2, 0xd8caa4]].forEach(function (sk) { var q = W(sk[0], 0.72, sk[1]); blob(q.x, q.y, q.z, 0.27, 0.19, 0.22, sk[2], { yaw: yaw + sk[0], ws: 9, hs: 7, mat: 6 }); });
      var q2 = W(-0.05, 0.93, 0.0); blob(q2.x, q2.y, q2.z, 0.42, 0.06, 0.3, SNOW, { yaw: yaw, ws: 8, hs: 4 });
      var e1 = W(-0.4, 0, 0), e2 = W(0.5, 0, 0); col(e1.x, e1.z, 0.55, e2.x, e2.z);
    }
    function boat(x, z, yaw) {
      var y = c.WATER_Y, b = M(x, y, z, 0, yaw, 0), A = at(b);
      function W(lx, ly, lz) { return new T.Vector3(lx, ly, lz).applyMatrix4(b); }
      B.add(PW.sphereGeo(14, 8), A(M(0, 0.1, 0, 0, 0, 0, 2.1, 0.42, 0.62)), C.woodDark, { felt: 0.5 });
      box(3.0, 0.05, 0.86, 0.02, A(M(0, 0.34, 0)), C.wood, { felt: 0.5 });
      B.add(PW.sphereGeo(12, 8), A(M(-0.3, 0.38, 0, 0, 0, 0, 0.85, 0.58, 0.5)), 0xba8b52, { felt: 0.9 });
      var q = W(-0.3, 0.97, 0); blob(q.x, q.y, q.z, 0.6, 0.07, 0.34, SNOW, { yaw: yaw, ws: 8, hs: 4 });
      rod(B, W(1.5, 0.34, 0), W(1.62, 1.25, 0), 0.02, C.woodDark, { felt: 0.4 });
      q = W(1.62, 1.08, 0.14); redLantern(q.x, q.y, q.z, 0.6);
      rod(B, W(-1.4, 0.4, 0.3), W(-2.6, 0.9, 0.9), 0.02, C.woodPale, { felt: 0.4 });
    }
    function sled(x, z, yaw) {
      var gy = groundY(x, z), A = at(M(x, gy, z, 0, yaw, 0));
      [-0.2, 0.2].forEach(function (dz) {
        box(1.15, 0.05, 0.045, 0.015, A(M(0, 0.03, dz)), C.woodDark, { felt: 0.4 });
        [-0.35, 0.35].forEach(function (dx) { box(0.04, 0.16, 0.04, 0.01, A(M(dx, 0.11, dz)), C.woodDark, { felt: 0.4 }); });
      });
      for (var k = 0; k < 6; k++) box(0.13, 0.025, 0.52, 0.01, A(M(-0.42 + k * 0.17, 0.2, 0)), tint(C.woodPale, rnd, 0.06), { felt: 0.4 });
    }
    function clothesline(x0, z0, x1, z1) {
      var p0 = new T.Vector3(x0, groundY(x0, z0) + 1.75, z0), p1 = new T.Vector3(x1, groundY(x1, z1) + 1.75, z1);
      cyl(0.04, 0.05, 1.8, 6, M(x0, p0.y - 0.87, z0), C.woodDark, { felt: 0.3 }); cyl(0.04, 0.05, 1.8, 6, M(x1, p1.y - 0.87, z1), C.woodDark, { felt: 0.3 });
      rod(B, p0, p1, 0.008, 0x3b3a3d, { felt: 0.1 });
      var yaw = Math.atan2(x1 - x0, z1 - z0) + PI / 2;
      [[0.2, 0xf1e6cf, 0.62], [0.42, 0x4c6fa5, 0.5], [0.62, 0xc23a36, 0.56], [0.82, 0xf5f1e6, 0.44]].forEach(function (k) {
        var q = new T.Vector3().lerpVectors(p0, p1, k[0]);
        box(0.5, k[2], 0.025, 0.01, M(q.x, q.y - k[2] / 2 - 0.02, q.z, 0, yaw, 0), k[1], { sway: 0.35 });
      });
      col(x0, z0, 0.12); col(x1, z1, 0.12);
    }
    house(4.2, 38.2, 0.2, 5.4, 3.8, 2.9, { door: -1.0, win: [1.3], smoke: 1, wood: 1 });
    house(11.6, 36.4, -0.08, 5.0, 3.8, 3.3, { door: 0.9, win: [-1.1], rh: 1.45, jars: -0.3 });
    house(18.8, 38.6, -0.25, 5.8, 4.0, 2.8, { door: 0, win: [-1.9, 1.9], smoke: 1 });
    house(6.6, 46.6, PI + 0.12, 5.2, 3.8, 3.0, { door: 1.0, win: [-1.2], wood: -1 });
    house(15.6, 46.8, PI - 0.15, 6.0, 4.0, 3.2, { door: -1.3, win: [1.4], rh: 1.4, smoke: 1, jars: 0.3 });
    well(11.4, 42.2);
    clothesline(1.4, 42.6, 5.2, 43.6);
    barrel(8.2, 40.2, 1); barrel(8.75, 40.5, 0.8); barrel(21.6, 41.4, 1); barrel(37.4, 18.4, 1); barrel(37.9, 18.0, 0.85); barrel(11.2, 22.9, 0.9);
    cart(32.8, 21.9, 0.5); cart(14.6, 41.4, -0.4);
    stoneLamp(10.3, 30.2); stoneLamp(12.9, 41.0);
    c.plumTree(8.8, 43.2); c.bamboo(21.8, 44.6, 6, 1.05); c.bamboo(-0.2, 40.4, 5, 1.0);
    boat(-25.5, 10.5, 0.6); boat(-27.5, -9.5, 2.2);
    (function () { var p = runAt(RL + 2.2, 2.6); sled(p.x, p.z, 0.9); })();
    // small things everywhere: dry grass through the snow, bare twigs, stones, drifts
    (function () {
      function open(x, z, pad) {
        if (!c.onLand(x, z, 1.6) || c.snowAt(x, z) < 0.6) return false;
        if (x > 9 && x < 41.5 && z > 16.8 && z < 23.4) return false;
        if (Math.hypot(x - KN0.x, z - KN0.z) < 2.6 || Math.hypot(x - 5.2, z + 5.2) < 4.8) return false;
        var cs = c.colliders;
        for (var i = 0; i < cs.length; i++) {
          var q = cs[i], abx = q.bx - q.ax, abz = q.bz - q.az, l2 = abx * abx + abz * abz;
          var t = l2 > 0 ? clamp(((x - q.ax) * abx + (z - q.az) * abz) / l2, 0, 1) : 0;
          if (Math.hypot(x - q.ax - abx * t, z - q.az - abz * t) < q.r + pad) return false;
        }
        return true;
      }
      function spread(n, pad, fn) {
        for (var k = 0, g = 0; k < n && g < n * 12; g++) {
          var a = rnd() * PI * 2, r = 2 + Math.pow(rnd(), 0.7) * 78, x = Math.cos(a) * r + 8, z = Math.sin(a) * r + 6;
          if (!open(x, z, pad)) continue;
          fn(x, z, groundY(x, z)); k++;
        }
      }
      spread(430, 0.25, function (x, z, gy) {
        for (var i = 0; i < 4; i++) {
          var a = rnd() * 6.28, h = 0.22 + rnd() * 0.22;
          B.add(new T.ConeGeometry(0.014, h, 3, 1), M(x + Math.cos(a) * 0.04, gy + h * 0.45, z + Math.sin(a) * 0.04, 0.25 + rnd() * 0.4, a, 0), tint(0xc9b17c, rnd, 0.1), { mat: 8, sway: function (v, l) { return (l.y + h / 2) * 2.2; } });
        }
      });
      spread(80, 0.5, function (x, z, gy) {
        var b0 = new T.Vector3(x, gy, z);
        for (var i = 0; i < 4; i++) {
          var a = rnd() * 6.28, l = 0.45 + rnd() * 0.5, tip = new T.Vector3(x + Math.cos(a) * l * 0.55, gy + l, z + Math.sin(a) * l * 0.55);
          rod(B, b0, tip, 0.012, 0x4a3a34, { felt: 0.8, sway: 0.2 });
          if (i < 2) blob(tip.x, tip.y, tip.z, 0.05, 0.03, 0.05, SNOW, { ws: 6, hs: 4 });
          else blob(tip.x, tip.y - 0.05, tip.z, 0.028, 0.028, 0.028, 0xc23a36, { ws: 5, hs: 4, mat: 10 });
        }
      });
      spread(46, 0.7, function (x, z, gy) {
        var s = 0.18 + rnd() * 0.3, yw = rnd() * 3;
        blob(x, gy + s * 0.25, z, s, s * 0.6, s * 0.8, tint(C.stone, rnd, 0.1), { yaw: yw, ws: 7, hs: 5, felt: 0.7 });
        blob(x, gy + s * 0.62, z, s * 0.8, s * 0.3, s * 0.65, SNOW, { yaw: yw, ws: 7, hs: 4 });
      });
      spread(90, 0.9, function (x, z, gy) {
        var r = 0.5 + rnd() * 1.1;
        blob(x, gy - 0.02, z, r, r * (0.2 + rnd() * 0.14), r * (0.6 + rnd() * 0.4), SNOW, { yaw: rnd() * 3, ws: 9, hs: 5 });
      });
    })();

    // ================================================================ the pine woods
    (function () {
      function free(x, z) {
        if (!c.onLand(x, z, 3)) return false;
        var r = Math.hypot(x, z);
        if (r < 17.5 || r > 100) return false;
        if (x > 6 && x < 45 && z > 7 && z < 33) return false;
        if (x > 25 && x < 82 && z > 23 && z < 71) return false;
        if (Math.hypot(x + 18.4, z - 26) < 9) return false;
        if (x > -1 && x < 24 && z > 32 && z < 51) return false;
        var kx = x - c.KNOLL.x, kz = z - c.KNOLL.z, kd = Math.hypot(kx, kz);
        if (kd < 60 && (-kx + kz) * 0.7071 > kd * 0.8) return false;
        var dx = x - S0.x, dz = z - S0.z, al = dx * DIR.x + dz * DIR.z, la = Math.abs(-dx * DIR.z + dz * DIR.x);
        if (al > -9 && al < RL + 12 && la < 6.5) return false;
        return true;
      }
      var n = 0, guard = 0;
      while (n < 74 && guard++ < 4000) {
        var a = rnd() * PI * 2, r = 18 + Math.pow(rnd(), 0.8) * 80;
        var x = Math.cos(a) * r, z = Math.sin(a) * r;
        if (!free(x, z)) continue;
        c.pine(x, z, 1.25 + rnd() * 1.5 + r * 0.008);
        n++;
      }
      // boulders under snow
      for (n = 0, guard = 0; n < 26 && guard++ < 900;) {
        a = rnd() * PI * 2; r = 18 + rnd() * 70; x = Math.cos(a) * r; z = Math.sin(a) * r;
        if (!free(x, z)) continue;
        var s = 0.5 + rnd() * 1.1, gy = groundY(x, z), yw = rnd() * 3;
        blob(x, gy + 0.1 * s, z, 0.7 * s, 0.45 * s, 0.56 * s, tint(C.stone, rnd, 0.1), { yaw: yw, ws: 8, hs: 6, felt: 0.7 });
        blob(x, gy + 0.33 * s, z, 0.6 * s, 0.26 * s, 0.48 * s, SNOW, { yaw: yw, ws: 8, hs: 6 });
        col(x, z, 0.55 * s);
        n++;
      }
    })();

    // ==================================================================== fireworks
    var NB = 8, PP = 110, fwU = { uTime: PW.U.uTime, uA: { value: 0 }, uPx: { value: 600 }, uMap: { value: dot } };
    var fwO = new Float32Array(NB * PP * 4), fwC = new Float32Array(NB * PP * 3), fwGeo = new T.BufferGeometry();
    (function () {
      var dir = new Float32Array(NB * PP * 3), rr = new Float32Array(NB * PP), fr = PW.rng(77);
      for (var i = 0; i < NB * PP; i++) {
        var z = fr() * 2 - 1, a = fr() * PI * 2, s = Math.sqrt(1 - z * z), sp = 0.75 + fr() * 0.3;
        dir[i * 3] = s * Math.cos(a) * sp; dir[i * 3 + 1] = z * sp; dir[i * 3 + 2] = s * Math.sin(a) * sp;
        rr[i] = fr();
        fwO[i * 4 + 3] = -100;
      }
      fwGeo.setAttribute('position', new T.BufferAttribute(dir, 3));
      fwGeo.setAttribute('aO', new T.BufferAttribute(fwO, 4));
      fwGeo.setAttribute('aC', new T.BufferAttribute(fwC, 3));
      fwGeo.setAttribute('aR', new T.BufferAttribute(rr, 1));
      var m = new T.ShaderMaterial({
        uniforms: fwU, transparent: true, depthWrite: false, blending: T.AdditiveBlending,
        vertexShader: [
          'attribute vec4 aO; attribute vec3 aC; attribute float aR;',
          'uniform float uTime; uniform float uA; uniform float uPx;',
          'varying vec4 vC;',
          'void main(){',
          '  float age = uTime - aO.w; float life = 2.2 + aR * 0.9;',
          '  float kk = clamp(age / life, 0.0, 1.0);',
          '  vec3 p = aO.xyz + position * 9.0 * (1.0 - exp(-2.4 * age)) - vec3(0.0, 0.55 * age * age, 0.0);',
          '  float al = (age > 0.0 && age < life) ? pow(1.0 - kk, 1.4) : 0.0;',
          '  al *= 0.65 + 0.35 * sin(uTime * 30.0 + aR * 40.0);',
          '  vC = vec4(aC, al * uA);',
          '  vec4 mv = modelViewMatrix * vec4(p, 1.0);',
          '  gl_Position = projectionMatrix * mv;',
          '  gl_PointSize = max(2.0, uPx * (0.42 + 0.26 * aR) / -mv.z);',
          '}'].join('\n'),
        fragmentShader: [
          'uniform sampler2D uMap; varying vec4 vC;',
          'void main(){ vec4 tx = texture2D(uMap, gl_PointCoord); float d = tx.a * tx.r; gl_FragColor = vec4(vC.rgb * vC.a * d, 1.0); }'].join('\n')
      });
      var pts = new T.Points(fwGeo, m);
      pts.frustumCulled = false;
      pts.renderOrder = 40;
      scene.add(pts);
    })();
    var fwNext = 0, fwI = 0, fire = 0;
    var fwCols = [[6.5, 1.4, 1.0], [6.0, 3.8, 1.0], [1.4, 4.6, 5.4], [5.4, 1.6, 4.2], [1.8, 5.4, 2.0], [6.2, 5.2, 3.0]];
    var KN = KN0;
    function launch(t) {
      var d = 44 + rnd() * 22, la = (rnd() - 0.5) * 30;
      var ox = KN.x - 0.7071 * d + 0.7071 * la, oz = KN.z + 0.7071 * d + 0.7071 * la, oy = 6.5 + rnd() * 8;
      var cc = fwCols[Math.floor(rnd() * fwCols.length)], c2 = rnd() < 0.4 ? fwCols[Math.floor(rnd() * fwCols.length)] : cc;
      for (var i = fwI * PP; i < (fwI + 1) * PP; i++) {
        fwO[i * 4] = ox; fwO[i * 4 + 1] = oy; fwO[i * 4 + 2] = oz; fwO[i * 4 + 3] = t;
        var q = i % 3 === 0 ? c2 : cc;
        fwC[i * 3] = q[0]; fwC[i * 3 + 1] = q[1]; fwC[i * 3 + 2] = q[2];
      }
      fwGeo.attributes.aO.needsUpdate = true; fwGeo.attributes.aC.needsUpdate = true;
      fwI = (fwI + 1) % NB;
    }

    out.spots = [basket, slide, noodles];
    out.warmMesh = new T.Mesh(WB.build(), warmMat);
    scene.add(out.warmMesh);
    var _w = new T.Color(), _w2 = new T.Color();
    out.setEnv = function (e, on, amb) {
      warmMat.color.setRGB(0.8, 0.74, 0.6).multiplyScalar(amb).lerp(_w.setRGB(4.4, 2.7, 1.15), on);
      mkLights[0].intensity = on * 13; mkLights[1].intensity = on * 12; mkLights[2].intensity = on * 12;
      paddyMat.color.copy(e.hor).lerp(e.top, 0.62).multiplyScalar(0.8);
      _w.copy(e.hemiS).multiplyScalar(0.5 + e.hemiI * 0.3).add(_w2.copy(e.sunCol).multiplyScalar(e.sunI * 0.1));
      var ma = (e.mist || 0) * 0.16;
      for (var i = 0; i < mist.length; i++) { mist[i].material.color.copy(_w); mist[i].material.opacity = ma; mist[i].visible = ma > 0.004; }
      fire = e.fire || 0;
      fwU.uA.value = smooth(fire * 1.5);
      _w.copy(e.hemiS).multiplyScalar(0.6 + e.hemiI * 0.4).add(_w2.setRGB(1.0, 0.7, 0.4).multiplyScalar(on * 0.6));
      for (i = 0; i < potSteam.length; i++) potSteam[i].s.material.color.copy(_w);
      for (i = 0; i < smoke.length; i++) smoke[i].s.material.color.copy(_w).multiplyScalar(0.8);
      fpMat.color.copy(e.hemiS).multiplyScalar(0.34 + e.hemiI * 0.2);
    };
    out.update = function (dt, t, st) {
      fwU.uPx.value = st.px;
      if (fire > 0.08 && t > fwNext) { launch(t); fwNext = t + 0.35 + rnd() * 1.1 / Math.max(fire, 0.3); }
      for (var i = 0; i < potSteam.length; i++) {
        var o = potSteam[i], tau = (t * 0.17 + o.o) % 1;
        o.s.position.set(o.p.x + Math.sin(tau * 5 + i) * 0.12, o.p.y + tau * 1.3, o.p.z);
        o.s.scale.setScalar(0.3 + tau * 0.7);
        o.s.material.opacity = Math.sin(PI * tau) * (0.12 + 0.2 * st.night);
      }
      for (i = 0; i < mist.length; i++) mist[i].position.x += Math.sin(t * 0.05 + i * 1.7) * dt * 0.25;
      for (i = 0; i < smoke.length; i++) {
        var sm2 = smoke[i], ta = (t * 0.09 + sm2.o) % 1;
        sm2.s.position.set(sm2.p.x + ta * 1.6 + Math.sin(ta * 6 + i) * 0.15, sm2.p.y + ta * 2.6, sm2.p.z + ta * 0.5);
        sm2.s.scale.setScalar(0.45 + ta * 1.5);
        sm2.s.material.opacity = Math.sin(PI * ta) * 0.3;
      }
      // footprints: one every short step while he is walking on snow
      var dxp = pog.x - fpX, dzp = pog.z - fpZ, dd = Math.hypot(dxp, dzp);
      fpX = pog.x; fpZ = pog.z;
      if (pog.state === 'free' && dd < 1 && !(pog.hopT > 0) && c.snowAt(pog.x, pog.z) > 0.6) {
        fpD += dd;
        if (fpD > 0.36) {
          fpD = 0; fpSide = -fpSide;
          var fx = pog.x + Math.cos(pog.yaw) * 0.1 * fpSide, fz = pog.z - Math.sin(pog.yaw) * 0.1 * fpSide;
          _fq.setFromAxisAngle(UP, pog.yaw + fpSide * 0.25);
          _fm.compose(_fp.set(fx, groundY(fx, fz) + 0.03, fz), _fq, _fs.set(1, 1, 1.45));
          prints.setMatrixAt(fpI, _fm); prints.instanceMatrix.needsUpdate = true;
          fpI = (fpI + 1) % NF;
        }
      }
    };
    return out;
  };
})();
