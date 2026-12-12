/* Pog's quiet day: shared helpers, felt materials, geometry builder.
   Everything hangs off window.PW so the other files can stay plain scripts. */
(function () {
  'use strict';
  if (!window.THREE) return;
  var T = THREE;
  var PW = (window.PW = window.PW || {});

  // ---------------------------------------------------------------- math
  PW.clamp = function (x, a, b) { return Math.min(b, Math.max(a, x)); };
  PW.lerp = function (a, b, t) { return a + (b - a) * t; };
  PW.smooth = function (t) { t = PW.clamp(t, 0, 1); return t * t * (3 - 2 * t); };
  PW.smoother = function (t) { t = PW.clamp(t, 0, 1); return t * t * t * (t * (t * 6 - 15) + 10); };
  PW.damp = function (cur, target, lambda, dt) { return cur + (target - cur) * (1 - Math.exp(-lambda * dt)); };
  PW.wrapAngle = function (a) { while (a > Math.PI) a -= Math.PI * 2; while (a < -Math.PI) a += Math.PI * 2; return a; };
  PW.dampAngle = function (cur, target, lambda, dt) {
    return cur + PW.wrapAngle(target - cur) * (1 - Math.exp(-lambda * dt));
  };
  PW.lerpAngle = function (a, b, t) { return a + PW.wrapAngle(b - a) * t; };
  PW.rng = function (seed) {
    var s = seed >>> 0;
    return function () {
      s = (s + 0x6D2B79F5) >>> 0;
      var t = s;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  };
  PW.D2R = Math.PI / 180;

  /* compass direction (0 = north = -z, 90 = east = +x) and elevation, both in degrees */
  PW.dirFromAzEl = function (az, el, out) {
    var a = az * PW.D2R, e = el * PW.D2R;
    return (out || new T.Vector3()).set(Math.cos(e) * Math.sin(a), Math.sin(e), -Math.cos(e) * Math.cos(a));
  };

  var _e = new T.Euler(), _q = new T.Quaternion(), _p = new T.Vector3(), _s = new T.Vector3();
  PW.mat = function (px, py, pz, rx, ry, rz, sx, sy, sz) {
    _e.set(rx || 0, ry || 0, rz || 0, 'YXZ');
    _q.setFromEuler(_e);
    _p.set(px || 0, py || 0, pz || 0);
    if (sx === undefined) sx = 1;
    _s.set(sx, sy === undefined ? sx : sy, sz === undefined ? sx : sz);
    return new T.Matrix4().compose(_p, _q, _s);
  };

  // ------------------------------------------------------ shared uniforms
  PW.U = { uTime: { value: 0 }, uWind: { value: 1 }, uTex: { value: null }, uTexOn: { value: 0 } };

  // ----------------------------------------------------------------- glsl
  PW.NOISE_GLSL = [
    'float pwHash(vec3 p){ p = fract(p * 0.3183099 + vec3(0.11, 0.23, 0.37)); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }',
    'float pwNoise(vec3 x){ vec3 i = floor(x); vec3 f = fract(x); f = f * f * (3.0 - 2.0 * f);',
    '  return mix(mix(mix(pwHash(i), pwHash(i + vec3(1.0, 0.0, 0.0)), f.x), mix(pwHash(i + vec3(0.0, 1.0, 0.0)), pwHash(i + vec3(1.0, 1.0, 0.0)), f.x), f.y),',
    '             mix(mix(pwHash(i + vec3(0.0, 0.0, 1.0)), pwHash(i + vec3(1.0, 0.0, 1.0)), f.x), mix(pwHash(i + vec3(0.0, 1.0, 1.0)), pwHash(i + vec3(1.0, 1.0, 1.0)), f.x), f.y), f.z); }'
  ].join('\n');

  var SWAY_GLSL = [
    '  float pwPh = position.x * 0.35 + position.z * 0.27;',
    '  transformed.x += aSway * (sin(uTime * 1.1 + pwPh) * 0.06 + sin(uTime * 2.3 + pwPh * 2.1 + position.y) * 0.02) * uWind;',
    '  transformed.z += aSway * cos(uTime * 0.9 + pwPh * 1.3) * 0.045 * uWind;'
  ].join('\n');

  var VERT_PARS = [
    'varying vec3 vPw;',
    'uniform float uTime;',
    'uniform float uWind;',
    '#ifdef PW_ATTR',
    '  attribute float aSway;',
    '  attribute float aFelt;',
    '  varying float vFelt;',
    '#endif',
    '#ifdef PW_TEX',
    '  varying vec3 vPn;',
    '  #ifdef PW_ATTR',
    '    attribute float aMat;',
    '    varying float vMat;',
    '  #endif',
    '#endif',
    '#ifdef PW_SHELL',
    '  uniform float uShells;',
    '  uniform float uFuzzLen;',
    '  varying float vShell;',
    '#endif'
  ].join('\n');

  var VERT_MAIN = [
    'vPw = position;',
    '#ifdef PW_TEX',
    '  vPn = normal;',
    '  #ifdef PW_ATTR',
    '    vMat = aMat;',
    '  #endif',
    '#endif',
    '#ifdef PW_ATTR',
    '  vFelt = aFelt;',
    SWAY_GLSL,
    '#endif',
    '#ifdef PW_SHELL',
    '  vShell = (float(gl_InstanceID) + 1.0) / uShells;',
    '  transformed += normalize(objectNormal) * vShell * uFuzzLen;',
    '#endif'
  ].join('\n');

  var FRAG_PARS = [
    'varying vec3 vPw;',
    'uniform float uFeltFreq;',
    'uniform float uFeltAmt;',
    'uniform float uRim;',
    'uniform float uBump;',
    '#ifdef PW_TEX',
    '  uniform mediump sampler2DArray uTex;',
    '  uniform float uTexOn;',
    '  uniform float uMatDef;',
    '  varying vec3 vPn;',
    '  #ifdef PW_ATTR',
    '    varying float vMat;',
    '  #endif',
    '  const float PW_SC[11] = float[11](1.7, 0.7, 1.0, 0.55, 0.85, 3.0, 3.2, 1.2, 1.5, 0.8, 1.0);',    // repeats per metre
    '  const float PW_DA[11] = float[11](0.55, 0.2, 0.9, 0.7, 0.8, 0.8, 0.55, 0.9, 0.7, 0.7, 0.2);',     // how much it shades the colour
    '  const float PW_NS[11] = float[11](0.55, 0.5, 0.7, 0.5, 0.8, 0.9, 0.5, 1.0, 0.8, 0.7, 0.12);',     // how much it tilts the light
    '  vec3 pwT = vec3(0.0);',
    '#endif',
    '#ifdef PW_ATTR',
    '  varying float vFelt;',
    '#endif',
    '#ifdef PW_SHELL',
    '  uniform float uFuzzDensity;',
    '  varying float vShell;',
    '#endif',
    PW.NOISE_GLSL
  ].join('\n');

  var FRAG_COLOR = [
    'float pwFelt = 1.0;',
    '#ifdef PW_ATTR',
    '  pwFelt = vFelt;',
    '#endif',
    '#ifdef PW_SHELL',
    '{',
    '  vec3 pc = vPw * uFuzzDensity;',
    '  vec3 pid = floor(pc);',
    '  float pr = pwHash(pid);',
    '  float plen = 0.3 + 0.7 * pr;',
    '  float pk = vShell / plen;',
    '  if (pk > 1.0) discard;',
    '  vec3 pf = fract(pc) - 0.5 + (vec3(pwHash(pid + 3.1), pwHash(pid + 7.7), pwHash(pid + 11.3)) - 0.5) * 0.4;',
    '  if (length(pf) > 0.68 * (1.0 - pk * 0.8)) discard;',
    '  diffuseColor.rgb *= mix(0.8, 1.1, vShell);',
    '}',
    '#endif',
    '#ifdef PW_TEX',
    '{',
    '  float lay = uMatDef;',
    '  #ifdef PW_ATTR',
    '    lay = floor(vMat + 0.5);',
    '  #endif',
    '  int li = int(lay);',
    '  vec3 tw = abs(normalize(vPn)); tw = tw * tw * tw * tw; tw /= (tw.x + tw.y + tw.z);',
    '  vec3 tp = vPw * PW_SC[li];',
    '  vec3 sx = texture(uTex, vec3(tp.zy, lay)).rgb;',
    '  vec3 sy = texture(uTex, vec3(tp.xz, lay)).rgb;',
    '  vec3 sz = texture(uTex, vec3(tp.xy, lay)).rgb;',
    '  float pd = dot(tw, vec3(sx.b, sy.b, sz.b));',
    '  vec2 nx = sx.rg * 2.0 - 1.0, ny = sy.rg * 2.0 - 1.0, nz = sz.rg * 2.0 - 1.0;',
    '  pwT = (vec3(0.0, nx.y, nx.x) * tw.x + vec3(ny.x, 0.0, ny.y) * tw.y + vec3(nz.x, nz.y, 0.0) * tw.z) * PW_NS[li] * uTexOn;',
    '  diffuseColor.rgb *= mix(1.0, 0.42 + pd * 1.16, PW_DA[li] * uTexOn);',
    '}',
    '#endif',
    '{',
    '  float pn = pwNoise(vPw * uFeltFreq) * 0.6 + pwNoise(vPw * uFeltFreq * 3.1 + 5.0) * 0.4;',
    '  diffuseColor.rgb *= 1.0 + (pn - 0.5) * 2.0 * uFeltAmt * pwFelt;',
    '  vec3 psp = vPw * uFeltFreq * 13.0;',
    '  float pfw = length(fwidth(psp));',
    '  float ps = pwHash(floor(psp)) - 0.5;',
    '  diffuseColor.rgb *= 1.0 + ps * 0.2 * pwFelt * (1.0 - smoothstep(0.5, 1.5, pfw));',
    '}'
  ].join('\n');

  /* the wool is lumpy: tilt the shading normal by the slope of a soft noise field */
  var FRAG_BUMP = [
    '#ifndef PW_SHELL',
    '{',
    '  vec3 bq = vPw * uFeltFreq * 2.1;',
    '  float bh = pwNoise(bq) * 0.62 + pwNoise(bq * 2.9 + 2.0) * 0.38;',
    '  vec3 bdx = dFdx(vViewPosition), bdy = dFdy(vViewPosition);',
    '  vec3 br1 = cross(bdy, normal), br2 = cross(normal, bdx);',
    '  float bdet = dot(bdx, br1);',
    '  vec3 bg = sign(bdet) * (dFdx(bh) * br1 + dFdy(bh) * br2);',
    '  float bfade = 1.0 - smoothstep(0.25, 0.9, length(fwidth(bq)));',
    '  normal = normalize(abs(bdet) * normal - uBump * pwFelt * bfade * bg);',
    '}',
    '#endif',
    '#ifdef PW_TEX',
    '  normal = normalize(normal + mat3(viewMatrix) * pwT);',
    '#endif'
  ].join('\n');
  /* fresh snow glitters where the light catches it */
  var FRAG_SPARK = [
    '#ifdef PW_SPARK',
    '{',
    '  vec3 sq = vPw * 70.0;',
    '  vec3 sid = floor(sq);',
    '  float sh = pwHash(sid);',
    '  float sw = min(diffuseColor.r, min(diffuseColor.g, diffuseColor.b));',
    '  float stw = fract(pwHash(sid + 4.7) + dot(vViewPosition, vec3(0.31, 0.17, 0.23)));',
    '  float son = step(0.993, sh) * smoothstep(0.62, 0.75, sw) * smoothstep(0.55, 0.95, stw) * (1.0 - smoothstep(0.25, 0.8, length(fwidth(sq))));',
    '  outgoingLight += reflectedLight.directDiffuse * son * 2.6;',
    '}',
    '#endif'
  ].join('\n');

  var FRAG_RIM = [
    '{',
    '  float pfr = 1.0 - saturate(dot(normal, normalize(vViewPosition)));',
    '  vec3 plit = reflectedLight.directDiffuse + reflectedLight.indirectDiffuse;',
    '  outgoingLight += plit * (pfr * pfr * sqrt(pfr) * uRim * pwFelt);',
    '}'
  ].join('\n');

  /* Lambert + wool: mottled colour, fibre speckle, a soft fuzzy rim.
     o.shell   draws this material as fur shells on an InstancedMesh
     o.attr    geometry carries aSway and aFelt (the merged static world) */
  PW.makeFelt = function (o) {
    o = o || {};
    var m = new T.MeshLambertMaterial({
      color: o.color === undefined ? 0xffffff : o.color,
      vertexColors: !!o.vertexColors,
      side: o.side === undefined ? T.FrontSide : o.side
    });
    var pw = {
      uFeltFreq: { value: o.freq === undefined ? 9 : o.freq },
      uFeltAmt: { value: o.amt === undefined ? 0.14 : o.amt },
      uRim: { value: o.rim === undefined ? 0.6 : o.rim },
      uBump: { value: o.bump === undefined ? 0.022 : o.bump },
      uShells: { value: o.shells || 8 },
      uFuzzLen: { value: o.fuzzLen || 0.032 },
      uFuzzDensity: { value: o.density || 64 }
    };
    m.userData.pw = pw;
    m.defines = {};
    if (o.shell) m.defines.PW_SHELL = '';
    if (o.attr) m.defines.PW_ATTR = '';
    if (o.sparkle) m.defines.PW_SPARK = '';
    var tex = o.tex !== undefined && PW.texOK;
    if (tex) { m.defines.PW_TEX = ''; pw.uTex = PW.U.uTex; pw.uTexOn = PW.U.uTexOn; pw.uMatDef = { value: o.tex }; }
    m.onBeforeCompile = function (sh) {
      sh.uniforms.uTime = PW.U.uTime;
      sh.uniforms.uWind = PW.U.uWind;
      for (var k in pw) sh.uniforms[k] = pw[k];
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\n' + VERT_PARS)
        .replace('#include <begin_vertex>', '#include <begin_vertex>\n' + VERT_MAIN);
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', '#include <common>\n' + FRAG_PARS)
        .replace('#include <color_fragment>', '#include <color_fragment>\n' + FRAG_COLOR)
        .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n' + FRAG_BUMP)
        .replace('#include <opaque_fragment>', FRAG_RIM + '\n' + FRAG_SPARK + '\n#include <opaque_fragment>');
    };
    m.customProgramCacheKey = function () { return 'pwfelt' + (o.shell ? 'S' : '') + (o.attr ? 'A' : '') + (o.sparkle ? 'K' : '') + (tex ? 'T' : ''); };
    return m;
  };

  /* depth material that repeats the wind sway, so leaf shadows move with the leaves */
  PW.makeSwayDepth = function () {
    var m = new T.MeshDepthMaterial({ depthPacking: T.RGBADepthPacking });
    m.onBeforeCompile = function (sh) {
      sh.uniforms.uTime = PW.U.uTime;
      sh.uniforms.uWind = PW.U.uWind;
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nuniform float uTime;\nuniform float uWind;\nattribute float aSway;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\n' + SWAY_GLSL);
    };
    m.customProgramCacheKey = function () { return 'pwdepth'; };
    return m;
  };

  /* fur shells: n instances of the same geometry pushed out along the normal */
  PW.addFuzz = function (mesh, fuzzMat) {
    var n = fuzzMat.userData.pw.uShells.value;
    var sh = new T.InstancedMesh(mesh.geometry, fuzzMat, n);
    sh.castShadow = false;
    sh.receiveShadow = true;
    sh.frustumCulled = false;
    sh.userData.isFuzz = true;
    mesh.add(sh);
    return sh;
  };

  // ------------------------------------------------------------- geometry
  var geoCache = {};
  PW.sphereGeo = function (ws, hs) {
    var k = ws + 'x' + hs;
    return geoCache[k] || (geoCache[k] = new T.SphereGeometry(1, ws, hs));
  };
  PW.ellipsoid = function (rx, ry, rz, ws, hs) {
    var g = new T.SphereGeometry(1, ws || 20, hs || 14);
    g.scale(rx, ry, rz);
    return g;
  };

  /* box with softened edges and smooth normals */
  PW.rbox = function (w, h, d, r) {
    var hw = w / 2, hh = h / 2, hd = d / 2;
    r = Math.min(r, hw, hh, hd);
    var g = new T.BoxGeometry(w, h, d, 4, 4, 4);
    var P = g.attributes.position, N = g.attributes.normal;
    var half = [hw, hh, hd];
    var v = [0, 0, 0], inner = [0, 0, 0];
    for (var i = 0; i < P.count; i++) {
      v[0] = P.getX(i); v[1] = P.getY(i); v[2] = P.getZ(i);
      var dx = 0, dy = 0, dz = 0;
      for (var a = 0; a < 3; a++) {
        var u = v[a] / half[a];                       // -1, -.5, 0, .5, 1
        var lim = half[a] - r;
        var mapped = Math.abs(u) > 0.75 ? Math.sign(u) * half[a] : (Math.abs(u) > 0.25 ? Math.sign(u) * lim : 0);
        v[a] = mapped;
        inner[a] = PW.clamp(mapped, -lim, lim);
      }
      dx = v[0] - inner[0]; dy = v[1] - inner[1]; dz = v[2] - inner[2];
      var len = Math.hypot(dx, dy, dz) || 1;
      dx /= len; dy /= len; dz /= len;
      P.setXYZ(i, inner[0] + dx * r, inner[1] + dy * r, inner[2] + dz * r);
      N.setXYZ(i, dx, dy, dz);
    }
    P.needsUpdate = true; N.needsUpdate = true;
    g.computeBoundingSphere();
    return g;
  };

  var IDENT = new T.Matrix4();
  var _v = new T.Vector3(), _n = new T.Vector3(), _m3 = new T.Matrix3(), _c = new T.Color(), _c2 = new T.Color();

  /* Collects many small shapes into one vertex-coloured mesh.
     opts: sway (number or fn(worldPos, localY)), felt (0..1), colorFn(outColor, index, worldPos, localPos) */
  /* which surface a colour is made of: 0 wool, 1 snow, 2 wood, 3 plaster, 4 stone, 5 straw weave, 6 cloth, 7 bark, 8 needles, 9 earth, 10 glaze */
  var MATS = [
    [0xe3e9f0, 1], [0xeaf2fa, 10], [0xdfe9f3, 10],
    [0xa57b51, 2], [0x4c3125, 2], [0xc39a6b, 2], [0x5a3d2a, 2], [0xb9302a, 2], [0x2a1c16, 2], [0x2f4a5c, 2],
    [0x7b5b45, 7], [0x66493a, 7], [0x4a3a34, 7],
    [0xece7dc, 3],
    [0x9a968c, 4], [0x8f8a82, 4], [0x9a988f, 4], [0x7d7a73, 4], [0xa9a59b, 4],
    [0xd8bf7c, 5], [0xba8b52, 5], [0xa2743f, 5], [0x8d6435, 5], [0xcda968, 5], [0xa9824a, 5], [0xb7a05e, 5], [0xa8914f, 5], [0x86b25a, 5], [0x5f8c44, 5],
    [0xc23a36, 6], [0xf1e6cf, 6], [0x4c6fa5, 6], [0xd7a84a, 6], [0x4f8a8b, 6], [0xe9c768, 6], [0x6f8fb0, 6], [0xf5f1e6, 6], [0x8d1d2b, 6], [0x6c1421, 6], [0x7a2a33, 6], [0xd98d86, 6], [0xb9534f, 6],
    [0x4d6e48, 8], [0x567a4e, 8], [0x466443, 8], [0x5e7f3f, 8], [0x6b8b45, 8], [0x7a994c, 8], [0x8ba655, 8], [0x7aa650, 8], [0x8fc653, 8],
    [0x6a4a36, 9], [0xb39d78, 9], [0x7c9a52, 9],
    [0xf4f1e8, 10], [0x3b3a3d, 10], [0x6d747a, 10], [0xd8a63f, 10], [0x566462, 10], [0x434e4d, 10], [0xb9bcc0, 10], [0x34363a, 10]
  ].map(function (e) { var c = new T.Color(e[0]); return [Math.sqrt(c.r), Math.sqrt(c.g), Math.sqrt(c.b), e[1]]; });
  PW.matFor = function (c) {
    var r = Math.sqrt(c.r), g = Math.sqrt(c.g), b = Math.sqrt(c.b), best = 0.012, mat = 0;
    for (var i = 0; i < MATS.length; i++) {
      var e = MATS[i], d = (r - e[0]) * (r - e[0]) + (g - e[1]) * (g - e[1]) + (b - e[2]) * (b - e[2]);
      if (d < best) { best = d; mat = e[3]; }
    }
    return mat;
  };
  /* the surface atlas: one tall image, cut into square layers of a texture array */
  PW.loadSurfaces = function (url, done) {
    if (!PW.texOK) return;
    var img = new Image();
    img.onload = function () {
      var w = img.width, n = Math.round(img.height / w), cv = document.createElement('canvas');
      cv.width = w; cv.height = img.height;
      var g = cv.getContext('2d', { willReadFrequently: true });
      g.drawImage(img, 0, 0);
      var t = new T.DataArrayTexture(new Uint8Array(g.getImageData(0, 0, w, img.height).data.buffer), w, w, n);
      t.format = T.RGBAFormat; t.type = T.UnsignedByteType;
      t.wrapS = t.wrapT = T.RepeatWrapping;
      t.minFilter = T.LinearMipmapLinearFilter; t.magFilter = T.LinearFilter;
      t.generateMipmaps = true; t.anisotropy = 4;
      t.needsUpdate = true;
      PW.U.uTex.value = t; PW.U.uTexOn.value = 1;
      if (done) done();
    };
    img.src = url;
  };

  PW.Builder = function () {
    this.p = []; this.n = []; this.c = []; this.s = []; this.f = []; this.m = []; this.idx = []; this.count = 0;
  };
  PW.Builder.prototype.add = function (geo, m, color, o) {
    o = o || {};
    m = m || IDENT;
    var P = geo.attributes.position, N = geo.attributes.normal;
    _m3.getNormalMatrix(m);
    if (color instanceof T.Color) _c.copy(color); else _c.set(color);
    var base = this.count, mat = o.mat === undefined ? PW.matFor(_c) : o.mat;
    var felt = o.felt === undefined ? 1 : o.felt;
    var local = new T.Vector3();
    for (var i = 0; i < P.count; i++) {
      local.fromBufferAttribute(P, i);
      _v.copy(local).applyMatrix4(m);
      _n.fromBufferAttribute(N, i).applyMatrix3(_m3).normalize();
      this.p.push(_v.x, _v.y, _v.z);
      this.n.push(_n.x, _n.y, _n.z);
      if (o.colorFn) { _c2.copy(_c); o.colorFn(_c2, i, _v, local); this.c.push(_c2.r, _c2.g, _c2.b); }
      else this.c.push(_c.r, _c.g, _c.b);
      this.s.push(typeof o.sway === 'function' ? o.sway(_v, local) : (o.sway || 0));
      this.f.push(felt);
      this.m.push(mat);
    }
    var I = geo.index, j;
    if (I) for (j = 0; j < I.count; j++) this.idx.push(base + I.getX(j));
    else for (j = 0; j < P.count; j++) this.idx.push(base + j);
    this.count += P.count;
    return this;
  };
  PW.Builder.prototype.build = function () {
    var g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(this.p, 3));
    g.setAttribute('normal', new T.Float32BufferAttribute(this.n, 3));
    g.setAttribute('color', new T.Float32BufferAttribute(this.c, 3));
    g.setAttribute('aSway', new T.Float32BufferAttribute(this.s, 1));
    g.setAttribute('aFelt', new T.Float32BufferAttribute(this.f, 1));
    g.setAttribute('aMat', new T.Float32BufferAttribute(this.m, 1));
    g.setIndex(this.count > 65535 ? new T.Uint32BufferAttribute(this.idx, 1) : new T.Uint16BufferAttribute(this.idx, 1));
    g.computeBoundingSphere();
    this.p = this.n = this.c = this.s = this.f = this.m = this.idx = null;
    return g;
  };

  /* colour with a little lightness / warmth wobble, in linear space */
  PW.tint = function (hex, rnd, amount) {
    var c = new T.Color(hex);
    var k = 1 + (rnd() - 0.5) * 2 * (amount === undefined ? 0.08 : amount);
    c.r *= k * (1 + (rnd() - 0.5) * 0.04);
    c.g *= k;
    c.b *= k * (1 + (rnd() - 0.5) * 0.04);
    return c;
  };

  /* soft round sprite texture used for steam, glows, fireflies */
  PW.softDot = function (size, inner) {
    var c = document.createElement('canvas');
    c.width = c.height = size;
    var g = c.getContext('2d');
    var gr = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
    gr.addColorStop(0, 'rgba(255,255,255,1)');
    gr.addColorStop(inner === undefined ? 0.25 : inner, 'rgba(255,255,255,0.75)');
    gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr;
    g.fillRect(0, 0, size, size);
    var t = new T.CanvasTexture(c);
    t.colorSpace = T.SRGBColorSpace;
    return t;
  };
})();
