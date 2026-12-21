import * as THREE from 'three'
import { RENDER } from './config.js'
import { hash, mixHex } from './world/noise.js'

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
  float sd = max(dot(d, normalize(sunDir)), 0.0);
  col += sunColor * (pow(sd, 1200.0) * 3.0 + pow(sd, 48.0) * 0.22 + pow(sd, 5.0) * 0.10);
  if (d.y > 0.0) {
    // zwei Wolkenschichten: große Haufenwolken tief unten, zarte Schleier hoch oben
    vec2 flow = vec2(time * 0.0055, time * 0.0018);
    vec2 uv = d.xz / (d.y + 0.26) * 0.82 + flow;
    float n = fbm(uv * 1.42);
    float detail = fbm(uv * 3.9 + 4.0);
    float shape = n * 0.74 + detail * 0.26;
    float cov = 1.08 - cloudAmount * 0.92;
    float c1 = smoothstep(cov, cov + 0.15, shape);
    float c2 = smoothstep(cov + 0.07, cov + 0.27, shape + detail * 0.10);
    // hohe Cirrusstreifen
    vec2 uv2 = uv * vec2(0.52, 1.55) + vec2(3.1, -1.7);
    float cirrus = smoothstep(0.60, 0.86, fbm(uv2 * 1.6 + fbm(uv * 0.9) * 0.8));
    float horizonFade = smoothstep(0.015, 0.18, d.y);
    float cloud = c1 * horizonFade;
    float sunGlow = pow(max(dot(d, normalize(sunDir)), 0.0), 3.0);
    vec3 cCol = mix(cloudShade, cloudColor, clamp(c2 * 0.82 + (1.0 - horizonFade) * 0.22 + sunGlow * 0.32, 0.0, 1.0));
    col = mix(col, cCol, cloud * 0.84);
    col = mix(col, cloudColor, cirrus * horizonFade * 0.20);
    col = mix(col, horizonColor, (1.0 - smoothstep(0.0, 0.14, d.y)) * 0.34);
    // warmer Dunstsaum über dem Horizont
    col += vec3(0.035, 0.026, 0.012) * (1.0 - smoothstep(0.0, 0.26, d.y)) * (0.35 + sunGlow);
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
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(9000, 36, 18), mat)
  mesh.renderOrder = -4
  mesh.frustumCulled = false
  return mesh
}

// ---------- Umgebungs-Reflexion (PMREM aus Äquirect-Bild) ----------
function makeEnvCanvas(P) {
  const S = P.sky
  const c = document.createElement('canvas'); c.width = 1024; c.height = 512
  const ctx = c.getContext('2d')
  const g = ctx.createLinearGradient(0, 0, 0, 512)
  g.addColorStop(0, S.top); g.addColorStop(0.46, S.horizon); g.addColorStop(0.52, S.horizon); g.addColorStop(0.56, '#9b9d86'); g.addColorStop(1, '#4d5642')
  ctx.fillStyle = g; ctx.fillRect(0, 0, 1024, 512)
  const ce = Math.cos(S.sunEl)
  const sd = { x: Math.sin(S.sunAz) * ce, y: Math.sin(S.sunEl), z: Math.cos(S.sunAz) * ce }
  const a = Math.atan2(sd.x, sd.z)
  const u = ((a / (Math.PI * 2)) + 0.5) * 1024
  const v = Math.max(0.06, Math.min(0.5, 0.5 - (sd.y / Math.PI))) * 512
  const rg = ctx.createRadialGradient(u, v, 4, u, v, 170)
  rg.addColorStop(0, 'rgba(255,250,235,1)'); rg.addColorStop(0.08, 'rgba(255,245,220,0.9)'); rg.addColorStop(0.3, 'rgba(255,240,215,0.25)'); rg.addColorStop(1, 'rgba(255,240,215,0)')
  ctx.fillStyle = rg; ctx.fillRect(0, 0, 1024, 512)
  ctx.fillStyle = 'rgba(255,255,255,0.18)'
  for (let i = 0; i < 9; i++) {
    const x = hash(i * 3.1) * 1024, y = 80 + hash(i * 5.7) * 130, w = 130 + hash(i) * 160
    ctx.beginPath(); ctx.ellipse(x, y, w, 18 + hash(i + 2) * 12, 0, 0, 6.283); ctx.fill()
  }
  return c
}

