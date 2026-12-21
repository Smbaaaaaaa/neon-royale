import * as THREE from 'three'
import {
  boxGeo, rodGeo, colorize, mergeAll, meshFrom, mirrorGeometryZ, clamp, lerp, smoothstep,
} from './geometry.js'
import { makeDestinationTexture, makeSideLetteringTexture, makeSaloonTexture, makeVestibuleTexture } from './textures.js'
import { createCabInterior } from './cab.js'

// ---------- Fahrzeugkonfiguration ----------
// Längen, Wagenzahl und Nasenform sind an reale Vorbilder angelehnt. Jede Baureihe hat
// eine eigene Frontsilhouette (nose): ICE 4 kurz und hoch mit stumpfer Spitze, ICE 3 lang
// und rund, IC 2 als hoher Doppelstock-Steuerwagen mit steiler Front, ICE Spezial lang und spitz.
// tipW = Spitzenbreite (Anteil der Wagenbreite), tipRy/tipDrop = Höhe und Absenkung der Spitze,
// wPow = Breitenverlauf, n0 = Querschnittsform an der Spitze.
export const TRAIN_SPECS = {
  ice4: {
    id: 'ice4', label: 'ICE 4', cars: 12, endLen: 28.6, midLen: 28.5, gap: 0.42, noseLen: 5.4,
    body: { w: 1.5, cy: 2.31, ry: 1.59, n: 5.2 }, doubleDeck: false, pantographs: [1, 8], livery: 'ice4',
    nose: { tipW: 0.22, tipRy: 0.24, tipDrop: 0.44, wPow: 0.42, n0: 2.05 },
    detailLevel: 'Detailmodell',
  },
  ice3: {
    id: 'ice3', label: 'ICE 3', cars: 8, endLen: 25.8, midLen: 24.8, gap: 0.40, noseLen: 7.0,
    body: { w: 1.5, cy: 2.31, ry: 1.59, n: 5.2 }, doubleDeck: false, pantographs: [1, 6], livery: 'ice3',
    nose: { tipW: 0.17, tipRy: 0.16, tipDrop: 0.40, wPow: 0.52, n0: 2.0 },
    detailLevel: 'Variante',
  },
  ic2: {
    id: 'ic2', label: 'IC 2', cars: 5, endLen: 27.6, midLen: 26.6, gap: 0.45, noseLen: 4.4,
    // Doppelstock: deutlich höherer Querschnitt mit zwei Fensterreihen und steiler Steuerwagenfront.
    body: { w: 1.51, cy: 2.66, ry: 2.07, n: 5.8 }, doubleDeck: true, pantographs: [1, 3], livery: 'ic2',
    nose: { tipW: 0.2, tipRy: 0.55, tipDrop: 0.5, wPow: 0.48, n0: 2.1 },
    detailLevel: 'Variante',
  },
  spezial: {
    id: 'spezial', label: 'ICE Spezial', cars: 12, endLen: 30.0, midLen: 29.0, gap: 0.40, noseLen: 7.6,
    body: { w: 1.52, cy: 2.31, ry: 1.59, n: 5.2 }, doubleDeck: false, pantographs: [1, 8], livery: 'spezial',
    nose: { tipW: 0.10, tipRy: 0.10, tipDrop: 0.48, wPow: 0.58, n0: 2.0 },
    detailLevel: 'Sondervariante',
  },
}

const LIVERIES = {
  ice4: { body: '#eef0ef', band: '#d91523', roof: '#a9b1b5', roofUnit: '#737d84', trim: '#20262b', bellows: '#1b1e21', skirt: '#343b41', pinstripe: null, glassTint: '#0e1a23', head: '#f2f9ff', headEmissive: '#d8efff', hot: false },
  ice3: { body: '#f1f3f3', band: '#e2001a', roof: '#aeb6ba', roofUnit: '#788288', trim: '#1f252a', bellows: '#1b1e21', skirt: '#394046', pinstripe: null, glassTint: '#0d1922', head: '#f2f9ff', headEmissive: '#d8efff', hot: false },
  ic2: { body: '#e9ecec', band: '#d20a1c', roof: '#919a9f', roofUnit: '#687177', trim: '#252b30', bellows: '#1c1f22', skirt: '#454b50', pinstripe: '#7c858a', glassTint: '#0e1a22', head: '#f2f9ff', headEmissive: '#d8efff', hot: false },
  spezial: { body: '#11161d', band: '#e2001a', roof: '#1c232b', roofUnit: '#2a323a', trim: '#080a0d', bellows: '#0a0c0f', skirt: '#07090c', pinstripe: '#ffcf4a', glassTint: '#160d10', head: '#ffe7ad', headEmissive: '#ffbf45', hot: true },
}

export function getTrainSpec(trainId) {
  return TRAIN_SPECS[trainId] || TRAIN_SPECS.ice4
}

export function getCarLayout(spec) {
  const cars = []
  let z = 0
  for (let i = 0; i < spec.cars; i++) {
    const kind = i === 0 ? 'front' : i === spec.cars - 1 ? 'rear' : 'middle'
    const len = kind === 'middle' ? spec.midLen : spec.endLen
    const bogies = kind === 'middle' ? [5.0, len - 5.0] : [len * 0.29, len - 5.3]
    cars.push({ index: i, kind, len, zStart: z, bogies })
    z += len + (i < spec.cars - 1 ? spec.gap : 0)
  }
  return { cars, totalLength: z }
}

// ---------- Querschnitt & Nase ----------
function ringPoint(P, theta) {
  const c = Math.cos(theta), s = Math.sin(theta), e = 2 / P.n
  const x = P.w * Math.sign(c) * Math.pow(Math.abs(c), e)
  const y = P.cy + P.ry * Math.sign(s) * Math.pow(Math.abs(s), e)
  return [x, y]
}
function fullBody(spec) { return { ...spec.body } }
function noseParamsAt(spec, z) {
  const b = spec.body, nl = spec.noseLen
  const t = clamp(z / nl, 0, 1)
  if (t >= 1) return { ...b }
  const no = spec.nose || {}
  const sm = smoothstep(0, 1, t)
  const tipYc = b.cy - b.ry * (no.tipDrop ?? 0.52)
  const tipRy = no.tipRy ?? 0.07, tipW = Math.max(0.08, b.w * (no.tipW ?? 0.075))
  return {
    w: tipW + (b.w - tipW) * Math.pow(t, no.wPow ?? 0.62),
    cy: lerp(tipYc, b.cy, sm),
    ry: lerp(tipRy, b.ry, sm),
    n: lerp(no.n0 ?? 2.15, b.n, Math.pow(sm, 0.8)),
  }
}
function xAtY(P, y) {
  const v = Math.min(0.985, Math.abs((y - P.cy) / P.ry))
  return P.w * Math.pow(Math.max(0, 1 - Math.pow(v, P.n)), 1 / P.n)
}
function topAt(P, x) {
  const u = Math.min(0.999, Math.abs(x) / P.w)
  return P.cy + P.ry * Math.pow(Math.max(0, 1 - Math.pow(u, P.n)), 1 / P.n)
}

const NOSE_T = [0, 0.025, 0.06, 0.11, 0.17, 0.24, 0.32, 0.41, 0.50, 0.59, 0.68, 0.76, 0.83, 0.89, 0.94, 0.975, 1.0]

