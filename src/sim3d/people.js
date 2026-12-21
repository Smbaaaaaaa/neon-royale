// Reisende auf den Bahnsteigen: Wartende (teils mit Koffer), Sitzende auf Bänken und
// gehende Personen. Kleidung und Körper sind getrennte Instanz-Meshes: der Körper trägt
// feste Farben (Haut, Haare, Hose), das weiße Oberteil bekommt die Instanzfarbe.
import * as THREE from 'three'
import { boxGeo, mergeAll, mulberry32, clamp } from './geometry.js'
import { hashCode } from './world/noise.js'
import { getStationStyle } from './world/stationStyles.js'

const CLOTHES = [
  '#c94f42', '#3b6ea5', '#e0b84a', '#4d8a68', '#e6e1d5', '#7a4f8c', '#2f5d6e',
  '#d9824c', '#5a6670', '#b23a52', '#3f7f8f', '#d8c9a5', '#8c3b2f', '#e8eef2',
]
const SKIN = '#e2b48c', HAIR = '#3b2d24', TROUSERS = '#39414c', SHOES = '#1e2023'

let _geos = null
function getGeos() {
  if (_geos) return _geos
  const colorBox = (g, x, y, z, c) => {
    g.translate(x, y, z)
    const col = new THREE.Color(c)
    const n = g.attributes.position.count
    const arr = new Float32Array(n * 3)
    for (let i = 0; i < n; i++) { arr[i * 3] = col.r; arr[i * 3 + 1] = col.g; arr[i * 3 + 2] = col.b }
    g.setAttribute('color', new THREE.BufferAttribute(arr, 3))
    return g
  }
  const geos = {}

  // ---------- Stehende Person (Füße bei y = 0, Blick nach +x) ----------
  const standBody = []
  for (const sz of [-0.105, 0.105]) {
    standBody.push(boxGeo(0.16, 0.78, 0.17, { y: 0.43, z: sz, c: TROUSERS })) // Bein
    standBody.push(boxGeo(0.27, 0.1, 0.18, { x: 0.045, y: 0.05, z: sz, c: SHOES })) // Schuh
  }
  standBody.push(boxGeo(0.13, 0.12, 0.16, { y: 1.47, c: SKIN })) // Hals
  standBody.push(boxGeo(0.22, 0.25, 0.21, { y: 1.63, c: SKIN })) // Kopf
  standBody.push(boxGeo(0.25, 0.1, 0.235, { y: 1.77, c: HAIR })) // Haare oben
  standBody.push(boxGeo(0.1, 0.22, 0.235, { x: -0.085, y: 1.67, c: HAIR })) // Haare hinten
  for (const sz of [-0.285, 0.285]) standBody.push(boxGeo(0.13, 0.13, 0.11, { y: 0.8, z: sz, c: SKIN })) // Hände
  const standShirt = [
    boxGeo(0.29, 0.62, 0.45, { y: 1.12, c: '#ffffff' }), // Rumpf
    boxGeo(0.17, 0.5, 0.13, { y: 1.11, z: -0.285, c: '#ffffff' }), // Arm
    boxGeo(0.17, 0.5, 0.13, { y: 1.11, z: 0.285, c: '#ffffff' }), // Arm
    boxGeo(0.19, 0.1, 0.15, { y: 1.4, z: -0.285, c: '#ffffff' }), // Schulter
    boxGeo(0.19, 0.1, 0.15, { y: 1.4, z: 0.285, c: '#ffffff' }), // Schulter
  ]
  geos.stand = { body: mergeAll(standBody), shirt: mergeAll(standShirt) }

  // ---------- Person mit Koffer ----------
  const lugBody = standBody.map(g => g.clone())
  lugBody.push(boxGeo(0.28, 0.6, 0.38, { x: 0.42, y: 0.34, z: 0.02, c: '#b8b2a6' })) // Koffer
  lugBody.push(boxGeo(0.3, 0.05, 0.4, { x: 0.42, y: 0.66, z: 0.02, c: '#8d877c' })) // Reißverschluss-Kante
  lugBody.push(boxGeo(0.035, 0.42, 0.035, { x: 0.42, y: 0.88, z: -0.12, c: '#3a3f44' })) // Griffholm
  lugBody.push(boxGeo(0.035, 0.42, 0.035, { x: 0.42, y: 0.88, z: 0.16, c: '#3a3f44' }))
  lugBody.push(boxGeo(0.2, 0.035, 0.035, { x: 0.42, y: 1.09, z: 0.02, c: '#3a3f44' }))
  for (const sz of [-0.1, 0.14]) lugBody.push(colorBox(new THREE.CylinderGeometry(0.055, 0.055, 0.06, 6).rotateX(Math.PI / 2), 0.3, 0.06, sz, '#1b1d20'))
  geos.luggage = { body: mergeAll(lugBody), shirt: mergeAll(standShirt.map(g => g.clone())) }

  // ---------- Sitzende Person (Ursprung auf der Sitzfläche, Blick nach +x) ----------
  const seatBody = []
  seatBody.push(boxGeo(0.42, 0.15, 0.36, { x: 0.17, y: 0.08, c: TROUSERS })) // Oberschenkel
  for (const sz of [-0.1, 0.1]) {
    seatBody.push(boxGeo(0.14, 0.44, 0.15, { x: 0.35, y: -0.2, z: sz, c: TROUSERS })) // Schienbein
    seatBody.push(boxGeo(0.27, 0.1, 0.16, { x: 0.4, y: -0.45, z: sz, c: SHOES })) // Schuh
  }
  seatBody.push(boxGeo(0.13, 0.12, 0.16, { x: -0.04, y: 0.73, c: SKIN })) // Hals
  seatBody.push(boxGeo(0.22, 0.25, 0.21, { x: -0.04, y: 0.9, c: SKIN })) // Kopf
  seatBody.push(boxGeo(0.25, 0.1, 0.235, { x: -0.04, y: 1.04, c: HAIR }))
  seatBody.push(boxGeo(0.1, 0.22, 0.235, { x: -0.125, y: 0.94, c: HAIR }))
  for (const sz of [-0.285, 0.285]) seatBody.push(boxGeo(0.13, 0.13, 0.11, { x: 0.1, y: 0.36, z: sz, c: SKIN }))
  const seatShirt = [
    boxGeo(0.29, 0.6, 0.45, { x: -0.05, y: 0.4, c: '#ffffff' }),
    boxGeo(0.17, 0.48, 0.13, { x: -0.03, y: 0.4, z: -0.285, c: '#ffffff' }),
    boxGeo(0.17, 0.48, 0.13, { x: -0.03, y: 0.4, z: 0.285, c: '#ffffff' }),
  ]
  geos.seated = { body: mergeAll(seatBody), shirt: mergeAll(seatShirt) }

  for (const set of Object.values(geos)) for (const g of Object.values(set)) g.userData.shared = true
  _geos = geos
  return geos
}

