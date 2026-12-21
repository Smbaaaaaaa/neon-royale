// Straßenverkehr: Fahrzeuge als Instanzen je Weltabschnitt.
// Statische Fahrzeuge (geparkt) und bewegte Fahrzeuge (Stadtstraßen, Überführungen)
// teilen sich ein InstancedMesh je Fahrzeugart. Die Bewegung läuft in Abschnitts-
// koordinaten (x = quer, z = -(s - Abschnittsanfang)) und wird vom WorldStreamer
// mit der Animationszeit aktualisiert.
import * as THREE from 'three'
import { arcPoint, boxGeo, cylGeo, mergeAll } from '../geometry.js'

const CAR_COLORS = [
  '#c9cdd1', '#2e3944', '#b23a30', '#3d5f86', '#ddd8cb', '#5c6b58',
  '#9b9ea2', '#e0b23c', '#7a3d2c', '#f0f2f3', '#496b7a', '#8e3d57',
]

let _geos = null
function getGeos() {
  if (_geos) return _geos
  const geos = {}
  // ---------- PKW (Front zeigt nach +x) ----------
  {
    const p = []
    p.push(boxGeo(4.35, 0.5, 1.82, { y: 0.64, c: '#ffffff' })) // Karosserie (Farbton über Instanzfarbe)
    p.push(boxGeo(3.92, 0.22, 1.74, { y: 0.36, c: '#e9e9e9' })) // Schweller
    p.push(boxGeo(0.9, 0.13, 1.5, { x: 1.3, y: 0.92, c: '#ffffff' })) // Motorhaube
    p.push(boxGeo(2.05, 0.52, 1.64, { x: -0.2, y: 1.14, c: '#ffffff' })) // Fahrgastzelle
    p.push(boxGeo(1.86, 0.34, 1.67, { x: -0.2, y: 1.2, c: '#28363f' })) // Fensterband
    for (const sx of [-1.32, 1.36]) for (const sz of [-0.86, 0.86]) {
      p.push(cylGeo(0.33, 0.33, 0.24, 10, { rx: Math.PI / 2, x: sx, y: 0.33, z: sz, c: '#191c1f' }))
    }
    for (const sz of [-0.58, 0.58]) {
      p.push(boxGeo(0.08, 0.16, 0.36, { x: 2.16, y: 0.7, z: sz, c: '#fff1c2' })) // Scheinwerfer
      p.push(boxGeo(0.08, 0.15, 0.34, { x: -2.16, y: 0.72, z: sz, c: '#b7322a' })) // Rücklicht
    }
    geos.car = mergeAll(p)
  }
  // ---------- Transporter / Van ----------
  {
    const p = []
    p.push(boxGeo(5.3, 1.95, 2.05, { y: 1.48, c: '#ffffff' }))
    p.push(boxGeo(4.9, 0.3, 1.94, { y: 0.42, c: '#e6e6e6' }))
    p.push(boxGeo(0.9, 0.62, 1.76, { x: 2.2, y: 1.98, z: 0.02, c: '#28363f' })) // Frontscheibe
    p.push(boxGeo(1.1, 0.44, 2.09, { x: 1.55, y: 2.0, c: '#28363f' })) // Seitenfenster vorn
    for (const sx of [-1.7, 1.72]) for (const sz of [-0.92, 0.92]) {
      p.push(cylGeo(0.38, 0.38, 0.26, 10, { rx: Math.PI / 2, x: sx, y: 0.38, z: sz, c: '#191c1f' }))
    }
    for (const sz of [-0.66, 0.66]) {
      p.push(boxGeo(0.08, 0.2, 0.34, { x: 2.64, y: 0.92, z: sz, c: '#fff1c2' }))
      p.push(boxGeo(0.08, 0.18, 0.3, { x: -2.64, y: 0.95, z: sz, c: '#b7322a' }))
    }
    geos.van = mergeAll(p)
  }
  // ---------- Linienbus ----------
  {
    const p = []
    // Breite 2,36 m: passt auf die Stadtspur (±1,33 m) neben parkenden Fahrzeugen
    p.push(boxGeo(10.4, 2.95, 2.36, { y: 1.88, c: '#ffffff' }))
    p.push(boxGeo(9.6, 0.32, 2.24, { y: 0.42, c: '#e6e6e6' }))
    p.push(boxGeo(9.7, 0.92, 2.4, { y: 2.42, c: '#2b3a46' })) // Fensterband
    p.push(boxGeo(0.1, 1.25, 1.04, { x: 5.2, y: 2.15, c: '#28363f' })) // Frontscheibe
    p.push(boxGeo(2.1, 0.14, 2.0, { x: -1.6, y: 3.4, c: '#d8d8d8' })) // Dachgerät
    for (const sx of [-3.3, 3.4]) for (const sz of [-0.98, 0.98]) {
      p.push(cylGeo(0.5, 0.5, 0.3, 12, { rx: Math.PI / 2, x: sx, y: 0.5, z: sz, c: '#191c1f' }))
    }
    for (const sz of [-0.85, 0.85]) {
      p.push(boxGeo(0.08, 0.2, 0.36, { x: 5.2, y: 0.95, z: sz, c: '#fff1c2' }))
      p.push(boxGeo(0.08, 0.2, 0.34, { x: -5.2, y: 1.0, z: sz, c: '#b7322a' }))
    }
    geos.bus = mergeAll(p)
  }
  _geos = geos
  for (const g of Object.values(geos)) g.userData.shared = true
  return geos
}