function loftCarGeometry(spec, L, withNose) {
  const N = 32
  const zs = []
  if (withNose) { for (const t of NOSE_T) zs.push(t * spec.noseLen); zs.push(L) }
  else { zs.push(0, L) }
  const positions = [], uvs = [], idx = []
  for (let i = 0; i < zs.length; i++) {
    const z = zs[i]
    const P = withNose ? noseParamsAt(spec, z) : fullBody(spec)
    for (let j = 0; j < N; j++) {
      const th = (j / N) * Math.PI * 2
      const [x, y] = ringPoint(P, th)
      positions.push(x, y, z); uvs.push(j / N * 2, z / L * 4)
    }
  }
  for (let i = 0; i < zs.length - 1; i++) {
    for (let j = 0; j < N; j++) {
      const j2 = (j + 1) % N
      const a = i * N + j, b = (i + 1) * N + j, c = i * N + j2, d = (i + 1) * N + j2
      idx.push(a, c, b, b, c, d)
    }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2))
  g.setIndex(idx); g.computeVertexNormals()
  const parts = [g]
  if (withNose) {
    // Frontkappe (winzige Nase)
    const P0 = noseParamsAt(spec, 0), capPos = [0, P0.cy, 0], capUv = [0.5, 0], capIdx = []
    for (let j = 0; j < N; j++) { const [x, y] = ringPoint(P0, (j / N) * Math.PI * 2); capPos.push(x, y, 0); capUv.push(j / N, 0) }
    for (let j = 0; j < N; j++) capIdx.push(0, 1 + ((j + 1) % N), 1 + j)
    const cap = new THREE.BufferGeometry()
    cap.setAttribute('position', new THREE.Float32BufferAttribute(capPos, 3))
    cap.setAttribute('uv', new THREE.Float32BufferAttribute(capUv, 2))
    cap.setIndex(capIdx); cap.computeVertexNormals()
    parts.push(cap)
  }
  return mergeAll(parts)
}

/** Gitter über die Oberseite (Dach oder Windschutzscheibe). */
function topSheet(paramsFn, z0, z1, zSteps, uMax, uSteps, offset) {
  const pos = [], uv = [], idx = []
  for (let i = 0; i <= zSteps; i++) {
    const z = lerp(z0, z1, i / zSteps), P = paramsFn(z)
    for (let j = 0; j <= uSteps; j++) {
      const u = lerp(-uMax, uMax, j / uSteps), x = u * P.w
      pos.push(x, topAt(P, x) + offset, z); uv.push((u + 1) / 2, i / zSteps)
    }
  }
  const cols = uSteps + 1
  for (let i = 0; i < zSteps; i++) for (let j = 0; j < uSteps; j++) {
    const a = i * cols + j, b = (i + 1) * cols + j, c = i * cols + j + 1, d = (i + 1) * cols + j + 1
    idx.push(a, b, c, b, d, c)
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  g.setIndex(idx); g.computeVertexNormals()
  return g
}

/** Farbband, das an der Nase entlang der Außenhaut nach vorn ausläuft.
 *  An der Nase beginnt es schmal und tiefer, liegt aber immer vollständig auf der
 *  aktuellen Querschnittskontur (keine abgeschnittenen Zipfel). */
function noseBandSheet(paramsFn, z0, z1, y0, y1, side, offset) {
  const rowsZ = 24, pos = [], uv = [], idx = []
  const mid = (y0 + y1) / 2, half = (y1 - y0) / 2
  const nl = Math.max(0.01, z1)
  for (let i = 0; i <= rowsZ; i++) {
    const f = i / rowsZ, z = lerp(z0, z1, f), P = paramsFn(z)
    const t = clamp(z / nl, 0, 1)
    const grow = smoothstep(0.10, 0.94, t)
    const loLimit = P.cy - P.ry * 0.82, hiLimit = P.cy + P.ry * 0.82
    const c = clamp(lerp(P.cy + Math.min(0.06, P.ry * 0.15), mid, grow), loLimit + 0.01, hiLimit - 0.01)
    const h = Math.min(lerp(Math.min(half, 0.055), half, grow), (hiLimit - loLimit) * 0.48)
    const lo = Math.max(loLimit, c - h), hi = Math.min(hiLimit, c + h)
    const xLo = xAtY(P, lo) + offset, xHi = xAtY(P, hi) + offset
    pos.push(side * xLo, lo, z, side * xHi, hi, z)
    uv.push(0, f, 1, f)
    if (i > 0) {
      const a = (i - 1) * 2, b = i * 2, c2 = a + 1, d = b + 1
      if (side > 0) idx.push(a, c2, b, b, c2, d)
      else idx.push(a, b, c2, b, d, c2)
    }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  g.setIndex(idx); g.computeVertexNormals()
  return g
}

function basisPlaneGeo(w, h, pos, xAxis, normal) {
  const zAxis = normal.clone().normalize()
  const xA = xAxis.clone().normalize()
  const yAxis = new THREE.Vector3().crossVectors(zAxis, xA).normalize()
  const m = new THREE.Matrix4().makeBasis(xA, yAxis, zAxis).setPosition(pos)
  const g = new THREE.PlaneGeometry(w, h)
  g.applyMatrix4(m)
  return g
}

// ---------- Materialien ----------
function createTrainMaterials(liv, spec) {
  const mats = {}
  const saloonTex = makeSaloonTexture(!!spec.doubleDeck)
  const vestTex = makeVestibuleTexture()
  mats.textures = [saloonTex, vestTex]
  mats.body = new THREE.MeshPhysicalMaterial({ color: liv.body, roughness: 0.27, metalness: liv.hot ? 0.45 : 0.14, clearcoat: 0.85, clearcoatRoughness: 0.12, envMapIntensity: 1.15 })
  mats.band = new THREE.MeshPhysicalMaterial({ color: liv.band, roughness: 0.3, metalness: 0.12, clearcoat: 0.7, clearcoatRoughness: 0.15, envMapIntensity: 1.05, side: THREE.DoubleSide })
  mats.roof = new THREE.MeshStandardMaterial({ color: liv.roof, roughness: 0.56, metalness: 0.32, envMapIntensity: 0.85, side: THREE.DoubleSide })
  mats.roofUnit = new THREE.MeshStandardMaterial({ color: liv.roofUnit, roughness: 0.6, metalness: 0.28, envMapIntensity: 0.65 })
  mats.trim = new THREE.MeshStandardMaterial({ color: liv.trim, roughness: 0.52, metalness: 0.36 })
  mats.bellows = new THREE.MeshStandardMaterial({ color: liv.bellows, roughness: 0.94, metalness: 0.05 })
  mats.skirt = new THREE.MeshStandardMaterial({ color: liv.skirt, roughness: 0.7, metalness: 0.22 })
  mats.steel = new THREE.MeshStandardMaterial({ color: '#3b4248', roughness: 0.42, metalness: 0.72 })
  mats.steelLight = new THREE.MeshStandardMaterial({ color: '#8d979d', roughness: 0.36, metalness: 0.8 })
  mats.wheel = new THREE.MeshStandardMaterial({ color: '#ffffff', vertexColors: true, roughness: 0.44, metalness: 0.68, envMapIntensity: 1.0 })
  mats.rubber = new THREE.MeshStandardMaterial({ color: '#171b1e', roughness: 0.92, metalness: 0.04 })
  // Seitenfenster: Blick in den Fahrgastraum (Textur) plus Glasglanz aus der Umgebung
  mats.glassSide = new THREE.MeshPhysicalMaterial({ map: saloonTex, color: liv.hot ? '#ffd9b0' : '#ffffff', roughness: 0.08, metalness: 0.28, clearcoat: 1, clearcoatRoughness: 0.04, envMapIntensity: 1.45, side: THREE.DoubleSide })
  // Beleuchteter Vorraum hinter den Türen (wird sichtbar, wenn die Türblätter auffahren)
  mats.vestibule = new THREE.MeshStandardMaterial({ map: vestTex, roughness: 0.86, metalness: 0, side: THREE.DoubleSide })
  mats.windshield = new THREE.MeshPhysicalMaterial({ color: liv.hot ? '#1c0a0d' : '#0a141c', roughness: 0.045, metalness: 0.6, clearcoat: 1, clearcoatRoughness: 0.03, envMapIntensity: 2.0, transparent: true, opacity: 0.96, side: THREE.DoubleSide, depthWrite: true })
  mats.headLens = new THREE.MeshStandardMaterial({ color: liv.head, emissive: liv.headEmissive, emissiveIntensity: liv.hot ? 3.2 : 2.4, roughness: 0.25, metalness: 0.2 })
  mats.tailLight = new THREE.MeshStandardMaterial({ color: '#ff3b2f', emissive: '#ff2116', emissiveIntensity: 2.2, roughness: 0.3 })
  mats.whiteLight = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.3, metalness: 0.1 })
  if (liv.pinstripe) mats.pinstripe = new THREE.MeshStandardMaterial({ color: liv.pinstripe, roughness: 0.35, metalness: 0.55, emissive: liv.pinstripe, emissiveIntensity: 0.25, side: THREE.DoubleSide })
  mats.doorLeaf = new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.35, metalness: liv.hot ? 0.3 : 0.14, clearcoat: 0.55, clearcoatRoughness: 0.2, envMapIntensity: 0.9 })
  return mats
}

