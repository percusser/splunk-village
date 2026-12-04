// Cel style system: palettes, toon material, lights, ink outline pass.
// Every mesh in a scene goes through toonify() or one of the material makers here.
import * as THREE from 'three';

// ---------------------------------------------------------------- palettes
// One object per setting. Colors are sRGB hex. `shadow` is the tint that
// multiplies albedo in the dark band (never gray). `sun` is the warm light
// added inside window light shapes.
export const PALETTES = {
  office: {
    name: 'office',
    wall: 0xf3eadb,      // warm white
    wallAlt: 0xe9dcc6,
    ceiling: 0xf0ebe3,
    floor: 0xd8a56c,     // light oak (the frames' shaded floor; sun lifts it to warm gold)
    floorDark: 0xc9a06c,
    wood: 0xd8ac74,
    deskTop: 0xf2ece2,
    teal: 0x2f8a96,
    tealLight: 0x5fb3b5,
    tealDark: 0x1f6670,
    coral: 0xe8735d,
    coralDark: 0xc95a48,
    navy: 0x283a5c,
    navyLight: 0x3c5a8a,
    frame: 0x262b36,     // window mullions, chair frames, monitors
    metal: 0xb9bec4,
    metalLight: 0xd9dcdf,
    leaf: 0x3f8f3a,
    leafLight: 0x79bd45,
    screen: 0x1d2330,
    glass: 0x7fc3d0,
    ink: 0x1b1f2e,
    shadow: 0xb1b1b5,    // neutral gray shadow tint (no purple: docs/splunk-brand-colors.md)
    sun: 0xffe6b8,
    sunStrength: 0.55,
    sky: 0x7cc0ee,
  },
  // Sketch for later settings (not built): cool server room per the palette frame.
  serverRoom: {
    name: 'serverRoom', wall: 0x2b3448, floor: 0x3a4357, teal: 0x2ad1c9, coral: 0xff6f59,
    navy: 0x141b2d, frame: 0x0e1220, ink: 0x080a12, shadow: 0x4a3f7a, sun: 0x9ff3ff, sunStrength: 0.3,
  },
};

// ---------------------------------------------------------------- toon material
// Light channels: the fill light is pure red and the sun pure green, so the shader
// can read each light's banded term separately from the sum (dd.r = fill band,
// dd.g = sun band * shadow) and recombine them with the palette.
const gradients = {};
// Band ramps, sampled at dotNL*0.5+0.5. 'room': shadow / mid / lit for hard
// architecture. 'skin': two steps, dark only where N.L < 0.3, so a face never
// gets a dark band through the middle.
const RAMPS = {
  room: (t) => (t < 0.42 ? 0 : t < 0.6 ? 0.5 : 1.0),
  skin: (t) => (t < 0.65 ? 0.68 : 1.0),
};
export function getGradientMap(kind = 'room') {
  if (gradients[kind]) return gradients[kind];
  const W = 64;
  const data = new Uint8Array(W * 4);
  for (let i = 0; i < W; i++) {
    const v = RAMPS[kind]((i + 0.5) / W);
    data.set([v * 255, v * 255, v * 255, 255], i * 4);
  }
  const g = new THREE.DataTexture(data, W, 1, THREE.RGBAFormat);
  g.minFilter = g.magFilter = THREE.NearestFilter;
  g.generateMipmaps = false;
  g.needsUpdate = true;
  return (gradients[kind] = g);
}

const shared = { uShadow: { value: new THREE.Color() }, uSun: { value: new THREE.Color() }, uSunStrength: { value: 0.4 } };
export function usePalette(p) {
  shared.uShadow.value.set(p.shadow);
  shared.uSun.value.set(p.sun);
  shared.uSunStrength.value = p.sunStrength;
}

const cache = new Map();
/**
 * toon(color | {color, map, side, emissive}) -> MeshToonMaterial with palette shading.
 * Materials are cached by color+map so identical pieces share one.
 */
