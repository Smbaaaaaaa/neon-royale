// Bahnhöfe: großer Hauptbahnhof mit Bogenhalle (metro), Bahnhof mit Flachdach-Bahnsteig
// (hbf/bhf) und kleiner Haltepunkt auf dem Land (halt). Jeder Bahnhof trägt seinen eigenen Namen.
import * as THREE from 'three'
import { CHUNK } from './config.js'
import { boxGeo, rodGeo, planeGeo, createGeoBag } from './geometry.js'
import { platformLengthFor } from './world/alignment.js'
import {
  makePlatformSignTexture, makeHangingSignTexture, makeDepartureBoardTexture,
  makeClockTexture, makeStationTitleTexture,
} from './textures.js'
import { addStationPeople } from './people.js'

export function createStationKit(route, M) {
  const mat = (opts) => new THREE.MeshStandardMaterial({ roughness: 0.62, metalness: 0.05, ...opts })
  const tBoard = makeDepartureBoardTexture(route, '08:12')
  const tClock = makeClockTexture('08:12')
  const mats = {
    board: new THREE.MeshBasicMaterial({ map: tBoard, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -3, side: THREE.DoubleSide }),
    clock: new THREE.MeshBasicMaterial({ map: tClock, transparent: true, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -3 }),
  }
  const cache = new Map()
  function forStation(st) {
    if (cache.has(st.id)) return cache.get(st.id)
    const platformLabel = st.platform || 'Gleis 1'
    const platformNum = (platformLabel.match(/\d+/) || ['1'])[0]
    const tP = makePlatformSignTexture(st.name, platformLabel)
    const tH = makeHangingSignTexture(st.name, platformNum)
    const tT = makeStationTitleTexture(st.name)
    const ps = mat({ map: tP, polygonOffset: true, polygonOffsetFactor: -3 })
    const hs = mat({ map: tH, roughness: 0.5, polygonOffset: true, polygonOffsetFactor: -3 })
    const ti = mat({ map: tT, transparent: true, roughness: 0.68, metalness: 0.12, polygonOffset: true, polygonOffsetFactor: -4, alphaTest: 0.04 })
    const entry = {
      platformSign: ps, hangingSign: hs, title: ti,
      dispose() { tP.dispose(); tH.dispose(); tT.dispose(); ps.dispose(); hs.dispose(); ti.dispose() },
    }
    cache.set(st.id, entry)
    return entry
  }
  return {
    mats, forStation,
    dispose() {
      tBoard.dispose(); tClock.dispose(); mats.board.dispose(); mats.clock.dispose()
      for (const e of cache.values()) e.dispose()
      cache.clear()
    },
  }
}

// ---------- Bogenhalle (nur metro) ----------
const ARCH = { cx: 0.45, rx: 10.85, ry: 9.3, y0: 4.5, bay: 14 }
const archPoint = (th) => ({ x: ARCH.cx + ARCH.rx * Math.cos(th), y: ARCH.y0 + ARCH.ry * Math.sin(th) })
const canopyY = (x) => {
  const dx = Math.max(-1, Math.min(1, (x - ARCH.cx) / ARCH.rx))
  return ARCH.y0 + ARCH.ry * Math.sqrt(Math.max(0, 1 - dx * dx))
}
function archGridGeometry(theta0, theta1, zA, zB, nTheta = 18) {
  const pos = [], uv = [], idx = []
  for (let i = 0; i <= nTheta; i++) {
    const th = theta0 + (theta1 - theta0) * (i / nTheta)
    const p = archPoint(th)
    pos.push(p.x, p.y, zA, p.x, p.y, zB)
    uv.push((i / nTheta) * 4, 0, (i / nTheta) * 4, 1)
  }
  for (let i = 0; i < nTheta; i++) { const a = i * 2, b = a + 1, c = a + 2, d = a + 3; idx.push(a, c, b, b, c, d) }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  g.setIndex(idx); g.computeVertexNormals()
  return g
}

function addDoubleFacedSign(bag, material, w, h, x, y, z, facing = 'z') {
  if (facing === 'z') {
    bag.add(material, planeGeo(w, h, { x, y, z: z - 0.012, ry: Math.PI }))
    bag.add(material, planeGeo(w, h, { x, y, z: z + 0.012 }))
  } else {
    bag.add(material, planeGeo(w, h, { x: x - 0.012, y, z, ry: -Math.PI / 2 }))
    bag.add(material, planeGeo(w, h, { x: x + 0.012, y, z, ry: Math.PI / 2 }))
  }
}

/**
 * Ergänzt einen Weltabschnitt um den Teil eines Bahnhofs, der in diesem Abschnitt liegt.
 * zone: { st, pl, s0, s1 } aus dem Streckenplan.
 */
