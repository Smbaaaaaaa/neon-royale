import * as THREE from 'three'
import { RENDER, sunDirection } from './config.js'
import { clamp, hash, lerp } from './geometry.js'

// ---------- Himmel (Shader) ----------
const SKY_VERT = /* glsl */`
varying vec3 vDir;
void main() {
  vDir = normalize(position);
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * mv;
  gl_Position.z = gl_Position.w; // immer am äußersten Rand
}`
const SKY_FRAG = /* glsl */`
precision highp float;
varying vec3 vDir;
uniform vec3 topColor, horizonColor, groundColor, sunColor, sunDir, cloudColor, cloudShade;
uniform float cloudAmount, time;
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
}
float fbm(vec2 p) {
  float v = 0.0, a = 0.5;
  for (int i = 0; i < 5; i++) { v += a * noise(p); p = p * 2.03 + vec2(17.3, 9.1); a *= 0.5; }
  return v;
}
void main() {
  vec3 d = normalize(vDir);
  float h = clamp(d.y, -1.0, 1.0);
  float t = clamp(h * 1.35, 0.0, 1.0);
  vec3 col = mix(horizonColor, topColor, pow(t, 0.62));
  col = mix(col, groundColor, smoothstep(0.005, -0.22, h));
  // Sonne
  float sd = max(dot(d, normalize(sunDir)), 0.0);
  col += sunColor * (pow(sd, 1200.0) * 3.0 + pow(sd, 48.0) * 0.22 + pow(sd, 5.0) * 0.10);
  // Wolken als weiche Schicht über dem Horizont
  if (d.y > 0.0) {
    vec2 uv = d.xz / (d.y + 0.24) * 0.85 + vec2(time * 0.005, time * 0.0016);
    float n = fbm(uv * 1.45);
    float detail = fbm(uv * 3.7 + 4.0);
    float shape = n * 0.72 + detail * 0.28;
    float c1 = smoothstep(1.02 - cloudAmount, 1.02 - cloudAmount + 0.22, shape);
    float c2 = smoothstep(1.10 - cloudAmount, 1.30 - cloudAmount, shape);
    float horizonFade = smoothstep(0.015, 0.20, d.y);
    float cloud = c1 * horizonFade;
    vec3 cCol = mix(cloudShade, cloudColor, clamp(c2 * 0.75 + (1.0 - horizonFade) * 0.2 + pow(max(dot(d, normalize(sunDir)), 0.0), 3.0) * 0.35, 0.0, 1.0));
    col = mix(col, cCol, cloud * 0.88);
    // zarter Dunst am Horizont
    col = mix(col, horizonColor, (1.0 - smoothstep(0.0, 0.12, d.y)) * 0.30);
  }
  gl_FragColor = vec4(col, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`

export function createSky() {
  const uniforms = {
    topColor: { value: new THREE.Color('#3d7dbb') },
    horizonColor: { value: new THREE.Color('#eadfcb') },
    groundColor: { value: new THREE.Color('#c9d6d5') },
    sunColor: { value: new THREE.Color('#fff1d4') },
    sunDir: { value: new THREE.Vector3(0.3, 0.5, 0.8) },
    cloudColor: { value: new THREE.Color('#fff8ec') },
    cloudShade: { value: new THREE.Color('#c5ced8') },
    cloudAmount: { value: 0.5 },
    time: { value: 0 },
  }
  const mat = new THREE.ShaderMaterial({
    uniforms, vertexShader: SKY_VERT, fragmentShader: SKY_FRAG,
    side: THREE.BackSide, depthTest: false, depthWrite: false, fog: false, toneMapped: true,
  })
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(4200, 40, 20), mat)
  mesh.renderOrder = -4
  mesh.frustumCulled = false
  return mesh
}

export function applySkyTheme(sky, theme) {
  const u = sky.material.uniforms
  u.topColor.value.set(theme.skyTop)
  u.horizonColor.value.set(theme.skyHorizon)
  u.groundColor.value.set(theme.skyGround)
  u.sunColor.value.set(theme.sunColor)
  u.cloudColor.value.set(theme.cloudColor)
  u.cloudShade.value.set(theme.cloudShade)
  u.cloudAmount.value = theme.cloudAmount
  const sd = sunDirection(theme); u.sunDir.value.set(sd.x, sd.y, sd.z)
}