const _m = new THREE.Matrix4(), _p = new THREE.Vector3(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _e = new THREE.Euler()

function buildPeopleSet(group, M, geoKey, items, name, dynamic) {
  if (!items.length) return null
  const geo = getGeos()[geoKey]
  const body = new THREE.InstancedMesh(geo.body, M.settlement, items.length)
  const shirt = new THREE.InstancedMesh(geo.shirt, M.settlement, items.length)
  body.name = `people-${name}-body`; shirt.name = `people-${name}-shirt`
  body.castShadow = true; shirt.castShadow = true
  body.receiveShadow = false; shirt.receiveShadow = false
  if (dynamic) {
    // Gehende Personen bewegen sich laufend: Hüllkugel nicht veralten lassen.
    body.frustumCulled = false; shirt.frustumCulled = false
    body.instanceMatrix.setUsage(THREE.DynamicDrawUsage); shirt.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
  }
  const c = new THREE.Color()
  for (let i = 0; i < items.length; i++) {
    const it = items[i]
    if (!dynamic) {
      _p.set(it.x, it.y, it.z); _e.set(0, it.yaw || 0, 0); _q.setFromEuler(_e); _s.setScalar(it.scale || 1)
      _m.compose(_p, _q, _s)
      body.setMatrixAt(i, _m); shirt.setMatrixAt(i, _m)
    }
    c.set(it.color || '#c94f42'); shirt.setColorAt(i, c)
  }
  if (shirt.instanceColor) shirt.instanceColor.needsUpdate = true
  group.add(body); group.add(shirt)
  return dynamic ? { body, shirt, items } : null
}

/**
 * Reisende für den Bahnhofsteil in diesem Abschnitt anlegen.
 * zone: { st, pl } aus dem Streckenplan, chunk: { start, index, ... }.
 */
export function addStationPeople(group, chunk, zone, M) {
  const st = zone.st, pl = zone.pl
  const rank = st.rank || 'bhf'
  // Wie in station.js: „Halt“ hängt an der kleinen Halle, nicht am Rang (Mittenwald, Bad Hersfeld …)
  const halt = getStationStyle(st).h.type === 'small', metro = rank === 'metro', isHbf = rank === 'hbf'
  const cs = chunk.start
  const off = st.sM - cs
  const Z = (ds) => -(ds + off)
  const P = { y: 0.55 }
  const platStart = halt ? -10 : -18
  const platEnd = halt ? 160 : pl + 8
  const dsA = Math.max(platStart + 1.5, cs - st.sM - 1), dsB = Math.min(platEnd - 1.5, cs + 64 + 1 - st.sM)
  if (dsB - dsA < 4) return
  const rng = mulberry32((hashCode(st.id) + chunk.index * 7919 + 17) >>> 0)
  const crowd = halt ? 0.4 : metro ? 1.25 : isHbf ? 1.0 : 0.8
  const pickColor = () => CLOTHES[Math.floor(rng() * CLOTHES.length) % CLOTHES.length]
  const statics = [], luggage = [], seated = [], walkers = []

  for (const side of [1, -1]) {
    // ---- Wartende, teils in kleinen Gruppen ----
    const groups = Math.max(1, Math.round((dsB - dsA) * 0.05 * crowd))
    for (let g = 0; g < groups; g++) {
      const baseDs = dsA + 1 + rng() * Math.max(0.5, dsB - dsA - 2)
      // Wartende stehen im freien Bahnsteigbereich vor Bänken, Vitrinen und Pflanzkübeln
      // (der Streifen ab etwa 7 m gehört der Ausstattung und den Sitzplätzen).
      const baseX = 2.95 + rng() * 3.9
      const members = 1 + (rng() < 0.42 ? 1 : 0) + (rng() < 0.14 ? 1 : 0)
      for (let k = 0; k < members; k++) {
        const ds = clamp(baseDs + (rng() - 0.5) * 1.3, dsA, dsB)
        const x = side * clamp(baseX + (rng() - 0.5) * 0.75, 2.7, 6.9)
        const lookTrack = rng() < 0.7
        const yaw = (lookTrack ? (side > 0 ? Math.PI : 0) : (rng() < 0.5 ? Math.PI / 2 : -Math.PI / 2)) + (rng() - 0.5) * 0.7
        const it = { x, y: P.y, z: Z(ds), yaw, scale: 0.92 + rng() * 0.14, color: pickColor() }
        if (rng() < 0.28) luggage.push(it); else statics.push(it)
      }
    }
    // ---- Sitzende auf den Bänken ----
    if (!halt) {
      const benchStep = metro ? 42 : 56
      const benchStart = metro ? 10 : 16
      const benchEnd = metro ? pl - 2 : (isHbf ? pl - 8 : platEnd - 14)
      for (let ds = benchStart; ds < benchEnd; ds += benchStep) {
        const sides = (metro || isHbf) ? [1, -1] : [1]
        for (const bside of sides) {
          const bds = bside > 0 ? ds : ds + benchStep / 2
          if (bds >= benchEnd || bds < dsA + 1.2 || bds > dsB - 1.2) continue
          for (const dz of [-0.5, 0.5]) {
            if (rng() > 0.52) continue
            seated.push({
              x: bside * 7.3, y: P.y + 0.51, z: Z(bds) + dz,
              yaw: bside > 0 ? Math.PI + (rng() - 0.5) * 0.25 : (rng() - 0.5) * 0.25,
              scale: 0.92 + rng() * 0.12, color: pickColor(),
            })
          }
        }
      }
    }
    // ---- Gehende auf dem Bahnsteig ----
    const nWalk = halt ? (rng() < 0.55 ? 1 : 0) : 1 + (rng() < 0.45 ? 1 : 0)
    for (let k = 0; k < nWalk; k++) {
      const a = dsA + 0.8, b = dsB - 0.8
      if (b - a < 8) continue
      walkers.push({
        x: side * (3.1 + rng() * 3.0), y: P.y,
        zMin: Z(b), zMax: Z(a), speed: 0.85 + rng() * 0.55, phase: rng(),
        scale: 0.92 + rng() * 0.12, color: pickColor(),
      })
    }
  }

  buildPeopleSet(group, M, 'stand', statics, 'stand', false)
  buildPeopleSet(group, M, 'luggage', luggage, 'luggage', false)
  buildPeopleSet(group, M, 'seated', seated, 'seated', false)
  const walk = buildPeopleSet(group, M, 'stand', walkers, 'walk', true)
  if (walk) {
    if (!group.userData.walkers) group.userData.walkers = []
    group.userData.walkers.push(walk)
    updateWalkers([walk], 0)
  }
}

/** Gehende Personen bewegen: auf und ab laufen, am Ende umdrehen, leicht wippen. */
export function updateWalkers(handles, time) {
  for (const h of handles) {
    for (let i = 0; i < h.items.length; i++) {
      const it = h.items[i]
      const L = it.zMax - it.zMin
      if (L < 1) continue
      const cyc = (((time * it.speed) / (2 * L) + it.phase) % 1 + 1) % 1
      const ph = cyc * 2 * L
      let z, dir
      if (ph < L) { z = it.zMax - ph; dir = -1 } else { z = it.zMin + (ph - L); dir = 1 }
      const bob = Math.abs(Math.sin(time * it.speed * 3.4 + it.phase * 20)) * 0.035
      _p.set(it.x, it.y + bob, z)
      _e.set(0, dir < 0 ? Math.PI / 2 : -Math.PI / 2, 0); _q.setFromEuler(_e); _s.setScalar(it.scale || 1)
      _m.compose(_p, _q, _s)
      h.body.setMatrixAt(i, _m); h.shirt.setMatrixAt(i, _m)
    }
    h.body.instanceMatrix.needsUpdate = true
    h.shirt.instanceMatrix.needsUpdate = true
  }
}
