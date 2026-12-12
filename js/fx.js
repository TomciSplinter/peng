/* The film look: soft focus, depth of field, halation, grade, vignette and grain. */
(function () {
  'use strict';
  if (!window.THREE) return;
  var T = THREE, PW = window.PW;

  var VS = 'varying vec2 vUv; void main(){ vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }';

  var DOWN = [
    'varying vec2 vUv; uniform sampler2D t; uniform vec2 hp;',
    'void main(){',
    '  vec4 s = texture2D(t, vUv) * 4.0;',
    '  s += texture2D(t, vUv - hp); s += texture2D(t, vUv + hp);',
    '  s += texture2D(t, vUv + vec2(hp.x, -hp.y)); s += texture2D(t, vUv - vec2(hp.x, -hp.y));',
    '  gl_FragColor = s / 8.0;',
    '}'
  ].join('\n');

  var UPS = [
    'varying vec2 vUv; uniform sampler2D t; uniform vec2 hp;',
    'void main(){',
    '  vec4 s = texture2D(t, vUv + vec2(-hp.x * 2.0, 0.0));',
    '  s += texture2D(t, vUv + vec2(-hp.x, hp.y)) * 2.0;',
    '  s += texture2D(t, vUv + vec2(0.0, hp.y * 2.0));',
    '  s += texture2D(t, vUv + vec2(hp.x, hp.y)) * 2.0;',
    '  s += texture2D(t, vUv + vec2(hp.x * 2.0, 0.0));',
    '  s += texture2D(t, vUv + vec2(hp.x, -hp.y)) * 2.0;',
    '  s += texture2D(t, vUv + vec2(0.0, -hp.y * 2.0));',
    '  s += texture2D(t, vUv + vec2(-hp.x, -hp.y)) * 2.0;',
    '  gl_FragColor = s / 12.0;',
    '}'
  ].join('\n');

  /* soft contact shadows: darken where the surface is a crease or sits close under something */
  var AO = [
    'varying vec2 vUv; uniform sampler2D tDepth; uniform float uNear; uniform float uFar; uniform vec2 uProj; uniform vec2 uPx; uniform vec2 uFull;',
    'void main(){',
    '  vec2 c0 = (floor(vUv / uFull) + 0.5) * uFull;',
    '  float d0 = texture2D(tDepth, c0).x;',
    '  if (d0 > 0.99999) { gl_FragColor = vec4(1.0); return; }',
    '  float z = uNear * uFar / (uFar - d0 * (uFar - uNear));',
    '  vec2 ip = floor(gl_FragCoord.xy);',
    '  float rot = mod(ip.x + ip.y, 2.0) * 1.2;',
    '  float occ = 0.0;',
    '  float k = z * z * (uFar - uNear) / (uNear * uFar);',
    '  for (int i = 0; i < 6; i++) {',
    '    float fi = float(i);',
    '    float a = rot + fi * 2.39996;',
    '    float R = 0.16 + 0.42 * (fi + 0.5) / 6.0;',                 // metres
    '    vec2 o = vec2(cos(a), sin(a)) * min(uProj * R / z, vec2(0.09)) ;',
    '    o = floor(o / uFull + 0.5) * uFull;',
    '    if (o.x == 0.0 && o.y == 0.0) o = vec2(uFull.x, 0.0);',
    '    float d1 = texture2D(tDepth, c0 + o).x, d2 = texture2D(tDepth, c0 - o).x;',     // raw depth is linear across a flat surface, so planes cancel exactly
    '    float c = (d0 - 0.5 * (d1 + d2)) * k;',
    '    float ok = step(abs(d1 - d0) * k, R * 2.6) * step(abs(d2 - d0) * k, R * 2.6);',
    '    occ += clamp(c / (R * 0.45), 0.0, 1.0) * ok;',
    '  }',
    '  float ao = 1.0 - clamp(occ / 6.0 * 2.1, 0.0, 1.0);',
    '  gl_FragColor = vec4(mix(ao, 1.0, smoothstep(40.0, 110.0, z)));',
    '}'
  ].join('\n');
  var COMP = [
    'varying vec2 vUv;',
    'uniform sampler2D tScene; uniform sampler2D tBlurS; uniform sampler2D tBlurL; uniform sampler2D tDepth; uniform sampler2D tAO; uniform vec2 uAOpx; uniform float uAO;',
    'uniform float uNear; uniform float uFar; uniform float uFocus; uniform float uDofK; uniform float uSoft;',
    'uniform float uGlow; uniform float uGlowT; uniform float uHaze; uniform float uExposure; uniform float uSat;',
    'uniform float uGrain; uniform float uGrainSize; uniform float uVig; uniform float uFlick;',
    'uniform vec3 uLift; uniform vec3 uWarm; uniform vec2 uSeed; uniform vec2 uWeave;',
    'float hash12(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }',
    'void main(){',
    '  vec2 uv = vUv + uWeave;',
    '  vec3 sharp = texture2D(tScene, uv).rgb;',
    '  vec3 bs = texture2D(tBlurS, uv).rgb;',
    '  vec3 bl = texture2D(tBlurL, uv).rgb;',
    '  float d = texture2D(tDepth, uv).x;',
    '  float z = uNear * uFar / (uFar - d * (uFar - uNear));',
    '  float coc = clamp(abs(1.0 / z - 1.0 / uFocus) * uDofK, 0.0, 1.0);',
    '  if (d > 0.999999) coc = min(coc, 0.32);',
    '  vec3 col = mix(sharp, bs, max(smoothstep(0.04, 0.5, coc), uSoft));',
    '  col = mix(col, bl, smoothstep(0.45, 1.0, coc) * 0.8);',
    '  float ao = texture2D(tAO, uv + uAOpx * 0.5).x + texture2D(tAO, uv - uAOpx * 0.5).x + texture2D(tAO, uv + vec2(uAOpx.x, -uAOpx.y) * 0.5).x + texture2D(tAO, uv - vec2(uAOpx.x, -uAOpx.y) * 0.5).x;',
    '  ao += texture2D(tAO, uv + vec2(uAOpx.x * 2.5, uAOpx.y * 0.5)).x + texture2D(tAO, uv - vec2(uAOpx.x * 2.5, uAOpx.y * 0.5)).x + texture2D(tAO, uv + vec2(uAOpx.x * 0.5, uAOpx.y * 2.5)).x + texture2D(tAO, uv - vec2(uAOpx.x * 0.5, uAOpx.y * 2.5)).x;',
    '  ao = mix(1.0, ao * 0.125, uAO);',
    '  col *= ao * mix(vec3(0.72, 0.8, 1.0), vec3(1.0), ao);',
    '  col += max(bl - uGlowT, 0.0) * uGlow * vec3(1.0, 0.8, 0.62);',
    '  col = mix(col, bl, uHaze);',
    '  col *= uExposure * uFlick;',
    '  col = 1.0 - exp(-col);',
    '  float l = dot(col, vec3(0.2126, 0.7152, 0.0722));',
    '  col = mix(vec3(l), col, uSat);',
    '  col = uLift + col * (1.0 - uLift);',
    '  col *= mix(vec3(1.0), uWarm, smoothstep(0.3, 1.0, l));',
    '  vec2 q = vUv - 0.5;',
    '  col *= 1.0 - uVig * smoothstep(0.08, 0.52, dot(q, q));',
    '  col = pow(max(col, 0.0), vec3(0.4545));',
    '  vec2 gp = floor(gl_FragCoord.xy / uGrainSize);',
    '  float n = hash12(gp + uSeed) + hash12(gp * 0.5 + uSeed.yx + 7.0) * 0.6 - 0.8;',
    '  col += n * uGrain * (1.1 - l);',
    '  gl_FragColor = vec4(col, 1.0);',
    '}'
  ].join('\n');

  PW.Fx = function (renderer) {
    var ext = renderer.extensions;
    var hdr = ext.has('EXT_color_buffer_float') || ext.has('EXT_color_buffer_half_float');
    var type = hdr ? T.HalfFloatType : T.UnsignedByteType;
    this.hdr = hdr;

    function target(depth) {
      var t = new T.WebGLRenderTarget(4, 4, { type: type, minFilter: T.LinearFilter, magFilter: T.LinearFilter, depthBuffer: !!depth, stencilBuffer: false });
      if (depth) {
        t.depthTexture = new T.DepthTexture(4, 4);
        t.depthTexture.minFilter = T.NearestFilter;
        t.depthTexture.magFilter = T.NearestFilter;
      }
      return t;
    }
    var sceneRT = target(true);
    var A = target(), B = target(), C = target(), D = target(), C2 = target(), B2 = target(), A2 = target();

    var cam = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    var tri = new T.BufferGeometry();
    tri.setAttribute('position', new T.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
    var quad = new T.Mesh(tri, null);
    quad.frustumCulled = false;
    var fs = new T.Scene();
    fs.add(quad);

    function mat(frag, uniforms) {
      return new T.ShaderMaterial({ uniforms: uniforms, vertexShader: VS, fragmentShader: frag, depthTest: false, depthWrite: false });
    }
    var down = mat(DOWN, { t: { value: null }, hp: { value: new T.Vector2() } });
    var up = mat(UPS, { t: { value: null }, hp: { value: new T.Vector2() } });
    var u = this.u = {
      tScene: { value: sceneRT.texture }, tBlurS: { value: A2.texture }, tBlurL: { value: B2.texture }, tDepth: { value: sceneRT.depthTexture },
      uNear: { value: 0.3 }, uFar: { value: 900 }, uFocus: { value: 10 }, uDofK: { value: 8 }, uSoft: { value: 0.2 },
      uGlow: { value: 0.6 }, uGlowT: { value: 0.75 }, uHaze: { value: 0.14 }, uExposure: { value: 1.2 }, uSat: { value: 0.95 },
      uGrain: { value: 0.065 }, uGrainSize: { value: 1.5 }, uVig: { value: 0.38 }, uFlick: { value: 1 },
      uLift: { value: new T.Color(0.02, 0.025, 0.035) }, uWarm: { value: new T.Color(1, 0.97, 0.9) },
      uSeed: { value: new T.Vector2() }, uWeave: { value: new T.Vector2() }
    };
    var aoRT = new T.WebGLRenderTarget(4, 4, { type: T.UnsignedByteType, minFilter: T.LinearFilter, magFilter: T.LinearFilter, depthBuffer: false, stencilBuffer: false });
    var aoU = { tDepth: { value: sceneRT.depthTexture }, uNear: u.uNear, uFar: u.uFar, uProj: { value: new T.Vector2(1, 1) }, uPx: { value: new T.Vector2() }, uFull: { value: new T.Vector2(1, 1) } };
    var aoMat = mat(AO, aoU);
    u.tAO = { value: aoRT.texture }; u.uAOpx = { value: new T.Vector2() }; u.uAO = { value: 0.85 };
    var comp = mat(COMP, u);

    function run(material, src, dst) {
      material.uniforms.t.value = src.texture;
      material.uniforms.hp.value.set(0.5 / src.width, 0.5 / src.height);
      quad.material = material;
      renderer.setRenderTarget(dst);
      renderer.render(fs, cam);
    }

    this.setSize = function (w, h) {
      w = Math.max(8, Math.floor(w)); h = Math.max(8, Math.floor(h));
      sceneRT.setSize(w, h);
      var s = function (t, k) { t.setSize(Math.max(2, Math.round(w / k)), Math.max(2, Math.round(h / k))); };
      aoU.uFull.value.set(1 / w, 1 / h);
      s(aoRT, 2); aoU.uPx.value.set(1 / aoRT.width, 1 / aoRT.height); u.uAOpx.value.set(1 / aoRT.width, 1 / aoRT.height);
      s(A, 2); s(A2, 2); s(B, 4); s(B2, 4); s(C, 8); s(C2, 8); s(D, 16);
    };

    this.render = function (scene, camera) {
      u.uNear.value = camera.near; u.uFar.value = camera.far;
      renderer.setRenderTarget(sceneRT);
      renderer.render(scene, camera);
      this.sceneInfo = { calls: renderer.info.render.calls, triangles: renderer.info.render.triangles };
      u.uAO.value = this.ao === false ? 0 : 0.85;
      if (this.ao !== false) {
        var pj = 0.5 / Math.tan(camera.fov * Math.PI / 360);
        aoU.uProj.value.set(pj / camera.aspect, pj);
        quad.material = aoMat;
        renderer.setRenderTarget(aoRT);
        renderer.render(fs, cam);
      }
      run(down, sceneRT, A);
      run(down, A, B);
      run(down, B, C);
      run(down, C, D);
      run(up, D, C2);
      run(up, C2, B2);
      run(up, B, A2);
      quad.material = comp;
      renderer.setRenderTarget(null);
      renderer.render(fs, cam);
    };
  };
})();