// ---------- Fernhorizont (Bergketten / Hügel) ----------
function ridgeProfile(angle, seed, alpine) {
  // Periodische Überlagerung, damit der Ring am Nahtpunkt geschlossen bleibt.
  let v = 0.5 + 0.25 * Math.sin(angle * 3 + seed) + 0.16 * Math.sin(angle * 7 + seed * 2.1) + 0.09 * Math.sin(angle * 13 + seed * 0.7)
  if (alpine) {
    const jag = Math.pow(Math.abs(Math.sin(angle * 11 + seed * 1.3)), 0.7)
    v = 0.26 + 0.46 * jag + 0.22 * Math.pow(Math.abs(Math.sin(angle * 4.3 + seed * 2.4)), 1.6) + 0.10 * Math.sin(angle * 19 + seed)
  }
  return clamp(v, 0.08, 1.0)
}
function colorMixHex(a, b, t) {
  const ca = new THREE.Color(a), cb = new THREE.Color(b)
  return ca.lerp(cb, t)
}

function buildHorizonLayer(cfg, theme, seed, far) {
  const segs = 220, radius = cfg.radius
  const positions = [], colors = [], indices = []
  const snowCol = new THREE.Color('#f1f5f8')
  for (let i = 0; i <= segs; i++) {
    const a = (i / segs) * Math.PI * 2
    const n = ridgeProfile(a, seed, theme.label?.includes('Alpen') || theme.horizon[0]?.snow > 0)
    const top = cfg.amp * (0.28 + 0.72 * n)
    const bottom = -constantBase(theme)
    const x = Math.sin(a) * radius, z = Math.cos(a) * radius
    positions.push(x, bottom, z, x, top, z)
    const haze = far ? 0.56 : 0.40
    const base = colorMixHex(cfg.base, theme.skyHorizon, haze)
    let peak = colorMixHex(cfg.peak, theme.skyHorizon, haze * 0.78)
    if (cfg.snow > 0) {
      const sAmt = clamp((n - cfg.snow) / (1 - cfg.snow), 0, 1)
      peak = peak.lerp(snowCol, sAmt * 0.86)
    }
    colors.push(base.r, base.g, base.b, peak.r, peak.g, peak.b)
    if (i < segs) {
      const a0 = i * 2, b0 = a0 + 1, a1 = a0 + 2, b1 = a0 + 3
      // Innenansicht des Rings
      indices.push(a0, a1, b0, b0, a1, b1)
    }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  g.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3))
  g.setIndex(indices)
  const m = new THREE.MeshBasicMaterial({ vertexColors: true, fog: false, depthTest: false, depthWrite: false, side: THREE.DoubleSide, toneMapped: false })
  const mesh = new THREE.Mesh(g, m)
  mesh.frustumCulled = false
  mesh.renderOrder = far ? -3 : -2
  return mesh
}
function constantBase() { return 90 }

// ---------- Umgebungs-Reflexion (PMREM aus Äquirect-Bild) ----------
function makeEnvCanvas(theme) {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 512
  const ctx = c.getContext('2d')
  const g = ctx.createLinearGradient(0, 0, 0, 512)
  g.addColorStop(0, theme.skyTop); g.addColorStop(0.46, theme.skyHorizon); g.addColorStop(0.52, theme.skyHorizon); g.addColorStop(0.56, '#9b9d86'); g.addColorStop(1, '#4d5642')
  ctx.fillStyle = g; ctx.fillRect(0, 0, 1024, 512)
  const sd = sunDirection(theme)
  const a = Math.atan2(sd.x, sd.z)
  const u = ((a / (Math.PI * 2)) + 0.5) * 1024
  const v = clamp(0.5 - (sd.y / Math.PI) * 1.0, 0.06, 0.5) * 512
  const rg = ctx.createRadialGradient(u, v, 4, u, v, 170)
  rg.addColorStop(0, 'rgba(255,250,235,1)'); rg.addColorStop(0.08, 'rgba(255,245,220,0.9)'); rg.addColorStop(0.3, 'rgba(255,240,215,0.25)'); rg.addColorStop(1, 'rgba(255,240,215,0)')
  ctx.fillStyle = rg; ctx.fillRect(0, 0, 1024, 512)
  // weiche Wolkenbänder für realistische Reflexe auf Glas und Lack
  ctx.fillStyle = 'rgba(255,255,255,0.18)'
  for (let i = 0; i < 9; i++) {
    const x = hash(i * 3.1) * 1024, y = 80 + hash(i * 5.7) * 130, w = 130 + hash(i) * 160
    ctx.beginPath(); ctx.ellipse(x, y, w, 18 + hash(i + 2) * 12, 0, 0, 6.283); ctx.fill()
  }
  return c
}

