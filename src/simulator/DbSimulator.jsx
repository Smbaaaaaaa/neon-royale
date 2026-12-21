import { useEffect, useRef, useState } from 'react'
import { TRAINS, ROUTES } from './data.js'
import { renderScene } from './scene.js'
import { createAudio } from './audio.js'
import { createTrainWorld } from '../sim3d/TrainWorld.js'
import {
  createPhysicsState, stepPhysics, gradientAt, formatGradient, formatPhysicsDistance,
} from './physics.js'
import { getRoutePlan } from '../sim3d/world/plan.js'
import SetupModal, { PauseOverlay, ArrivalOverlay } from './SetupModal.jsx'
import { IconChevron, IconCamera, IconVolume, IconVolumeOff, IconExpand, IconPause, IconPlay, IconPlan, IconClock } from './Icons.jsx'

const LS_KEY = 'db-sim-selection-v2'
const CAM_ORDER = ['outside', 'cab', 'chase']
const CAM_LABEL = { outside: 'Außenansicht', cab: 'Führerstand', chase: 'Verfolgung' }
const CAM_TOAST = { outside: 'Außenansicht – ziehen zum Drehen, Rad zum Zoomen', cab: 'Führerstand – Blick nach vorn', chase: 'Verfolgung – seitlich am Zug' }
const clamp = (v, a, b) => Math.max(a, Math.min(b, v))
const fmt = (n) => new Intl.NumberFormat('de-DE').format(n)
const fmt1 = (n) => new Intl.NumberFormat('de-DE', { maximumFractionDigits: 1 }).format(n)

function loadSel() {
  try {
    const v = JSON.parse(localStorage.getItem(LS_KEY) || 'null')
    if (v && TRAINS.some(t => t.id === v.trainId) && ROUTES.some(r => r.id === v.routeId)) return { trainId: v.trainId, routeId: v.routeId, mode: v.mode === 'free' ? 'free' : 'plan' }
  } catch { /* egal */ }
  return { trainId: 'ice4', routeId: 'nord-sued', mode: 'plan' }
}
const findTrain = (id) => TRAINS.find(t => t.id === id) || TRAINS[0]
const findRoute = (id) => ROUTES.find(r => r.id === id) || ROUTES[0]

