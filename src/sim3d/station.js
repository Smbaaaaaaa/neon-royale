// Bahnhöfe: Jeder Halt bekommt sein eigenes, am realen Vorbild orientiertes Aussehen
// (Stiltabelle in world/stationStyles.js): Empfangsgebäude mit eigener Fassade, Dach,
// Türmen und Farben, dazu die passende Bahnsteighalle (Stahlbogenhalle, moderne
// Glas-Tonne, Flachdach, Wellenschale, Alpen-Chalet, Hundertwasser-Bahnhof Uelzen …).
// Gemeinsame Ausstattung: Bahnsteige, Schilder, Abfahrtstafeln, Uhren, Bänke, Beleuchtung.
import * as THREE from 'three'
import { CHUNK } from './config.js'
import {
  boxGeo, rodGeo, planeGeo, cylGeo, triGeo, createGeoBag, colorize, clamp,
} from './geometry.js'
import { platformLengthFor } from './world/alignment.js'
import {
  makePlatformSignTexture, makeHangingSignTexture, makeDepartureBoardTexture,
  makeClockTexture, makeStationTitleTexture,
} from './textures.js'
import { addStationPeople } from './people.js'
import { getStationStyle } from './world/stationStyles.js'

const PI = Math.PI
const P_Y = 0.55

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
    const style = getStationStyle(st)
    const platformLabel = st.platform || 'Gleis 1'
    const platformNum = (platformLabel.match(/\d+/) || ['1'])[0]
    const tP = makePlatformSignTexture(st.name, platformLabel)
    const tH = makeHangingSignTexture(st.name, platformNum)
    const lightTitle = style.b.tone === 'light' || style.b.sign === 'glass' || style.b.sign === 'roof'
    const tT = makeStationTitleTexture(st.name, lightTitle ? 'light' : 'dark')
    const ps = mat({ map: tP, polygonOffset: true, polygonOffsetFactor: -3 })
    const hs = mat({ map: tH, roughness: 0.5, polygonOffset: true, polygonOffsetFactor: -3 })
    const ti = mat({
      map: tT, transparent: true, roughness: 0.68, metalness: 0.12,
      polygonOffset: true, polygonOffsetFactor: -4, alphaTest: 0.04, side: THREE.DoubleSide,
    })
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

// ---------- Bogen-Geometrie (Hallen, Gewölbe, Tonnendächer) ----------
const archP = (A, th) => ({ x: A.cx + A.rx * Math.cos(th), y: A.y0 + A.ry * Math.sin(th) })
const archY = (A, x) => {
  const dx = clamp((x - A.cx) / A.rx, -1, 1)
  return A.y0 + A.ry * Math.sqrt(Math.max(0, 1 - dx * dx))
}
function archGrid(A, th0, th1, zA, zB, n = 18) {
  const pos = [], uv = [], idx = []
  for (let i = 0; i <= n; i++) {
    const th = th0 + (th1 - th0) * (i / n)
    const p = archP(A, th)
    pos.push(p.x, p.y, zA, p.x, p.y, zB)
    uv.push((i / n) * 4, 0, (i / n) * 4, 1)
  }
  for (let i = 0; i < n; i++) { const a = i * 2, b = a + 1, c = a + 2, d = a + 3; idx.push(a, c, b, b, c, d) }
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

function clockFace(G, kit, x, y, z, r, face) {
  const g = new THREE.CircleGeometry(r, 26)
  if (face === '-x') g.rotateY(-PI / 2).translate(x - 0.02, y, z)
  else if (face === '+x') g.rotateY(PI / 2).translate(x + 0.02, y, z)
  else if (face === '-z') { g.rotateY(PI); g.translate(x, y, z - 0.02) }
  else g.translate(x, y, z + 0.02)
  G(kit.mats.clock, g)
}

/** Sattel- oder Walmdach mit optionalem Überstand, Giebeldreiecken und Firstziegel. */
function gableRoof(S, M, o) {
  const { xc, halfW, yEave, rise, zA, zB, roofC, capC } = o
  if (zB - zA < 0.05 || rise <= 0.01) return
  const hip = Math.min(o.hip || 0, halfW * 0.45), over = o.over ?? 0.45, thick = o.thick ?? 0.24
  const ridgeY = yEave + rise
  const eff = halfW - hip
  if (eff < 0.05) return
  const ang = Math.atan2(rise, eff)
  const sl = Math.hypot(eff, rise) + over
  const zs0 = hip > 0.01 ? zA + hip : zA - over, zs1 = hip > 0.01 ? zB - hip : zB + over
  if (zs1 - zs0 > 0.05) {
    const zc = (zs0 + zs1) / 2, zl = zs1 - zs0
    const my = yEave + rise / 2 - Math.sin(ang) * over / 2 + 0.06
    const dxo = Math.cos(ang) * over / 2
    S(M.settlement, boxGeo(sl, thick, zl, { x: xc - eff / 2 - dxo, y: my, z: zc, rz: ang, c: roofC }))
    S(M.settlement, boxGeo(sl, thick, zl, { x: xc + eff / 2 + dxo, y: my, z: zc, rz: -ang, c: roofC }))
  }
  if (hip > 0.01) {
    if (o.capA) S(M.settlement, triGeo([xc - halfW, yEave, zA], [xc + halfW, yEave, zA], [xc, ridgeY, zA + hip], o.hipC || roofC))
    if (o.capB) S(M.settlement, triGeo([xc + halfW, yEave, zB], [xc - halfW, yEave, zB], [xc, ridgeY, zB - hip], o.hipC || roofC))
  } else if (capC) {
    if (o.capA) S(M.settlement, triGeo([xc - eff, yEave, zA], [xc + eff, yEave, zA], [xc, ridgeY, zA], capC))
    if (o.capB) S(M.settlement, triGeo([xc + eff, yEave, zB], [xc - eff, yEave, zB], [xc, ridgeY, zB], capC))
  }
  S(M.settlement, boxGeo(0.32, 0.16, Math.max(0.2, hip > 0.01 ? zB - zA - 2 * hip : zB - zA + 2 * over), { x: xc, y: ridgeY + 0.14, z: (zA + zB) / 2, c: o.ridgeC || roofC }))
}

function pyramidRoof(S, M, cx, cz, half, rise, roofC, o = {}) {
  const y = o.y ?? 0, over = o.over ?? 0.35, apex = y + rise, hw = half + over
  const c = [[cx - hw, y, cz - hw], [cx + hw, y, cz - hw], [cx + hw, y, cz + hw], [cx - hw, y, cz + hw]]
  for (let i = 0; i < 4; i++) S(M.settlement, triGeo(c[i], c[(i + 1) % 4], [cx, apex, cz], roofC))
  if (o.finial) S(M.settlement, cylGeo(0.05, 0.09, o.finial, 6, { x: cx, y: apex + o.finial / 2 - 0.1, z: cz, c: o.finialC || '#3d4347' }))
}

function addDome(S, M, cx, y, cz, r, h, color, o = {}) {
  const g = new THREE.SphereGeometry(r, 16, 8, 0, PI * 2, 0, PI / 2)
  g.scale(1, h / r, 1); g.translate(cx, y, cz); colorize(g, color); S(M.settlement, g)
  if (o.drum !== false) {
    const dh = o.drumH ?? 1.2
    S(M.settlement, cylGeo(r * 1.02, r * 1.04, dh, 16, { x: cx, y: y - dh / 2, z: cz, c: o.drumC || color }))
  }
  if (o.lantern) {
    S(M.settlement, cylGeo(r * 0.2, r * 0.24, 1.4, 10, { x: cx, y: y + h + 0.5, z: cz, c: o.lanternC || color }))
    S(M.settlement, cylGeo(0.05, 0.16, 1.6, 6, { x: cx, y: y + h + 1.9, z: cz, c: '#3d4347' }))
  }
}

function shade(hex, f) {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex)
  if (!m) return hex
  const n = parseInt(m[1], 16)
  const c = (v) => Math.max(0, Math.min(255, Math.round(v * f))).toString(16).padStart(2, '0')
  return '#' + c((n >> 16) & 255) + c((n >> 8) & 255) + c(n & 255)
}

// ---------- Fassadenfenster (zur Gleisseite, Fassade in der x-Ebene) ----------
// Helleres Glas, Steinrahmen mit Sprossenkreuz – so bleiben Fenster auch im Hallenschatten lesbar.
function facadeWindow(S, G, M, x, y, z, w, h, arched, trimC, opt = {}) {
  const gm = opt.mat || M.buildingGlass
  const gx = x - 0.03
  if (arched) {
    const rh = h - w / 2
    G(gm, planeGeo(w, rh, { x: gx, y: y - w / 4, z, ry: -PI / 2 }))
    const c = new THREE.CircleGeometry(w / 2, 10, 0, PI)
    c.rotateY(-PI / 2); c.translate(gx, y + h / 2 - w / 2, z)
    G(gm, c)
  } else {
    G(gm, planeGeo(w, h, { x: gx, y, z, ry: -PI / 2 }))
  }
  if (trimC && !opt.noFrame) {
    const fx = x - 0.05
    S(M.settlement, boxGeo(0.16, h + 0.3, 0.16, { x: fx, y, z: z - w / 2 - 0.09, c: trimC }))
    S(M.settlement, boxGeo(0.16, h + 0.3, 0.16, { x: fx, y, z: z + w / 2 + 0.09, c: trimC }))
    S(M.settlement, boxGeo(0.16, 0.16, w + 0.34, { x: fx, y: y - h / 2 - 0.13, z, c: trimC }))
    if (!arched) S(M.settlement, boxGeo(0.16, 0.16, w + 0.34, { x: fx, y: y + h / 2 + 0.13, z, c: trimC }))
    S(M.settlement, boxGeo(0.1, h - 0.08, 0.07, { x: fx - 0.03, y, z, c: trimC }))
    S(M.settlement, boxGeo(0.1, 0.07, w, { x: fx - 0.03, y: y + h * 0.14, z, c: trimC }))
  }
}

