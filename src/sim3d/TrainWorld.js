import * as THREE from 'three'
import { CAMERA, WORLD_THEMES } from './config.js'
import { clamp, hash, smoothstep } from './geometry.js'
import { createSharedMaterials } from './materials.js'
import { createEnvironment } from './environment.js'
import { WorldStreamer } from './WorldStreamer.js'
import { buildTrainView } from './trainModel.js'

const fmt = (n) => new Intl.NumberFormat('de-DE').format(Math.round(n))
const fmtDist = (km) => {
  if (km < 1) return `${fmt(Math.max(0, km * 1000))} m`
  if (km < 10) return `${new Intl.NumberFormat('de-DE', { maximumFractionDigits: 1 }).format(km)} km`
  return `${fmt(km)} km`
}
const clockOf = (sec) => {
  const m = Math.floor(sec / 60) % 1440
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`
}

/** 0 = freie Strecke, 1 = im Tunnel; weicher Übergang kurz vor und nach den Portalen. */
function tunnelBlendAt(plan, s) {
  for (const t of plan?.tunnels || []) {
    if (s > t.s0 - 26 && s < t.s0 + 2) return smoothstep(t.s0 - 26, t.s0 + 2, s)
    if (s >= t.s0 + 2 && s <= t.s1 - 2) return 1
    if (s > t.s1 - 2 && s < t.s1 + 28) return 1 - smoothstep(t.s1 - 2, t.s1 + 28, s)
  }
  return 0
}
// Portalansicht in der Außenansicht: Einblenden 270–150 m vor dem Portal, Halten bis 50 m,
// Zurückdrehen 50–28 m davor. Die Röhrenblende beginnt erst 26 m vor dem Portal, deshalb
// überlappen sich die beiden Blickwechsel nicht. Im Stand und bei langsamer Fahrt bleibt die
// normale Zugansicht; die Portalansicht greift erst ab 15 km/h und voll ab 45 km/h.
const PORTAL_VIEW = { inA: 270, inB: 150, outA: 50, outB: 28, minSpeedKmh: 15, fullSpeedKmh: 45 }
const mix3 = (a, b, t) => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, z: a.z + (b.z - a.z) * t })
// Blickrichtung in Streckenkoordinaten (Gieren um die Hochachse, Nicken): so lassen sich
// Blickwechsel (Zug → Portal → Röhre) sauber um die Kamera herum drehen, ohne dass das Ziel
// durch die Kameraposition wandert.
function lookAnglesOf(d, c, s) {
  const lx = d.x * c + d.z * s, lz = -d.x * s + d.z * c
  return { yaw: Math.atan2(lx, -lz), pitch: Math.atan2(d.y, Math.hypot(lx, lz)) }
}
function blendLookAngles(a, b, t) {
  const dy = Math.atan2(Math.sin(b.yaw - a.yaw), Math.cos(b.yaw - a.yaw))
  return { yaw: a.yaw + dy * t, pitch: a.pitch + (b.pitch - a.pitch) * t }
}
function lookDirFromAngles(ang, c, s) {
  const cp = Math.cos(ang.pitch)
  const lx = Math.sin(ang.yaw) * cp, ly = Math.sin(ang.pitch), lz = -Math.cos(ang.yaw) * cp
  return { x: lx * c - lz * s, y: ly, z: lx * s + lz * c }
}

function nextStopFor(route, routePos, mode) {
  const st = route.stations
  for (let i = 0; i < st.length; i++) if (st[i].km > routePos + 0.02) return { next: st[i], dist: st[i].km - routePos, index: i }
  return { next: st[st.length - 1], dist: Math.max(0, st[st.length - 1].km - routePos), index: st.length - 1 }
}

/**
 * 3D-Fahrszene: Three.js-Renderer, Welt-Streaming, Fahrzeug, Kameras und Effekte.
 * Wird von DbSimulator.jsx pro Frame mit dem Simulationszustand aufgerufen.
 */
export function createTrainWorld(canvas) {
  const renderer = new THREE.WebGLRenderer({
    canvas, antialias: true, alpha: false, stencil: false, powerPreference: 'high-performance',
  })
  renderer.outputColorSpace = THREE.SRGBColorSpace
  renderer.toneMapping = THREE.ACESFilmicToneMapping
  renderer.toneMappingExposure = 1.0
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = THREE.PCFSoftShadowMap
  renderer.shadowMap.autoUpdate = false // Schatten werden in renderFrame bedarfsgerecht aktualisiert
  renderer.setClearColor('#cbd8de')

  const scene = new THREE.Scene()
  const camera = new THREE.PerspectiveCamera(CAMERA.outside.fov, 16 / 9, 0.2, 24000)
  scene.add(camera)

  const M = createSharedMaterials(renderer)
  const shadowSize = (typeof window !== 'undefined' && window.innerWidth < 760) ? 1024 : 2048
  const env = createEnvironment(renderer, scene, { shadowSize })
  const streamer = new WorldStreamer(scene, M)
  // Warmes Licht begleitet den Zug im Tunnel (nur dort aktiv)
  const tunnelLight = new THREE.PointLight('#ffd7a0', 0, 70, 1.7)
  tunnelLight.visible = false
  scene.add(tunnelLight)

  // ---------- Geschwindigkeitsstreifen (kameragebunden) ----------
  const FX_COUNT = 96
  const fxPos = new Float32Array(FX_COUNT * 6)
  const fxGeo = new THREE.BufferGeometry()
  fxGeo.setAttribute('position', new THREE.BufferAttribute(fxPos, 3))
  const fxMat = new THREE.LineBasicMaterial({
    color: '#ffe0a0', transparent: true, opacity: 0, blending: THREE.AdditiveBlending,
    depthTest: false, depthWrite: false, toneMapped: false, fog: false,
  })
  const fxLines = new THREE.LineSegments(fxGeo, fxMat)
  fxLines.frustumCulled = false; fxLines.renderOrder = 999; fxLines.visible = false
  camera.add(fxLines)
  const fxDirs = Array.from({ length: FX_COUNT }, (_, i) => ({
    a: hash(i * 3.71 + 0.9) * Math.PI * 2, sp: 0.55 + hash(i * 7.3 + 1.2) * 0.85, ph: hash(i * 2.17 + 4.1),
  }))
  function updateSpeedFx(intensity, time, aspect, reduceMotion) {
    if (intensity <= 0.015) { fxLines.visible = false; return }
    fxLines.visible = true
    const amt = reduceMotion ? 0.35 : 1
    const fovRad = THREE.MathUtils.degToRad(camera.fov)
    const ext = Math.tan(fovRad / 2) * 3.0
    const aspectScale = aspect > 1 ? aspect * 0.7 : 0.9
    for (let i = 0; i < FX_COUNT; i++) {
      const d = fxDirs[i]
      const prog = ((time * d.sp * (0.45 + intensity * 2.1) + d.ph) % 1 + 1) % 1
      const r0 = (0.24 + prog * prog * 2.6) * ext
      const r1 = r0 + (0.07 + intensity * 0.55 * (0.35 + prog)) * ext
      const dx = Math.cos(d.a) * aspectScale, dy = Math.sin(d.a) * 0.72
      const o = i * 6
      fxPos[o] = dx * r0; fxPos[o + 1] = dy * r0; fxPos[o + 2] = -3
      fxPos[o + 3] = dx * r1; fxPos[o + 4] = dy * r1; fxPos[o + 5] = -3
    }
    fxGeo.attributes.position.needsUpdate = true
    fxMat.opacity = Math.min(0.85, intensity * 0.72 * amt)
  }

  // ---------- Zustand ----------
  let trainView = null, currentTrainId = null, curTrainRouteId = null
  let curRoute = null, curThemeName = 'nord'
  let journeyKey = null
  let worldS = 0
  let animSec = 0 // Animationszeit für Wolken, Windräder, Effekte; friert im Live-Picker ein
  let doorsVal = 0
  let camMode = 'outside', lastCamMode = ''
  let fov = CAMERA.outside.fov
  let orbit = { yaw: 0, elev: 0, zoom: 1 }
  let dragging = false, dragId = null, lastPX = 0, lastPY = 0
  let cssW = 0, cssH = 0, quality = 1, resKey = ''
  let lastRaw = 0, emaDt = 1 / 60, lastAdapt = 0
  let frames = 0
  let shadowT = -1, shadowS = -1e9, shadowCam = ''
  let lastEnvT = -10, lastEnvKey = ''
  let disposed = false
  const debug = { worldS: 0, camMode: 'outside', chunks: 0, quality: 1, frames: 0, worldSpeed: 0, region: '' }

  // ---------- Orbit-Steuerung (nur Außenansicht) ----------
  const onPointerDown = (e) => {
    if (camMode !== 'outside' || disposed) return
    if (e.pointerType === 'mouse' && e.button !== 0) return
    dragging = true; dragId = e.pointerId; lastPX = e.clientX; lastPY = e.clientY
    canvas.classList.add('is-dragging')
    try { canvas.setPointerCapture(e.pointerId) } catch { /* egal */ }
  }
  const onPointerMove = (e) => {
    if (!dragging || e.pointerId !== dragId) return
    const dx = e.clientX - lastPX, dy = e.clientY - lastPY
    lastPX = e.clientX; lastPY = e.clientY
    orbit.yaw = clamp(orbit.yaw - dx * 0.0045, -1.25, 1.25)
    orbit.elev = clamp(orbit.elev + dy * 0.0032, -0.18, 0.62)
  }
  const endDrag = (e) => {
    if (e && dragId !== null && e.pointerId !== dragId) return
    dragging = false; dragId = null
    canvas.classList.remove('is-dragging')
  }
  const onWheel = (e) => {
    if (camMode !== 'outside' || disposed) return
    e.preventDefault()
    orbit.zoom = clamp(orbit.zoom * (1 + Math.sign(e.deltaY) * 0.07), 0.62, 1.55)
  }
  const onDblClick = () => { if (camMode === 'outside') orbit = { yaw: 0, elev: 0, zoom: 1 } }
  canvas.addEventListener('pointerdown', onPointerDown)
  canvas.addEventListener('pointermove', onPointerMove)
  canvas.addEventListener('pointerup', endDrag)
  canvas.addEventListener('pointercancel', endDrag)
  canvas.addEventListener('lostpointercapture', endDrag)
  canvas.addEventListener('wheel', onWheel, { passive: false })
  canvas.addEventListener('dblclick', onDblClick)
  canvas.style.touchAction = 'none'

  function resize(w, h, force = false) {
    if (w < 2 || h < 2) return
    const raw = window.devicePixelRatio || 1
    const cap = w < 760 ? 1.2 : 1.75
    const dpr = Math.max(0.55, Math.min(raw, cap) * quality)
    const key = `${w}x${h}@${dpr.toFixed(3)}`
    if (!force && key === resKey) { cssW = w; cssH = h; return }
    resKey = key; cssW = w; cssH = h
    renderer.setPixelRatio(dpr)
    renderer.setSize(w, h, false)
    camera.aspect = w / h
    camera.updateProjectionMatrix()
  }

  function ensureTrain(train) {
    if (trainView && currentTrainId === train.id) return
    if (trainView) {
      scene.remove(trainView.group)
      trainView.dispose()
      trainView = null
    }
    trainView = buildTrainView(train, M)
    scene.add(trainView.group)
    currentTrainId = train.id
    curTrainRouteId = null
    doorsVal = -1 // erzwingt Setzen der Türstellung
    lastCamMode = '' // Kamera-/Cockpitmodus am neuen Modell erneut anwenden
  }

  function resetJourney(st, nowSec) {
    worldS = streamer.align ? streamer.align.leadIn : 0
    orbit = { yaw: 0, elev: 0, zoom: 1 }
    // Starttürstellung: im Auswahlbild offen, beim Fahrstart gemäß Simulation
    const target = st.stage === 'setup' ? 1 : (st.doorsOpen ? 1 : 0)
    doorsVal = target
    if (trainView) trainView.setDoors(doorsVal)
  }

  function buildEyeState(st, route) {
    const train = st.train, maxSpeed = Math.max(1, train.maxSpeed || 250)
    const speed = Math.max(0, st.speed || 0), ratio = clamp(speed / maxSpeed, 0, 1)
    const mode = st.mode || 'plan'
    const special = !!train.special
    const supersonicFree = mode === 'free' && speed >= 20000
    let nextName, nextDistText, nextSub, distKm = 0
    if (supersonicFree) {
      nextName = 'Deutschland-Rundfahrt'; nextDistText = `${fmt(st.totalDistance || 0)} km`; nextSub = 'Rekordfahrt'
    } else {
      const info = nextStopFor(route, st.routePos || 0, mode)
      nextName = info.next.name; nextDistText = fmtDist(info.dist); nextSub = info.next.platform; distKm = info.dist
    }
    const progress = mode === 'free' ? ((st.routePos || 0) / route.lengthKm) % 1 : clamp((st.routePos || 0) / route.lengthKm, 0, 1)
    const lastInput = st.lastInput || 'coast'
    let status = 'BEREIT'
    if (st.doorsOpen && speed < 0.5) status = 'TÜREN OFFEN'
    else if (lastInput === 'brake' && speed > 0.5) status = 'BREMSVORGANG'
    else if (special && speed >= maxSpeed - 0.5) status = 'REKORDTEMPO'
    else if (lastInput === 'power' && speed > 0.5) status = 'BESCHLEUNIGT'
    else if (speed > 0.5) status = 'FAHRT'
    return {
      speed, maxSpeed, ratio, doorsOpen: !!st.doorsOpen, throttle: lastInput === 'power',
      brakeActive: lastInput === 'brake', nextName, nextDistText, nextSub, distKm,
      clock: clockOf(st.simSeconds ?? (8 * 3600 + 12 * 60)), progress, freeMode: mode === 'free', line: route.line,
      status, special, currentSpeed: speed,
      gradientPermille: st.gradientPermille || 0,
      gradientText: st.gradientText || '0 ‰',
      brakingDistanceText: st.brakingDistanceText || '—',
    }
  }

  function updateCamera(pose, st, cam, ratio, fx, nowSec, dt, isShowcase, tunnel = 0, portalT = null) {
    const c = Math.cos(pose.h), s = Math.sin(pose.h)
    const py = pose.y || 0
    const toWorld = (x, y, z) => ({ x: pose.x + x * c - z * s, y: py + y, z: pose.z + x * s + z * c })
    const aspect = camera.aspect
    const portrait = aspect < 0.82
    const reduce = !!st.reduceMotion
    const special = !!st.train.special

    if (cam === 'cab') {
      const p = toWorld(CAMERA.cab.x, CAMERA.cab.y, CAMERA.cab.z)
      const ahead = streamer.poseAt(worldS + CAMERA.cab.lookAhead)
      camera.position.set(p.x, p.y, p.z)
      camera.up.set(0, 1, 0)
      // Blick folgt dem Höhenprofil der Trasse (auf ebener Strecke wie bisher nach vorn unten)
      camera.lookAt(ahead.x, (ahead.y || 0) + (CAMERA.cab.y - 9.2), ahead.z)
    } else if (cam === 'chase') {
      const ck = CAMERA.chase
      let camL = { x: ck.x, y: ck.y, z: ck.z }
      let lookL = { x: ck.look.x, y: ck.look.y, z: ck.look.z }
      if (tunnel > 0) {
        // In der Röhre rückt die Kamera seitlich hinter die Zugspitze und bleibt im Querschnitt
        camL = mix3(camL, { x: -2.2, y: 2.35, z: 9.5 }, tunnel)
        lookL = mix3(lookL, { x: 0.05, y: 2.45, z: -12 }, tunnel)
      }
      const p = toWorld(camL.x, camL.y, camL.z)
      const lk = toWorld(lookL.x, lookL.y, lookL.z)
      camera.position.set(p.x, p.y, p.z)
      camera.up.set(0, 1, 0)
      camera.lookAt(lk.x, lk.y, lk.z)
    } else {
      const b = CAMERA.outside
      const autoAz = (isShowcase && !reduce) ? Math.sin(nowSec * 0.10) * 0.055 : 0
      const az = b.az + orbit.yaw + autoAz
      const el = clamp(b.elev + orbit.elev, -0.05, 0.85)
      const r = b.radius * orbit.zoom * (portrait ? 1.25 : 1)
      const ty = b.look.y + (portrait ? 0.45 : 0)
      const lx = b.look.x, lz = b.look.z
      let cl = {
        x: lx + r * Math.cos(el) * Math.sin(az),
        y: ty + r * Math.sin(el),
        z: lz - r * Math.cos(el) * Math.cos(az),
      }
      // Portalansicht bei der Einfahrt: Die Außenkamera blickt auf dem Weg zum Tunnel
      // nach vorn auf Portal und Berg und dreht sich erst in der Röhre wieder zum Zug um.
      // So erlebt man Portal und Höhenkamm auch in der Standard-Außenansicht.
      const speedKmh = Math.max(0, st?.speed || 0)
      const portalDrive = clamp((speedKmh - PORTAL_VIEW.minSpeedKmh) / (PORTAL_VIEW.fullSpeedKmh - PORTAL_VIEW.minSpeedKmh), 0, 1)
      const pa = (portalT && !isShowcase)
        ? smoothstep(portalT.s0 - PORTAL_VIEW.inA, portalT.s0 - PORTAL_VIEW.inB, worldS)
          * (1 - smoothstep(portalT.s0 - PORTAL_VIEW.outA, portalT.s0 - PORTAL_VIEW.outB, worldS))
          * portalDrive
        : 0
      if (pa > 0.001) cl = mix3(cl, { x: -4.6, y: 5.0, z: -13.0 }, pa)
      if (tunnel > 0) cl = mix3(cl, { x: -2.25, y: 2.55, z: -1.6 }, tunnel)
      const cp = toWorld(cl.x, cl.y, cl.z)
      // Blickrichtung ausgehend von der normalen Außenansicht (zurück zum Zug)
      const lkNorm = toWorld(lx, ty - (portrait ? 0.25 : 0.05), lz)
      let ang = lookAnglesOf({ x: lkNorm.x - cp.x, y: lkNorm.y - cp.y, z: lkNorm.z - cp.z }, c, s)
      if (pa > 0.001 && portalT) {
        const tp = streamer.poseAt(portalT.s0 + 10)
        const tgt = { x: tp.x, y: (tp.y || 0) + 3.2, z: tp.z }
        ang = blendLookAngles(ang, lookAnglesOf({ x: tgt.x - cp.x, y: tgt.y - cp.y, z: tgt.z - cp.z }, c, s), pa)
      }
      if (tunnel > 0) {
        // Außenansicht im Tunnel: schmale Frontansicht in der Röhre, Blick zurück zum Zug
        const tgtT = toWorld(0.05, 2.3, 2.2)
        ang = blendLookAngles(ang, lookAnglesOf({ x: tgtT.x - cp.x, y: tgtT.y - cp.y, z: tgtT.z - cp.z }, c, s), tunnel)
      }
      const dirW = lookDirFromAngles(ang, c, s)
      camera.position.set(cp.x, cp.y, cp.z)
      camera.up.set(0, 1, 0)
      camera.lookAt(cp.x + dirW.x * 25, cp.y + dirW.y * 25, cp.z + dirW.z * 25)
    }

    // FOV: Brennweite öffnet sich bei hohem Tempo, beim ICE Spezial deutlich stärker
    const baseFov = CAMERA[cam] ? CAMERA[cam].fov : CAMERA.outside.fov
    const kick = special ? fx * (cam === 'cab' ? 13 : cam === 'chase' ? 10 : 9) : ratio * ratio * 2.2
    const targetFov = baseFov + kick
    fov += (targetFov - fov) * (1 - Math.exp(-dt * 4.5))
    if (Math.abs(camera.fov - fov) > 0.01) { camera.fov = fov; camera.updateProjectionMatrix() }

    // Handkamera: leichtes Wackeln mit der Geschwindigkeit
    const shakeBase = special ? fx * fx : ratio * ratio
    if (shakeBase > 0.001 && !reduce) {
      const amp = shakeBase * (special ? (cam === 'cab' ? 0.035 : 0.05) : (cam === 'cab' ? 0.007 : 0.012))
      const sx = Math.sin(nowSec * 57.3) * 0.6 + Math.sin(nowSec * 103.7 + 1.7) * 0.4
      const sy = Math.sin(nowSec * 66.1 + 2.3) * 0.6 + Math.sin(nowSec * 121.9 + 0.4) * 0.4
      camera.translateX(sx * amp); camera.translateY(sy * amp)
      if (special) camera.rotateZ(sx * amp * 0.045)
    }
  }

  function renderFrame(st, dtIn, now) {
    if (disposed) return
    const nowSec = now / 1000
    const rawDt = lastRaw ? Math.max(0.001, Math.min(0.25, (now - lastRaw) / 1000)) : 1 / 60
    lastRaw = now
    // Bewegungszeit darf bis 0,25 s betragen (Simulation entkoppelt von der Bildrate);
    // Glättungen (Türen, FOV, Anzeigen) laufen mit einem kleineren Schritt.
    const dt = Math.max(0.001, Math.min(0.25, dtIn || 0.016))
    const dtSmooth = Math.min(0.05, dt)
    if (!st || !st.train || !st.route) return

    const w = canvas.clientWidth, h = canvas.clientHeight
    resize(w, h)

    const route = st.route, train = st.train
    const themeName = WORLD_THEMES[route.theme] ? route.theme : 'nord'
    const routeChanged = !curRoute || curRoute.id !== route.id
    if (routeChanged) {
      curRoute = route; curThemeName = themeName
      lastEnvKey = ''; lastEnvT = -10
    }
    ensureTrain(train)
    if (curTrainRouteId !== route.id) {
      trainView.setRoute(route); curTrainRouteId = route.id
    }

    const isShowcase = st.stage === 'setup'
    const wantedMode = isShowcase ? 'outside' : (CAMERA[st.camera] ? st.camera : 'outside')
    const key = isShowcase ? `setup|${train.id}|${route.id}` : `ride|${st.rideId ?? 0}|${train.id}|${route.id}|${train.maxSpeed}`
    if (key !== journeyKey) {
      const needWorldReset = routeChanged || !streamer.initialized || worldS > 0.5
      journeyKey = key
      if (needWorldReset) streamer.reset(route, themeName, WORLD_THEMES[themeName])
      resetJourney(st, nowSec)
      streamer.update(0, animSec, 0)
    }
    if (wantedMode !== camMode || lastCamMode !== wantedMode) {
      camMode = wantedMode; lastCamMode = wantedMode
      if (!isShowcase) orbit = { yaw: 0, elev: 0, zoom: 1 }
      fov = CAMERA[camMode] ? CAMERA[camMode].fov : CAMERA.outside.fov
      trainView.setCameraMode(camMode)
    }

    const maxSpeed = Math.max(1, train.maxSpeed || 250)
    const speed = Math.max(0, st.speed || 0), ratio = clamp(speed / maxSpeed, 0, 1)
    const special = !!train.special
    const fx = special ? clamp(ratio * 4, 0, 1) : clamp((ratio - 0.8) / 0.2, 0, 1) * 0.32
    const driving = !isShowcase && st.stage === 'driving' && !st.picker
    // Live-Picker über einer Fahrt friert auch die Umweltanimation ein (Wolken, Rotoren, Türen).
    const frozenScene = !isShowcase && !!st.picker
    if (!frozenScene) animSec += dt
    // Position auf der echten Streckenachse: bei normalen Zügen entspricht die Bogenlänge
    // direkt der Fahrstrecke (1:10-Maßstab, 1 km im Spiel = 1000 m). Der ICE Spezial
    // behält seine eigene, gedeckelte Visuellfahrt.
    const align = streamer.align
    let visSpeed = 0
    if (align) {
      if (special) {
        if (driving) {
          visSpeed = Math.pow(ratio, 1.25) * 250
          worldS = Math.min(align.totalLen - 30, worldS + visSpeed * dt)
        }
      } else if (isShowcase) {
        worldS = align.leadIn
      } else {
        const prevS = worldS
        worldS = clamp(align.leadIn + (st.routePos || 0) * 1000, 20, align.totalLen - 30)
        if (driving) visSpeed = Math.max(0, worldS - prevS) / Math.max(0.001, dt)
      }
    }
    streamer.update(worldS, animSec, frozenScene ? 0 : dtSmooth)
    const curProfile = streamer.profileAt(worldS + 40)

    // Zug platzieren: jeder Wagen folgt einzeln der Trasse
    const pose = streamer.poseAt(worldS)
    trainView.placeOnTrack(worldS, (S) => streamer.poseAt(S))

    // Türen weich öffnen/schließen
    const doorTarget = isShowcase ? 1 : (st.doorsOpen ? 1 : 0)
    if (doorsVal < 0) doorsVal = doorTarget
    if (!frozenScene && Math.abs(doorTarget - doorsVal) > 0.0005) {
      doorsVal += (doorTarget - doorsVal) * (1 - Math.exp(-dtSmooth * 3.4))
      if (Math.abs(doorTarget - doorsVal) < 0.001) doorsVal = doorTarget
      trainView.setDoors(doorsVal)
    }

    // Kamera (mit sicherer Führung durch Tunnel)
    const tunnelBlend = tunnelBlendAt(streamer.plan, worldS)
    let portalT = null
    for (const t of streamer.plan?.tunnels || []) {
      if (worldS > t.s0 - PORTAL_VIEW.inA && worldS < t.s0 - PORTAL_VIEW.outB) { portalT = t; break }
    }
    updateCamera(pose, st, camMode, ratio, fx, animSec, dtSmooth, isShowcase, tunnelBlend, portalT)

    // Cockpit-Anzeigen
    const eye = buildEyeState(st, route)
    trainView.update(frozenScene ? 0 : dtSmooth, eye, animSec)
    trainView.setSpecialFx(fx)

    // Licht, Schatten, Himmel – folgen der Landschaftsregion und der Trassenhöhe
    const fwd = { x: Math.sin(pose.h), y: 0, z: -Math.cos(pose.h) }
    const focus = new THREE.Vector3(pose.x + fwd.x * 6, (pose.y || 0) + 2.2, pose.z + fwd.z * 6)
    if (tunnelBlend > 0.01) {
      tunnelLight.visible = true
      tunnelLight.intensity = tunnelBlend * 52
      tunnelLight.position.set(pose.x + fwd.x * 8, (pose.y || 0) + 4.4, pose.z + fwd.z * 8)
    } else if (tunnelLight.visible) {
      tunnelLight.visible = false
      tunnelLight.intensity = 0
    }
    if (curProfile && (nowSec - lastEnvT > 0.2 || frames < 2)) {
      lastEnvT = nowSec
      const envKey = curProfile._blend ? `${curProfile._blend[0]}|${curProfile._blend[1]}` : (curProfile.label || '')
      if (envKey !== lastEnvKey) { lastEnvKey = envKey; env.applyProfile(curProfile, envKey) }
      else env.applyProfile(curProfile, '')
    }
    M.uniforms.windTime.value = animSec
    M.uniforms.waterTime.value = animSec
    env.update(camera, focus, new THREE.Vector3(fwd.x, 0, fwd.z), animSec)

    // Geschwindigkeitsstreifen
    fxMat.color.set(special ? '#ffd27a' : '#e6f2ff')
    updateSpeedFx(fx, animSec, camera.aspect, !!st.reduceMotion)

    // Schattenkarte nur neu berechnen, wenn sich Zug/Kamera relevant bewegt haben.
    // In Fahrt höchstens ca. 4-mal pro Sekunde, im Stand seltener.
    const shadowMoved = Math.abs(worldS - shadowS)
    const shadowDue = frames < 2 || routeChanged || camMode !== shadowCam || (nowSec - shadowT) > (shadowMoved > 0.5 ? 0.24 : 0.6)
    if (shadowDue) { renderer.shadowMap.needsUpdate = true; shadowT = nowSec; shadowS = worldS; shadowCam = camMode }

    renderer.render(scene, camera)
    frames++; debug.frames = frames
    debug.drawCalls = renderer.info.render.calls
    debug.triangles = renderer.info.render.triangles

    // Adaptive Auflösung: bei anhaltend langsamen Frames sinkt die Pixeldichte, nicht die Geometrie.
    emaDt = emaDt * 0.93 + rawDt * 0.07
    if (nowSec - lastAdapt > 1.8 && frames > 20) {
      if (emaDt > 0.036 && quality > 0.5) { quality = Math.max(0.5, quality - 0.12); lastAdapt = nowSec; resKey = '' }
      else if (emaDt < 0.024 && quality < 1) { quality = Math.min(1, quality + 0.07); lastAdapt = nowSec; resKey = '' }
    }
    debug.worldS = worldS; debug.camMode = camMode; debug.chunks = streamer.chunks.size
    debug.quality = quality; debug.worldSpeed = visSpeed; debug.journey = journeyKey
    debug.ratio = ratio; debug.region = curProfile?.label || ''
    debug.tunnel = tunnelBlend; debug.tunnelName = streamer.plan?.tunnelAt?.(worldS)?.name || ''
    debug.poseY = pose.y || 0; debug.posePitch = pose.pitch || 0
  }

  function dispose() {
    if (disposed) return
    disposed = true
    canvas.removeEventListener('pointerdown', onPointerDown)
    canvas.removeEventListener('pointermove', onPointerMove)
    canvas.removeEventListener('pointerup', endDrag)
    canvas.removeEventListener('pointercancel', endDrag)
    canvas.removeEventListener('lostpointercapture', endDrag)
    canvas.removeEventListener('wheel', onWheel)
    canvas.removeEventListener('dblclick', onDblClick)
    if (trainView) { scene.remove(trainView.group); trainView.dispose(); trainView = null }
    streamer.dispose()
    env.dispose()
    fxGeo.dispose(); fxMat.dispose()
    M.dispose()
    renderer.dispose()
  }

  const api = {
    render: renderFrame,
    dispose,
    getDebug: () => ({
      ...debug, trainId: currentTrainId, routeId: curRoute?.id, camMode, fov: camera.fov, aspect: camera.aspect, quality,
      worldS, doors: doorsVal, chunks: streamer.chunks.size, viewport: [cssW, cssH],
      region: streamer.plan ? streamer.profileAt(worldS + 40)?.label : '',
      totalM: streamer.align?.totalLen || 0, nChunks: streamer.align?.nChunks || 0,
      leadIn: streamer.align?.leadIn || 0, tunnel: debug.tunnel || 0, tunnelName: debug.tunnelName || '',
      poseY: debug.poseY || 0, posePitch: debug.posePitch || 0,
      drawCalls: debug.drawCalls || 0, triangles: debug.triangles || 0, geometries: renderer.info.memory.geometries,
    }),
    resetOrbit: () => { orbit = { yaw: 0, elev: 0, zoom: 1 } },
    setOrbit: (o = {}) => { if (o.yaw != null) orbit.yaw = o.yaw; if (o.elev != null) orbit.elev = o.elev; if (o.zoom != null) orbit.zoom = o.zoom },
  }
  if (import.meta.env?.DEV) {
    window.__trainWorld3d = { api, scene, camera, renderer, streamer, env, M, THREE, get plan() { return streamer.plan }, get trainView() { return trainView } }
  }
  return api
}