function clockString(sec) {
  const m = Math.floor(sec / 60) % 1440
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`
}
function formatDist(km) {
  if (km < 1) return `${fmt(Math.max(0, Math.round(km * 1000)))} m`
  if (km < 10) return `${fmt1(km)} km`
  return `${fmt(Math.round(km))} km`
}
function elapsedString(sec) {
  if (sec < 60) return `${sec.toFixed(1).replace('.', ',')} s`
  return `${Math.floor(sec / 60)}:${String(Math.floor(sec % 60)).padStart(2, '0')} min`
}
function curveTarget(worldMeters, seed) {
  return Math.sin(worldMeters * 0.008 + seed * 1.7) * 0.72 + Math.sin(worldMeters * 0.0031 + seed * 4.2) * 0.28
}
function getNextStop(route, routePos, mode) {
  const st = route.stations
  for (let i = 0; i < st.length; i++) if (st[i].km > routePos + 0.02) return { next: st[i], dist: st[i].km - routePos, index: i }
  // Jede Strecke endet am Zielbahnhof (keine künstliche Runde mehr).
  return { next: st[st.length - 1], dist: Math.max(0, st[st.length - 1].km - routePos), index: st.length - 1 }
}
function regionLabelAt(route, routePos) {
  try {
    const plan = getRoutePlan(route.id)
    const s = plan.align.leadIn + Math.max(0, Math.min(route.lengthKm, routePos)) * 1000
    // Tunnelname bereits während der weichen Ein- und Ausblendung zeigen (wie die Kamera)
    const tunnel = plan.tunnelAt(s, 28)
    if (tunnel) return tunnel.name
    return plan.profileAt(s).label || ''
  } catch { return '' }
}
const STATUS = { doors: 'Türen offen', brake: 'Bremsvorgang', power: 'Beschleunigt', record: 'Rekordtempo', drive: 'Fahrt', idle: 'Bereit' }

function makeSim(train, route, mode) {
  return {
    train, route, mode, speed: 0, routePos: 0, totalDistance: 0, worldMeters: 0, doorsOpen: true, topSpeed: 0,
    elapsed: 0, simSeconds: 8 * 3600 + 12 * 60, bendN: curveTarget(0, route.seed), lastInput: 'coast', arrived: false,
    physics: createPhysicsState(), gradientPermille: 0, brakingDistanceM: 0,
    gradientText: formatGradient(0), brakingDistanceText: '—',
  }
}

function buildHud(sim) {
  const { train, route, mode } = sim
  const ratio = clamp(sim.speed / train.maxSpeed, 0, 1)
  let nextName, nextLabel, nextDistText, nextSub, nextIdx = 0, distKm = 0
  const supersonicFree = mode === 'free' && sim.speed >= 20000
  if (supersonicFree) {
    nextName = 'Deutschland-Rundfahrt'; nextLabel = 'Gefahrene Strecke'; nextDistText = `${fmt(Math.round(sim.totalDistance))} km`; nextSub = 'Rekordfahrt'
  } else {
    const info = getNextStop(route, sim.routePos, mode)
    nextName = info.next.name; nextLabel = 'Nächster Halt'; nextDistText = formatDist(info.dist); nextSub = info.next.platform; nextIdx = info.index; distKm = info.dist
  }
  const progress = mode === 'free' ? (sim.routePos / route.lengthKm) % 1 : clamp(sim.routePos / route.lengthKm, 0, 1)
  let statusKey
  if (sim.doorsOpen && sim.speed < 0.5) statusKey = 'doors'
  else if (sim.lastInput === 'brake' && sim.speed > 0.5) statusKey = 'brake'
  else if (train.special && sim.speed >= train.maxSpeed - 0.5) statusKey = 'record'
  else if (sim.lastInput === 'power') statusKey = 'power'
  else if (sim.speed > 0.5) statusKey = 'drive'
  else statusKey = 'idle'
  const etaSec = sim.simSeconds + (distKm / Math.max(20, train.maxSpeed)) * 3600
  const heightM = route.elevation ? route.elevation.heightAtKm(progress * route.lengthKm) : 0
  return {
    speedText: fmt(Math.round(sim.speed)), topSpeedText: fmt(Math.round(sim.topSpeed)), topSpeed: sim.topSpeed, ratio,
    doorsOpen: sim.doorsOpen, statusKey, status: STATUS[statusKey], nextName, nextLabel, nextDistText, nextSub, nextIdx,
    progress, clock: clockString(sim.simSeconds), etaNext: supersonicFree ? 'ohne Ende' : `Ankunft ${clockString(etaSec)}`,
    elapsedText: elapsedString(sim.elapsed), throttle: sim.lastInput === 'power', brakeActive: sim.lastInput === 'brake',
    gradientText: sim.gradientText || formatGradient(0), brakingDistanceText: sim.brakingDistanceText || '—',
    gradientPermille: sim.gradientPermille || 0, heightText: `${Math.round(heightM)} m`,
    mode, supersonicFree, regionLabel: regionLabelAt(route, sim.routePos),
  }
}

function previewHud(train, route, mode) {
  const info = getNextStop(route, 0, mode)
  return {
    speedText: '0', topSpeedText: '0', topSpeed: 0, ratio: 0, doorsOpen: true, statusKey: 'doors', status: STATUS.doors,
    nextName: info.next.name, nextLabel: 'Nächster Halt', nextDistText: formatDist(info.dist), nextSub: info.next.platform,
    nextIdx: info.index, progress: 0, clock: '08:12', etaNext: 'Ankunft 08:12', elapsedText: '0,0 s', throttle: false, brakeActive: false,
    gradientText: formatGradient(0), brakingDistanceText: '—', gradientPermille: 0, heightText: '0 m', mode, supersonicFree: false,
    regionLabel: regionLabelAt(route, 0),
  }
}

export default function DbSimulator() {
  const [sel, setSel] = useState(loadSel)
  const selRef = useRef(sel)
  const [view, setView] = useState({ stage: 'setup', picker: true, camera: 'outside', soundOn: false, hud: null, toast: '' })
  const viewRef = useRef(view)
  const simRef = useRef(null)
  const returnStageRef = useRef('driving')
  const rideIdRef = useRef(0)
  const keysRef = useRef({ power: false, brake: false })
  const canvasRef = useRef(null), rootRef = useRef(null)
  const sizeRef = useRef({ w: 0, h: 0, dpr: 1 })
  const lastHudRef = useRef(0)
  const audioRef = useRef(null)
  const engineRef = useRef(null)
  if (!audioRef.current) audioRef.current = createAudio()

  const updateView = (patch) => { viewRef.current = { ...viewRef.current, ...patch }; setView(viewRef.current) }
  const updateSel = (patch) => {
    const next = { ...selRef.current, ...patch }; selRef.current = next; setSel(next)
    try { localStorage.setItem(LS_KEY, JSON.stringify(next)) } catch { /* egal */ }
  }
  const showToast = (msg) => updateView({ toast: msg, toastUntil: performance.now() + 2500 })

  function startRideWith(train, route, mode) {
    const sim = makeSim(train, route, mode)
    simRef.current = sim
    rideIdRef.current += 1
    keysRef.current.power = false; keysRef.current.brake = false
    returnStageRef.current = null
    updateView({ stage: 'driving', picker: false, hud: buildHud(sim), toast: '' })
  }
  const startRide = () => {
    const s = selRef.current
    startRideWith(findTrain(s.trainId), findRoute(s.routeId), s.mode)
  }
  const restartRide = (modeOverride) => {
    const sim = simRef.current, s = selRef.current
    const train = sim?.train || findTrain(s.trainId), route = sim?.route || findRoute(s.routeId)
    const mode = modeOverride || sim?.mode || s.mode
    updateSel({ trainId: train.id, routeId: route.id, mode })
    startRideWith(train, route, mode)
  }
  const openPicker = () => {
    const v = viewRef.current, sim = simRef.current
    if (v.picker) return
    if (v.stage === 'setup') return
    returnStageRef.current = v.stage
    keysRef.current.power = false; keysRef.current.brake = false
    if (sim) updateSel({ trainId: sim.train.id, routeId: sim.route.id, mode: sim.mode })
    updateView({ picker: true })
  }
  const closePicker = () => {
    const v = viewRef.current
    if (v.stage === 'setup') return
    updateView({ picker: false, stage: returnStageRef.current || 'paused' })
  }
  const toggleMode = () => {
    const v = viewRef.current, sim = simRef.current
    if (!sim || v.stage !== 'driving' || v.picker) return
    sim.mode = sim.mode === 'free' ? 'plan' : 'free'
    updateView({ hud: buildHud(sim) })
    showToast(sim.mode === 'free' ? 'Freie Fahrt aktiviert – ohne Halt bis ans Streckenende.' : 'Fahrplan aktiviert – weiter bis zum Zielbahnhof.')
  }
  const cycleCamera = () => {
    const v0 = viewRef.current
    if (v0.picker || v0.stage === 'setup') return
    const cur = v0.camera
    const next = CAM_ORDER[(CAM_ORDER.indexOf(cur) + 1) % CAM_ORDER.length]
    updateView({ camera: next })
    showToast(CAM_TOAST[next])
  }
  const toggleSound = () => {
    const next = !viewRef.current.soundOn
    audioRef.current?.set(next)
    updateView({ soundOn: next })
    showToast(next ? 'Fahrgeräusch an' : 'Fahrgeräusch aus')
  }
  const toggleFullscreen = () => {
    try { if (!document.fullscreenElement) rootRef.current?.requestFullscreen?.(); else document.exitFullscreen?.() } catch { /* egal */ }
  }
  const toggleDoors = () => {
    const v = viewRef.current, sim = simRef.current
    if (!sim || v.stage !== 'driving' || v.picker) return
    if (sim.speed > 0.6) { showToast('Zum Öffnen der Türen zuerst anhalten.'); return }
    sim.doorsOpen = !sim.doorsOpen
    updateView({ hud: buildHud(sim) })
    showToast(sim.doorsOpen ? 'Türen geöffnet' : 'Türen geschlossen')
  }
  const togglePause = () => {
    const v = viewRef.current
    if (v.picker) return
    if (v.stage === 'driving') { keysRef.current.power = false; keysRef.current.brake = false; updateView({ stage: 'paused' }) }
    else if (v.stage === 'paused') { keysRef.current.power = false; keysRef.current.brake = false; updateView({ stage: 'driving' }) }
  }
  const pressPower = (on) => { keysRef.current.power = on; if (on) keysRef.current.brake = false }
  const pressBrake = (on) => { keysRef.current.brake = on; if (on) keysRef.current.power = false }

  // Tastatur
  useEffect(() => {
    const down = (e) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return
      const k = e.key.toLowerCase(), v = viewRef.current
      if (['w', 's', 'arrowup', 'arrowdown', ' '].includes(k)) {
        if (v.stage === 'driving' && !v.picker) {
          e.preventDefault()
          if (k === 'w' || k === 'arrowup') pressPower(true); else pressBrake(true)
        }
        return
      }
      if (k === 't') { e.preventDefault(); toggleDoors(); return }
      if (k === 'g') { e.preventDefault(); toggleMode(); return }
      if (k === 'c') { e.preventDefault(); cycleCamera(); return }
      if (k === 'm') { e.preventDefault(); toggleSound(); return }
      if (k === 'h') {
        e.preventDefault()
        if (!viewRef.current.soundOn) toggleSound()
        audioRef.current?.horn()
        return
      }
      if (k === 'f') { e.preventDefault(); toggleFullscreen(); return }
      if (k === 'escape' || k === 'p') {
        if (v.picker) { if (k === 'escape') { e.preventDefault(); closePicker() } return }
        if (v.stage === 'driving' || v.stage === 'paused') { e.preventDefault(); togglePause() }
      }
    }
    const up = (e) => { const k = e.key.toLowerCase(); if (k === 'w' || k === 'arrowup') keysRef.current.power = false; if (k === 's' || k === 'arrowdown' || k === ' ') keysRef.current.brake = false }
    const blur = () => { keysRef.current.power = false; keysRef.current.brake = false }
    window.addEventListener('keydown', down); window.addEventListener('keyup', up); window.addEventListener('blur', blur)
    return () => { window.removeEventListener('keydown', down); window.removeEventListener('keyup', up); window.removeEventListener('blur', blur) }
  }, [])

  // Simulations- und Zeichenschleife (3D-Engine mit 2D-Fallback)
  useEffect(() => {
    let raf = 0
    let last = performance.now()
    const reduceMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    const canvas = canvasRef.current

    // Echte 3D-Engine starten; scheitert WebGL, bleibt der bisherige Canvas-Renderer aktiv.
    if (canvas && !engineRef.current) {
      try {
        engineRef.current = createTrainWorld(canvas)
        canvas.dataset.engine = '3d'
      } catch (err) {
        engineRef.current = null
        canvas.dataset.engine = '2d'
        console.warn('3D-Engine konnte nicht gestartet werden – 2D-Fallback aktiv.', err)
      }
    }

    if (import.meta.env?.DEV) {
      window.__dbsSimDebug = () => ({
        sim: simRef.current ? { ...simRef.current, train: simRef.current.train.id, route: simRef.current.route.id } : null,
        keys: { ...keysRef.current }, view: { ...viewRef.current, hud: undefined }, rideId: rideIdRef.current,
      })
      window.__dbsSimDebug._sim = () => simRef.current
    }

    const step = (sim, dt) => {
      const { train, route, mode } = sim
      const inp = keysRef.current
      const wantPower = inp.power && !inp.brake, wantBrake = inp.brake && !inp.power
      if (wantPower && sim.doorsOpen) {
        if (sim.speed < 0.5) { sim.doorsOpen = false; sim.lastInput = 'coast'; sim.inputLatch = true } else { sim.doorsOpen = false }
      }
      const latched = !!sim.inputLatch; sim.inputLatch = false
      const powered = wantPower && !sim.doorsOpen && !latched
      const braking = wantBrake && !latched
      // Bei offenen Türen darf der Zug nicht weiterrollen (auch nicht auf Gefälle):
      // unter 0,05 km/h wird festgehalten, darüber automatisch gebremst.
      const doorHold = sim.doorsOpen && !wantPower && sim.speed < 0.05
      const doorBrake = sim.doorsOpen && !wantPower && !doorHold
      // Fahrphysik in Echtzeit (SI-Einheiten). Der Zeitraffer wird erst danach auf
      // Streckenfortschritt und Uhr angewandt und beeinflusst keine Kraft und keinen Bremsweg.
      const gradientPermille = gradientAt(sim.physics.distanceM, route)
      const ph = stepPhysics(sim.physics, train, {
        power: powered, brake: braking || doorBrake, hold: latched || doorHold,
      }, dt, { gradientPermille })
      sim.speed = ph.speedKmh
      sim.gradientPermille = ph.gradientPermille
      sim.brakingDistanceM = ph.brakingDistanceM
      sim.gradientText = formatGradient(ph.gradientPermille)
      sim.brakingDistanceText = formatPhysicsDistance(ph.brakingDistanceM)
      sim.lastInput = latched || doorHold ? 'coast' : powered ? 'power' : (braking || doorBrake) ? 'brake' : 'coast'
      if (sim.speed > sim.topSpeed) sim.topSpeed = sim.speed
      // Zeitraffer: nur Streckenfortschritt und Simulationsuhr, nicht die Physik.
      const dkm = sim.speed / 3600 * train.timeScale * dt
      // Nur der ICE Spezial umrundet im Rekordmodus die Strecke endlos; alle anderen
      // Züge enden am Zielbahnhof (die Strecke ist keine künstliche Runde mehr).
      const endless = train.special && mode === 'free'
      if (endless) {
        sim.routePos = (sim.routePos + dkm) % route.lengthKm; sim.totalDistance += dkm
      } else {
        const remain = route.lengthKm - sim.routePos, stepKm = Math.min(remain, dkm)
        sim.routePos += stepKm; sim.totalDistance += stepKm
        if (sim.routePos >= route.lengthKm - 1e-7) { sim.routePos = route.lengthKm; sim.arrived = true }
      }
      const ratio = sim.speed / train.maxSpeed
      const wSpeed = train.special ? Math.pow(Math.max(0, ratio), 1.35) * train.worldSpeed : ratio * train.worldSpeed
      sim.worldMeters += wSpeed * dt
      sim.simSeconds += dt * train.timeScale
      sim.elapsed += dt
      const target = curveTarget(sim.worldMeters, route.seed)
      sim.bendN += (target - sim.bendN) * Math.min(1, dt * 1.5)
    }

    const frame = (now) => {
      // Simulationszeit läuft in Echtzeit weiter, auch wenn die Bildrate einbricht.
      // (max. 0,25 s pro Frame, damit ein Tab-Wechsel keinen Sprung erzeugt)
      const dt = Math.min(0.25, Math.max(0.001, (now - last) / 1000)); last = now
      const v = viewRef.current, s = selRef.current, cv = canvasRef.current
      if (!cv) { raf = requestAnimationFrame(frame); return }
      const selTrain = findTrain(s.trainId), selRoute = findRoute(s.routeId)
      let drawState = null

      if (v.stage === 'setup') {
        drawState = {
          train: selTrain, route: selRoute, mode: s.mode, speed: 0, routePos: 0, totalDistance: 0, topSpeed: 0, elapsed: 0,
          worldMeters: 1150, bendN: curveTarget(1150, selRoute.seed), doorsOpen: true, lastInput: 'coast',
          simSeconds: 8 * 3600 + 12 * 60, camera: 'outside', stage: 'setup', picker: true, showcase: true,
          rideId: rideIdRef.current, reduceMotion, time: now / 1000,
          stationName: getNextStop(selRoute, 0, s.mode).next.name, stationDist: 0,
        }
      } else {
        const sim = simRef.current
        if (sim) {
          if (v.stage === 'driving' && !v.picker) {
            step(sim, dt)
            if (sim.arrived) {
              keysRef.current.power = false; keysRef.current.brake = false
              updateView({ stage: 'arrived', hud: buildHud(sim) })
            }
          }
          if (now - lastHudRef.current > 60 || sim.arrived) {
            lastHudRef.current = now
            const nextHud = buildHud(sim)
            if (viewRef.current.toast && now > (viewRef.current.toastUntil || 0)) updateView({ hud: nextHud, toast: '' })
            else updateView({ hud: nextHud })
          }
          const info = sim.mode === 'free' && sim.speed >= 20000 ? null : getNextStop(sim.route, sim.routePos, sim.mode)
          // Abstand zum nächsten Bahnhof (Meter) – für die Bahnhofsatmosphäre im Sound
          let stationDist = 1e9
          for (const st of sim.route?.stations || []) stationDist = Math.min(stationDist, Math.abs(st.km - sim.routePos) * 1000)
          drawState = {
            ...sim, camera: viewRef.current.camera, stage: viewRef.current.stage, picker: viewRef.current.picker,
            showcase: false, rideId: rideIdRef.current, reduceMotion, time: now / 1000,
            stationName: info ? info.next.name : '', stationDist,
          }
        }
      }
      if (viewRef.current.toast && now > (viewRef.current.toastUntil || 0) && v.stage !== 'setup') updateView({ toast: '' })

      if (drawState) {
        const eng = engineRef.current
        if (eng) {
          eng.render(drawState, dt, now)
        } else {
          // 2D-Fallback
          const w = cv.clientWidth, h = cv.clientHeight, dpr = Math.min(2, window.devicePixelRatio || 1)
          if (w > 0 && h > 0) {
            const sz = sizeRef.current
            if (sz.w !== w || sz.h !== h || sz.dpr !== dpr) { cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); sizeRef.current = { w, h, dpr } }
            const ctx = cv.getContext('2d')
            const effCamera = w <= 700 && drawState.camera === 'outside' ? 'front' : drawState.camera
            if (ctx) { ctx.setTransform(sizeRef.current.dpr, 0, 0, sizeRef.current.dpr, 0, 0); renderScene(ctx, w, h, { ...drawState, camera: effCamera }) }
          }
        }
        const playing = viewRef.current.stage === 'driving' && !viewRef.current.picker
        audioRef.current?.update(drawState, playing)
      }
      raf = requestAnimationFrame(frame)
    }
    raf = requestAnimationFrame(frame)
    return () => {
      cancelAnimationFrame(raf)
      if (engineRef.current) { engineRef.current.dispose(); engineRef.current = null }
      audioRef.current?.dispose()
    }
  }, [])

  const selTrain = findTrain(sel.trainId), selRoute = findRoute(sel.routeId)
  const live = view.stage !== 'setup' && !view.picker ? simRef.current : null
  const train = live?.train || selTrain, route = live?.route || selRoute
  const hud = view.hud || previewHud(train, route, live?.mode || sel.mode)
  const hasStarted = view.stage !== 'setup'
  const showHud = hasStarted && !view.picker
  const special = !!train.special
  // Höhenprofil der aktuellen Strecke für die Fahrtenanzeige
  const elev = route.elevation
  const profLine = elev ? elev.samples.map((p, i) => `${i ? 'L' : 'M'}${p.x.toFixed(2)} ${p.y.toFixed(2)}`).join(' ') : ''
  const profArea = elev ? `${profLine} L ${elev.samples[elev.samples.length - 1].x.toFixed(2)} 38 L ${elev.samples[0].x.toFixed(2)} 38 Z` : ''
  const profPos = elev ? elev.pointAtKm(hud.progress * route.lengthKm) : null

  return (
    <div ref={rootRef} className={`dbs stage-${view.stage} ${special ? 'is-special' : ''} cam-${view.camera}`} style={{ '--warp': hud.ratio, '--ratio': hud.ratio }}>
      <canvas ref={canvasRef} className="dbs-scene" aria-label="3D-Fahrszene: Zug durch Deutschland" />
      <div className="dbs-shade" aria-hidden="true" />
      {showHud && (
        <>
          <header className="dbs-header">
            <div className="dbs-service">
              <button className="dbs-route-btn" onClick={openPicker} title="Zug und Strecke wechseln">
                <span className={`dbs-line-badge ${special ? 'special' : ''}`}>{train.badge}</span>
                <span className="dbs-route-titles"><small>Fahrtrichtung</small><b>{route.to}</b><em>{route.line} · ab {route.fromShort}</em></span>
                <span className="dbs-route-chev"><IconChevron /></span>
              </button>
              <div className="dbs-pills">
                <button className={`dbs-pill ${hud.mode === 'free' ? 'on' : ''}`} onClick={toggleMode} aria-pressed={hud.mode === 'free'} title="Fahrplan / Freie Fahrt (G)">
                  <span className="dbs-toggle" aria-hidden="true"><i /></span><span>Freie Fahrt</span><kbd>G</kbd>
                </button>
                {train.timeScale > 1 && <span className="dbs-pill static"><span>Zeitraffer ×{train.timeScale}</span></span>}
                {special && <span className="dbs-pill hot"><span>1.000.000 km/h</span></span>}
                <span className="dbs-pill static dbs-pill-3d" title="Echtzeit-3D-Engine (Three.js)"><span>3D-Engine</span></span>
              </div>
            </div>
            <div className="dbs-top-right">
              <div className="dbs-tools">
                <span className="dbs-clock" title="Simulationszeit"><IconClock /><time>{hud.clock}</time></span>
                <button className="dbs-tool dbs-sound" onClick={toggleSound} aria-label={view.soundOn ? 'Ton ausschalten' : 'Ton einschalten'} title="Ton (M)">{view.soundOn ? <IconVolume /> : <IconVolumeOff />}</button>
                <button className="dbs-tool dbs-cam" onClick={cycleCamera} title={`Kamera wechseln (C) · ${CAM_TOAST[view.camera]}`} aria-label="Kamera wechseln"><IconCamera /><span>{CAM_LABEL[view.camera]}</span></button>
                <button className="dbs-tool round dbs-full" onClick={toggleFullscreen} aria-label="Vollbild" title="Vollbild (F)"><IconExpand /></button>
                <button className="dbs-tool round" onClick={togglePause} aria-label="Pause" title="Pause (Esc)">{view.stage === 'paused' ? <IconPlay /> : <IconPause />}</button>
              </div>
              <div className="dbs-plan">
                <div className="dbs-plan-top"><span><IconPlan /> FAHRPLAN</span><b>{hud.etaNext}</b></div>
                <div className="dbs-plan-main"><span>{hud.mode === 'free' ? 'Freie Fahrt' : route.to}</span><small>{hud.supersonicFree ? 'ohne Ziel' : `${hud.nextName} · ${hud.nextDistText}`}</small></div>
                {hud.regionLabel ? <div className="dbs-plan-region"><i />{hud.regionLabel}</div> : null}
              </div>
            </div>
          </header>
          {view.toast && <div className="dbs-toast" role="status">{view.toast}</div>}
          <div className="dbs-bottom">
            <section className="dbs-speed" aria-label="Geschwindigkeit">
              <div className="dbs-speed-row">
                <div className="dbs-digital"><strong>{hud.speedText}</strong><span>km/h</span></div>
                <div className={`dbs-limit ${special ? 'special' : ''}`} title={`Höchstgeschwindigkeit ${fmt(train.maxSpeed)} km/h`}><small>MAX</small><b>{special ? '1 MIO.' : train.maxSpeed}</b></div>
              </div>
              <div className="dbs-gauge" aria-hidden="true">{Array.from({ length: 34 }, (_, i) => <i key={i} className={i / 33 <= hud.ratio ? 'on' : ''} />)}</div>
              <div className={`dbs-status is-${hud.statusKey}`}><i />{hud.status}</div>
              <div className="dbs-phys" title="Fahrphysik: aktuelle Neigung, Spielhöhe über dem Startbahnhof und Bremsweg aus der jetzigen Geschwindigkeit">
                <span>Neigung <b>{hud.gradientText}</b></span><span>Höhe <b>{hud.heightText}</b></span><span>Bremsweg <b>{hud.brakingDistanceText}</b></span>
              </div>
            </section>
            <section className="dbs-next" aria-label="Nächster Halt">
              <div className="dbs-next-head"><small>{hud.nextLabel}</small><b>{hud.nextDistText}</b></div>
              <div className="dbs-next-name">{hud.nextName}{hud.nextSub && <i>{hud.nextSub}</i>}</div>
              {elev && (
                <div className="dbs-profile" aria-hidden="true">
                  <svg viewBox="0 0 100 40" preserveAspectRatio="none">
                    <defs>
                      <linearGradient id="dbsProfFill" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="0" y2="40">
                        <stop offset="0" stopColor="#ffd231" stopOpacity="0.34" />
                        <stop offset="1" stopColor="#ffd231" stopOpacity="0.02" />
                      </linearGradient>
                    </defs>
                    {elev.tunnels.map((t, i) => (
                      <rect key={`t${i}`} className="dbs-prof-tunnel" x={t.x} y="3" width={Math.max(0.35, t.w)} height="34" />
                    ))}
                    <path className="dbs-prof-area" d={profArea} />
                    <path className="dbs-prof-line" d={profLine} />
                  </svg>
                  {route.stations.map((st, i) => {
                    const sp = elev.pointAtKm(st.km)
                    return <i key={i} className={`dbs-pstop ${st.km / route.lengthKm <= hud.progress + 0.002 ? 'passed' : ''} ${i === hud.nextIdx ? 'next' : ''}`} style={{ left: `${sp.x}%`, top: `${(sp.y / 40) * 100}%` }} />
                  })}
                  {profPos && <span className="dbs-pmarker" style={{ left: `${profPos.x}%`, top: `${(profPos.y / 40) * 100}%` }} />}
                </div>
              )}
              <div className="dbs-strip-labels"><span>{route.fromShort}</span><b>Höhenprofil · {route.stations.length} Halte</b><span>{route.toShort}</span></div>
            </section>
            <section className="dbs-controls" aria-label="Fahrsteuerung">
              <button className={`dbs-ctrl ${hud.throttle ? 'active' : ''}`} onPointerDown={(e) => { e.preventDefault(); e.currentTarget.setPointerCapture?.(e.pointerId); pressPower(true) }} onPointerUp={() => pressPower(false)} onPointerCancel={() => pressPower(false)} onLostPointerCapture={() => pressPower(false)} onContextMenu={(e) => e.preventDefault()}><span>Fahren</span><kbd>W</kbd></button>
              <button className={`dbs-ctrl ${hud.brakeActive ? 'active' : ''}`} onPointerDown={(e) => { e.preventDefault(); e.currentTarget.setPointerCapture?.(e.pointerId); pressBrake(true) }} onPointerUp={() => pressBrake(false)} onPointerCancel={() => pressBrake(false)} onLostPointerCapture={() => pressBrake(false)} onContextMenu={(e) => e.preventDefault()}><span>Bremsen</span><kbd>S</kbd></button>
              <button className={`dbs-ctrl primary ${hud.doorsOpen ? '' : 'quiet'}`} onClick={toggleDoors}><span>{hud.doorsOpen ? 'Türen schließen' : 'Türen öffnen'}</span><kbd>T</kbd></button>
            </section>
          </div>
        </>
      )}
      {view.picker && <SetupModal sel={sel} train={selTrain} route={selRoute} onChange={updateSel} onStart={startRide} onClose={closePicker} canClose={hasStarted} />}
      {!view.picker && view.stage === 'paused' && <PauseOverlay train={train} route={route} onResume={togglePause} onRestart={() => restartRide()} onPicker={openPicker} />}
      {!view.picker && view.stage === 'arrived' && <ArrivalOverlay train={train} route={route} hud={hud} onFree={() => restartRide('free')} onRestart={() => restartRide()} onPicker={openPicker} />}
    </div>
  )
}