export function addStationChunk(group, chunk, zone, kit, M) {
  const st = zone.st, pl = zone.pl
  const rank = st.rank || 'bhf'
  const metro = rank === 'metro'
  const halt = rank === 'halt'
  const cs = chunk.start, pe = chunk.pose
  const off = st.sM - cs
  const Z = (ds) => -(ds + off)
  const inChunk = (ds, pad = 2) => { const s = st.sM + ds; return s > cs - pad && s < cs + CHUNK + pad }
  // Punktbauteile (Laternen, Schilder, Bänke, Automaten …) gehören genau einem Abschnitt.
  const owns = (ds) => { const s = st.sM + ds; return s >= cs && s < cs + CHUNK }
  const seg = (dsA, dsB, pad = 1) => {
    const a = Math.max(dsA, cs - pad - st.sM), b = Math.min(dsB, cs + CHUNK + pad - st.sM)
    if (b - a < 0.05) return null
    return { z: Z((a + b) / 2), len: b - a }
  }
  const sm = kit.forStation(st)
  const solid = createGeoBag(), glass = createGeoBag()
  const S = (mat, g) => solid.add(mat, g)
  const G = (mat, g) => glass.add(mat, g)
  const P = { x0: 2.25, x1: 8.75, y: 0.55 }
  const platStart = halt ? -10 : -18
  const platEnd = halt ? 160 : pl + 8

  // ---------- Bahnsteige (beidseitig) ----------
  {
    const sc = seg(platStart, platEnd)
    if (sc) {
      const width = P.x1 - P.x0, cx = (P.x0 + P.x1) / 2
      for (const side of [1, -1]) {
        const sx = side * cx, xEdge = side * P.x0, xOuter = side * P.x1
        S(M.concreteDark, boxGeo(width - 0.22, 0.68, sc.len, { x: sx, y: -0.12, z: sc.z }))
        S(M.platformTop, boxGeo(width, 0.16, sc.len, { x: sx, y: P.y - 0.08, z: sc.z }))
        S(M.concreteDark, boxGeo(0.30, 0.30, sc.len, { x: xEdge + side * 0.15, y: P.y - 0.14, z: sc.z }))
        S(M.safetyLine, boxGeo(0.15, 0.018, sc.len, { x: xEdge + side * 0.55, y: P.y + 0.009, z: sc.z }))
        G(M.tactile, boxGeo(0.42, 0.018, sc.len, { x: xEdge + side * 1.02, y: P.y + 0.012, z: sc.z }))
        void xOuter
      }
      if (platEnd >= st.sM + pl - 0.01 && inChunk(platEnd - 0.4, 1.5)) {
        S(M.concreteDark, boxGeo(width, 1.0, 0.4, { x: cx, y: 0.05, z: Z(platEnd) + 0.2 }))
        S(M.concreteDark, boxGeo(width, 1.0, 0.4, { x: -cx, y: 0.05, z: Z(platEnd) + 0.2 }))
      }
      // Bahnsteigkopf am Anfang
      if (inChunk(platStart + 0.3, 1.5)) {
        S(M.concreteDark, boxGeo(width, 0.95, 0.35, { x: cx, y: 0.08, z: Z(platStart) - 0.1 }))
        S(M.concreteDark, boxGeo(width, 0.95, 0.35, { x: -cx, y: 0.08, z: Z(platStart) - 0.1 }))
      }
    }
  }

  // ---------- Halle / Bahnsteigdach ----------
  const hallStart = -16, hallEnd = pl + 4
  if (metro) {
    const a = Math.max(hallStart, cs - 1 - st.sM), b = Math.min(hallEnd, cs + CHUNK + 1 - st.sM)
    if (b > a) {
      const zA = Z(a), zB = Z(b)
      G(M.shedGlass, archGridGeometry(0.055, Math.PI - 0.055, zA, zB, 18))
      for (const x of [-9.4, -6.8, -4.2, -1.6, ARCH.cx, 2.5, 5.2, 7.7, 9.8]) {
        S(M.shedSteel, rodGeo([x, canopyY(x) - 0.10, zA], [x, canopyY(x) - 0.10, zB], 0.05, 5))
      }
    }
    const k0 = Math.ceil((Math.max(hallStart, cs - 6 - st.sM)) / ARCH.bay)
    const k1 = Math.floor((Math.min(hallEnd, cs + CHUNK + 6 - st.sM)) / ARCH.bay)
    for (let k = k0; k <= k1; k++) {
      const ds = k * ARCH.bay
      if (!owns(ds)) continue
      const zR = Z(ds)
      let prev = archPoint(0.04)
      for (let i = 1; i <= 12; i++) {
        const th = 0.04 + (Math.PI - 0.08) * (i / 12)
        const p = archPoint(th)
        S(M.shedSteel, rodGeo([prev.x, prev.y, zR], [p.x, p.y, zR], 0.115, 5))
        prev = p
      }
      for (const cx of [8.25, -7.35]) {
        const topY = canopyY(cx) - 0.12
        S(M.shedSteel, boxGeo(0.26, topY - P.y, 0.26, { x: cx, y: (topY + P.y) / 2, z: zR }))
        S(M.stoneDark, boxGeo(0.52, 0.5, 0.52, { x: cx, y: P.y + 0.25, z: zR }))
        S(M.shedSteel, boxGeo(0.62, 0.16, 0.62, { x: cx, y: topY - 0.06, z: zR }))
      }
      if ((k + 100) % 2 === 0) {
        for (const lx of [4.15, 7.25]) {
          const ceilY = canopyY(lx) - 0.15
          if (ceilY - 8.35 < 0.4) continue
          S(M.shedSteel, rodGeo([lx, ceilY, zR], [lx, 8.4, zR], 0.026, 5))
          S(M.shedSteel, boxGeo(1.05, 0.09, 0.32, { x: lx, y: 8.35, z: zR }))
          G(M.lampWarm, boxGeo(0.86, 0.028, 0.2, { x: lx, y: 8.286, z: zR }))
        }
      }
    }
  } else if (!halt) {
    // Flachdach-Bahnsteig mit Glasdach und Stützen
    const cStart = rank === 'hbf' ? -6 : 12, cEnd = rank === 'hbf' ? pl + 2 : pl - 12
    const a = Math.max(cStart, cs - st.sM), b = Math.min(cEnd, cs + CHUNK - st.sM)
    if (b > a) {
      const zA = Z(a), zB = Z(b), len = b - a, zc = Z((a + b) / 2), yTop = rank === 'hbf' ? 4.75 : 4.45
      S(M.shedSteel, boxGeo(6.5, 0.2, len, { x: 5.55, y: yTop, z: zc }))
      G(M.shedGlass, boxGeo(6.7, 0.07, len, { x: 5.55, y: yTop + 0.16, z: zc }))
      S(M.shedSteel, boxGeo(0.18, 0.28, len, { x: 2.45, y: yTop - 0.14, z: zc }))
      S(M.shedSteel, boxGeo(0.18, 0.28, len, { x: 8.72, y: yTop - 0.14, z: zc }))
      // Lichtband unter dem Dach
      G(M.lampWarm, boxGeo(0.5, 0.035, len * 0.86, { x: 5.5, y: yTop - 0.13, z: zc }))
    }
    for (let ds = cStart + 12; ds < cEnd; ds += rank === 'hbf' ? 24 : 28) {
      if (!owns(ds)) continue
      const z = Z(ds), yTop = rank === 'hbf' ? 4.65 : 4.35
      for (const cx of [3.0, 8.25]) S(M.shedSteel, boxGeo(0.24, yTop - P.y, 0.24, { x: cx, y: (yTop + P.y) / 2, z }))
      for (const cx of [3.0, 8.25]) S(M.stoneDark, boxGeo(0.46, 0.42, 0.46, { x: cx, y: P.y + 0.21, z }))
    }
    // Kleiner Unterstand auf dem linken Bahnsteig
    const shA = rank === 'hbf' ? 120 : 70
    for (let ds = shA; ds < cEnd - 30; ds += 96) {
      if (!owns(ds + 7)) continue
      const z = Z(ds + 7)
      S(M.shedSteel, boxGeo(4.6, 0.16, 14, { x: -5.6, y: 3.2, z }))
      G(M.shedGlass, boxGeo(4.8, 0.06, 14.2, { x: -5.6, y: 3.32, z }))
      for (const dz of [-6.4, 0, 6.4]) for (const cx of [-3.6, -7.6]) S(M.shedSteel, boxGeo(0.14, 2.65, 0.14, { x: cx, y: P.y + 1.32, z: z + dz }))
      G(M.lampWarm, boxGeo(0.36, 0.03, 3.6, { x: -5.6, y: 3.09, z }))
    }
  } else {
    // Haltepunkt: kleiner Glasunterstand
    if (owns(60)) {
      const z = Z(60)
      S(M.shedSteel, boxGeo(3.6, 0.16, 11, { x: 6.15, y: 3.15, z }))
      G(M.shedGlass, boxGeo(3.8, 0.06, 11.2, { x: 6.15, y: 3.26, z }))
      for (const dz of [-5, 0, 5]) {
        S(M.shedSteel, boxGeo(0.13, 2.6, 0.13, { x: 4.55, y: P.y + 1.3, z: z + dz }))
        S(M.shedSteel, boxGeo(0.13, 2.6, 0.13, { x: 7.75, y: P.y + 1.3, z: z + dz }))
      }
      G(M.shedGlass, boxGeo(0.06, 2.2, 10.4, { x: 7.86, y: P.y + 1.15, z }))
      G(M.lampWarm, boxGeo(0.4, 0.035, 4, { x: 6.15, y: 3.04, z }))
      // Bank
      S(M.benchWood, boxGeo(0.5, 0.08, 2.1, { x: 7.5, y: P.y + 0.48, z }))
      for (const dz of [-0.85, 0.85]) S(M.benchMetal, boxGeo(0.46, 0.44, 0.07, { x: 7.5, y: P.y + 0.23, z: z + dz }))
      S(M.benchWood, boxGeo(0.08, 0.48, 2.1, { x: 7.76, y: P.y + 0.78, z, rz: -0.1 }))
    }
  }

  // ---------- Empfangsgebäude ----------
  let facadeX = 0, titleDs = 0, titleY = 0, titleW = 0, buildingEnd = 0
  if (metro) {
    facadeX = 12.2; buildingEnd = Math.min(pl * 0.74, 340); titleDs = 30 + (buildingEnd - 30) * 0.5; titleY = 11.15; titleW = Math.min(22, (buildingEnd - 40) * 0.42)
    const a = Math.max(30, cs - st.sM), b = Math.min(buildingEnd, cs + CHUNK - st.sM) // in ds-Koordinaten, 0..CHUNK
    const ba = Math.max(30, cs - st.sM), bb = Math.min(buildingEnd, cs + CHUNK - st.sM)
    if (bb > ba) {
      const len = bb - ba, zc = Z((ba + bb) / 2), depth = 12, fx = facadeX
      const wallTop = 12.7, wallBase = -0.6
      S(M.stone, boxGeo(depth, wallTop - wallBase, len, { x: fx + depth / 2, y: (wallTop + wallBase) / 2, z: zc }))
      S(M.stoneDark, boxGeo(0.28, 1.25, len, { x: fx - 0.1, y: P.y + 0.62, z: zc }))
      S(M.stoneDark, boxGeo(0.5, 0.34, len, { x: fx - 0.18, y: 10.95, z: zc }))
      S(M.stone, boxGeo(0.62, 0.34, len, { x: fx - 0.24, y: 12.55, z: zc }))
      S(M.stationRoof, boxGeo(depth + 1.2, 0.45, len, { x: fx + depth / 2, y: 13.1, z: zc }))
      S(M.stationRoof, boxGeo(depth * 0.6, 1.6, len, { x: fx + depth / 2 + 1.2, y: 14.1, z: zc }))
      // Bogfenster im 7-m-Raster
      const k0 = Math.ceil((ba - 30 + 3.4) / 7), k1 = Math.floor((bb - 30 + 3.4) / 7)
      for (let k = k0; k <= k1; k++) {
        const dsW = 30 + k * 7
        if (dsW < ba + 2.6 || dsW > bb - 2.6) continue
        const zw = Z(dsW)
        S(M.stoneDark, boxGeo(0.14, 6.2, 3.5, { x: fx - 0.02, y: 8.0, z: zw }))
        G(M.stationGlass, planeGeo(2.7, 5.5, { x: fx - 0.11, y: 8.0, z: zw, ry: -Math.PI / 2 }))
        S(M.stoneDark, boxGeo(0.1, 0.12, 2.7, { x: fx - 0.14, y: 8.0, z: zw }))
        S(M.stoneDark, boxGeo(0.14, 3.4, 3.5, { x: fx - 0.02, y: 2.55, z: zw }))
        if (k % 2 === 0) G(M.stationGlass, planeGeo(2.7, 2.75, { x: fx - 0.11, y: 2.55, z: zw, ry: -Math.PI / 2 }))
        else S(M.stationRoof, boxGeo(0.1, 2.5, 1.8, { x: fx - 0.08, y: 2.55, z: zw }))
        S(M.stone, boxGeo(0.16, 9.8, 0.42, { x: fx - 0.06, y: 5.45, z: zw + 3.5 }))
        S(M.stationRoof, boxGeo(0.2, 0.1, 0.55, { x: fx - 0.22, y: 4.12, z: zw }))
        G(M.lampWarm, boxGeo(0.06, 0.05, 0.42, { x: fx - 0.31, y: 4.07, z: zw }))
      }
    }
    // Zugang zum Bahnsteig (Vordach)
    if (inChunk(titleDs, 9)) {
      const z = Z(titleDs)
      S(M.shedSteel, boxGeo(3.6, 0.18, 12, { x: 10.4, y: 3.85, z }))
      G(M.shedGlass, boxGeo(3.8, 0.06, 12.2, { x: 10.4, y: 3.97, z }))
      for (const dz of [-5.4, 5.4]) S(M.shedSteel, boxGeo(0.2, 3.2, 0.2, { x: 8.95, y: P.y + 1.6, z: z + dz }))
      G(M.lampWarm, boxGeo(2.4, 0.04, 0.4, { x: 10.4, y: 3.74, z }))
      S(M.stoneDark, boxGeo(0.3, 3.4, 5.2, { x: facadeX - 0.16, y: 1.95, z }))
      G(M.stationGlass, planeGeo(4.6, 2.9, { x: facadeX - 0.34, y: 2.0, z, ry: -Math.PI / 2 }))
    }
    if (inChunk(titleDs, 13)) {
      G(sm.title, planeGeo(titleW, Math.min(1.25, titleW * 0.055 + 0.2), { x: facadeX - 0.07, y: titleY, z: Z(titleDs), ry: -Math.PI / 2 }))
    }
  } else if (!halt) {
    const isHbf = rank === 'hbf'
    facadeX = 12.4
    const bStart = isHbf ? 36 : 46, blen = isHbf ? 168 : 110
    buildingEnd = bStart + blen
    const bh = isHbf ? 11.2 : 8.2
    titleDs = bStart + blen * 0.5; titleY = bh - 1.05; titleW = Math.min(21, blen * 0.42)
    titleW = Math.min(titleW, 21)
    const sec = seg(bStart, buildingEnd)
    if (sec) {
      const wallC = isHbf ? '#d8ccb8' : '#cfc2ad', roofC = '#4a4f53', fx = facadeX, depth = 10
      S(M.settlement, boxGeo(depth, bh + 0.6, sec.len, { x: fx + depth / 2, y: bh / 2 - 0.1, z: sec.z, c: wallC }))
      S(M.settlement, boxGeo(0.35, 0.9, sec.len, { x: fx - 0.12, y: P.y + 0.45, z: sec.z, c: '#8d8478' }))
      S(M.settlement, boxGeo(0.5, 0.3, sec.len, { x: fx - 0.16, y: bh - 0.55, z: sec.z, c: '#b7a992' }))
      S(M.stationRoof, boxGeo(depth + 1.0, 0.4, sec.len, { x: fx + depth / 2, y: bh + 0.35, z: sec.z }))
      if (isHbf) S(M.stationRoof, boxGeo(depth * 0.55, 1.3, sec.len, { x: fx + depth / 2 + 1.0, y: bh + 1.1, z: sec.z }))
      const a0 = Math.max(bStart, cs - st.sM), b0 = Math.min(buildingEnd, cs + CHUNK - st.sM)
      for (let dsW = Math.ceil((a0 + 2) / 8) * 8; dsW < b0 - 2; dsW += 8) {
        if (dsW < bStart + 4 || dsW > buildingEnd - 4) continue
        const zw = Z(dsW)
        const c = new THREE.Color(wallC)
        // Erdgeschoss: Eingang/Laden, oben Fenster
        G(M.stationGlass, planeGeo(isHbf ? 4.6 : 3.6, 2.6, { x: fx - 0.08, y: 2.15, z: zw, ry: -Math.PI / 2 }))
        for (let fl = 1; fl <= (isHbf ? 2 : 1); fl++) {
          G(M.stationGlass, planeGeo(2.8, 1.7, { x: fx - 0.08, y: 2.1 + fl * 3.0, z: zw, ry: -Math.PI / 2 }))
        }
        S(M.settlement, boxGeo(0.12, bh - 1.4, 0.5, { x: fx - 0.06, y: bh / 2 + 0.3, z: zw + 3.9, c: shade(wallC, 0.86) }))
        void c
      }
      if (isHbf) {
        // Dachgauben / Lichtkuppeln
        for (let dsW = Math.ceil((a0 + 10) / 16) * 16; dsW < b0 - 6; dsW += 16) {
          S(M.stationRoof, boxGeo(3.2, 0.5, 5.2, { x: fx + depth / 2, y: bh + 0.8, z: Z(dsW) }))
          G(M.stationGlass, boxGeo(2.8, 0.06, 4.6, { x: fx + depth / 2, y: bh + 1.07, z: Z(dsW) }))
        }
      }
    }
    // Eingangsvordach
    if (inChunk(titleDs, 8)) {
      const z = Z(titleDs)
      S(M.shedSteel, boxGeo(3.4, 0.16, 11, { x: 10.5, y: 3.75, z }))
      G(M.shedGlass, boxGeo(3.6, 0.06, 11.2, { x: 10.5, y: 3.86, z }))
      for (const dz of [-4.9, 4.9]) S(M.shedSteel, boxGeo(0.18, 3.15, 0.18, { x: 9.0, y: P.y + 1.58, z: z + dz }))
      G(M.lampWarm, boxGeo(2.2, 0.04, 0.4, { x: 10.5, y: 3.64, z }))
      S(M.stoneDark, boxGeo(0.24, 3.2, 4.8, { x: facadeX - 0.14, y: 1.85, z }))
      G(M.stationGlass, planeGeo(4.2, 2.7, { x: facadeX - 0.28, y: 1.9, z, ry: -Math.PI / 2 }))
    }
    if (inChunk(titleDs, 12)) {
      G(sm.title, planeGeo(titleW, Math.min(1.05, titleW * 0.055 + 0.16), { x: facadeX - 0.07, y: titleY, z: Z(titleDs), ry: -Math.PI / 2 }))
    }
  }

  // ---------- Hängeschilder ----------
  if (!halt) {
    const step = metro ? 84 : 96
    const y = metro ? 5.1 : (rank === 'hbf' ? 3.95 : 3.7)
    for (let ds = 4; ds < pl - 6; ds += step) {
      if (!owns(ds)) continue
      const z = Z(ds), x = 5.35
      S(M.stationRoof, boxGeo(3.32, 0.8, 0.11, { x, y, z }))
      for (const dx of [-1.25, 1.25]) {
        const top = metro ? canopyY(x + dx) - 0.14 : (rank === 'hbf' ? 4.75 : 4.45)
        S(M.shedSteel, rodGeo([x + dx, y + 0.4, z], [x + dx, Math.max(y + 0.45, top), z], 0.022, 4))
      }
      addDoubleFacedSign(glass, sm.hangingSign, 3.16, 0.68, x, y, z, 'z')
    }
  }

  // ---------- Abfahrtstafeln ----------
  {
    const list = halt ? [38] : metro ? [26, Math.round(pl * 0.48), Math.round(pl * 0.82)] : [24, Math.round(pl * 0.58)]
    for (const ds of list) {
      if (!owns(ds)) continue
      const z = Z(ds)
      if (halt) {
        S(M.signPost, boxGeo(0.09, 2.6, 0.09, { x: 3.75, y: P.y + 1.3, z }))
        S(M.stationRoof, boxGeo(1.5, 1.75, 0.09, { x: 3.75, y: 2.35, z }))
        addDoubleFacedSign(glass, kit.mats.board, 1.36, 1.6, 3.75, 2.35, z, 'z')
      } else {
        const x = 6.25, y = metro ? 5.85 : 3.55, w = metro ? 2.75 : 2.2, h = metro ? 1.85 : 1.5
        S(M.stationRoof, boxGeo(w + 0.14, h + 0.14, 0.16, { x, y, z }))
        const top = metro ? canopyY(x) - 0.14 : (rank === 'hbf' ? 4.75 : 4.45)
        for (const dx of [-w * 0.42, w * 0.42]) S(M.shedSteel, rodGeo([x + dx, y + h / 2, z], [x + dx, top, z], 0.03, 4))
        addDoubleFacedSign(glass, kit.mats.board, w, h, x, y, z, 'z')
      }
    }
  }

  // ---------- Uhren ----------
  {
    const list = halt ? [52] : metro ? [8, 104, 200, 296, 392] : [10, Math.round(pl * 0.5)]
    for (const ds of list) {
      if (ds > platEnd - 8 || !owns(ds)) continue
      const z = Z(ds), x = halt ? 4.3 : (metro ? 4.85 : 4.5), y = halt ? 3.05 : (metro ? 5.25 : 4.05)
      if (halt) {
        S(M.signPost, boxGeo(0.08, 2.75, 0.08, { x, y: P.y + 1.35, z }))
      } else {
        S(M.stationRoof, new THREE.CylinderGeometry(0.56, 0.56, 0.16, 22).rotateX(Math.PI / 2).translate(x, y, z))
        const top = metro ? canopyY(x) - 0.14 : (rank === 'hbf' ? 4.75 : 4.45)
        S(M.shedSteel, rodGeo([x, y + 0.5, z], [x, top, z], 0.026, 4))
      }
      const face = new THREE.CircleGeometry(halt ? 0.4 : 0.5, 28)
      G(kit.mats.clock, face.clone().rotateY(Math.PI).translate(x, y, z - 0.085))
      G(kit.mats.clock, face.clone().translate(x, y, z + 0.085))
    }
  }

  // ---------- Namensschilder auf Pfosten (beide Bahnsteige) ----------
  {
    const step = halt ? 62 : metro ? 92 : 84
    for (const ds of halt ? [16, 118] : [Math.round(platStart + 12), Math.round(platEnd - 14)]) {
      if (!owns(ds)) continue
      for (const side of [1, -1]) {
        const x = side * 3.55, z = Z(ds), y = 3.12, w = 2.3, h = 0.7
        S(M.signPost, boxGeo(0.09, 2.85, 0.09, { x: x + 0.05, y: P.y + 1.42, z }))
        S(M.stationRoof, boxGeo(0.09, h + 0.08, w + 0.08, { x, y, z }))
        addDoubleFacedSign(glass, sm.platformSign, w, h, x, y, z, 'x')
      }
    }
    if (!halt) {
      for (let ds = Math.round(platStart + 12 + step / 2); ds < platEnd - 12; ds += step) {
        if (!owns(ds)) continue
        const z = Z(ds)
        S(M.signPost, boxGeo(0.09, 2.85, 0.09, { x: 3.6, y: P.y + 1.42, z }))
        S(M.stationRoof, boxGeo(0.09, 0.78, 2.38, { x: 3.55, y: 3.12, z }))
        addDoubleFacedSign(glass, sm.platformSign, 2.3, 0.7, 3.55, 3.12, z, 'x')
      }
    }
  }

  // ---------- Bänke, Abfalleimer, Lampen ----------
  {
    const benchStep = halt ? 999 : metro ? 42 : 56
    const benchEnd = halt ? 999 : (metro ? hallEnd - 6 : (rank === 'hbf' ? hallEnd - 10 : platEnd - 14))
    for (let ds = metro ? 10 : 16; ds < benchEnd; ds += benchStep) {
      if (!owns(ds)) continue
      const z = Z(ds), top = P.y, x = 7.35
      S(M.benchWood, boxGeo(0.52, 0.075, 2.25, { x, y: top + 0.47, z }))
      S(M.benchWood, boxGeo(0.08, 0.5, 2.25, { x: x + 0.31, y: top + 0.75, z, rz: -0.1 }))
      for (const dz of [-0.9, 0.9]) {
        S(M.benchMetal, boxGeo(0.48, 0.46, 0.07, { x, y: top + 0.23, z: z + dz }))
        S(M.benchMetal, boxGeo(0.07, 0.54, 0.07, { x: x + 0.3, y: top + 0.7, z: z + dz }))
      }
      S(M.trashBin, new THREE.CylinderGeometry(0.23, 0.2, 0.82, 10).translate(x + 0.1, top + 0.41, z + 1.65))
      if (metro || rank === 'hbf') {
        // Bank auf dem linken Bahnsteig (versetzt)
        const ds2 = ds + benchStep / 2
        if (ds2 < benchEnd && owns(ds2)) {
          const z2 = Z(ds2), x2 = -7.35
          S(M.benchWood, boxGeo(0.52, 0.075, 2.25, { x: x2, y: top + 0.47, z: z2 }))
          S(M.benchWood, boxGeo(0.08, 0.5, 2.25, { x: x2 - 0.31, y: top + 0.75, z: z2, rz: 0.1 }))
          for (const dz of [-0.9, 0.9]) S(M.benchMetal, boxGeo(0.48, 0.46, 0.07, { x: x2, y: top + 0.23, z: z2 + dz }))
        }
      }
    }
    if (halt) {
      // Laternen am Haltepunkt
      for (const ds of [10, 44, 82, 112, 148]) {
        if (!owns(ds)) continue
        const z = Z(ds)
        for (const side of [1, -1]) {
          const x = side * 4.9
          S(M.signPost, rodGeo([x, P.y, z], [x, 4.3, z], 0.055, 6))
          S(M.signPost, boxGeo(0.75, 0.07, 0.2, { x: x - side * 0.3, y: 4.3, z }))
          G(M.lampWarm, boxGeo(0.42, 0.05, 0.16, { x: x - side * 0.42, y: 4.25, z }))
        }
      }
    }
  }

  // ---------- Fahrkartenautomaten, Info-Vitrinen, Pflanzkübel, Fahrradständer, Fassadenuhr ----------
  if (!halt) {
    // Fahrkartenautomaten (Bildschirm und Bedienfeld zur Gleisseite)
    const machineDs = metro ? [30, 118, Math.round(pl * 0.62)] : rank === 'hbf' ? [26, Math.round(pl * 0.55)] : [24]
    for (const ds of machineDs) {
      for (const side of (metro || rank === 'hbf') ? [1, -1] : [1]) {
        const mds = side > 0 ? ds : ds + 22
        if (mds > platEnd - 8 || !owns(mds)) continue
        const z = Z(mds), x = side * 8.05, y = P.y
        S(M.concreteDark, boxGeo(1.02, 0.12, 0.62, { x, y: y + 0.06, z }))
        S(M.ticketMachine, boxGeo(0.92, 1.92, 0.5, { x, y: y + 1.08, z }))
        S(M.steelLight, boxGeo(0.98, 0.1, 0.56, { x, y: y + 2.08, z }))
        const fy = side > 0 ? -Math.PI / 2 : Math.PI / 2
        G(M.stationGlass, planeGeo(0.56, 0.42, { x: x - side * 0.26, y: y + 1.52, z, ry: fy }))
        S(M.lampCool, boxGeo(0.03, 0.06, 0.5, { x: x - side * 0.28, y: y + 2.0, z }))
        for (let b = 0; b < 3; b++) G(M.stationGlass, planeGeo(0.5, 0.075, { x: x - side * 0.27, y: y + 1.02 - b * 0.14, z, ry: fy }))
        S(M.steelLight, boxGeo(0.06, 0.2, 0.34, { x: x - side * 0.3, y: y + 0.52, z }))
      }
    }
    // Info-Vitrinen mit Reiseplakat (Rahmen, Motiv, Leuchte)
    const posterDs = metro ? [52, 136, 222, 310] : [48, Math.round(pl * 0.72)]
    for (const ds of posterDs) {
      for (const side of [1, -1]) {
        const pds = ds + (side < 0 ? 14 : 0)
        if (pds > platEnd - 8 || !owns(pds)) continue
        const z = Z(pds), x = side * 8.3, y = P.y
        for (const dz of [-0.72, 0.72]) S(M.shedSteel, boxGeo(0.1, 2.5, 0.1, { x, y: y + 1.25, z: z + dz }))
        S(M.shedSteel, boxGeo(0.14, 2.2, 1.72, { x, y: y + 1.35, z }))
        const px = x - side * 0.085
        S(M.settlement, boxGeo(0.03, 1.8, 1.36, { x: px, y: y + 1.38, z, c: '#e8dfc8' }))
        S(M.settlement, boxGeo(0.035, 0.62, 1.3, { x: px - side * 0.012, y: y + 1.92, z, c: '#3d6f9a' }))
        S(M.settlement, boxGeo(0.04, 0.36, 1.3, { x: px - side * 0.022, y: y + 1.42, z, c: '#5f8a54' }))
        S(M.settlement, boxGeo(0.045, 0.22, 0.64, { x: px - side * 0.032, y: y + 1.88, z: z - 0.28, c: '#f3e9c5' }))
        S(M.lampCool, boxGeo(0.05, 0.06, 1.5, { x, y: y + 2.52, z }))
      }
    }
    // Pflanzkübel mit Strauch und Blüten
    const planterDs = metro ? [44, 128, 214] : [40, Math.round(pl * 0.65)]
    for (const ds of planterDs) {
      for (const side of [1, -1]) {
        const pds = ds + (side < 0 ? 16 : 0)
        if (pds > platEnd - 10 || !owns(pds)) continue
        const z = Z(pds), x = side * 7.95, y = P.y
        S(M.concreteDark, boxGeo(0.85, 0.52, 1.9, { x, y: y + 0.26, z }))
        S(M.settlement, boxGeo(0.72, 0.5, 1.76, { x, y: y + 0.72, z, c: '#4f7445' }))
        S(M.settlement, boxGeo(0.62, 0.3, 0.8, { x, y: y + 1.02, z: z - 0.38, c: '#5d8750' }))
        S(M.settlement, boxGeo(0.58, 0.26, 0.7, { x, y: y + 1.0, z: z + 0.42, c: '#c45a48' }))
      }
    }
  }
  // Große Fassadenuhr am Hauptbahnhof mit Bogenhalle
  if (metro && owns(titleDs)) {
    const zc = Z(titleDs), yr = 12.24, xf = facadeX - 0.3
    const disc = new THREE.CylinderGeometry(0.56, 0.56, 0.16, 24).rotateZ(Math.PI / 2).translate(xf, yr, zc)
    S(M.stationRoof, disc)
    G(kit.mats.clock, new THREE.CircleGeometry(0.48, 24).rotateY(-Math.PI / 2).translate(xf - 0.09, yr, zc))
  }
  // Fahrradständer am Bahnsteigende (Metro- und große Bahnhöfe, beide Seiten)
  if (!halt && (metro || rank === 'hbf')) {
    const yb = P.y
    for (const side of [1, -1]) {
      const x = side * 7.95, dx = -side * 0.5
      const ds0 = platEnd - 26 + (side < 0 ? 8 : 0)
      for (let k = 0; k < 5; k++) {
        const rd = ds0 + k * 1.15
        if (rd > platEnd - 8 || !owns(rd)) continue
        const z = Z(rd)
        S(M.benchMetal, rodGeo([x, yb, z], [x, yb + 0.82, z], 0.035, 5))
        S(M.benchMetal, rodGeo([x, yb + 0.82, z], [x + dx, yb + 0.82, z], 0.035, 5))
        S(M.benchMetal, rodGeo([x + dx, yb + 0.82, z], [x + dx, yb, z], 0.035, 5))
      }
    }
  }

  // ---------- Reisende auf den Bahnsteigen ----------
  addStationPeople(group, chunk, zone, M)

  solid.flush(group, { cast: true, receive: true, prefix: 'station' })
  glass.flush(group, { cast: false, receive: false, prefix: 'station-detail' })
}

function shade(hex, f) {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex)
  if (!m) return hex
  const n = parseInt(m[1], 16)
  const c = (v) => Math.max(0, Math.min(255, Math.round(v * f))).toString(16).padStart(2, '0')
  return '#' + c((n >> 16) & 255) + c((n >> 8) & 255) + c(n & 255)
}