// ---------- Gesamtes Umgebungs-System ----------
export function createEnvironment(renderer, scene, { shadowSize = 2048 } = {}) {
  const pmrem = new THREE.PMREMGenerator(renderer)
  const sky = createSky()
  scene.add(sky)

  const fog = new THREE.Fog('#d5dfe3', RENDER.fogNear, RENDER.fogFar)
  scene.fog = fog

  const hemi = new THREE.HemisphereLight('#d3e6ff', '#69754f', 0.82)
  scene.add(hemi)

  const sun = new THREE.DirectionalLight('#fff0d2', 2.85)
  sun.castShadow = true
  sun.shadow.mapSize.set(shadowSize, shadowSize)
  sun.shadow.camera.near = 10
  sun.shadow.camera.far = 320
  sun.shadow.camera.left = -42
  sun.shadow.camera.right = 42
  sun.shadow.camera.top = 46
  sun.shadow.camera.bottom = -42
  sun.shadow.bias = -0.00035
  sun.shadow.normalBias = 0.045
  scene.add(sun)
  scene.add(sun.target)

  let horizonFar = null, horizonNear = null
  let envRT = null
  const sunVec = new THREE.Vector3()
  let currentTheme = null

  function applyTheme(theme) {
    currentTheme = theme
    applySkyTheme(sky, theme)
    fog.color.set(theme.fog); fog.near = RENDER.fogNear; fog.far = RENDER.fogFar
    hemi.color.set(theme.hemiSky); hemi.groundColor.set(theme.hemiGround); hemi.intensity = theme.hemiIntensity
    sun.color.set(theme.sunLight); sun.intensity = theme.sunIntensity
    const sd = sunDirection(theme); sunVec.set(sd.x, sd.y, sd.z).normalize()

    if (horizonFar) { scene.remove(horizonFar); horizonFar.geometry.dispose(); horizonFar.material.dispose() }
    if (horizonNear) { scene.remove(horizonNear); horizonNear.geometry.dispose(); horizonNear.material.dispose() }
    const layers = theme.horizon || []
    horizonNear = layers[0] ? buildHorizonLayer(layers[0], theme, 1.7, false) : null
    horizonFar = layers[1] ? buildHorizonLayer(layers[1], theme, 4.3, true) : null
    if (horizonFar) scene.add(horizonFar)
    if (horizonNear) scene.add(horizonNear)

    if (envRT) { envRT.dispose(); envRT = null }
    const tex = new THREE.CanvasTexture(makeEnvCanvas(theme))
    tex.mapping = THREE.EquirectangularReflectionMapping
    tex.colorSpace = THREE.SRGBColorSpace
    envRT = pmrem.fromEquirectangular(tex)
    tex.dispose()
    scene.environment = envRT.texture
    scene.environmentIntensity = 0.72
    renderer.toneMappingExposure = theme.exposure
  }

  function update(camera, focus, forward, time) {
    sky.position.copy(camera.position)
    sky.material.uniforms.time.value = time
    if (horizonFar) horizonFar.position.set(camera.position.x, 0, camera.position.z)
    if (horizonNear) horizonNear.position.set(camera.position.x, 0, camera.position.z)
    sun.position.copy(focus).addScaledVector(sunVec, 150)
    sun.target.position.copy(focus).addScaledVector(forward, 6)
    sun.target.updateMatrixWorld()
  }

  function dispose() {
    if (horizonFar) { horizonFar.geometry.dispose(); horizonFar.material.dispose() }
    if (horizonNear) { horizonNear.geometry.dispose(); horizonNear.material.dispose() }
    if (envRT) envRT.dispose()
    sky.geometry.dispose(); sky.material.dispose()
    pmrem.dispose()
  }

  return {
    sky, sun, hemi, fog, applyTheme, update, dispose,
    get theme() { return currentTheme },
    get sunDir() { return sunVec },
  }
}