// ---------- Uhr- und Aussichtsturm ----------
function addTower(S, G, M, kit, B, bx, Z, dsT, tw) {
  if (tw.kind === 'block') {
    const w = tw.w, z = Z(dsT), ty0 = -0.6, top = B.h + tw.h
    const x0 = B.x + 0.6
    S(M.settlement, boxGeo(w + 1.4, 1.2, w * 0.86 + 1.4, { x: x0 + w / 2, y: 0.2, z, c: tw.trim || '#c9c7c0' }))
    S(M.settlement, boxGeo(w, top - ty0, w * 0.86, { x: x0 + w / 2, y: (top + ty0) / 2, z, c: tw.wall || B.wall }))
    S(M.settlement, boxGeo(w + 0.5, 0.5, w * 0.86 + 0.5, { x: x0 + w / 2, y: top + 0.25, z, c: tw.trim || B.trim }))
    for (let i = 0; i < 4; i++) {
      G(M.stationGlass, planeGeo(w * 0.15, top - 4.0, { x: x0 - 0.03, y: (top + 3.4) / 2, z: z + (i - 1.5) * w * 0.2, ry: -PI / 2 }))
    }
    for (let fl = 1; fl < Math.floor((top - 1) / 3.2); fl++) {
      S(M.settlement, boxGeo(0.16, 0.22, w * 0.9, { x: x0 - 0.07, y: 1.2 + fl * 3.2, z, c: tw.trim || B.trim }))
    }
    S(M.settlement, boxGeo(w * 0.5, 2.2, w * 0.4, { x: x0 + w / 2, y: top + 1.5, z, c: tw.trim || B.trim }))
    S(M.settlement, rodGeo([x0 + w / 2, top + 2.4, z], [x0 + w / 2, top + 9.0, z], 0.12, 6, '#c9cdcf'))
    return
  }
  const w = tw.w, tx = B.x - 0.55, z = Z(dsT)
  const wallC = tw.wall || B.wall, trimC = tw.trim || B.trim, roofC = tw.roof || B.roof
  const top = B.h + tw.h, yBot = B.h - 1.6
  S(M.settlement, boxGeo(w, top - yBot, w, { x: tx + w / 2, y: (top + yBot) / 2, z, c: wallC }))
  S(M.settlement, boxGeo(w + 0.5, 0.4, w + 0.5, { x: tx + w / 2, y: top - 0.2, z, c: trimC }))
  S(M.settlement, boxGeo(w + 0.24, 0.28, w + 0.24, { x: tx + w / 2, y: B.h + 0.1, z, c: trimC }))
  if (tw.kind === 'clock') {
    const by = top - 2.3
    G(M.windowDark, planeGeo(w * 0.42, 1.5, { x: tx - 0.02, y: by, z, ry: -PI / 2 }))
    G(M.windowDark, planeGeo(w * 0.42, 1.5, { x: tx + w + 0.02, y: by, z, ry: PI / 2 }))
    G(M.windowDark, planeGeo(w * 0.42, 1.5, { x: tx + w / 2, y: by, z: z - w / 2 - 0.02, ry: PI }))
    G(M.windowDark, planeGeo(w * 0.42, 1.5, { x: tx + w / 2, y: by, z: z + w / 2 + 0.02 }))
    const cy = top - 4.9, cr = tw.clockR ?? Math.min(1.25, w * 0.27)
    S(M.settlement, boxGeo(0.2, cr * 2.5, cr * 2.5, { x: tx - 0.08, y: cy, z, c: trimC }))
    clockFace(G, kit, tx - 0.12, cy, z, cr, '-x')
    clockFace(G, kit, tx + w + 0.1, cy, z, cr, '+x')
    clockFace(G, kit, tx + w / 2, cy, z - w / 2 - 0.08, cr, '-z')
    clockFace(G, kit, tx + w / 2, cy, z + w / 2 + 0.08, cr, '+z')
  } else {
    // kleines Turmfenster
    facadeWindow(S, G, M, tx - 0.02, B.h + tw.h * 0.55, z, 0.7, 1.2, true, trimC)
  }
  const cap = tw.cap || 'pyramid', capH = tw.capH ?? w * 1.1
  if (cap === 'dome') {
    addDome(S, M, tx + w / 2, top, z, w / 2 + 0.15, capH, roofC, { drumH: 0.9, lantern: true, lanternC: trimC })
  } else if (cap === 'flat') {
    S(M.settlement, boxGeo(w + 0.7, 0.35, w + 0.7, { x: tx + w / 2, y: top + 0.18, z, c: trimC }))
    S(M.settlement, boxGeo(w * 0.72, 1.1, w * 0.72, { x: tx + w / 2, y: top + 0.9, z, c: shade(wallC, 0.9) }))
  } else {
    pyramidRoof(S, M, tx + w / 2, z, w / 2 + 0.1, capH, roofC, { y: top, over: 0.3, finial: 1.2, finialC: '#d8c27a' })
  }
  if (tw.star) {
    // Stern auf der Turmspitze (Stuttgart)
    const sy = top + capH + 1.1, sx = tx + w / 2
    for (let i = 0; i < 3; i++) {
      const a = i * 2.094 + PI / 2
      S(M.settlement, rodGeo([sx, sy, z], [sx + Math.cos(a) * 1.6, sy + Math.sin(a) * 1.6, z], 0.09, 5, '#e6e4dc'))
    }
    S(M.settlement, cylGeo(0.24, 0.24, 0.26, 8, { x: sx, y: sy, z, rz: PI / 2, c: '#e6e4dc' }))
  }
}

// ---------- Giebelrisalit (Mittelgiebel mit Uhr, Bogenhalle, Kuppel, Atlas …) ----------
function addRisalit(S, G, M, kit, B, bx, depth, Z, dsT, r) {
  const rw = r.w, yE = r.yE ?? B.h, rise = r.rise ?? 3, top = r.top ?? yE + 0.3
  const z = Z(dsT), trimC = B.trim, wallC = r.wall || B.wall
  const xf = bx - 0.66
  if (r.glass) {
    const frame = r.wood || B.trim
    S(M.settlement, boxGeo(0.5, top - 0.2, rw, { x: bx - 0.25, y: (top + 0.2) / 2, z, c: frame }))
    G(M.buildingGlass, triGeo([xf - 0.04, yE, z + rw / 2 - 0.35], [xf - 0.04, yE, z - rw / 2 + 0.35], [xf - 0.04, yE + rise, z]))
    S(M.settlement, rodGeo([xf - 0.09, yE, z + rw / 2 - 0.3], [xf - 0.09, yE + rise, z], 0.12, 5, frame))
    S(M.settlement, rodGeo([xf - 0.09, yE, z - rw / 2 + 0.3], [xf - 0.09, yE + rise, z], 0.12, 5, frame))
    S(M.settlement, rodGeo([xf - 0.09, yE + rise / 2, z + rw / 4 - 0.15], [xf - 0.09, yE + rise / 2, z - rw / 4 + 0.15], 0.08, 5, frame))
    const dz = rw / 2 - 0.3, sl = Math.hypot(dz, rise), ang = Math.atan2(rise, dz), ov = 0.4, xl = 6.4
    for (const s of [-1, 1]) {
      S(M.settlement, boxGeo(xl, 0.18, sl + ov, {
        x: bx - 0.2 + xl / 2, y: yE + rise / 2 - Math.sin(ang) * ov / 2 + 0.08,
        z: z + s * Math.cos(ang) * (dz / 2 + ov / 2), rx: s * ang, c: frame,
      }))
    }
  } else {
    S(M.settlement, boxGeo(0.7, top - 0.1, rw, { x: bx - 0.3, y: (top + 0.1) / 2 + 0.05, z, c: wallC }))
    S(M.settlement, boxGeo(0.86, 0.3, rw + 0.3, { x: bx - 0.32, y: top - 0.15, z, c: trimC }))
    S(M.settlement, triGeo([xf - 0.02, yE, z + rw / 2], [xf - 0.02, yE, z - rw / 2], [xf - 0.02, yE + rise, z], wallC))
    if (r.stepped) {
      for (let i = 1; i <= 3; i++) {
        const hh = i * 0.5, ww = rw * (1 - i * 0.2)
        S(M.settlement, boxGeo(0.78, hh, ww, { x: bx - 0.31, y: top + hh / 2, z, c: trimC }))
      }
    }
    const dz = rw / 2, sl = Math.hypot(dz, rise), ang = Math.atan2(rise, dz), ov = 0.45, xl = 6.2
    for (const s of [-1, 1]) {
      S(M.settlement, boxGeo(xl, 0.2, sl + ov, {
        x: bx - 0.15 + xl / 2, y: yE + rise / 2 - Math.sin(ang) * ov / 2 + 0.08,
        z: z + s * Math.cos(ang) * (dz / 2 + ov / 2), rx: s * ang, c: B.roof,
      }))
    }
    S(M.settlement, rodGeo([xf - 0.12, yE, z + rw / 2 + 0.1], [xf - 0.12, yE + rise, z], 0.11, 5, trimC))
    S(M.settlement, rodGeo([xf - 0.12, yE, z - rw / 2 - 0.1], [xf - 0.12, yE + rise, z], 0.11, 5, trimC))
  }
  if (r.arches) {
    const n = r.arches, aw = Math.min((rw / n) * 0.62, 3.6), ah = Math.min(yE - 1.4, 5.6)
    for (let i = 0; i < n; i++) {
      const zi = z + (i - (n - 1) / 2) * (rw / n)
      const gx = xf - 0.05
      G(M.buildingGlass, planeGeo(aw, ah - aw / 2, { x: gx, y: P_Y + (ah - aw / 2) / 2, z: zi, ry: -PI / 2 }))
      const c = new THREE.CircleGeometry(aw / 2, 12, 0, PI)
      c.rotateY(-PI / 2); c.translate(gx, P_Y + ah - aw / 2, zi)
      G(M.buildingGlass, c)
      // Bogenlaibung aus hellem Stein
      S(M.settlement, boxGeo(0.2, ah + 0.3, 0.36, { x: xf - 0.02, y: P_Y + (ah + 0.3) / 2, z: zi + (rw / n) / 2, c: trimC }))
      if (i === n - 1) S(M.settlement, boxGeo(0.2, ah + 0.3, 0.36, { x: xf - 0.02, y: P_Y + (ah + 0.3) / 2, z: zi - (rw / n) / 2, c: trimC }))
    }
  }
  if (r.tall) {
    const n = r.tall, twd = Math.min((rw / n) * 0.5, 1.5)
    for (let i = 0; i < n; i++) {
      const zi = z + (i - (n - 1) / 2) * (rw / n)
      G(M.buildingGlass, planeGeo(twd, top - 2.4, { x: bx - 0.72, y: (top + 1.2) / 2, z: zi, ry: -PI / 2 }))
    }
  }
  if (r.clock) {
    const gr = r.clockR ?? Math.min(1.05, rw * 0.11)
    const gy = r.clockY ?? yE + Math.min(rise * 0.42, 2.2)
    S(M.settlement, boxGeo(0.12, gr * 2.5, gr * 2.5, { x: bx - 0.67, y: gy, z, c: trimC }))
    clockFace(G, kit, bx - 0.75, gy, z, gr, '-x')
  }
  if (r.dome) {
    addDome(S, M, bx + depth * 0.32, top, z, r.domeR ?? 4.6, r.domeH ?? 3.8, r.domeC || B.roof, { drumH: 1.6, drumC: trimC, lantern: true, lanternC: trimC })
  }
  if (r.lantern) {
    const dx = bx + depth * 0.45
    S(M.settlement, cylGeo(1.0, 1.2, 1.6, 10, { x: dx, y: top + 0.8, z, c: trimC }))
    addDome(S, M, dx, top + 1.6, z, 1.25, 1.5, B.roof, { drum: false, lantern: false })
    S(M.settlement, rodGeo([dx, top + 3.0, z], [dx, top + 5.0, z], 0.06, 5, '#3d4347'))
  }
  if (r.atlas) {
    const ax = bx + depth * 0.3, ay = yE + rise
    S(M.settlement, boxGeo(1.5, 2.3, 1.9, { x: ax, y: ay + 0.9, z, c: '#7d6a4d' }))
    const ball = new THREE.SphereGeometry(1.3, 12, 8).translate(ax, ay + 3.2, z)
    S(M.settlement, colorize(ball, '#8a7448'))
    S(M.settlement, colorize(new THREE.TorusGeometry(1.32, 0.1, 6, 16).rotateY(PI / 2).translate(ax, ay + 3.2, z), '#a88d55'))
  }
}