// ---------- Fenster, Türen, Beschriftung ----------
const ROWS_SINGLE = [{ y: 2.86, paneH: 0.67, frameH: 0.89, paneW: 1.50, gap: 0.36 }]
const ROWS_DOUBLE = [
  { y: 1.74, paneH: 0.56, frameH: 0.76, paneW: 1.44, gap: 0.36 },
  { y: 3.58, paneH: 0.60, frameH: 0.80, paneW: 1.44, gap: 0.36 },
]

function subtractIntervals(start, end, cuts) {
  let segs = [[start, end]]
  for (const [c0, c1] of cuts) {
    const next = []
    for (const [a, b] of segs) {
      if (c1 <= a || c0 >= b) { next.push([a, b]); continue }
      if (c0 > a) next.push([a, c0])
      if (c1 < b) next.push([c1, b])
    }
    segs = next
  }
  return segs.filter(([a, b]) => b - a > 0.5)
}

function addWindowsAndBand(add, mats, spec, L, startZ, endZ, doorsZ) {
  const body = spec.body, liv = mats
  const rows = spec.doubleDeck ? ROWS_DOUBLE : ROWS_SINGLE
  const cuts = doorsZ.map(z => [z - 0.74, z + 0.74])
  const bandY = spec.doubleDeck ? 2.56 : 2.02
  const bandH = spec.doubleDeck ? 0.40 : 0.48
  const bandSegs = subtractIntervals(startZ + 0.25, endZ - 0.25, [])
  for (const side of [-1, 1]) {
    // durchgehendes rotes Band
    const bandX = xAtY(body, bandY) + 0.008
    for (const [a, b] of bandSegs) {
      // Band läuft über die Türbereiche hinweg; Türblätter liegen davor.
      add(mats.band, new THREE.PlaneGeometry(b - a, bandH).rotateY(side * Math.PI / 2).translate(side * bandX, bandY, (a + b) / 2))
    }
    if (mats.pinstripe) {
      const px = xAtY(body, bandY + bandH / 2 + 0.075) + 0.006
      for (const [a, b] of bandSegs) {
        add(mats.pinstripe, new THREE.PlaneGeometry(b - a, 0.045).rotateY(side * Math.PI / 2).translate(side * px, bandY + bandH / 2 + 0.075, (a + b) / 2))
      }
    }
    // Fenster
    for (const row of rows) {
      const xBody = xAtY(body, row.y)
      const xFrame = xBody + 0.004, xGlass = xBody + 0.010
      const segs = subtractIntervals(startZ, endZ, cuts)
      for (const [a, b] of segs) {
        const len = b - a
        add(mats.trim, new THREE.PlaneGeometry(len, row.frameH).rotateY(side * Math.PI / 2).translate(side * xFrame, row.y, (a + b) / 2))
        const n = Math.max(1, Math.floor((len + row.gap) / (row.paneW + row.gap)))
        const usable = len - 0.26
        if (n === 1) {
          const w = Math.min(row.paneW, usable)
          add(mats.glassSide, new THREE.PlaneGeometry(w, row.paneH).rotateY(side * Math.PI / 2).translate(side * xGlass, row.y, (a + b) / 2))
        } else {
          const spacing = usable / n
          for (let k = 0; k < n; k++) {
            const zc = a + 0.13 + spacing * (k + 0.5)
            add(mats.glassSide, new THREE.PlaneGeometry(row.paneW, row.paneH).rotateY(side * Math.PI / 2).translate(side * xGlass, row.y, zc))
          }
        }
      }
    }
    // Türnischen (dunkle Aussparung hinter den beweglichen Türblättern)
    const doorH = spec.doubleDeck ? 3.34 : 2.54, doorY = spec.doubleDeck ? 2.56 : 2.02
    for (const dz of doorsZ) {
      add(mats.trim, boxGeo(0.026, doorH, 1.16, { x: side * (xAtY(body, doorY) + 0.006), y: doorY, z: dz }))
      // Beleuchteter Vorraum: leuchtet durch die geöffnete Tür, wird von den Türblättern verdeckt
      add(mats.vestibule, new THREE.PlaneGeometry(1.08, doorH - 0.08).rotateY(side * Math.PI / 2).translate(side * (xAtY(body, doorY) + 0.022), doorY, dz))
      add(mats.steelLight, boxGeo(0.05, 0.05, 1.12, { x: side * (xAtY(body, 0.79) + 0.035), y: 0.79, z: dz }))
    }
  }
}