export function toon(opts) {
  if (typeof opts === 'number' || typeof opts === 'string') opts = { color: opts };
  const key = JSON.stringify({ c: opts.color, m: opts.map?.uuid, s: opts.side, e: opts.emissive, r: opts.ramp, a: opts.alphaTest });
  if (cache.has(key)) return cache.get(key);
  const m = new THREE.MeshToonMaterial({
    color: opts.color ?? 0xffffff,
    map: opts.map ?? null,
    gradientMap: getGradientMap(opts.ramp ?? 'room'),
    side: opts.side ?? THREE.FrontSide,
    alphaTest: opts.alphaTest ?? 0,   // cut-out decals (a logo on a shirt): the clear part of the texture is not drawn
  });
  m.userData.emissiveBoost = opts.emissive ?? 0;
  m.onBeforeCompile = (shader) => {
    shader.uniforms.uShadow = shared.uShadow;
    shader.uniforms.uSun = shared.uSun;
    shader.uniforms.uSunStrength = shared.uSunStrength;
    shader.uniforms.uEmit = { value: m.userData.emissiveBoost };
    shader.fragmentShader = shader.fragmentShader
      .replace('void main() {', 'uniform vec3 uShadow; uniform vec3 uSun; uniform float uSunStrength; uniform float uEmit;\nvoid main() {')
      .replace(
        'vec3 outgoingLight = reflectedLight.directDiffuse + reflectedLight.indirectDiffuse + totalEmissiveRadiance;',
        `vec3 alb = max(diffuseColor.rgb, vec3(0.004));
        vec3 dd = reflectedLight.directDiffuse / (alb * RECIPROCAL_PI);
        float fillBand = clamp(dd.r, 0.0, 1.0);
        float sunLit = smoothstep(0.35, 0.65, dd.g);
        vec3 tone = mix(uShadow, vec3(1.0), fillBand);
        vec3 outgoingLight = diffuseColor.rgb * tone + diffuseColor.rgb * uSun * (uSunStrength * sunLit);
        outgoingLight = mix(outgoingLight, diffuseColor.rgb * 1.15, uEmit);`
      );
  };
  m.customProgramCacheKey = () => 'palette-toon';
  cache.set(key, m);
  return m;
}

export function glass(p, opacity = 0.22) {
  return new THREE.MeshBasicMaterial({ color: p.glass, transparent: true, opacity, depthWrite: false, side: THREE.DoubleSide });
}

/** Emissive-looking flat color (light panels, screens). Still outlined. */
export function flat(color) {
  return new THREE.MeshBasicMaterial({ color });
}

/**
 * Convert any loaded object (GLB) to the toon system. `recolor` maps a source
 * material name (or '*') to a palette color; textured materials keep their map. `side` overrides the side the file
 * gives each material (people: see people.js).
 */
export function toonify(root, recolor = {}, ramp = 'room', { side } = {}) {
  root.traverse((o) => {
    if (!o.isMesh) return;
    const conv = (src) => {
      const name = src.name || '';
      const color = recolor[name] ?? recolor['*'];
      // a see-through textured material is a decal (a logo, a slogan): keep it a cut-out
      const decal = src.map && (src.transparent || src.alphaTest > 0);
      const sd = side ?? src.side;
      if (decal) { o.userData.decal = true; return toon({ color: color ?? 0xffffff, map: src.map, side: sd, ramp, alphaTest: 0.5 }); }
      if (src.map) return toon({ color: color ?? 0xffffff, map: src.map, side: sd, ramp });
      return toon({ color: color ?? (src.color ? '#' + src.color.getHexString() : 0xffffff), side: sd, ramp });
    };
    o.material = Array.isArray(o.material) ? o.material.map(conv) : conv(o.material);
    // decals sit a hair off the surface: no shadow of their own, and no ink (the outline pass draws whole quads)
    o.castShadow = !o.userData.decal;
    o.receiveShadow = true;
    if (o.userData.decal) o.layers.set(LAYER_NO_INK);
  });
  return root;
}