// ---------- Säulenportikus (Augsburg) ----------
function addPortico(S, G, M, B, bx, Z, dsT, p) {
  const w = p.w, cols = p.cols, dep = p.depth ?? 4.2, z = Z(dsT), trimC = B.trim
  const xCol = bx - dep + 0.35, xc = (xCol + bx) / 2, deckY = 6.0
  S(M.settlement, boxGeo(bx - xCol + 0.3, 0.36, w + 1.4, { x: xc, y: deckY, z, c: trimC }))
  S(M.settlement, boxGeo(bx - xCol + 0.1, 0.5, w, { x: xc, y: deckY + 0.42, z, c: trimC }))
  G(M.stationGlass, triGeo([xCol - 0.25, deckY + 0.65, z + w / 2 - 0.6], [xCol - 0.25, deckY + 0.65, z - w / 2 + 0.6], [xCol - 0.25, deckY + 2.3, z]))
  for (let i = 0; i < cols; i++) {
    const zc = z + (i / (cols - 1) - 0.5) * (w - 1.4)
    S(M.steel, cylGeo(0.24, 0.28, deckY - 0.1 - P_Y, 10, { x: xCol, y: (deckY - 0.1 + P_Y) / 2, z: zc }))
    S(M.settlement, boxGeo(0.68, 0.3, 0.68, { x: xCol, y: P_Y + 0.15, z: zc, c: trimC }))
    S(M.settlement, boxGeo(0.66, 0.24, 0.66, { x: xCol, y: deckY - 0.24, z: zc, c: trimC }))
  }
}

// ---------- Hundertwasser-Bahnhof Uelzen ----------
const HUNDERT_COLS = ['#e8a33a', '#d9633a', '#3f7fae', '#5a9a5e', '#e6d3a3', '#b65a8a', '#d8b23c', '#c9763a']
function addHundertBuilding(S, G, M, B, bx, depth, Z, seg, owns) {
  const start = B.start, end = B.start + B.len, step = 4.4
  for (let k = 0; k * step < B.len - 0.1; k++) {
    const a = start + k * step, b = Math.min(end, a + step)
    const sc = seg(a, b, 0)
    if (!sc) continue
    const hk = B.h + [0, 0.9, -0.4, 0.6, 1.3, -0.2, 0.5][k % 7]
    const col = HUNDERT_COLS[k % HUNDERT_COLS.length]
    S(M.settlement, boxGeo(depth, hk + 0.6, sc.len, { x: bx + depth / 2, y: (hk - 0.6) / 2, z: sc.z, c: col }))
    S(M.settlement, boxGeo(depth + 0.5, 0.28, sc.len, { x: bx + depth / 2, y: hk + 0.1, z: sc.z, c: k % 3 === 0 ? '#6c9a55' : '#557f47' }))
    if (owns(a + step / 2)) {
      const z = Z(a + step / 2), bandCol = HUNDERT_COLS[(k + 3) % HUNDERT_COLS.length]
      S(M.settlement, boxGeo(0.12, 0.7 + (k % 3) * 0.25, sc.len - 0.35, { x: bx - 0.05, y: 2.1 + ((k * 7) % 4) * 0.8, z, c: bandCol }))
      S(M.settlement, boxGeo(0.1, 0.34, sc.len - 0.35, { x: bx - 0.04, y: hk - 0.7, z, c: shade(col, 0.72) }))
      const ww = 0.9 + ((k * 3) % 4) * 0.35, wh = 1.0 + ((k * 5) % 3) * 0.45, wy = 3.3 + ((k * 2) % 3) * 0.8
      const zx = z + (((k * 13) % 5) - 2) * 0.32
      if (k % 4 === 1) G(M.lampWarm, planeGeo(ww, wh, { x: bx - 0.1, y: wy, z: zx, ry: -PI / 2 }))
      else G(M.stationGlass, planeGeo(ww, wh, { x: bx - 0.1, y: wy, z: zx, ry: -PI / 2 }))
      if (k % 5 === 2) S(M.settlement, colorize(new THREE.SphereGeometry(0.34, 10, 8).translate(bx - 0.34, 4.0, z + 0.95), '#e2b13c'))
    }
  }
  // Baum auf dem Dach
  const dsT = start + B.len * 0.34
  if (owns(dsT)) {
    const z = Z(dsT), hk = B.h - 0.2, xt = bx + depth * 0.42
    S(M.settlement, rodGeo([xt, hk, z], [xt, hk + 3.2, z], 0.2, 6, '#6b4a33'))
    for (const [dx, dy, dz, r] of [[0, 3.9, 0, 1.5], [0.7, 3.3, 0.5, 1.0], [-0.6, 3.4, -0.4, 1.0]]) {
      S(M.settlement, colorize(new THREE.IcosahedronGeometry(r, 1).translate(xt + dx, hk + dy, z + dz), '#4f8046'))
    }
  }
  // Goldener Zwiebelturm („Regenturm“)
  const dsTow = start + B.len * 0.64
  if (owns(dsTow)) {
    const z = Z(dsTow), x = bx + depth * 0.42, gold = '#dfb03a'
    const pal = ['#d9633a', '#3f7fae', '#e8a33a', '#5a9a5e', '#b65a8a']
    for (let i = 0; i < 5; i++) S(M.settlement, cylGeo(1.55 - i * 0.05, 1.6 - i * 0.05, 1.05, 12, { x, y: 1.3 + i * 1.05, z, c: pal[i] }))
    S(M.settlement, cylGeo(1.2, 1.5, 0.5, 12, { x, y: 6.85, z, c: '#e6d3a3' }))
    S(M.settlement, colorize(new THREE.SphereGeometry(1.35, 14, 10).scale(1, 1.05, 1).translate(x, 8.4, z), gold))
    S(M.settlement, colorize(new THREE.SphereGeometry(0.95, 12, 10).scale(1, 1.25, 1).translate(x, 10.3, z), gold))
    S(M.settlement, cylGeo(0.05, 0.75, 2.2, 10, { x, y: 12.1, z, c: gold }))
    S(M.settlement, rodGeo([x, 13.1, z], [x, 15.5, z], 0.05, 5, '#c9972c'))
    S(M.settlement, colorize(new THREE.SphereGeometry(0.24, 10, 8).translate(x, 15.65, z), gold))
  }
}