function makeDoorLeafGeometry(spec, liv) {
  const arr = []
  const body = 0.034, leafW = 0.56
  const dbl = spec.doubleDeck
  const leafH = dbl ? 3.24 : 2.42, leafY = dbl ? 2.56 : 2.01
  const bY = dbl ? 2.56 : 2.02, bH = dbl ? 0.40 : 0.46
  arr.push(boxGeo(body, leafH, leafW, { y: leafY, c: liv.body }))
  arr.push(boxGeo(body + 0.012, bH, leafW + 0.004, { x: 0.002, y: bY, z: 0, c: liv.band }))
  if (liv.pinstripe) arr.push(boxGeo(body + 0.014, 0.04, leafW, { x: 0.002, y: bY + bH / 2 + 0.075, z: 0, c: liv.pinstripe }))
  if (dbl) {
    arr.push(boxGeo(body + 0.02, 0.56, 0.42, { x: 0.002, y: 1.74, z: 0, c: liv.glassTint }))
    arr.push(boxGeo(body + 0.02, 0.60, 0.42, { x: 0.002, y: 3.58, z: 0, c: liv.glassTint }))
  } else {
    arr.push(boxGeo(body + 0.02, 0.66, 0.42, { x: 0.002, y: 2.86, z: 0, c: liv.glassTint }))
  }
  arr.push(boxGeo(body + 0.016, 0.26, leafW, { x: 0.002, y: dbl ? 1.00 : 0.96, z: 0, c: liv.skirt }))
  arr.push(boxGeo(body + 0.012, leafH - 0.04, 0.024, { x: 0.002, y: leafY, z: leafW / 2 - 0.012, c: liv.trim }))
  arr.push(boxGeo(body + 0.012, leafH - 0.04, 0.024, { x: 0.002, y: leafY, z: -leafW / 2 + 0.012, c: liv.trim }))
  arr.push(boxGeo(body + 0.022, 0.38, 0.035, { x: 0.004, y: dbl ? 2.28 : 1.94, z: -leafW / 2 + 0.075, c: '#b8c0c5' }))
  return mergeAll(arr)
}

// ---------- Drehgestelle & Räder ----------
function addBogie(add, mats, zB, body) {
  // Rahmen
  for (const sx of [-1, 1]) {
    add(mats.steel, boxGeo(0.17, 0.24, 2.72, { x: sx * 1.02, y: 0.62, z: zB }))
    add(mats.trim, boxGeo(0.1, 0.16, 2.3, { x: sx * 0.5, y: 0.56, z: zB }))
    for (const dz of [-1.25, 1.25]) {
      add(mats.steel, boxGeo(0.28, 0.3, 0.34, { x: sx * 1.02, y: 0.47, z: zB + dz }))
      add(mats.steelLight, new THREE.CylinderGeometry(0.085, 0.085, 0.3, 8).translate(sx * 1.04, 0.84, zB + dz * 0.72))
      add(mats.trim, boxGeo(0.1, 0.32, 0.3, { x: sx * 0.62, y: 0.45, z: zB + dz }))
    }
  }
  add(mats.trim, boxGeo(1.8, 0.2, 0.28, { y: 0.66, z: zB + 0.92 }))
  add(mats.trim, boxGeo(1.8, 0.2, 0.28, { y: 0.66, z: zB - 0.92 }))
  add(mats.trim, boxGeo(0.9, 0.34, 1.35, { y: 0.6, z: zB }))
  // Schlingerdämpfer / Kabel
  add(mats.steel, rodGeo([0.85, 0.82, zB - 0.5], [0.85, 0.82, zB + 0.5], 0.035, 5))
  add(mats.steel, rodGeo([-0.85, 0.82, zB - 0.5], [-0.85, 0.82, zB + 0.5], 0.035, 5))
  // Sekundärfedern, Achslager, Bremszangen und Querstreben als echte 3D-Bauteile
  for (const sx of [-1, 1]) {
    for (const dz of [-1.25, 1.25]) {
      const spring = new THREE.CylinderGeometry(0.13, 0.13, 0.26, 10)
      add(mats.steelLight, spring.translate(sx * 0.96, 0.79, zB + dz * 0.55))
      add(mats.trim, new THREE.CylinderGeometry(0.17, 0.17, 0.05, 10).translate(sx * 0.96, 0.65, zB + dz * 0.55))
      add(mats.steelLight, new THREE.CylinderGeometry(0.15, 0.15, 0.24, 10).rotateZ(Math.PI / 2).translate(sx * 0.9, 0.46, zB + dz))
      add(mats.trim, boxGeo(0.06, 0.3, 0.14, { x: sx * 0.88, y: 0.56, z: zB + dz + (dz > 0 ? 0.19 : -0.19) }))
    }
    add(mats.steel, boxGeo(0.1, 0.12, 2.45, { x: sx * 0.86, y: 0.87, z: zB }))
    add(mats.steelLight, new THREE.CylinderGeometry(0.055, 0.055, 1.9, 8).rotateX(Math.PI / 2).translate(sx * 0.72, 0.74, zB))
  }
  // Querstrebe und Luftfedern in der Mitte
  add(mats.trim, boxGeo(2.0, 0.18, 0.42, { y: 0.62, z: zB }))
  for (const sz of [-1, 1]) add(mats.steelLight, new THREE.CylinderGeometry(0.19, 0.19, 0.2, 12).translate(0, 0.8, zB + sz * 0.38))
}

// ---------- Dachdetails ----------
function addRoofDetails(add, mats, topY, zList, center = 0) {
  // Dachgehäuse mit Lüftungsschlitzen, Antennen, Kabelkanälen und Revisionsklappen
  for (const d of zList) {
    const zc = d.z + center
    if (d.ac) {
      add(mats.roofUnit, boxGeo(1.92, 0.24, d.len, { y: topY + 0.11, z: zc }))
      add(mats.trim, boxGeo(1.98, 0.05, d.len + 0.08, { y: topY + 0.02, z: zc }))
      for (let k = 0; k < 5; k++) add(mats.trim, boxGeo(1.5, 0.035, 0.16, { y: topY + 0.248, z: zc - d.len * 0.32 + k * d.len * 0.16 }))
      for (const sx of [-1, 1]) {
        add(mats.steelLight, new THREE.CylinderGeometry(0.2, 0.2, 0.06, 12).translate(sx * 0.74, topY + 0.19, zc + d.len * 0.3))
        for (let k = 0; k < 4; k++) add(mats.trim, boxGeo(0.06, 0.04, 0.36, { x: sx * 0.95, y: topY + 0.12, z: zc - d.len * 0.32 + k * d.len * 0.21 }))
      }
    } else {
      add(mats.roofUnit, boxGeo(1.2, 0.14, d.len, { y: topY + 0.07, z: zc }))
      add(mats.trim, boxGeo(1.24, 0.035, d.len + 0.06, { y: topY + 0.01, z: zc }))
      for (const sx of [-1, 1]) add(mats.steelLight, new THREE.CylinderGeometry(0.11, 0.13, 0.1, 10).translate(sx * 0.36, topY + 0.16, zc))
    }
  }
  // Funkantenne und Wirbelstrombremse auf dem Dach
  add(mats.roofUnit, new THREE.CylinderGeometry(0.19, 0.24, 0.3, 12).translate(0.5, topY + 0.18, center + zList[0].z - 1.0))
  add(mats.steelLight, new THREE.CylinderGeometry(0.035, 0.05, 0.9, 8).translate(0.5, topY + 0.74, center + zList[0].z - 1.0))
  add(mats.trim, boxGeo(1.7, 0.16, 0.6, { y: topY + 0.09, z: center + zList[zList.length - 1].z + 0.9 }))
  for (const sx of [-0.56, -0.28, 0, 0.28, 0.56]) add(mats.steelLight, boxGeo(0.09, 0.03, 0.46, { x: sx, y: topY + 0.18, z: center + zList[zList.length - 1].z + 0.9 }))
  // Dachlaufsteg
  for (const sx of [-1, 1]) add(mats.trim, boxGeo(0.1, 0.07, zList[zList.length - 1].z - zList[0].z + 2.0, { x: sx * 0.78, y: topY + 0.075, z: center + (zList[0].z + zList[zList.length - 1].z) / 2 }))
}