// ---------------------------------------------------------------- lights
export const LAYER_NO_INK = 1; // objects only on this layer skip the outline pass entirely
export const LAYER_CHARACTER = 2; // characters: ink from depth jumps only, never from normal creases (no face lines)
export const LAYER_HILITE = 4; // set for one frame on the target's meshes while the lit outline is drawn
export function markCharacter(root) { root.traverse((o) => o.layers.set(LAYER_CHARACTER)); }

export function addLights(scene, { fillDir, sunDir, shadowBox }) {
  // Fill: soft room light, red channel only (see toon()).
  const fill = new THREE.DirectionalLight(0xff0000, 1);
  fill.position.copy(fillDir).normalize().multiplyScalar(10);
  scene.add(fill);
  // Sun: green channel only, casts the hard window shapes.
  const sun = new THREE.DirectionalLight(0x00ff00, 1);
  sun.position.copy(sunDir).normalize().multiplyScalar(40);
  sun.target.position.set(0, 0, 0);
  sun.castShadow = true;
  sun.shadow.mapSize.set(4096, 4096);
  const c = sun.shadow.camera;
  c.left = -shadowBox; c.right = shadowBox; c.top = shadowBox; c.bottom = -shadowBox; c.near = 1; c.far = 90;
  sun.shadow.bias = -0.0005;
  sun.shadow.normalBias = 0.02;
  sun.shadow.radius = 3;
  sun.shadow.blurSamples = 8;
  scene.add(sun, sun.target);
  return { fill, sun };
}

// ---------------------------------------------------------------- ink outline pass
const quadGeo = new THREE.BufferGeometry();
quadGeo.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));