// ---------- Empfangsgebäude ----------
function addBuilding(S, G, M, kit, st, style, P, Z, seg, owns, off) {
  const B = style.b
  const sm = kit.forStation(st)
  const csA = -off, csB = CHUNK - off
  if (!B || B.kind === 'none') {
    if (B && B.hutOnly) {
      const sc = seg(B.start, B.start + B.len, 0)
      if (sc) {
        S(M.settlement, boxGeo(B.depth, B.h + 0.6, sc.len, { x: B.x + B.depth / 2, y: (B.h - 0.6) / 2, z: sc.z, c: B.wall }))
        S(M.settlement, boxGeo(B.depth + 0.6, 0.28, sc.len + 0.4, { x: B.x + B.depth / 2, y: B.h + 0.14, z: sc.z, c: B.roof }))
        G(M.windowDark, planeGeo(1.1, 2.2, { x: B.x - 0.02, y: 1.1, z: sc.z, ry: -PI / 2 }))
        S(M.lampCool, boxGeo(0.05, 0.08, 0.4, { x: B.x - 0.05, y: 2.55, z: sc.z }))
      }
    }
    return
  }
  const bx = B.x, depth = B.depth, by0 = -0.6, bh = B.h
  const bStart = B.start, bEnd = B.start + B.len
  const wallC = B.wall, trimC = B.trim, roofC = B.roof, baseC = B.base || trimC
  const isGlassKind = B.kind === 'glass' || B.kind === 'cube' || B.style === 'curtain' || B.cols

  // ----- Sonderbauformen -----
  if (B.kind === 'hundert') {
    addHundertBuilding(S, G, M, B, bx, depth, Z, seg, owns)
    const dsm = bStart + B.len * (B.titleAt ?? 0.2)
    if (owns(dsm)) G(sm.title, planeGeo(Math.min(B.titleW ?? 10, B.len * 0.3), 0.95, { x: bx - 0.2, y: B.titleY ?? 6.6, z: Z(dsm), ry: -PI / 2 }))
    return
  }
  if (B.kind === 'pavilion') {
    const dsP = bStart + 14
    if (owns(dsP)) {
      const zP = Z(dsP), xP = bx + 4.8, r = 5.6, hh = 6.6
      S(M.settlement, cylGeo(r + 0.9, r + 1.1, 0.5, 22, { x: xP, y: 0.15, z: zP, c: '#b9bcb8' }))
      G(M.stationGlass, cylGeo(r, r, hh - 0.6, 22, { x: xP, y: (hh + 0.55) / 2, z: zP, open: true }))
      for (const a of [0, PI / 2, PI, (3 * PI) / 2]) S(M.settlement, cylGeo(0.2, 0.2, hh - 0.5, 8, { x: xP + Math.cos(a) * (r - 0.15), y: (hh + 0.55) / 2, z: zP + Math.sin(a) * (r - 0.15), c: '#e3e6e6' }))
      S(M.settlement, cylGeo(r + 0.6, r + 0.45, 0.36, 24, { x: xP, y: hh + 0.12, z: zP, c: B.trim }))
      S(M.settlement, cylGeo(r * 0.5, r * 0.6, 0.4, 16, { x: xP, y: hh + 0.5, z: zP, c: shade(B.trim, 0.85) }))
      // Eingangsportal mit Namensschild
      S(M.settlement, boxGeo(1.2, 4.4, 11, { x: bx - 0.2, y: 2.6, z: zP, c: '#e3e6e6' }))
      S(M.settlement, boxGeo(1.6, 0.3, 11.6, { x: bx - 0.22, y: 4.85, z: zP, c: B.trim }))
      G(M.stationGlass, planeGeo(5.2, 2.4, { x: bx - 0.82, y: 2.0, z: zP, ry: -PI / 2 }))
      G(sm.title, planeGeo(9.6, 0.85, { x: bx - 0.86, y: 3.95, z: zP, ry: -PI / 2 }))
      // Backstein-Signalturm
      const dsT = bStart + 36
      S(M.settlement, boxGeo(3.6, 15.5, 3.6, { x: bx + 7.0, y: 7.15, z: Z(dsT), c: B.wall }))
      S(M.settlement, boxGeo(4.1, 0.45, 4.1, { x: bx + 7.0, y: 14.95, z: Z(dsT), c: B.trim }))
      for (let i = 0; i < 3; i++) {
        const yy = 6.2 + i * 4.2
        G(M.windowDark, planeGeo(2.0, 1.1, { x: bx + 5.18, y: yy, z: Z(dsT), ry: -PI / 2 }))
        G(M.windowDark, planeGeo(2.0, 1.1, { x: bx + 7.0, y: yy, z: Z(dsT) + 1.82 }))
        G(M.windowDark, planeGeo(2.0, 1.1, { x: bx + 7.0, y: yy, z: Z(dsT) - 1.82, ry: PI }))
      }
    }
    return
  }

  // ----- Korpus (in Abschnitte geschnitten) -----
  const sc = seg(bStart, bEnd, 0)
  if (sc) {
    const zc = sc.z, len = sc.len
    if (B.kind === 'cube') {
      // Berlin Hbf: hoher gläserner Kubus mit weißem Rahmenraster
      S(M.settlement, boxGeo(depth, bh + 0.6, len, { x: bx + depth / 2, y: (bh - 0.6) / 2, z: zc, c: wallC }))
      G(M.stationGlass, boxGeo(0.1, bh - 1.6, len * 0.985, { x: bx - 0.07, y: (bh + 0.6) / 2 - 0.1, z: zc }))
      for (let ds = bStart + 0.8; ds < bEnd - 0.2; ds += B.bay) {
        if (owns(ds)) S(M.settlement, boxGeo(0.24, bh - 0.7, 0.3, { x: bx - 0.15, y: (bh + 0.6) / 2 - 0.1, z: Z(ds), c: trimC }))
      }
      for (const yy of [0.9, 5.6, 10.4, 15.2, bh - 0.4]) S(M.settlement, boxGeo(0.22, 0.3, len, { x: bx - 0.15, y: yy, z: zc, c: trimC }))
      S(M.settlement, boxGeo(depth + 0.6, 0.6, len, { x: bx + depth / 2, y: bh + 0.2, z: zc, c: trimC }))
      // Tonnendach
      const A = { cx: bx + depth / 2, rx: depth / 2 + 0.3, ry: B.roofRise, y0: bh + 0.35 }
      G(M.shedGlass, archGrid(A, 0.07, PI - 0.07, zc - len / 2, zc + len / 2, 14))
      S(M.settlement, rodGeo([A.cx - A.rx + 0.2, A.y0 + 0.1, zc - len / 2], [A.cx - A.rx + 0.2, A.y0 + 0.1, zc + len / 2], 0.1, 5, trimC))
      S(M.settlement, rodGeo([A.cx + A.rx - 0.2, A.y0 + 0.1, zc - len / 2], [A.cx + A.rx - 0.2, A.y0 + 0.1, zc + len / 2], 0.1, 5, trimC))
      for (const th of [0.55, PI / 2, PI - 0.55]) {
        const p = archP(A, th)
        S(M.settlement, rodGeo([p.x, p.y + 0.1, zc - len / 2], [p.x, p.y + 0.1, zc + len / 2], 0.09, 5, trimC))
      }
    } else if (B.style === 'curtain') {
      // Glashaus: dunkler Korpus, davor Glasfassade mit Raster
      S(M.settlement, boxGeo(depth, bh + 0.6, len, { x: bx + depth / 2, y: (bh - 0.6) / 2, z: zc, c: wallC }))
      const gTop = bh - 0.5, gBot = P_Y + 0.15, gH = gTop - gBot
      G(M.stationGlass, boxGeo(0.1, gH, len * 0.985, { x: bx - 0.07, y: gBot + gH / 2, z: zc }))
      for (let ds = bStart + 0.6; ds < bEnd - 0.2; ds += B.bay) {
        if (owns(ds)) S(M.settlement, boxGeo(0.22, gH + 0.2, 0.24, { x: bx - 0.15, y: gBot + gH / 2, z: Z(ds), c: trimC }))
      }
      const rows = Math.max(1, Math.round(gH / 3.0))
      for (let r = 1; r < rows; r++) S(M.settlement, boxGeo(0.2, 0.2, len, { x: bx - 0.15, y: gBot + (gH * r) / rows, z: zc, c: trimC }))
      S(M.settlement, boxGeo(0.24, 0.3, len, { x: bx - 0.15, y: gTop + 0.1, z: zc, c: trimC }))
      S(M.settlement, boxGeo(0.3, 0.72, len, { x: bx - 0.08, y: P_Y + 0.36, z: zc, c: baseC }))
      if (B.cols) {
        // Betonstützen vor der Glasfront
        for (let ds = bStart + B.bay * 1.5; ds < bEnd - 1; ds += B.bay * 3) {
          if (owns(ds)) S(M.settlement, boxGeo(0.5, bh - 0.3, 0.5, { x: bx - 0.42, y: (bh + 0.2) / 2, z: Z(ds), c: trimC }))
        }
      }
    } else {
      S(M.settlement, boxGeo(depth, bh + 0.6, len, { x: bx + depth / 2, y: (bh - 0.6) / 2, z: zc, c: wallC }))
    }
    if (B.kind !== 'cube' && B.style !== 'curtain') {
      // Sockel und Traufgesims
      S(M.settlement, boxGeo(0.34, 0.95, len, { x: bx - 0.12, y: P_Y + 0.45, z: zc, c: baseC }))
      S(M.settlement, boxGeo(0.5, 0.34, len, { x: bx - 0.18, y: bh - 0.17, z: zc, c: trimC }))
      S(M.settlement, boxGeo(0.42, 0.22, len, { x: bx - 0.14, y: 4.25, z: zc, c: trimC }))
    }
    // Gründerzeit-Bänder / Fachwerk / Postmoderne Bänder
    if (B.style === 'brickBand') {
      S(M.settlement, boxGeo(0.14, 0.34, len, { x: bx - 0.08, y: 5.0, z: zc, c: trimC }))
      S(M.settlement, boxGeo(0.14, 0.26, len, { x: bx - 0.08, y: bh - 1.1, z: zc, c: trimC }))
    }
    if (B.style === 'timber') {
      S(M.settlement, boxGeo(0.14, 0.2, len, { x: bx - 0.08, y: 3.1, z: zc, c: trimC }))
      S(M.settlement, boxGeo(0.14, 0.2, len, { x: bx - 0.08, y: 4.35, z: zc, c: trimC }))
      for (let ds = bStart + 1.6; ds < bEnd - 0.6; ds += 2.6) {
        if (!owns(ds)) continue
        const z = Z(ds)
        S(M.settlement, boxGeo(0.14, 2.1, 0.2, { x: bx - 0.08, y: 3.45, z, c: trimC }))
        S(M.settlement, rodGeo([bx - 0.09, 3.15, z + 2.3], [bx - 0.09, 4.3, z + 0.25], 0.075, 4, trimC))
      }
    }
    if (B.kind === 'postwar' && B.style === 'postwar') {
      // Auskragendes Flachdach mit heller Blende
      S(M.settlement, boxGeo(depth + 2.6, 0.34, len, { x: bx + depth / 2 - 1.0, y: bh + 0.22, z: zc, c: roofC }))
      S(M.settlement, boxGeo(0.22, 0.5, len, { x: bx - 2.28, y: bh + 0.22, z: zc, c: trimC }))
      for (let ds = bStart + B.bay; ds < bEnd - 1; ds += B.bay * 2) {
        if (owns(ds)) S(M.settlement, boxGeo(0.24, bh - 0.6, 0.34, { x: bx - 0.16, y: (bh + 0.5) / 2, z: Z(ds), c: trimC }))
      }
    }
  }

  // ----- Dach -----
  const rsc = seg(bStart, bEnd, 0)
  if (rsc) {
    const zA = rsc.z - rsc.len / 2, zB = rsc.z + rsc.len / 2
    const capA = bStart >= csA - 0.001
    const capB = bEnd <= csB + 0.001
    const xc = bx + depth / 2
    if (B.roofType === 'flat' && B.kind !== 'cube') {
      S(M.settlement, boxGeo(depth + 1.2, 0.42, rsc.len, { x: xc, y: bh + 0.2, z: rsc.z, c: roofC }))
      S(M.settlement, boxGeo(0.4, 0.7, rsc.len, { x: bx - 0.1, y: bh + 0.45, z: rsc.z, c: trimC }))
      if (capA) S(M.settlement, boxGeo(depth + 1.2, 0.7, 0.4, { x: xc, y: bh + 0.45, z: zA + 0.2, c: trimC }))
      if (capB) S(M.settlement, boxGeo(depth + 1.2, 0.7, 0.4, { x: xc, y: bh + 0.45, z: zB - 0.2, c: trimC }))
      if (B.dormers && rsc.len > 10) {
        for (let k = 1; k <= 2; k++) {
          S(M.settlement, boxGeo(2.6, 0.45, 4.2, { x: xc, y: bh + 0.62, z: rsc.z - rsc.len / 2 + (rsc.len * k) / 3, c: shade(roofC, 0.9) }))
        }
      }
    } else if (B.kind !== 'cube' && B.roofType !== 'none') {
      const rise = B.roofRise ?? 3.0
      gableRoof(S, M, {
        xc, halfW: depth / 2 + 0.45, yEave: bh, rise, zA, zB, roofC, capC: wallC,
        hip: B.roofType === 'hip' ? Math.min(2.6, depth * 0.24) : 0, hipC: roofC, capA, capB, over: 0.45,
      })
      if (B.dormers) {
        for (let k = 1; k <= 2; k++) {
          const zd = rsc.z - rsc.len / 2 + (rsc.len * k) / 3
          S(M.settlement, boxGeo(1.6, 1.2, 2.6, { x: bx + depth * 0.26, y: bh + rise * 0.42, z: zd, c: wallC }))
          S(M.settlement, boxGeo(1.9, 0.2, 2.9, { x: bx + depth * 0.26, y: bh + rise * 0.42 + 0.68, z: zd, c: roofC }))
          G(M.stationGlass, planeGeo(0.9, 0.8, { x: bx + depth * 0.26 - 0.82, y: bh + rise * 0.42, z: zd, ry: -PI / 2 }))
        }
      }
    }
  }

  // ----- Fenster -----
  const floors = B.floors ?? 1
  if (B.win === 'ribbon' || B.style === 'postwar') {
    // Bandfenster über die ganze Fassade, senkrechte Stützen je Achse
    for (const s of [{ y: 2.25, h: 2.3 }, ...Array.from({ length: floors }, (_, i) => ({ y: bh - 1.6 - i * 3.0, h: 1.35 }))]) {
      if (s.y + s.h / 2 > bh - 0.5) continue
      const glassY0 = 0.85, glassY1 = bh - 0.72
      G(M.buildingGlass, boxGeo(0.1, s.h, rsc ? rsc.len * 0.94 : 0, { x: bx - 0.09, y: s.y, z: rsc ? rsc.z : 0 }))
      if (s.y < 3) for (let ds = bStart + 0.8; ds < bEnd - 0.4; ds += B.bay) { if (owns(ds)) S(M.settlement, boxGeo(0.14, s.h, 0.16, { x: bx - 0.12, y: s.y, z: Z(ds), c: trimC })) }
      else { S(M.settlement, boxGeo(0.14, 0.12, rsc ? rsc.len * 0.94 : 0, { x: bx - 0.12, y: s.y + s.h / 2 + 0.06, z: rsc ? rsc.z : 0, c: trimC })) }
      void glassY0; void glassY1
    }
    for (let ds = bStart + B.bay; ds < bEnd - 0.6; ds += B.bay) {
      if (!owns(ds)) continue
      const z = Z(ds)
      S(M.settlement, boxGeo(0.18, bh - 1.9, 0.3, { x: bx - 0.13, y: (bh + 0.5) / 2, z, c: trimC }))
    }
  } else if (B.win !== 'none' && B.kind !== 'cube' && B.style !== 'curtain') {
    const bay = B.bay
    for (let k = 0; ; k++) {
      const dsW = bStart + bay * 0.55 + k * bay
      if (dsW > bEnd - bay * 0.45) break
      if (!owns(dsW)) continue
      const z = Z(dsW)
      const xw = bx - 0.085
      // Erdgeschoss
      if (B.ground === 'door') {
        const doorK = Math.round((B.len * 0.5 - bay * 0.55) / bay)
        if (k === doorK) {
          S(M.settlement, boxGeo(0.2, 3.0, 1.8, { x: bx - 0.1, y: P_Y + 1.5, z, c: B.trim }))
          S(M.settlement, boxGeo(0.16, 2.5, 1.25, { x: bx - 0.2, y: P_Y + 1.28, z, c: '#5a4634' }))
          G(M.stationGlass, planeGeo(0.62, 1.0, { x: bx - 0.29, y: P_Y + 1.7, z, ry: -PI / 2 }))
        } else {
          facadeWindow(S, G, M, xw, 2.15, z, 1.45, 1.8, B.win === 'arch', trimC)
        }
      } else if (B.ground === 'glass') {
        facadeWindow(S, G, M, xw, 2.2, z, bay * 0.6, 2.5, B.win === 'arch', trimC)
      } else if (B.ground === 'arch') {
        const gw = Math.min(bay * 0.62, 2.9), gh = Math.min(3.3, bay * 0.8)
        facadeWindow(S, G, M, xw, 0.55 + gh / 2 + 0.15, z, gw, gh, true, trimC, { noFrame: true })
        S(M.settlement, boxGeo(0.24, gh + 0.5, 0.42, { x: bx - 0.14, y: 0.55 + (gh + 0.5) / 2 - 0.1, z: z + bay * 0.5, c: trimC }))
      }
      // Obergeschosse
      if (floors > 0) {
        for (let fl = 0; fl < floors; fl++) {
          const yc = bh - 1.55 - (floors - 1 - fl) * 3.0
          if (yc + 1.3 > bh - 0.35) continue
          const ww = B.win === 'arch' ? Math.min(2.0, bay * 0.32) : Math.min(2.2, bay * 0.34)
          const wh = B.win === 'arch' ? 2.3 : 1.95
          facadeWindow(S, G, M, xw, yc, z, ww, wh, B.win === 'arch', trimC)
          if (B.style === 'pilaster' || B.style === 'arcade' || B.style === 'brickBand') {
            S(M.settlement, boxGeo(0.14, 0.2, ww + 0.7, { x: bx - 0.1, y: yc + wh / 2 + 0.26, z, c: trimC }))
          }
          if (B.style === 'alpine') {
            // grüne Fensterläden
            for (const s of [-1, 1]) S(M.settlement, boxGeo(0.1, wh, 0.42, { x: bx - 0.1, y: yc, z: z + s * (ww / 2 + 0.26), c: '#4f6b4a' }))
          }
        }
      }
      // Pilaster zwischen den Achsen
      if (B.style === 'pilaster' || B.style === 'arcade') {
        const zp = Z(dsW + bay / 2)
        S(M.settlement, boxGeo(0.2, bh - 1.1, 0.6, { x: bx - 0.08, y: (bh + 0.75) / 2, z: zp, c: trimC }))
      }
      if (B.style === 'lightArt') {
        // Lichtkunstbahnhof Celle: senkrechte Leuchtbänder an der Fassade
        const col = k % 3 === 0 ? M.lampWarm : M.lampCool
        S(M.settlement, boxGeo(0.12, bh - 2.2, 0.5, { x: bx - 0.16, y: (bh + 0.8) / 2, z: Z(dsW + bay * 0.5), c: '#3d4348' }))
        G(col, planeGeo(0.34, bh - 2.8, { x: bx - 0.23, y: (bh + 0.8) / 2, z: Z(dsW + bay * 0.5), ry: -PI / 2 }))
      }
    }
  }

  // ----- Alpen-Balkon und Freskenband -----
  if (B.style === 'alpine' && rsc) {
    const zc = rsc.z, len = rsc.len
    S(M.settlement, boxGeo(1.1, 0.16, len, { x: bx - 0.55, y: 4.15, z: zc, c: trimC }))
    for (const yy of [4.5, 4.95]) S(M.settlement, boxGeo(0.1, 0.1, len, { x: bx - 1.06, y: yy, z: zc, c: trimC }))
    for (let ds = bStart + 0.8; ds < bEnd - 0.2; ds += 1.7) {
      if (owns(ds)) S(M.settlement, boxGeo(0.1, 0.95, 0.1, { x: bx - 1.06, y: 4.55, z: Z(ds), c: trimC }))
    }
    if (B.fresco) S(M.settlement, boxGeo(0.1, 0.75, len, { x: bx - 0.07, y: bh - 1.25, z: zc, c: B.fresco }))
    // breite Holz-Dachuntersicht
    S(M.settlement, boxGeo(1.6, 0.2, len, { x: bx - 0.6, y: bh + 0.05, z: zc, c: shade(trimC, 0.9) }))
  }

  // ----- Risalite, Portikus, Türme -----
  const risList = B.risalit ? (Array.isArray(B.risalit) ? B.risalit : [B.risalit]) : []
  for (const r of risList) {
    const dsR = bStart + B.len * (r.at ?? 0.5)
    if (owns(dsR)) addRisalit(S, G, M, kit, B, bx, depth, Z, dsR, r)
  }
  if (B.portico) {
    const dsP = bStart + B.len * (B.portico.at ?? 0.5)
    if (owns(dsP)) addPortico(S, G, M, B, bx, Z, dsP, B.portico)
  }
  if (B.tower) {
    const atList = B.tower.twin ? [B.tower.at - B.tower.twin, B.tower.at + B.tower.twin] : [B.tower.at ?? 0.5]
    for (const at of atList) {
      const dsT = bStart + B.len * at
      if (owns(dsT)) addTower(S, G, M, kit, B, bx, Z, dsT, B.tower)
    }
  }

  // ----- Anbauten (Gütersloh 1920er-Flügel, Garmisch Zugspitz-Terminal) -----
  if (B.annex) {
    const A = B.annex, aStart = A.start, aEnd = A.start + A.len, aH = A.h, aD = A.depth ?? 9.5
    const ax = bx + 0.6, asc = seg(aStart, aEnd, 0)
    if (asc) {
      const zc = asc.z, len = asc.len
      if (A.kind === 'woodglass') {
        S(M.settlement, boxGeo(aD, aH + 0.6, len, { x: ax + aD / 2, y: (aH - 0.6) / 2, z: zc, c: A.wall }))
        G(M.stationGlass, boxGeo(0.1, aH - 1.3, len * 0.97, { x: ax - 0.07, y: (aH + 0.55) / 2 - 0.25, z: zc }))
        for (let ds = aStart + 0.9; ds < aEnd - 0.2; ds += 1.7) {
          if (owns(ds)) S(M.settlement, boxGeo(0.24, aH - 1.0, 0.3, { x: ax - 0.16, y: (aH + 0.55) / 2 - 0.1, z: Z(ds), c: A.wood }))
        }
        S(M.settlement, boxGeo(aD + 1.4, 0.34, len + 0.6, { x: ax + aD / 2 - 0.3, y: aH + 0.25, z: zc, c: '#2f3438' }))
      } else {
        S(M.settlement, boxGeo(aD, aH + 0.6, len, { x: ax + aD / 2, y: (aH - 0.6) / 2, z: zc, c: A.wall }))
        S(M.settlement, boxGeo(0.34, 0.9, len, { x: ax - 0.1, y: P_Y + 0.42, z: zc, c: A.trim }))
        S(M.settlement, boxGeo(0.44, 0.3, len, { x: ax - 0.16, y: aH - 0.15, z: zc, c: A.trim }))
        const ra = Math.max(aStart, csA), rb = Math.min(aEnd, csB)
        gableRoof(S, M, {
          xc: ax + aD / 2, halfW: aD / 2 + 0.4, yEave: aH, rise: 2.8, zA: Z(rb), zB: Z(ra), roofC: A.roof, capC: A.wall,
          hip: 2.2, hipC: A.roof, capA: aStart >= csA - 0.001, capB: aEnd <= csB + 0.001,
        })
        for (let ds = aStart + 3; ds < aEnd - 1.5; ds += 6.0) {
          if (!owns(ds)) continue
          const z = Z(ds)
          for (let fl = 0; fl < 2; fl++) {
            const yc = aH - 1.6 - fl * 3.0
            if (yc < 2.6) continue
            facadeWindow(S, G, M, ax - 0.085, yc, z, 1.9, 1.9, true, A.trim)
          }
          facadeWindow(S, G, M, ax - 0.085, 2.1, z, 2.6, 2.3, true, A.trim)
        }
      }
    }
  }

  // ----- Eintrag / Vordach -----
  const entranceAt = B.entranceAt ?? (B.titleAt != null ? B.titleAt : risList.some(r => Math.abs((r.at ?? 0.5) - 0.5) < 0.12) || (B.tower && Math.abs((B.tower.at ?? 0.5) - 0.5) < 0.1) ? 0.3 : 0.5)
  const dsE = bStart + B.len * entranceAt
  if (!isGlassKind && B.entrance !== false && !B.portico && owns(dsE)) {
    const z = Z(dsE)
    S(M.shedSteel, boxGeo(4.3, 0.16, 11, { x: bx - 2.15, y: 3.85, z }))
    G(M.shedGlass, boxGeo(4.4, 0.06, 11.2, { x: bx - 2.15, y: 3.96, z }))
    for (const dz of [-4.9, 4.9]) S(M.shedSteel, boxGeo(0.18, 3.2, 0.18, { x: bx - 3.95, y: P_Y + 1.6, z: z + dz }))
    G(M.lampWarm, boxGeo(2.2, 0.04, 0.4, { x: bx - 2.15, y: 3.74, z }))
    S(M.stoneDark, boxGeo(0.24, 3.2, 4.8, { x: bx - 0.14, y: 1.85, z }))
    G(M.stationGlass, planeGeo(4.2, 2.7, { x: bx - 0.28, y: 1.9, z, ry: -PI / 2 }))
  }

  // ----- Stationsname -----
  // Der Name darf nicht hinter Risalit, Turm oder Portikus liegen; bevorzugt wird die Mitte,
  // sonst die freie Seite. Bei sehr schmalen Fassaden wird die Tafel schmaler.
  const titleObstacles = [
    ...risList.map(r => ({ at: r.at ?? 0.5, half: (r.w ?? 8) / 2 })),
    ...(B.tower ? (B.tower.twin ? [B.tower.at - B.tower.twin, B.tower.at + B.tower.twin] : [B.tower.at ?? 0.5])
      .map(at => ({ at, half: (B.tower.w ?? 5) / 2 })) : []),
    ...(B.portico ? [{ at: B.portico.at ?? 0.5, half: (B.portico.w ?? 10) / 2 }] : []),
  ]
  const titleFits = (frac, planeW) => {
    const dc = frac * B.len, textHalf = Math.max(1.5, planeW * 0.4), planeHalf = planeW / 2
    if (dc - planeHalf < 0.6 || dc + planeHalf > B.len - 0.6) return false
    return titleObstacles.every(o => Math.abs(dc - o.at * B.len) > o.half + textHalf + 0.4)
  }
  const placeTitle = (maxW, explicit, preferCenter) => {
    const widths = [maxW, Math.min(maxW, B.len * 0.24), Math.min(maxW, B.len * 0.18)]
    const cands = explicit != null ? [explicit] : []
    cands.push(0.5, ...(preferCenter ? [] : [0.25]), 0.25, 0.75, 0.2, 0.8, 0.16, 0.84, 0.3, 0.7, 0.12, 0.88)
    for (const w of widths) for (const c of cands) if (titleFits(c, w)) return { at: c, tw: w }
    return { at: explicit ?? (preferCenter ? 0.5 : 0.25), tw: maxW }
  }
  if (B.sign === 'facade' || B.sign === 'glass') {
    const { at, tw } = placeTitle(Math.min(B.titleW ?? 21, B.len * 0.42), B.titleAt, false)
    const th = Math.min(1.25, tw * 0.055 + 0.2)
    const dsT = bStart + B.len * at
    if (owns(dsT)) {
      // 0,26 m vor der Wand: so liegen Pilaster (bis 0,18 m) und Fensterrahmen nicht vor der Schrift.
      const tx = B.kind === 'cube' ? bx - 0.36 : B.kind === 'pavilion' ? bx - 0.86 : B.style === 'curtain' ? bx - 0.34 : bx - 0.26
      const ty = B.titleY ?? (B.kind === 'pavilion' ? 3.0 : B.kind === 'cube' ? 9.0 : bh - 1.2)
      G(sm.title, planeGeo(tw, th, { x: tx, y: ty, z: Z(dsT), ry: -PI / 2 }))
    }
  } else if (B.sign === 'roof') {
    const { at, tw } = placeTitle(Math.min(B.titleW ?? 22, B.len * 0.5), B.titleAt, true)
    const th = tw * 0.085 + 0.25
    const dsT = bStart + B.len * at
    if (owns(dsT)) {
      const z = Z(dsT), x = bx + 0.9, y = bh + 0.5 + th / 2 + 0.5
      S(M.settlement, boxGeo(0.34, th + 0.5, tw + 1.0, { x, y, z, c: '#2f3b44' }))
      for (const dz of [-tw * 0.34, 0, tw * 0.34]) S(M.settlement, boxGeo(0.2, 1.3, 0.2, { x, y: bh + 0.85, z: z + dz, c: B.trim }))
      G(sm.title, planeGeo(tw, th, { x: x - 0.19 - 0.014, y, z, ry: -PI / 2 }))
      G(sm.title, planeGeo(tw, th, { x: x - 0.19 + 0.014, y, z, ry: PI / 2 }))
    }
  }

  // ----- Flughafen-Tower (Frankfurt Flughafen) -----
  if (B.atc) {
    const dsT = bEnd + 26
    if (owns(dsT)) {
      const z = Z(dsT), x = bx + 11
      S(M.settlement, cylGeo(2.0, 2.6, 38, 14, { x, y: 19 - 0.6, z, c: '#d5d6d2' }))
      S(M.settlement, cylGeo(4.6, 2.6, 3.4, 16, { x, y: 38.6, z, c: '#aeb2b2' }))
      G(M.stationGlass, cylGeo(5.0, 4.6, 4.4, 16, { x, y: 42.4, z, open: true }))
      S(M.settlement, cylGeo(5.1, 5.1, 0.5, 16, { x, y: 40.0, z, c: '#d5d6d2' }))
      S(M.settlement, cylGeo(4.2, 5.2, 1.2, 16, { x, y: 45.2, z, c: '#c9cccb' }))
      S(M.settlement, rodGeo([x, 45.5, z], [x, 53.0, z], 0.14, 6, '#c9cdcf'))
    }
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
  const style = getStationStyle(st)
  const HS = style.h
  const cs = chunk.start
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
  const P = { x0: 2.25, x1: 8.75, y: P_Y }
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
      if (inChunk(platStart + 0.3, 1.5)) {
        S(M.concreteDark, boxGeo(width, 0.95, 0.35, { x: cx, y: 0.08, z: Z(platStart) - 0.1 }))
        S(M.concreteDark, boxGeo(width, 0.95, 0.35, { x: -cx, y: 0.08, z: Z(platStart) - 0.1 }))
      }
    }
  }

  // ---------- Bahnsteighalle / -dach ----------
  // Liefert die Abhängehöhe für Schilder, Tafeln und Uhren.
  let hangY = 3.7, boardY = 3.35, signW = 2.2, signH = 1.5, roofAt = (x) => 4.45, hallKind = HS.type
  const hallStart = HS.start ?? -16, hallEnd = HS.end ?? pl + 4
  if (HS.type === 'arch' || HS.type === 'vault') {
    const A = { cx: HS.cx ?? 0.7, rx: HS.rx ?? 11.4, ry: HS.ry ?? 7.8, y0: HS.y0 ?? 4.9 }
    const a = Math.max(hallStart, cs - 1 - st.sM), b = Math.min(hallEnd, cs + CHUNK + 1 - st.sM)
    const copper = HS.skin === 'copper'
    const steelC = HS.steel || '#3f4d53', bay = HS.bay ?? 13
    if (b > a) {
      const zA = Z(b), zB = Z(a)
      if (!copper) G(M.shedGlass, archGrid(A, 0.055, PI - 0.055, zA, zB, 18))
      else {
        // Kupfer nur auf der Außenseite (Gegenseite des Empfangsgebäudes), dazwischen die große
        // Glaswand – sonst verdeckt die Halle die Fassade (Hamburg).
        G(M.shedGlass, archGrid(A, 0.055, PI - 0.055, zA, zB, 18))
        S(M.settlement, colorize(archGrid(A, PI * 0.66, PI - 0.016, zA, zB, 7), HS.copper || '#6fa391'))
      }
      for (const th of [0.5, 1.0, PI / 2, PI - 1.0, PI - 0.5]) {
        const p = archP(A, th)
        S(M.settlement, rodGeo([p.x, p.y + (copper ? 0.14 : 0.03), zA], [p.x, p.y + (copper ? 0.14 : 0.03), zB], th === PI / 2 ? 0.075 : 0.05, 5, steelC))
      }
    }
    const k0 = Math.ceil(Math.max(hallStart, cs - 3 - st.sM) / bay), k1 = Math.floor(Math.min(hallEnd, cs + CHUNK + 3 - st.sM) / bay)
    const postR = Math.min(8.45, A.cx + A.rx * 0.68), postL = Math.max(-8.45, A.cx - A.rx * 0.72)
    const lampY = Math.min(8.35, A.y0 + A.ry - 2.4)
    for (let k = k0; k <= k1; k++) {
      const ds = k * bay
      if (!owns(ds)) continue
      const z = Z(ds)
      let prev = archP(A, 0.04)
      for (let i = 1; i <= 12; i++) {
        const p = archP(A, 0.04 + (PI - 0.08) * (i / 12))
        S(M.settlement, rodGeo([prev.x, prev.y, z], [p.x, p.y, z], 0.11, 5, steelC))
        prev = p
      }
      for (const cx of [postR, postL]) {
        const topY = archY(A, cx) - 0.12
        S(M.settlement, boxGeo(0.26, topY - P.y, 0.26, { x: cx, y: (topY + P.y) / 2, z, c: steelC }))
        S(M.concreteDark, boxGeo(0.42, 0.28, 0.42, { x: cx, y: P.y + 0.14, z }))
        S(M.settlement, boxGeo(0.62, 0.16, 0.62, { x: cx, y: topY - 0.06, z, c: steelC }))
      }
      if ((k + 100) % 2 === 0) {
        for (const lx of [4.15, 7.25]) {
          const ceilY = archY(A, lx) - 0.15
          if (ceilY - lampY < 0.3) continue
          S(M.settlement, rodGeo([lx, ceilY, z], [lx, lampY + 0.05, z], 0.026, 5, steelC))
          S(M.settlement, boxGeo(1.05, 0.09, 0.32, { x: lx, y: lampY, z, c: steelC }))
          G(M.lampWarm, boxGeo(0.86, 0.028, 0.2, { x: lx, y: lampY - 0.06, z }))
        }
      }
    }
    roofAt = (x) => archY(A, x) - 0.15
    const big = HS.type === 'arch' && A.ry >= 7.2
    hangY = HS.type === 'arch' ? (metro ? 5.15 : 4.95) : 5.25
    signW = big ? 2.75 : 2.5; signH = big ? 1.85 : 1.65
    boardY = hangY + (big ? 0.8 : 0.72)
  } else if (HS.type === 'flat' || HS.type === 'wave') {
    const wave = HS.type === 'wave'
    const yTop = HS.yTop ?? 4.45, xc = HS.cx ?? 5.55, hw = (HS.w ?? 6.6) / 2
    const cStart = HS.start ?? (rank === 'hbf' || metro ? -6 : 12)
    const cEnd = HS.end ?? (rank === 'hbf' || metro ? pl + 2 : pl - 12)
    const colStep = HS.colStep ?? 28, cols = HS.cols || [3.0, 8.25]
    const k = wave ? 0.9 / (hw * hw) : 0
    const wY = (x) => yTop + k * (x - xc) * (x - xc)
    roofAt = (x) => wY(x) - 0.15
    hangY = yTop - (HS.yTop && HS.yTop > 4.7 ? 0.82 : 0.74)
    boardY = yTop - 0.92
    signW = metro || rank === 'hbf' ? 2.4 : 2.2; signH = metro || rank === 'hbf' ? 1.65 : 1.5
    if (wave) { signW = 2.2; signH = 1.5 }
    const sc = seg(cStart, cEnd, 0)
    if (sc) {
      const zc = sc.z, len = sc.len
      if (wave) {
        const strips = Math.max(5, Math.round((hw * 2) / 1.9) | 1)
        const sw = (hw * 2) / strips
        for (let i = 0; i < strips; i++) {
          const xm = -hw + (i + 0.5) * sw
          S(M.settlement, boxGeo(sw + 0.08, 0.2, len, { x: xc + xm, y: wY(xc + xm), z: zc, rz: Math.atan(2 * k * xm), c: HS.roofC || '#e6e8e9' }))
        }
        if (HS.glassTop) for (let i = 0; i < strips; i++) {
          const xm = -hw + (i + 0.5) * sw
          G(M.shedGlass, boxGeo(sw * 0.86, 0.06, len * 0.98, { x: xc + xm, y: wY(xc + xm) + 0.14, z: zc, rz: Math.atan(2 * k * xm) }))
        }
      } else {
        S(M.settlement, boxGeo(hw * 2, 0.2, len, { x: xc, y: yTop, z: zc, c: HS.roofC || '#3f464c' }))
        if (HS.glassTop !== false) G(M.shedGlass, boxGeo(hw * 2 + 0.2, 0.07, len, { x: xc, y: yTop + 0.16, z: zc }))
      }
      if (!wave || !HS.colorful) {
        for (const sx of [-1, 1]) {
          S(M.settlement, boxGeo(0.22, 0.36, len, { x: xc + sx * (hw - 0.06), y: wY(xc + sx * (hw - 0.06)) - 0.14, z: zc, c: HS.steel || '#9aa2a5' }))
        }
      } else {
        // Uelzen: bunte Traufkante statt Stahlbinde
        S(M.settlement, boxGeo(0.24, 0.32, len, { x: xc - hw + 0.06, y: wY(xc - hw + 0.06) - 0.12, z: zc, c: HS.steel || '#e8d9b8' }))
        S(M.settlement, boxGeo(0.24, 0.32, len, { x: xc + hw - 0.06, y: wY(xc + hw - 0.06) - 0.12, z: zc, c: '#d9633a' }))
      }
      if (HS.lamp !== false) {
        if (HS.wideLamp) {
          for (const lx of [xc - hw * 0.55, xc, xc + hw * 0.55]) G(M.lampWarm, boxGeo(0.55, 0.035, len * 0.9, { x: lx, y: wY(lx) - 0.13, z: zc }))
        } else G(M.lampWarm, boxGeo(0.5, 0.035, len * (wave ? 0.92 : 0.86), { x: xc, y: wY(xc) - 0.13, z: zc }))
      }
    }
    for (let ds = cStart + colStep * 0.45; ds < cEnd; ds += colStep) {
      if (!owns(ds)) continue
      const z = Z(ds)
      cols.forEach((cx, ci) => {
        const topY = wY(cx) - 0.12
        if (HS.colorful) {
          const cc = HUNDERT_COLS[(Math.round(ds / colStep) * 2 + ci * 3 + 40) % HUNDERT_COLS.length]
          S(M.settlement, cylGeo(0.24, 0.3, topY - P.y, 10, { x: cx, y: (topY + P.y) / 2, z, c: cc }))
          S(M.concreteDark, boxGeo(0.6, 0.3, 0.6, { x: cx, y: P.y + 0.15, z }))
          S(M.settlement, colorize(new THREE.SphereGeometry(0.3, 10, 8).translate(cx, topY + 0.18, z), '#dfb03a'))
        } else {
          S(M.settlement, boxGeo(0.24, topY - P.y - 0.06, 0.24, { x: cx, y: (topY + P.y) / 2, z, c: HS.steel || '#7f8a8e' }))
          S(M.concreteDark, boxGeo(0.42, 0.28, 0.42, { x: cx, y: P.y + 0.14, z }))
        }
      })
    }
  } else if (!halt) {
    // Rückfall für Nicht-Halte ohne Hallenangabe: schlichtes Flachdach
    const yTop = 4.45, cStart = 12, cEnd = pl - 12
    const sc = seg(cStart, cEnd, 0)
    if (sc) {
      S(M.stationRoof, boxGeo(6.6, 0.2, sc.len, { x: 5.55, y: yTop, z: sc.z }))
      G(M.shedGlass, boxGeo(6.8, 0.07, sc.len, { x: 5.55, y: yTop + 0.16, z: sc.z }))
      G(M.lampWarm, boxGeo(0.5, 0.035, sc.len * 0.86, { x: 5.55, y: yTop - 0.13, z: sc.z }))
    }
    for (let ds = cStart + 12; ds < cEnd; ds += 28) {
      if (!owns(ds)) continue
      for (const cx of [3.0, 8.25]) {
        S(M.shedSteel, boxGeo(0.24, yTop - P.y, 0.24, { x: cx, y: (yTop + P.y) / 2, z: Z(ds) }))
        S(M.concreteDark, boxGeo(0.42, 0.28, 0.42, { x: cx, y: P.y + 0.14, z: Z(ds) }))
      }
    }
  }

  // Haltepunkt: kleiner Glasunterstand mit Bank
  if (HS.type === 'small' && owns(60)) {
    const z = Z(60)
    S(M.shedSteel, boxGeo(3.6, 0.16, 11, { x: 6.15, y: 3.15, z }))
    G(M.shedGlass, boxGeo(3.8, 0.06, 11.2, { x: 6.15, y: 3.26, z }))
    for (const dz of [-5, 0, 5]) {
      S(M.shedSteel, boxGeo(0.13, 2.6, 0.13, { x: 4.55, y: P.y + 1.3, z: z + dz }))
      S(M.shedSteel, boxGeo(0.13, 2.6, 0.13, { x: 7.75, y: P.y + 1.3, z: z + dz }))
    }
    G(M.shedGlass, boxGeo(0.06, 2.2, 10.4, { x: 7.86, y: P.y + 1.15, z }))
    G(M.lampWarm, boxGeo(0.4, 0.035, 4, { x: 6.15, y: 3.04, z }))
    S(M.benchWood, boxGeo(0.5, 0.08, 2.1, { x: 7.5, y: P.y + 0.48, z }))
    for (const dz of [-0.85, 0.85]) S(M.benchMetal, boxGeo(0.46, 0.44, 0.07, { x: 7.5, y: P.y + 0.23, z: z + dz }))
    S(M.benchWood, boxGeo(0.08, 0.48, 2.1, { x: 7.76, y: P.y + 0.78, z, rz: -0.1 }))
  }

  // ---------- Empfangsgebäude ----------
  addBuilding(S, G, M, kit, st, style, P, Z, seg, owns, off)

  // ---------- Hängeschilder ----------
  if (!halt) {
    const step = (hallKind === 'arch' || hallKind === 'vault') ? 84 : 96
    const y = hangY
    for (let ds = 4; ds < pl - 6; ds += step) {
      if (!owns(ds)) continue
      const z = Z(ds), x = 5.35
      S(M.stationRoof, boxGeo(signW + 0.16, signH + 0.12, 0.01, { x, y, z }))
      for (const dx of [-signW * 0.38, signW * 0.38]) {
        const top = roofAt(x + dx)
        S(M.shedSteel, rodGeo([x + dx, y + signH / 2, z], [x + dx, Math.max(y + signH / 2 + 0.05, top), z], 0.022, 4))
      }
      addDoubleFacedSign(glass, sm.hangingSign, signW, signH, x, y, z, 'z')
    }
  }

  // ---------- Abfahrtstafeln ----------
  {
    const bigHall = hallKind === 'arch' || hallKind === 'vault'
    const list = halt ? [38] : bigHall ? [26, Math.round(pl * 0.48), Math.round(pl * 0.82)] : [24, Math.round(pl * 0.58)]
    for (const ds of list) {
      if (!owns(ds)) continue
      const z = Z(ds)
      if (halt) {
        S(M.signPost, boxGeo(0.09, 2.6, 0.09, { x: 3.75, y: P.y + 1.3, z }))
        S(M.stationRoof, boxGeo(1.5, 1.75, 0.012, { x: 3.75, y: 2.35, z }))
        addDoubleFacedSign(glass, kit.mats.board, 1.36, 1.6, 3.75, 2.35, z, 'z')
      } else {
        const x = 6.25, y = boardY, w = bigHall ? 2.75 : 2.2, h = bigHall ? 1.85 : 1.5
        S(M.stationRoof, boxGeo(w + 0.14, h + 0.14, 0.012, { x, y, z }))
        for (const dx of [-w * 0.42, w * 0.42]) S(M.shedSteel, rodGeo([x + dx, y + h / 2, z], [x + dx, roofAt(x + dx), z], 0.03, 4))
        addDoubleFacedSign(glass, kit.mats.board, w, h, x, y, z, 'z')
      }
    }
  }

  // ---------- Uhren ----------
  {
    const bigHall = hallKind === 'arch' || hallKind === 'vault'
    const list = halt ? [52] : bigHall ? [8, 104, 200, 296, 392] : [10, Math.round(pl * 0.5)]
    for (const ds of list) {
      if (ds > platEnd - 8 || !owns(ds)) continue
      const z = Z(ds), x = halt ? 4.3 : 4.6, y = halt ? 3.05 : hangY + 0.15
      if (halt) {
        S(M.signPost, boxGeo(0.08, 2.75, 0.08, { x, y: P.y + 1.35, z }))
      } else {
        S(M.stationRoof, new THREE.CylinderGeometry(0.56, 0.56, 0.16, 22).rotateX(PI / 2).translate(x, y, z))
        S(M.shedSteel, rodGeo([x, y + 0.5, z], [x, roofAt(x), z], 0.026, 4))
      }
      const face = new THREE.CircleGeometry(halt ? 0.4 : 0.5, 28)
      G(kit.mats.clock, face.clone().rotateY(PI).translate(x, y, z - 0.085))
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
        S(M.stationRoof, boxGeo(0.012, h + 0.08, w + 0.08, { x, y, z }))
        addDoubleFacedSign(glass, sm.platformSign, w, h, x, y, z, 'x')
      }
    }
    if (!halt) {
      for (let ds = Math.round(platStart + 12 + step / 2); ds < platEnd - 12; ds += step) {
        if (!owns(ds)) continue
        const z = Z(ds)
        S(M.signPost, boxGeo(0.09, 2.85, 0.09, { x: 3.6, y: P.y + 1.42, z }))
        S(M.stationRoof, boxGeo(0.012, 0.78, 2.38, { x: 3.55, y: 3.12, z }))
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

  // ---------- Fahrkartenautomaten, Info-Vitrinen, Pflanzkübel, Fahrradständer ----------
  if (!halt) {
    const machineDs = metro ? [30, 118, Math.round(pl * 0.62)] : rank === 'hbf' ? [26, Math.round(pl * 0.55)] : [24]
    for (const ds of machineDs) {
      for (const side of (metro || rank === 'hbf') ? [1, -1] : [1]) {
        const mds = side > 0 ? ds : ds + 22
        if (mds > platEnd - 8 || !owns(mds)) continue
        const z = Z(mds), x = side * 8.05, y = P.y
        S(M.concreteDark, boxGeo(1.02, 0.12, 0.62, { x, y: y + 0.06, z }))
        S(M.ticketMachine, boxGeo(0.92, 1.92, 0.5, { x, y: y + 1.08, z }))
        S(M.steelLight, boxGeo(0.98, 0.1, 0.56, { x, y: y + 2.08, z }))
        const fy = side > 0 ? -PI / 2 : PI / 2
        G(M.stationGlass, planeGeo(0.56, 0.42, { x: x - side * 0.26, y: y + 1.52, z, ry: fy }))
        S(M.lampCool, boxGeo(0.03, 0.06, 0.5, { x: x - side * 0.28, y: y + 2.0, z }))
        for (let b = 0; b < 3; b++) G(M.stationGlass, planeGeo(0.5, 0.075, { x: x - side * 0.27, y: y + 1.02 - b * 0.14, z, ry: fy }))
        S(M.steelLight, boxGeo(0.06, 0.2, 0.34, { x: x - side * 0.3, y: y + 0.52, z }))
      }
    }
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
  // Fahrradständer am Bahnsteigende (große Bahnhöfe, beide Seiten)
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