// ---------- Pflichtenheft Wagenende (Frontwagen mit Nase) ----------
function buildEndCarPackage(spec, mats, liv, M, letteringMat) {
  const map = new Map()
  const add = (mat, geo) => { if (!geo) return; let a = map.get(mat); if (!a) { a = []; map.set(mat, a) } a.push(geo); return geo }
  const L = spec.endLen, nl = spec.noseLen, body = spec.body
  const bandY = spec.doubleDeck ? 2.56 : 2.02, bandH = spec.doubleDeck ? 0.40 : 0.48
  const paramsAt = (z) => noseParamsAt(spec, z)

  // Karosserie
  add(mats.body, loftCarGeometry(spec, L, true))
  // Farbband an der Nase + gerade Seitenflächen
  for (const side of [-1, 1]) {
    add(mats.band, noseBandSheet(paramsAt, Math.max(0.5, nl * 0.085), nl, bandY - bandH / 2, bandY + bandH / 2, side, 0.016))
    const zA = nl + 0.02, zB = L - 0.35
    const bx = xAtY(body, bandY) + 0.008
    add(mats.band, new THREE.PlaneGeometry(zB - zA, bandH).rotateY(side * Math.PI / 2).translate(side * bx, bandY, (zA + zB) / 2))
    if (mats.pinstripe) {
      const px = xAtY(body, bandY + bandH / 2 + 0.075) + 0.006
      add(mats.pinstripe, new THREE.PlaneGeometry(zB - zA, 0.045).rotateY(side * Math.PI / 2).translate(side * px, bandY + bandH / 2 + 0.075, (zA + zB) / 2))
    }
  }
  // Fensterband, Türnischen
  const doors = [nl + 2.3, L - 4.3]
  addWindowsAndBand(add, mats, spec, L, nl + 0.95, L - 0.6, doors)

  // Dachhaut
  add(mats.roof, topSheet(paramsAt, nl * 0.42, L - 0.4, 20, 0.86, 8, 0.018))
  // Dachgeräte (hinter der Nase)
  const topY = body.cy + body.ry
  // Dachkabelkanäle
  for (const sx of [-1, 1]) add(mats.trim, boxGeo(0.12, 0.07, L - nl - 1.8, { x: sx * 0.68, y: topY + 0.075, z: nl + 0.8 + (L - nl - 1.8) / 2 }))
  addRoofDetails(add, mats, topY, [
    { z: nl + 3.6, len: 2.6, ac: true }, { z: nl + 8.9, len: 2.9, ac: true },
    { z: nl + 14.2, len: 1.8, ac: false }, { z: L - 4.4, len: 2.4, ac: true },
  ])

  // Windschutzscheibe + schwarze Maske
  const gz0 = nl * 0.36, gz1 = nl * 0.75
  add(mats.trim, topSheet(paramsAt, gz0 - 0.16, gz1 + 0.12, 10, 0.93, 10, 0.021))
  add(mats.windshield, topSheet(paramsAt, gz0, gz1, 10, 0.865, 12, 0.037))
  // Scheibenwischer
  for (const sx of [-1, 1]) {
    const za = gz1 - 0.05, zb = gz0 + 0.25
    const xa = sx * 0.1, xb = sx * 0.55
    const Pa = paramsAt(za), Pb = paramsAt(zb)
    add(mats.trim, rodGeo([xa, topAt(Pa, xa) + 0.075, za], [xb, topAt(Pb, xb) + 0.075, zb], 0.024, 5))
    add(mats.trim, rodGeo([xa, topAt(Pa, xa) + 0.07, za], [xa + sx * 0.035, topAt(Pa, 0.1) + 0.065, za - 0.09], 0.032, 5))
  }

  // Frontscheinwerfer (LED-Bänder) + Markierungsleuchten
  for (const side of [-1, 1]) {
    const P = paramsAt(2.72)
    const xl = xAtY(P, 1.96)
    add(mats.trim, boxGeo(0.43, 0.15, 0.08, { x: side * (xl - 0.16), y: 1.97, z: 2.72, ry: -side * 0.42 }))
    add(mats.headLens, boxGeo(0.34, 0.075, 0.07, { x: side * (xl - 0.14), y: 1.985, z: 2.76, ry: -side * 0.42 }))
    add(mats.headLens, boxGeo(0.11, 0.045, 0.065, { x: side * (xl - 0.36), y: 1.95, z: 2.85, ry: -side * 0.42 }))
    add(mats.tailLight, boxGeo(0.2, 0.045, 0.06, { x: side * (xl - 0.24), y: 1.82, z: 2.8, ry: -side * 0.42 }))
  }
  // Kupplungsabdeckung
  const kp = paramsAt(1.15)
  add(mats.trim, boxGeo(0.82, 0.25, 0.09, { x: 0, y: 1.24, z: 1.18 }))
  add(mats.steel, boxGeo(0.55, 0.09, 0.06, { x: 0, y: 1.25, z: 1.23 }))

  // Front-Logo (DB) auf der Nase
  {
    const zl = nl * 0.31, P = paramsAt(zl), yl = topAt(P, 0) + 0.035
    // Neigung der Nasenoberseite an der Logo-Position aus der Höhenänderung über 16 cm
    const dz = 0.08, slope = (topAt(paramsAt(zl + dz), 0) - topAt(paramsAt(zl - dz), 0)) / (2 * dz)
    const tilt = Math.PI / 2 - Math.atan(slope)
    const normal = new THREE.Vector3(0, Math.sin(tilt), -Math.cos(tilt))
    add(M.logoMat, basisPlaneGeo(0.5, 0.36, new THREE.Vector3(0, yl, zl), new THREE.Vector3(-1, 0, 0), normal))
  }
  // Seitenbeschriftung "ICE 4 / Baureihe 412"
  if (letteringMat) {
    for (const side of [-1, 1]) {
      const y = 1.24, zc = nl + 4.55, x = xAtY(body, y) + 0.006
      add(letteringMat, new THREE.PlaneGeometry(1.45, 0.36).rotateY(side * Math.PI / 2).translate(side * x, y, zc))
    }
  }

  // Drehgestelle, Schürze, Unterflurgeräte
  for (const zb of [L * 0.29, L - 5.3]) addBogie(add, mats, zb, body)
  const midZ = (L * 0.29 + L - 5.3) / 2
  for (const sx of [-0.48, 0.48]) add(mats.trim, boxGeo(0.86, 0.38, Math.min(4.2, L * 0.18), { x: sx, y: 0.53, z: midZ }))
  add(mats.skirt, boxGeo(2.5, 0.11, 1.1, { y: 0.7, z: L - 0.55 }))
  return { map, doors, L }
}