export class InkRenderer {
  constructor(renderer, palette) {
    this.renderer = renderer;
    this.color = new THREE.WebGLRenderTarget(1, 1, { samples: 4 });
    this.color.texture.colorSpace = THREE.SRGBColorSpace;
    this.geo = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
    this.geo.depthTexture = new THREE.DepthTexture(1, 1, THREE.FloatType);
    // the thing the player is about to use: drawn alone, so the composite can tell which pixels are it and seen
    this.hi = new THREE.WebGLRenderTarget(1, 1, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
    this.hi.depthTexture = new THREE.DepthTexture(1, 1, THREE.FloatType);
    /** set each frame: { meshes, glow 0..1, rect: [x0, y0, x1, y1] its screen bounds 0..1 } or null */
    this.highlight = null;
    this.normalMat = new THREE.ShaderMaterial({
      side: THREE.DoubleSide,
      // skinning- and morph-aware so animated characters are inked in their posed shape and facial expression
      vertexShader: `varying vec3 vN;
        #include <common>
        #include <morphtarget_pars_vertex>
        #include <skinning_pars_vertex>
        void main(){
          #include <beginnormal_vertex>
          #include <morphinstance_vertex>
          #include <morphnormal_vertex>
          #include <skinbase_vertex>
          #include <skinnormal_vertex>
          #include <defaultnormal_vertex>
          #include <begin_vertex>
          #include <morphtarget_vertex>
          #include <skinning_vertex>
          #include <project_vertex>
          vN = normalize(transformedNormal);
        }`,
      uniforms: { uCrease: { value: 1 } },
      fragmentShader: `uniform float uCrease; varying vec3 vN; void main(){ vec3 n = normalize(vN); if(!gl_FrontFacing) n = -n; gl_FragColor = vec4(n*0.5+0.5, uCrease); }`,
    });
    this.comp = new THREE.Mesh(quadGeo, new THREE.ShaderMaterial({
      depthTest: false, depthWrite: false,
      uniforms: {
        tColor: { value: this.color.texture }, tNormal: { value: this.geo.texture }, tDepth: { value: this.geo.depthTexture },
        uRes: { value: new THREE.Vector2() }, uPx: { value: 1 }, uNear: { value: 0.1 }, uFar: { value: 200 },
        uInk: { value: new THREE.Color(palette.ink) }, // Color() converts hex to linear
        tHi: { value: this.hi.texture }, tHiDepth: { value: this.hi.depthTexture }, uHi: { value: 0 }, uHiRect: { value: new THREE.Vector4(0, 0, 1, 1) },
      },
      vertexShader: `varying vec2 vUv; void main(){ vUv = position.xy*0.5+0.5; gl_Position = vec4(position.xy,0.0,1.0); }`,
      fragmentShader: `
        uniform sampler2D tColor, tNormal, tDepth; uniform vec2 uRes; uniform float uPx, uNear, uFar; uniform vec3 uInk;
        uniform sampler2D tHi, tHiDepth; uniform float uHi; uniform vec4 uHiRect;
        varying vec2 vUv;
        // inverse view depth: linear in screen space across any plane, so its
        // second difference is ~0 on flat surfaces even at grazing angles.
        float invZ(vec2 uv){ float d = texture2D(tDepth, uv).x; float z = (uNear*uFar)/((uFar-uNear)*d - uFar); return 1.0/(-z); }
        vec3 nrm(vec2 uv){ return texture2D(tNormal, uv).xyz*2.0-1.0; }
        float silh(vec2 uv, vec2 o){
          float c = invZ(uv), a = invZ(uv-o), b = invZ(uv+o);
          float lap = (2.0*c - a - b) / c;          // >0 when this pixel is the near side of a step
          return smoothstep(0.012, 0.03, lap);
        }
        float crease(vec2 uv, vec2 o){
          vec4 tc = texture2D(tNormal, uv), tb = texture2D(tNormal, uv+o);
          float d = dot(tc.xyz*2.0-1.0, tb.xyz*2.0-1.0);
          // alpha 0 = character pixel: no crease ink there
          return smoothstep(0.86, 0.70, d) * tc.a * tb.a;
        }
        float linZ(sampler2D t, vec2 uv){ float d = texture2D(t, uv).x; return -(uNear*uFar)/((uFar-uNear)*d - uFar); }
        // 1 where the target covers this pixel and nothing stands in front of it
        float hiSeen(vec2 uv){
          if (texture2D(tHi, uv).a < 0.5) return 0.0;
          return step(linZ(tHiDepth, uv), linZ(tDepth, uv) * 1.004 + 0.003);
        }
        void main(){
          vec4 col = texture2D(tColor, vUv);
          vec2 px = uPx / uRes;
          float e = 0.0;
          e = max(e, silh(vUv, vec2(px.x,0.0)));
          e = max(e, silh(vUv, vec2(0.0,px.y)));
          e = max(e, silh(vUv, px*vec2(0.7071, 0.7071)));
          e = max(e, silh(vUv, px*vec2(0.7071,-0.7071)));
          e = max(e, crease(vUv, vec2(px.x,0.0)));
          e = max(e, crease(vUv, vec2(0.0,px.y)));
          // fade far-away lines a little so the distance doesn't turn to scribble
          float z = 1.0/invZ(vUv);
          e *= mix(1.0, 0.55, smoothstep(14.0, 40.0, z));
          // the target: a black outline a little heavier than the ink, traced around its whole shape (not around
          // whatever stands in front of it), and hidden where something nearer covers it.
          vec3 ink = uInk; float inkA = 0.92;
          // only near the target on screen (the search below is the costly part)
          if (uHi > 0.0 && vUv.x > uHiRect.x && vUv.y > uHiRect.y && vUv.x < uHiRect.z && vUv.y < uHiRect.w) {
            float raw = step(0.5, texture2D(tHi, vUv).a);
            float d = 9.0, zt = 0.0;
            for (int i = 1; i <= 6; i++) {
              vec2 o = px / uPx * (float(i) * 0.5);
              vec2 q = o * 0.7071;
              vec2 uv8[8];
              uv8[0] = vUv+vec2(o.x,0.0); uv8[1] = vUv-vec2(o.x,0.0); uv8[2] = vUv+vec2(0.0,o.y); uv8[3] = vUv-vec2(0.0,o.y);
              uv8[4] = vUv+q; uv8[5] = vUv-q; uv8[6] = vUv+vec2(q.x,-q.y); uv8[7] = vUv+vec2(-q.x,q.y);
              for (int k = 0; k < 8; k++) {
                float sk = step(0.5, texture2D(tHi, uv8[k]).a);
                if (sk != raw) { d = float(i) * 0.5; zt = linZ(tHiDepth, uv8[k]); break; }
              }
              if (d < 9.0) break;
            }
            float w = 1.3 * uPx;   // each side of the edge: together a little under twice the ink line
            float line = 1.0 - smoothstep(w, w + 0.75, d);
            // inside the edge: only where the target itself is seen; outside: only where what is here is behind it
            float shown = raw > 0.5 ? hiSeen(vUv) : step(zt, linZ(tDepth, vUv) * 1.004 + 0.003);
            col.rgb = mix(col.rgb, uInk, line * shown * uHi * 0.95);
          }
          // tColor is an sRGB target: sampling decodes to linear, so re-encode for the screen
          gl_FragColor = vec4(mix(col.rgb, ink, e*inkA), 1.0);
          #include <colorspace_fragment>
        }`,
    }));
    this.compScene = new THREE.Scene();
    this.compScene.add(this.comp);
    this.compCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.comp.frustumCulled = false;
  }

  shadowDirty = true;
  setSize(w, h) {
    this.color.setSize(w, h);
    this.geo.setSize(w, h);
    this.hi.setSize(w, h);
    const u = this.comp.material.uniforms;
    u.uRes.value.set(w, h);
    // constant visual weight: about 1.25 px at 720p, scaling with resolution
    u.uPx.value = Math.max(1, h / 720 * 1.25);
  }

  render(scene, camera) {
    const r = this.renderer;
    const u = this.comp.material.uniforms;
    u.uNear.value = camera.near; u.uFar.value = camera.far;
    // 1. normals + depth (ink layer only)
    const mask = camera.layers.mask;
    camera.layers.set(0);
    scene.overrideMaterial = this.normalMat;
    const bg = scene.background; scene.background = null;
    r.setRenderTarget(this.geo);
    r.setClearColor(0x808080, 1);
    r.clear();
    this.normalMat.uniforms.uCrease.value = 1;
    r.render(scene, camera);
    // characters: same depth buffer, crease flag off (depth silhouettes only)
    r.autoClear = false;
    camera.layers.set(LAYER_CHARACTER);
    this.normalMat.uniforms.uCrease.value = 0;
    r.render(scene, camera);
    r.autoClear = true;
    // the target alone (same normals material: alpha 1 marks it)
    const h = this.highlight;
    u.uHi.value = h && h.glow > 0 && h.meshes.length ? h.glow : 0;
    if (u.uHi.value > 0) {
      for (const m of h.meshes) m.layers.enable(LAYER_HILITE);
      camera.layers.set(LAYER_HILITE);
      r.setRenderTarget(this.hi);
      r.setClearColor(0x000000, 0);
      r.clear();
      this.normalMat.uniforms.uCrease.value = 1;
      r.render(scene, camera);
      for (const m of h.meshes) m.layers.disable(LAYER_HILITE);
      const pad = 6 * u.uPx.value;
      u.uHiRect.value.set(h.rect[0] - pad / u.uRes.value.x, h.rect[1] - pad / u.uRes.value.y, h.rect[2] + pad / u.uRes.value.x, h.rect[3] + pad / u.uRes.value.y);
    }
    scene.overrideMaterial = null;
    scene.background = bg;
    camera.layers.mask = mask;
    // 2. color (shadow map refreshes here, with every layer visible)
    // the shadow map is the costliest pass: when people move it is redrawn every other frame (30 a second)
    this.frameNo = (this.frameNo ?? 0) + 1;
    if (this.shadowDirty && (this.frameNo & 1)) { r.shadowMap.needsUpdate = true; this.shadowDirty = false; }
    r.setRenderTarget(this.color);
    r.render(scene, camera);
    // 3. composite
    r.setRenderTarget(null);
    r.render(this.compScene, this.compCam);
  }
}