// ---------- Gesamtes Umgebungs-System (folgt der Landschaftsregion) ----------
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

  // Große Bodenfläche als Horizont-Übergang (folgt der Kamera, verschmilzt im Nebel)
  const groundDisc = new THREE.Mesh(
    new THREE.CircleGeometry(13000, 40),
    new THREE.MeshBasicMaterial({ color: '#7f916a', fog: true }),
  )
  groundDisc.rotation.x = -Math.PI / 2
  // Unterhalb des Wasserspiegels (-1,66 m), damit Flüsse und Seen sichtbar bleiben
  groundDisc.position.y = -1.98
  groundDisc.renderOrder = -2
  groundDisc.frustumCulled = false
  scene.add(groundDisc)

  let envRT = null
  let lastEnvKey = ''
  const sunVec = new THREE.Vector3()
  let currentProfile = null

  /** Übernimmt Himmel, Nebel, Licht und Bodenfarbe einer Landschaftsregion. */
  function applyProfile(P, envKey = '') {
    if (!P) return
    const S = P.sky
    currentProfile = P
    const u = sky.material.uniforms
    // Klarer, blauer Himmel zum Horizont hin – der warme Sonnensaum bleibt als eigener Dunst erhalten
    const hCol = mixHex(S.horizon, S.top, 0.42)
    u.topColor.value.set(mixHex(S.top, '#2f6fb5', 0.35))
    u.horizonColor.value.set(mixHex(hCol, '#b9d6ea', 0.30))
    u.groundColor.value.set(S.ground)
    u.sunColor.value.set(S.sunColor); u.cloudColor.value.set(S.cloudColor); u.cloudShade.value.set(S.cloudShade)
    u.cloudAmount.value = S.cloudAmount
    const ce = Math.cos(S.sunEl)
    sunVec.set(Math.sin(S.sunAz) * ce, Math.sin(S.sunEl), Math.cos(S.sunAz) * ce).normalize()
    u.sunDir.value.copy(sunVec)
    fog.color.set(S.fog)
    fog.near = P.fogNear ?? RENDER.fogNear
    fog.far = P.fogFar ?? RENDER.fogFar
    hemi.color.set(S.hemiSky); hemi.groundColor.set(S.hemiGround); hemi.intensity = S.hemiIntensity
    sun.color.set(S.sunLight); sun.intensity = S.sunIntensity
    renderer.toneMappingExposure = S.exposure
    groundDisc.material.color.set(mixHex(P.grass?.[0] || '#6f8a55', S.horizon, 0.3))
    if (envKey && envKey !== lastEnvKey) {
      lastEnvKey = envKey
      if (envRT) { envRT.dispose(); envRT = null }
      const tex = new THREE.CanvasTexture(makeEnvCanvas(P))
      tex.mapping = THREE.EquirectangularReflectionMapping
      tex.colorSpace = THREE.SRGBColorSpace
      envRT = pmrem.fromEquirectangular(tex)
      tex.dispose()
      scene.environment = envRT.texture
      scene.environmentIntensity = 0.72
    }
  }

  function update(camera, focus, forward, time) {
    sky.position.copy(camera.position)
    sky.material.uniforms.time.value = time
    groundDisc.position.x = camera.position.x
    groundDisc.position.z = camera.position.z
    // Horizontfläche folgt der örtlichen Trassenhöhe (focus.y = Gleishöhe + 2,2 m) und liegt
    // damit immer knapp unter dem Wasserspiegel – auch in Tieflagen unter NN, wo eine feste
    // Höhe von −1,98 m sonst die ganze Landschaft verdecken würde.
    groundDisc.position.y = focus.y - 4.6
    sun.position.copy(focus).addScaledVector(sunVec, 150)
    sun.target.position.copy(focus).addScaledVector(forward, 6)
    sun.target.updateMatrixWorld()
  }

  function dispose() {
    if (envRT) envRT.dispose()
    sky.geometry.dispose(); sky.material.dispose()
    groundDisc.geometry.dispose(); groundDisc.material.dispose()
    pmrem.dispose()
  }

  return {
    sky, sun, hemi, fog, applyProfile, update, dispose,
    get theme() { return currentProfile },
    get sunDir() { return sunVec },
  }
}