// ---------- Mittelwagen ----------
function buildMiddleCarPackage(spec, mats) {
  const map = new Map()
  const add = (mat, geo) => { if (!geo) return; let a = map.get(mat); if (!a) { a = []; map.set(mat, a) } a.push(geo); return geo }
  const L = spec.midLen, body = spec.body
  add(mats.body, loftCarGeometry(spec, L, false))
  const doors = [2.3, L - 2.3]
  addWindowsAndBand(add, mats, spec, L, 0.95, L - 0.95, doors)
  add(mats.roof, topSheet(() => body, 0.45, L - 0.45, 2, 0.86, 8, 0.018))
  const topY = body.cy + body.ry
  for (const sx of [-1, 1]) add(mats.trim, boxGeo(0.12, 0.07, L - 1.8, { x: sx * 0.68, y: topY + 0.075, z: L / 2 }))
  addRoofDetails(add, mats, topY, [
    { z: 7.6, len: 3.0, ac: true }, { z: 14.9, len: 3.0, ac: true },
    { z: 19.6, len: 1.8, ac: false }, { z: L - 6.2, len: 3.0, ac: true },
  ], -L / 2)
  for (const zb of [5.0, L - 5.0]) addBogie(add, mats, zb, body)
  for (const sx of [-0.48, 0.48]) add(mats.trim, boxGeo(0.86, 0.38, 3.6, { x: sx, y: 0.53, z: L / 2 }))
  // Kupplungs-/Übergangsrahmen an den Wagenenden
  for (const zEnd of [0.04, L - 0.04]) add(mats.trim, boxGeo(2.1, 2.95, 0.12, { y: 2.12, z: zEnd }))
  return { map, doors, L }
}

// ---------- Stromabnehmer ----------
function addPantograph(add, mats, zC, roofTop) {
  const baseY = roofTop + 0.12
  // Grundrahmen + Isolatoren
  for (const sx of [-0.55, 0.55]) for (const dz of [-0.72, 0.72]) {
    add(mats.whiteLight, new THREE.CylinderGeometry(0.075, 0.095, 0.38, 10).translate(sx, baseY + 0.19, zC + dz))
    add(mats.steel, new THREE.CylinderGeometry(0.11, 0.11, 0.04, 10).translate(sx, baseY + 0.05, zC + dz))
  }
  for (const sx of [-0.55, 0.55]) add(mats.steel, rodGeo([sx, baseY + 0.38, zC - 0.74], [sx, baseY + 0.38, zC + 0.74], 0.035, 6))
  add(mats.steel, rodGeo([-0.55, baseY + 0.38, zC - 0.3], [0.55, baseY + 0.38, zC - 0.3], 0.035, 6))
  add(mats.steel, rodGeo([-0.55, baseY + 0.38, zC + 0.55], [0.55, baseY + 0.38, zC + 0.55], 0.035, 6))
  // Scherenarme (Fahrdrahthöhe 5,45 m; die Knickhöhe passt sich der Dachhöhe an)
  const y0 = baseY + 0.4, yTop = 5.44
  const yK = y0 + (yTop - y0) * 0.58
  for (const sx of [-0.16, 0.16]) {
    add(mats.steel, rodGeo([sx, y0, zC + 0.52], [sx, yK, zC - 0.18], 0.032, 5))
    add(mats.steel, rodGeo([sx, yK, zC - 0.18], [sx, yTop, zC + 0.22], 0.028, 5))
  }
  add(mats.steel, rodGeo([-0.5, y0, zC + 0.5], [0.5, y0, zC + 0.5], 0.03, 5))
  add(mats.steel, rodGeo([-0.16, yK, zC - 0.18], [0.16, yK, zC - 0.18], 0.04, 6))
  // Schleifstück
  add(mats.steel, boxGeo(1.9, 0.055, 0.12, { y: yTop, z: zC + 0.22 }))
  add(mats.trim, boxGeo(0.5, 0.05, 0.2, { x: -0.62, y: yTop + 0.035, z: zC + 0.22 }))
  add(mats.trim, boxGeo(0.5, 0.05, 0.2, { x: 0.62, y: yTop + 0.035, z: zC + 0.22 }))
  add(mats.steel, rodGeo([-0.95, yTop - 0.06, zC + 0.22], [-1.12, yTop - 0.2, zC + 0.22], 0.026, 5))
  add(mats.steel, rodGeo([0.95, yTop - 0.06, zC + 0.22], [1.12, yTop - 0.2, zC + 0.22], 0.026, 5))
}