const _m = new THREE.Matrix4()
const _p = new THREE.Vector3()
const _s = new THREE.Vector3()
const _q = new THREE.Quaternion()
const _e = new THREE.Euler()

const fract = (v) => v - Math.floor(v)

/** Tabelle (Stützstellen im Abstand step) an der Stelle t ablesen. */
function sampleTable(ys, step, t) {
  const f = Math.max(0, Math.min(ys.length - 1.001, Math.abs(t) / step))
  const i = Math.floor(f), fr = f - i
  return ys[i] + (ys[i + 1] - ys[i]) * fr
}

/** Neues InstancedMesh für eine Fahrzeugart anlegen und im Abschnitt registrieren. */
export function createTrafficMesh(group, M, kind, items, name) {
  const geo = getGeos()[kind]
  if (!geo || !items || !items.length) return null
  const mesh = new THREE.InstancedMesh(geo, M.settlement, items.length)
  mesh.name = name || `traffic-${kind}`
  mesh.castShadow = false // kleine Fahrzeuge: Schatten sparen
  mesh.receiveShadow = true
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
  // Bewegte Fahrzeuge: Three.js berechnet die Hüllkugel nur einmal, deshalb hier abschalten.
  if (items.some(it => it.mode !== 'static')) mesh.frustumCulled = false
  const c = new THREE.Color()
  for (let i = 0; i < items.length; i++) {
    c.set(items[i].color || CAR_COLORS[0])
    mesh.setColorAt(i, c)
  }
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
  group.add(mesh)
  const traffic = { mesh, kind, items }
  updateTraffic([traffic], 0)
  return traffic
}

/** Bewegte und stehende Fahrzeuge aktualisieren (Modus: static, cross, length, overpass). */
export function updateTraffic(list, time) {
  for (const tr of list) {
    const { mesh, items } = tr
    let dirty = false
    for (let i = 0; i < items.length; i++) {
      const it = items[i]
      let yaw = it.yaw || 0
      if (it.mode === 'static') {
        if (it._init) continue
        it._init = true
        _p.set(it.x, it.y, it.z)
        _e.set(0, yaw, 0); _q.setFromEuler(_e); _s.setScalar(it.scale || 1)
        _m.compose(_p, _q, _s); mesh.setMatrixAt(i, _m); dirty = true
        continue
      }
      if (it.mode === 'cross') {
        // Querstraße: fährt längs d, die Spur liegt seitlich in s (sRel + lane)
        const len = it.dMax - it.dMin
        const q = fract((time * it.speed) / len + it.phase)
        const d = it.dir > 0 ? it.dMin + q * len : it.dMax - q * len
        const p = arcPoint(it.kappa, it.sRel + it.lane, d)
        const p2 = arcPoint(it.kappa, it.sRel + it.lane, d + it.dir * 0.8)
        yaw = Math.atan2(-(p2.z - p.z), p2.x - p.x)
        _p.set(p.x, sampleTable(it.ys, it.yStep, d - it.dMin) + 0.04, p.z)
      } else if (it.mode === 'length') {
        const len = it.uMax - it.uMin
        const q = fract((time * it.speed) / len + it.phase)
        const u = it.dir > 0 ? it.uMin + q * len : it.uMax - q * len
        const d = it.d + it.lane
        const p = arcPoint(it.kappa, u, d)
        const p2 = arcPoint(it.kappa, u + it.dir * 0.8, d)
        yaw = Math.atan2(-(p2.z - p.z), p2.x - p.x)
        _p.set(p.x, sampleTable(it.ys, it.yStep, u - it.uMin) + 0.04, p.z)
      } else if (it.mode === 'overpass') {
        const len = it.range * 2
        const q = fract((time * it.speed) / len + it.phase)
        const lx = it.dir > 0 ? -it.range + q * len : it.range - q * len
        const lz = it.lane
        const x = it.ox + lx * it.cos + lz * it.sin
        const z = it.oz - lx * it.sin + lz * it.cos
        const yTab = lx >= 0 ? it.ysPos : it.ysNeg
        _p.set(x, sampleTable(yTab, it.yStep, lx) + 0.04, z)
        yaw = it.rot + (it.dir > 0 ? 0 : Math.PI)
      } else continue
      _e.set(0, yaw, 0); _q.setFromEuler(_e); _s.setScalar(it.scale || 1)
      _m.compose(_p, _q, _s); mesh.setMatrixAt(i, _m); dirty = true
    }
    if (dirty) mesh.instanceMatrix.needsUpdate = true
  }
}

/** Deterministische Farbe für ein Fahrzeug. */
export function carColor(seed) {
  return CAR_COLORS[Math.floor(fract(seed * 7.317 + 0.13) * CAR_COLORS.length) % CAR_COLORS.length]
}