// ---------- Gesamtfahrzeug ----------
// Jeder Wagen ist eine eigene Gruppe in Wagenmitte-Koordinaten (Frontwagen: Ursprung = Zugspitze).
// So kann die Engine jeden Wagen einzeln entlang der Trasse platzieren, auch in Kurven.
export function buildTrainView(trainData, M) {
  const spec = getTrainSpec(trainData.id)
  const liv = LIVERIES[spec.livery] || LIVERIES.ice4
    const mats = createTrainMaterials(liv, spec)

  const root = new THREE.Group(); root.name = `train-${spec.id}`
  const { cars, totalLength } = getCarLayout(spec)
  const makeBucket = () => {
    const map = new Map()
    return {
      map,
      add(mat, geo) { if (!geo) return geo; let a = map.get(mat); if (!a) { a = []; map.set(mat, a) } a.push(geo); return geo },
    }
  }
  const addMeshes = (bucket, group) => {
    for (const [mat, geos] of bucket.map) {
      const noCast = mat === M.logoMat || mat === mats.glassSide || mat === mats.windshield || mat === mats.band || mat === mats.vestibule
      const mesh = meshFrom(geos, mat, { castShadow: !noCast, receiveShadow: true, name: 'train:' + (mat.name || 'part') })
      if (mesh) group.add(mesh)
    }
  }

  // Wagen-Buckets: lokale Koordinaten relativ zur Wagenmitte (Frontwagen: relativ zur Zugspitze).
  const buckets = cars.map((car, i) => {
    const group = new THREE.Group(); group.name = `car-${i}-${car.kind}`
    const originZ = car.kind === 'front' ? 0 : car.zStart + car.len / 2
    return { ...makeBucket(), car, group, originZ }
  })
  const toLocalZ = (ci, absTrainZ) => absTrainZ - buckets[ci].originZ

  // Seitliche DB-Logos (ungespiegelt, für alle Wagen)
  const sideLogoY = spec.doubleDeck ? 0.93 : 1.28
  const addSideLogos = (ci) => {
    const b = buckets[ci], car = b.car, body = spec.body
    const zc = car.kind === 'front' ? car.len * 0.5 : 0
    for (const side of [-1, 1]) {
      const x = xAtY(body, sideLogoY) + 0.008
      b.add(M.logoMat, new THREE.PlaneGeometry(0.40, 0.29).rotateY(side * Math.PI / 2).translate(side * x, sideLogoY, zc))
    }
  }

  // Briefing-Material
  const letteringTex = makeSideLetteringTexture(trainData.name || spec.label, trainData.service || 'DB Fernverkehr')
  const letteringMat = new THREE.MeshBasicMaterial({ map: letteringTex, transparent: true, alphaTest: 0.05, toneMapped: true, polygonOffset: true, polygonOffsetFactor: -2 })

  // Front- und Heckwagen
  const endPkg = buildEndCarPackage(spec, mats, liv, M, letteringMat)
  const midPkg = buildMiddleCarPackage(spec, mats)
  const front = cars[0], rear = cars[cars.length - 1]
  const rearIdx = cars.length - 1

  // Frontwagen: Geometrien liegen bereits in Zugspitzen-Koordinaten vor
  for (const [mat, geos] of endPkg.map) for (const g of geos) buckets[0].add(mat, g)
  addSideLogos(0)

  // Heckwagen: gespiegelt und auf Wagenmitte zentriert; Scheinwerfer werden zu Schlussleuchten
  for (const [mat, geos] of endPkg.map) {
    if (mat === M.logoMat || mat === letteringMat) continue
    const target = mat === mats.headLens ? mats.tailLight : mat
    for (const g of geos) buckets[rearIdx].add(target, mirrorGeometryZ(g, endPkg.L).translate(0, 0, -endPkg.L / 2))
  }
  addSideLogos(rearIdx)

  // Mittelwagen: auf Wagenmitte zentriert
  for (let ci = 1; ci < cars.length - 1; ci++) {
    for (const [mat, geos] of midPkg.map) for (const g of geos) buckets[ci].add(mat, g.clone().translate(0, 0, -spec.midLen / 2))
    addSideLogos(ci)
  }

  // Stromabnehmer (alle Konfigurationen sehen Mittelwagen vor; Frontfall ist mit abgedeckt)
  const roofTop = spec.body.cy + spec.body.ry
  for (const ci of spec.pantographs) {
    const car = cars[ci]
    if (!car) continue
    const tmp = makeBucket()
    addPantograph(tmp.add, mats, 0, roofTop)
    const zLocal = car.kind === 'front' ? 7.6 : 7.6 - car.len / 2
    for (const [mat, geos] of tmp.map) for (const g of geos) { g.translate(0, 0, zLocal); buckets[ci].add(mat, g) }
  }

  // Übergangsbälge: eigene, in der Mitte zentrierte Segmente zwischen den Wagen
  const bd = spec.doubleDeck
  const blH = bd ? 3.95 : 3.02, blY = bd ? 2.66 : 2.21, blTopY = bd ? 4.60 : 3.78
  const foldH = bd ? 3.6 : 2.65, foldY = bd ? 2.56 : 2.1
  const boundarySegs = []
  for (let i = 0; i < cars.length - 1; i++) {
    const zBoundary = cars[i].zStart + cars[i].len + spec.gap / 2
    const b = makeBucket()
    b.add(mats.bellows, boxGeo(2.12, blH, spec.gap + 0.72, { y: blY, z: 0 }))
    b.add(mats.bellows, boxGeo(2.22, 0.18, spec.gap + 0.76, { y: blTopY, z: 0 }))
    for (const sx of [-1, 1]) {
      for (let k = -1; k <= 1; k++) b.add(mats.trim, boxGeo(0.05, foldH, 0.1, { x: sx * 1.085, y: foldY, z: k * 0.22 }))
    }
    boundarySegs.push({ bucket: b, originZ: zBoundary })
  }

  // Statische Meshes je Wagen
  for (const b of buckets) { addMeshes(b, b.group); root.add(b.group) }

  // Räder als Instanz-Mesh je Wagen – mit Radscheibe, Nabe, Schrauben und Speichenmarkierung,
  // damit die Drehung bei jeder Geschwindigkeit sichtbar ist.
  const wheelGeos = [
    colorize(new THREE.CylinderGeometry(0.46, 0.46, 0.14, 24).rotateZ(Math.PI / 2), '#23282c'),
    colorize(new THREE.CylinderGeometry(0.385, 0.385, 0.155, 22).rotateZ(Math.PI / 2), '#7e888e'),
    colorize(new THREE.CylinderGeometry(0.11, 0.11, 0.21, 14).rotateZ(Math.PI / 2), '#30373c'),
  ]
  for (let k = 0; k < 6; k++) {
    const a = (k / 6) * Math.PI * 2
    wheelGeos.push(colorize(new THREE.BoxGeometry(0.17, 0.075, 0.075).translate(0, Math.cos(a) * 0.25, Math.sin(a) * 0.25), '#262c31'))
    wheelGeos.push(colorize(new THREE.CylinderGeometry(0.04, 0.04, 0.185, 8).rotateZ(Math.PI / 2).translate(0, Math.cos(a) * 0.17, Math.sin(a) * 0.17), '#b8c0c4'))
  }
  // ein heller Keil auf der Radscheibe macht die Umdrehung auch aus der Ferne ablesbar
  wheelGeos.push(colorize(new THREE.BoxGeometry(0.17, 0.12, 0.34).translate(0, 0.31, 0.04), '#c8cfd2'))
  const wheelGeoBase = mergeAll(wheelGeos)
  const wm = new THREE.Matrix4(), wq = new THREE.Quaternion(), wp = new THREE.Vector3(), ws = new THREE.Vector3(1, 1, 1)
  const X_AXIS = new THREE.Vector3(1, 0, 0)
  const wheelRigs = []
  buckets.forEach((b, ci) => {
    const car = b.car, wheelPos = []
    for (const zb of car.bogies) for (const dz of [-1.25, 1.25]) for (const sx of [-0.7175, 0.7175]) {
      // Der Heckwagen wird um L/2 gespiegelt aufgebaut. Seine Drehgestelle liegen daher
      // bei L/2 - (zb + dz) relativ zur Wagenmitte; die Räder müssen dieselbe Spiegelung nutzen.
      const zRel = toLocalZ(ci, car.zStart + zb + dz)
      wheelPos.push([sx, 0.46, car.kind === 'rear' ? -zRel : zRel])
    }
    const wheels = new THREE.InstancedMesh(wheelGeoBase.clone(), mats.wheel, wheelPos.length)
    const base = wheelPos.map(([x, y, z], i) => ({ x, y, z, r0: (i * 0.53) % (Math.PI * 2) }))
    base.forEach((w, i) => {
      wq.setFromAxisAngle(X_AXIS, w.r0)
      wm.compose(wp.set(w.x, w.y, w.z), wq, ws)
      wheels.setMatrixAt(i, wm)
    })
    wheels.instanceMatrix.needsUpdate = true
    wheels.castShadow = true; wheels.receiveShadow = true; wheels.name = 'wheels'
    wheels.computeBoundingSphere?.()
    b.group.add(wheels)
    wheelRigs.push({ wheels, base, dir: 1 })
  })
  let wheelAngle = 0
  const updateWheels = (speedKmh, dt) => {
    if (dt <= 0) return
    // 0,46 m Radradius; leicht gedämpft, damit die Speichen auch bei hohem Tempo ruhig wirken
    wheelAngle += (Math.min(90, Math.max(0, speedKmh) / 3.6) / 0.46) * dt
    if (wheelAngle > Math.PI * 200) wheelAngle -= Math.PI * 200
    for (const rig of wheelRigs) {
      for (let i = 0; i < rig.base.length; i++) {
        const w = rig.base[i]
        wq.setFromAxisAngle(X_AXIS, w.r0 + wheelAngle)
        wm.compose(wp.set(w.x, w.y, w.z), wq, ws)
        rig.wheels.setMatrixAt(i, wm)
      }
      rig.wheels.instanceMatrix.needsUpdate = true
    }
  }

  // ---------- Bewegliche Türen (Instanz-Mesh je Wagen) ----------
  const doorItems = [] // { ci, z, side } in wagenlokalen Koordinaten
  const pushDoors = (ci, doors, mirror) => {
    const car = cars[ci]
    for (const dz of doors) {
      const lz = mirror ? spec.endLen - dz : dz
      const z = toLocalZ(ci, car.zStart + lz)
      for (const side of [-1, 1]) doorItems.push({ ci, z, side })
    }
  }
  pushDoors(0, endPkg.doors, false)
  for (let ci = 1; ci < cars.length - 1; ci++) pushDoors(ci, midPkg.doors, false)
  pushDoors(rearIdx, endPkg.doors, true)
  const leafGeoBase = makeDoorLeafGeometry(spec, liv)
  const doorMeshes = buckets.map((b, ci) => {
    const list = doorItems.filter(d => d.ci === ci)
    const mesh = new THREE.InstancedMesh(leafGeoBase.clone(), mats.doorLeaf, list.length * 2)
    mesh.castShadow = true; mesh.receiveShadow = true; mesh.name = 'doors'
    mesh.frustumCulled = false
    b.group.add(mesh)
    return { mesh, list }
  })
  const doorX = spec.body.w + 0.03
  const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _s = new THREE.Vector3(1, 1, 1)
  const setDoorOpen = (open) => {
    const amt = clamp(open, 0, 1)
    for (const dm of doorMeshes) {
      let idx = 0
      for (const d of dm.list) {
        const rotY = d.side > 0 ? 0 : Math.PI
        _q.setFromEuler(_e.set(0, rotY, 0))
        for (const leafSign of [-1, 1]) {
          const slide = leafSign * (0.2875 + amt * 0.56) // Verschiebung im Wagen-Z
          _p.set(d.side * doorX, 0, d.z + d.side * slide)
          _m.compose(_p, _q, _s)
          dm.mesh.setMatrixAt(idx++, _m)
        }
      }
      dm.mesh.instanceMatrix.needsUpdate = true
    }
  }
  setDoorOpen(0)

  // ---------- Zielanzeige und Leuchten vorn (hängen am Frontwagen) ----------
  const gz1 = spec.noseLen * 0.75
  const zDisp = Math.min(spec.noseLen * 0.90, gz1 + 0.34)
  const PD = noseParamsAt(spec, zDisp)
  const yDisp = topAt(PD, 0) + 0.085
  const tiltDisp = 0.52
  const dispNormal = new THREE.Vector3(0, Math.sin(tiltDisp), -Math.cos(tiltDisp))
  const dispGeo = basisPlaneGeo(1.95, 0.215, new THREE.Vector3(0, yDisp, zDisp), new THREE.Vector3(-1, 0, 0), dispNormal)
  const frontDisplayMat = new THREE.MeshBasicMaterial({ map: makeDestinationTexture('ICE'), toneMapped: false })
  const frontDisplay = new THREE.Mesh(dispGeo, frontDisplayMat)
  frontDisplay.name = 'destination-display'; buckets[0].group.add(frontDisplay)
  const dispFrame = meshFrom(
    [basisPlaneGeo(2.05, 0.28, new THREE.Vector3(0, yDisp - 0.002, zDisp - 0.012), new THREE.Vector3(-1, 0, 0), dispNormal)],
    mats.trim, { castShadow: false, receiveShadow: false, name: 'display-frame' }
  )
  if (dispFrame) buckets[0].group.add(dispFrame)

  const glowMat = new THREE.SpriteMaterial({ map: M.glowTexture, color: liv.hot ? '#ffc65a' : '#d9efff', blending: THREE.AdditiveBlending, transparent: true, opacity: 0.82, depthWrite: false })
  for (const side of [-1, 1]) {
    const sp = new THREE.Sprite(glowMat)
    sp.position.set(side * 0.84, 1.99, 2.86); sp.scale.set(1.35, 0.75, 1)
    buckets[0].group.add(sp)
  }

  // ---------- Segmente auf der Trasse (Wagen + Übergangsbälge) ----------
  const segments = buckets.map(b => ({ group: b.group, zCenter: b.originZ }))
  for (const bs of boundarySegs) {
    const g = new THREE.Group(); g.name = 'bellows'
    addMeshes(bs.bucket, g)
    root.add(g)
    segments.push({ group: g, zCenter: bs.originZ })
  }

  // ---------- Führerstand-Innenraum (eigenes Segment an der Zugspitze) ----------
  const cab = createCabInterior(spec, mats, M)
  root.add(cab.group)

  // ---------- API ----------
  let currentRouteId = null
  const view = {
    spec, liv, mats, group: root, totalLength, cars,
    get detailLevel() { return spec.detailLevel },
    /** Platziert jeden Wagen und jeden Balg einzeln auf der Trasse (S = Bogenlänge ab Zugspitze). */
    placeOnTrack(S, poseAt) {
      // Jeder Wagen folgt einzeln der Trasse: Höhe, Längsneigung (Steigung/Gefälle) und Kurve.
      for (const seg of segments) {
        const p = poseAt(S - seg.zCenter)
        seg.group.position.set(p.x, p.y ?? 0, p.z)
        seg.group.rotation.order = 'YXZ'
        seg.group.rotation.y = -p.h
        seg.group.rotation.x = p.pitch ?? 0
      }
      const fp = poseAt(S)
      cab.group.position.set(fp.x, fp.y ?? 0, fp.z)
      cab.group.rotation.order = 'YXZ'
      cab.group.rotation.y = -fp.h
      cab.group.rotation.x = fp.pitch ?? 0
    },
    setRoute(route) {
      if (!route) return
      currentRouteId = route.id
      const dest = route.to.replace(' Hbf', '').replace(' (Main)', '').toUpperCase()
      const label = spec.id === 'spezial' ? 'ICE SPEZIAL · 1.000.000 km/h' : `${spec.label} → ${dest}`
      const old = frontDisplayMat.map
      frontDisplayMat.map = makeDestinationTexture(label); frontDisplayMat.needsUpdate = true
      if (old) old.dispose()
      cab.setRoute(route)
    },
    setCameraMode(mode) {
      const cabMode = mode === 'cab'
      // Im Führerstand wird die Außenhaut ausgeblendet: Der Innenraum ist ein eigener,
      // geschlossener Baukasten; die Kamera blickt direkt aus dem verglasten Cockpit nach vorn.
      for (const child of root.children) child.visible = cabMode ? child === cab.group : child !== cab.group
      cab.group.visible = cabMode
    },
    setDoors(open) { setDoorOpen(open) },
    update(dt, state, time) {
      cab.update(dt, state, time)
      updateWheels(state?.speed ?? 0, dt)
    },
    setSpecialFx(ratio) { glowMat.opacity = 0.82 + Math.min(0.18, ratio * 0.18) },
    dispose() {
      root.traverse(o => {
        if (o.geometry && !o.geometry.userData.shared) o.geometry.dispose()
        if (o.isInstancedMesh) o.dispose?.()
      })
      wheelGeoBase.dispose(); leafGeoBase.dispose()
      for (const geos of midPkg.map.values()) for (const g of geos) g.dispose()
      for (const m of Object.values(mats)) { if (m && m.isMaterial) m.dispose() }
      for (const t of mats.textures) t.dispose?.()
      if (letteringMat) { letteringMat.map?.dispose(); letteringMat.dispose() }
      if (frontDisplayMat.map) frontDisplayMat.map.dispose()
      frontDisplayMat.dispose(); glowMat.dispose()
      cab.dispose()
    },
  }
  return view
}
