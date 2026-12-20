// Gebäude und Siedlungen: Häuser, Blöcke, Hochhäuser, Kirchen, Schulen, Hallen,
// Höfe und Wahrzeichen bekannter Städte. Alles prozedural, regional verschieden.
import * as THREE from 'three'
import { arcPoint, boxGeo, rodGeo, planeGeo, triGeo, cylGeo, mergeAll, colorize } from '../geometry.js'
import { terrainY } from './surface.js'
import { worldAtSD, waterInfluence } from './plan.js'
import { clamp, hash, mulberry32, shadeHex, lerpHex } from './noise.js'

const CELL_S = 21, CELL_D = 19

const STYLES = {
  brick: { walls: ['#8f4a3b', '#a05643', '#7c4236', '#b06a52', '#c9b9a6', '#e6dcc9', '#9a5b47'], roofs: ['#5a3c35', '#6f4437', '#4a403d', '#7d4a3c'], trim: '#e9e2d4' },
  timber: { walls: ['#e8dfcf', '#dbcbb3', '#d2bea2', '#efe9dd', '#c8b79c'], roofs: ['#6f4437', '#82493a', '#554c48', '#7d5a48', '#4a4441'], trim: '#5b4031' },
  plaster: { walls: ['#efe7d6', '#e6d8bf', '#e9dcc4', '#dcc9a8', '#f2ede2', '#d9c8ae', '#c9d0c4'], roofs: ['#7a4a3c', '#8a5644', '#5b4a42', '#6b3f35', '#4e4845'], trim: '#f6f1e6' },
  city: { walls: ['#cfc7ba', '#b8b0a5', '#a9a39a', '#dad3c7', '#9c8f82', '#c2b8ab'], roofs: ['#4a4d50', '#3d4144', '#56595b', '#464240'], trim: '#8f867b' },
  chalet: { walls: ['#f0e9dc', '#e6d9c3', '#d9c6aa', '#f4efe6', '#c9a882'], roofs: ['#5c4436', '#6a4b39', '#4d4038', '#7a5841'], trim: '#6b4a35' },
}
const BLOCK_WALLS = ['#d7d1c6', '#c3bbaf', '#b6b1a8', '#ded8cc', '#a99a8b', '#c8c2b8', '#9fa3a3', '#cfc2b0', '#b4bcc2']
const BLOCK_ROOFS = ['#4a4d50', '#3d4144', '#56595b', '#3a3d40']
const GLASS = ['#3c5a70', '#2f4a5f', '#48687d', '#365268', '#54738a']
const WIN_DARK = '#263a49', WIN_WARM = '#e8c27a', WIN_LIT = '#fff0c0'

const box = (w, h, d, opts) => boxGeo(w, h, d, opts)

// ---------- Bausteine ----------
function addFoundation(solid, M, mat4, w, dp, gMin, gMax) {
  const h = Math.max(0.5, gMax - gMin + 1.3)
  const g = box(w + 0.25, h, dp + 0.25, { y: (gMin - 0.8 + gMax + 0.5) / 2, c: '#8d877c' })
  g.applyMatrix4(mat4); solid.add(M.settlement, g)
}

function addWindows(solid, M, mat4, { w, dp, h, floors, front = true, sides = true, warm = 0.06, band = false }) {
  const rows = Math.max(1, floors)
  const rowH = Math.min(3.1, (h - 1.3) / rows)
  for (let r = 0; r < rows; r++) {
    const y = 1.55 + r * rowH + rowH * 0.26
    if (y + 0.75 > h - 0.35) continue
    if (band) {
      // durchgehendes Fensterband (Büro/Plattenbau)
      const c = hash(r * 7.3 + w * 0.31) < warm ? WIN_WARM : WIN_DARK
      for (const sz of [-1, 1]) {
        const g = planeGeo(w * 0.84, 1.25, { x: 0, y, z: sz * (dp / 2 + 0.045), ry: sz > 0 ? 0 : Math.PI, c })
        g.applyMatrix4(mat4); solid.add(M.settlementWindows, g)
      }
      for (const sx of [-1, 1]) {
        const g = planeGeo(dp * 0.78, 1.25, { x: sx * (w / 2 + 0.045), y, z: 0, ry: sx > 0 ? Math.PI / 2 : -Math.PI / 2, c: WIN_DARK })
        g.applyMatrix4(mat4); solid.add(M.settlementWindows, g)
      }
      continue
    }
    const cols = Math.max(1, Math.floor((w - 1.6) / 3.0))
    for (let cI = 0; cI < cols; cI++) {
      const x = -w / 2 + (cI + 0.5) * (w / cols)
      const lit = hash(r * 13.1 + cI * 7.7 + w) < warm ? WIN_WARM : (hash(r + cI * 3.1) < 0.05 ? WIN_LIT : WIN_DARK)
      if (front) for (const sz of [-1, 1]) {
        const g = planeGeo(0.92, 1.2, { x, y, z: sz * (dp / 2 + 0.045), ry: sz > 0 ? 0 : Math.PI, c: lit })
        g.applyMatrix4(mat4); solid.add(M.settlementWindows, g)
      }
    }
    if (sides) {
      const colsD = Math.max(1, Math.floor((dp - 1.6) / 3.1))
      for (let cI = 0; cI < colsD; cI++) {
        const z = -dp / 2 + (cI + 0.5) * (dp / colsD)
        const lit = hash(r * 5.1 + cI * 9.7 + dp) < warm ? WIN_WARM : WIN_DARK
        for (const sx of [-1, 1]) {
          const g = planeGeo(0.92, 1.2, { x: sx * (w / 2 + 0.045), y, z, ry: sx > 0 ? Math.PI / 2 : -Math.PI / 2, c: lit })
          g.applyMatrix4(mat4); solid.add(M.settlementWindows, g)
        }
      }
    }
  }
}

function addHouse(solid, M, mat4, rr, o) {
  const { w, dp, h, floors, wall, roof, style } = o
  const hw = w / 2, hd = dp / 2
  const rh = 1.9 + rr() * 1.5
  const add = (mat, g) => { g.applyMatrix4(mat4); solid.add(mat, g) }
  add(M.settlement, box(w, h + 0.5, dp, { y: h / 2 - 0.15, c: wall }))
  // Dach
  const slopeLen = Math.hypot(hw + 0.45, rh + 0.3)
  const ang = Math.atan2(rh, hw)
  add(M.settlement, box(slopeLen, 0.17, dp + 0.85, { x: -hw / 2, y: h + rh / 2 + 0.04, rz: ang, c: roof }))
  add(M.settlement, box(slopeLen, 0.17, dp + 0.85, { x: hw / 2, y: h + rh / 2 + 0.04, rz: -ang, c: roof }))
  add(M.settlement, box(0.2, 0.17, dp + 0.9, { y: h + rh + 0.04, c: roof }))
  add(M.settlement, triGeo([-hw, h, -hd], [hw, h, -hd], [0, h + rh, -hd], wall))
  add(M.settlement, triGeo([hw, h, hd], [-hw, h, hd], [0, h + rh, hd], wall))
  add(M.settlement, box(0.55, 1.25, 0.55, { x: w * 0.22, y: h + rh * 0.72 + 0.55, z: dp * 0.16, c: '#8a7a6c' }))
  // Fachwerk (Mitteldeutschland)
  if (style === 'timber') {
    const tc = o.trim || '#5b4031'
    for (const sz of [-1, 1]) {
      add(M.settlement, box(w + 0.08, 0.16, 0.1, { y: Math.min(h - 0.25, 2.95), z: sz * (hd + 0.04), c: tc }))
      for (const fx of [-hw * 0.72, 0, hw * 0.72]) add(M.settlement, box(0.14, h - 0.2, 0.1, { x: fx, y: h / 2, z: sz * (hd + 0.04), c: tc }))
      add(M.settlement, box(Math.min(2.4, w * 0.32), 0.14, 0.1, { x: -hw * 0.4, y: h * 0.5, z: sz * (hd + 0.05), rz: 0.72, c: tc }))
      add(M.settlement, box(Math.min(2.4, w * 0.32), 0.14, 0.1, { x: hw * 0.4, y: h * 0.5, z: sz * (hd + 0.05), rz: -0.72, c: tc }))
    }
  }
  // Chalet: breiter Dachüberstand + Holzbrüstung
  if (style === 'chalet') {
    add(M.settlement, box(w * 0.94, 0.16, 0.5, { y: h * 0.52, z: hd + 0.36, c: '#7a5538' }))
    add(M.settlement, box(w * 0.94, 0.14, 0.42, { y: h * 0.52 + 0.72, z: hd + 0.32, c: '#7a5538' }))
    add(M.settlement, box(0.12, 0.8, 0.12, { x: -w * 0.4, y: h * 0.52 + 0.38, z: hd + 0.38, c: '#6b4a35' }))
    add(M.settlement, box(0.12, 0.8, 0.12, { x: w * 0.4, y: h * 0.52 + 0.38, z: hd + 0.38, c: '#6b4a35' }))
  }
  // Tür
  add(M.settlementWindows, planeGeo(1.0, 2.05, { x: -w * 0.18, y: 1.05, z: hd + 0.05, c: '#3c3028' }))
  addWindows(solid, M, mat4, { w, dp, h, floors: floors || 1, warm: 0.07, sides: w < 9 })
  // Schornsteinrauch-freier Kamin oben
  add(M.settlement, box(0.4, 0.4, 0.4, { x: -w * 0.2, y: h + rh * 0.78 + 0.42, z: -dp * 0.1, c: '#7b6c60' }))
}

function addRowHouse(solid, M, mat4, rr, o) { addHouse(solid, M, mat4, rr, { ...o, w: o.w * 0.82, dp: o.dp, h: o.h + 1.2, floors: 3 }) }

function addBlock(solid, M, mat4, rr, o) {
  const { w, dp, h, wall, roof, floors, band } = o
  const add = (mat, g) => { g.applyMatrix4(mat4); solid.add(mat, g) }
  add(M.settlement, box(w, h + 0.5, dp, { y: h / 2 - 0.1, c: wall }))
  add(M.settlement, box(w + 0.5, 0.32, dp + 0.5, { y: h + 0.16, c: roof }))
  add(M.settlement, box(w + 0.14, 0.42, dp + 0.14, { y: Math.min(3.1, h * 0.35), c: shadeHex(wall, 0.86) }))
  const units = 1 + Math.floor(rr() * 3)
  for (let i = 0; i < units; i++) {
    add(M.settlement, box(2.2 + rr() * 2.4, 0.85 + rr() * 1.1, 2.0 + rr() * 2.2, { x: (rr() - 0.5) * w * 0.55, y: h + 0.72, z: (rr() - 0.5) * dp * 0.45, c: '#8c8f8f' }))
  }
  // Staffelgeschoss / Dachterrasse
  if (rr() < 0.45 && w > 13) add(M.settlement, box(w * 0.42, 2.4, dp * 0.44, { x: w * 0.2, y: h + 1.5, z: -dp * 0.12, c: shadeHex(wall, 0.95) }))
  addWindows(solid, M, mat4, { w, dp, h, floors, warm: 0.1, band: band || floors >= 5 })
  // Ladenzone / Eingang
  if (rr() < 0.6) add(M.settlementWindows, planeGeo(w * 0.55, 2.2, { x: 0, y: 1.35, z: dp / 2 + 0.06, c: '#31485a' }))
}

function addTower(solid, M, mat4, rr, o) {
  const { w, dp, h, wall, glass } = o
  const add = (mat, g) => { g.applyMatrix4(mat4); solid.add(mat, g) }
  add(M.settlement, box(w, h, dp, { y: h / 2 - 0.2, c: wall }))
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) add(M.settlement, box(1.1, h + 0.6, 1.1, { x: sx * (w / 2 - 0.3), y: h / 2, z: sz * (dp / 2 - 0.3), c: wall }))
  // Glasflächen über die volle Höhe (leicht vor der Wand)
  for (const sz of [-1, 1]) add(M.settlementWindows, planeGeo(w * 0.9, h * 0.92, { x: 0, y: h * 0.5, z: sz * (dp / 2 + 0.06), ry: sz > 0 ? 0 : Math.PI, c: glass }))
  for (const sx of [-1, 1]) add(M.settlementWindows, planeGeo(dp * 0.9, h * 0.92, { x: sx * (w / 2 + 0.06), y: h * 0.5, z: 0, ry: sx > 0 ? Math.PI / 2 : -Math.PI / 2, c: glass }))
  // Geschossbänder
  const bands = Math.min(14, Math.floor(h / 6))
  for (let i = 1; i <= bands; i++) add(M.settlement, box(w + 0.24, 0.34, dp + 0.24, { y: (h * 0.92 * i) / (bands + 1), c: shadeHex(wall, 0.82) }))
  add(M.settlement, box(w + 0.6, 0.6, dp + 0.6, { y: h + 0.15, c: '#5a5f63' }))
  add(M.settlement, box(w * 0.34, 2.2, dp * 0.34, { y: h + 1.4, c: '#6d7276' }))
  add(M.settlement, rodGeo([0, h + 2.4, 0], [0, h + 2.4 + 9 + rr() * 9, 0], 0.16, 6, '#c9ced2'))
}

function addChurch(solid, M, mat4, rr, o) {
  const { wall, roof, style, towerH = 20 } = o
  const add = (mat, g) => { g.applyMatrix4(mat4); solid.add(mat, g) }
  // Schiff
  add(M.settlement, box(9.5, 8.2, 19, { y: 3.9, c: wall }))
  const hw = 4.75, rh = 3.4, hd = 9.5, ang = Math.atan2(rh, hw), sl = Math.hypot(hw + 0.5, rh + 0.35)
  add(M.settlement, box(sl, 0.22, 19.8, { x: -hw / 2, y: 8.2 + rh / 2, rz: ang, c: roof }))
  add(M.settlement, box(sl, 0.22, 19.8, { x: hw / 2, y: 8.2 + rh / 2, rz: -ang, c: roof }))
  add(M.settlement, triGeo([-hw, 8.1, -hd], [-hw, 8.1, hd], [0, 8.2 + rh, hd], wall))
  add(M.settlement, triGeo([-hw, 8.1, hd], [0, 8.2 + rh, hd], [0, 8.2 + rh, -hd], wall))
  add(M.settlement, triGeo([hw, 8.1, hd], [hw, 8.1, -hd], [0, 8.2 + rh, -hd], wall))
  add(M.settlement, triGeo([hw, 8.1, -hd], [0, 8.2 + rh, -hd], [0, 8.2 + rh, hd], wall))
  // hohe Fenster
  for (let i = -3; i <= 3; i++) {
    const z = i * 2.6
    for (const sx of [-1, 1]) add(M.settlementWindows, planeGeo(1.0, 3.2, { x: sx * (4.75 + 0.05), y: 4.4, z, ry: sx > 0 ? Math.PI / 2 : -Math.PI / 2, c: '#2b3f52' }))
  }
  // Turm
  const tw = 5.2, th = towerH
  add(M.settlement, box(tw, th, tw, { y: th / 2, z: -hd - 1.4, c: wall }))
  add(M.settlement, box(tw + 0.5, 0.5, tw + 0.5, { y: th + 0.2, z: -hd - 1.4, c: shadeHex(wall, 0.88) }))
  add(M.settlementWindows, planeGeo(1.9, 2.6, { x: 0, y: th - 2.2, z: -hd - 1.4 + tw / 2 + 0.05, c: '#233648' }))
  add(M.settlementWindows, planeGeo(0.9, 1.5, { x: tw / 2 + 0.05, y: th - 2.4, z: -hd - 1.4, ry: Math.PI / 2, c: '#233648' }))
  const zT = -hd - 1.4
  if (style === 'plaster' || style === 'chalet') {
    // Zwiebelturm (Süddeutschland)
    const dome = new THREE.SphereGeometry(2.4, 12, 9); dome.scale(1, 1.15, 1); dome.translate(0, th + 1.9, zT); colorize(dome, '#5f8f7c'); add(M.settlement, dome)
    add(M.settlement, cylGeo(0.12, 0.9, 2.6, 8, { y: th + 4.7, z: zT, c: '#5f8f7c' }))
  } else {
    add(M.settlement, cylGeo(0.05, 3.3, 8.5, 4, { y: th + 4.5, z: zT, ry: Math.PI / 4, c: roof }))
  }
  add(M.settlement, rodGeo([0, th + (style === 'plaster' || style === 'chalet' ? 4.6 : 8.8), zT], [0, th + (style === 'plaster' || style === 'chalet' ? 6.4 : 10.6), zT], 0.09, 5, '#c8a240'))
  add(M.settlement, box(0.9, 0.12, 0.12, { y: th + (style === 'plaster' || style === 'chalet' ? 5.6 : 9.8), z: zT, c: '#c8a240' }))
}

function addHall(solid, M, mat4, rr, o) {
  const { w, dp, h, wall, roof } = o
  const add = (mat, g) => { g.applyMatrix4(mat4); solid.add(mat, g) }
  add(M.settlement, box(w, h + 0.5, dp, { y: h / 2 - 0.1, c: wall }))
  // Sägezahndach
  const teeth = Math.max(2, Math.floor(w / 7))
  for (let i = 0; i < teeth; i++) {
    const x = -w / 2 + (i + 0.5) * (w / teeth)
    add(M.settlement, box(w / teeth + 0.2, 0.2, dp + 0.4, { x, y: h + 1.1, rz: 0.0, c: roof }))
    add(M.settlement, box(0.24, 2.3, dp + 0.4, { x: x - w / teeth / 2 + 0.1, y: h + 1.25, c: wall }))
  }
  add(M.settlementWindows, planeGeo(w * 0.7, 1.6, { y: h * 0.68, z: dp / 2 + 0.05, c: '#33495b' }))
  add(M.settlement, box(3.6, 2.6, dp * 0.5, { x: -w * 0.36, y: 1.3, z: -dp * 0.2, c: shadeHex(wall, 0.82) }))
  if (rr() < 0.45) add(M.settlement, rodGeo([w * 0.38, 0, -dp * 0.25], [w * 0.38, h + 15 + rr() * 7, -dp * 0.25], 0.72, 8, '#9b9188'))
}

function addSchool(solid, M, mat4, rr, o) {
  const { w, dp, h, wall, roof, trims } = o
  const add = (mat, g) => { g.applyMatrix4(mat4); solid.add(mat, g) }
  add(M.settlement, box(w, h + 0.4, dp, { y: h / 2, c: wall }))
  add(M.settlement, box(w + 0.5, 0.4, dp + 0.5, { y: h + 0.2, c: roof }))
  add(M.settlement, box(w * 0.3, h * 0.55, dp + 0.3, { x: w * 0.1, y: h * 0.72, c: trims || shadeHex(wall, 0.9) }))
  addWindows(solid, M, mat4, { w, dp, h, floors: 2, warm: 0.05, band: true })
}

function addShop(solid, M, mat4, rr, o) {
  const { w, dp, h, wall, roof } = o
  const add = (mat, g) => { g.applyMatrix4(mat4); solid.add(mat, g) }
  add(M.settlement, box(w, h + 0.5, dp, { y: h / 2, c: wall }))
  add(M.settlement, box(w + 0.4, 0.3, dp + 0.4, { y: h + 0.15, c: roof }))
  add(M.settlementWindows, planeGeo(w * 0.82, 2.5, { y: 1.6, z: dp / 2 + 0.05, c: '#3b586d' }))
  add(M.settlement, box(w * 0.7, 0.75, 0.22, { y: h + 0.7, z: dp / 2 - 0.6, c: ['#d83a2e', '#2b6cb0', '#e0a21a', '#2f8f5b'][Math.floor(rr() * 4)] }))
}

function addFarm(solid, M, mat4, rr, o, bags, bagCtx) {
  const add = (mat, g) => { g.applyMatrix4(mat4); solid.add(mat, g) }
  const S = STYLES[o.style] || STYLES.plaster
  const wall = S.walls[Math.floor(rr() * S.walls.length)], roof = S.roofs[Math.floor(rr() * S.roofs.length)]
  // Bauernhaus
  addHouse(solid, M, mat4, rr, { w: 9.5, dp: 7.5, h: 5.2, floors: 2, wall, roof, style: o.style, trim: S.trim })
  // Scheune (großes Giebeldach)
  const bx = 11.5
  add(M.settlement, box(15, 6.2, 9.5, { x: bx, y: 3.0, c: '#7a5a44' }))
  const hw = 7.5, rh = 3.6, sl = Math.hypot(hw + 0.6, rh + 0.3), ang = Math.atan2(rh, hw)
  add(M.settlement, box(sl, 0.22, 10.3, { x: bx - hw / 2 + 0.1, y: 6.2 + rh / 2, rz: ang, c: roof }))
  add(M.settlement, box(sl, 0.22, 10.3, { x: bx + hw / 2 - 0.1, y: 6.2 + rh / 2, rz: -ang, c: roof }))
  add(M.settlement, triGeo([bx - hw, 6.1, -4.75], [bx + hw, 6.1, -4.75], [bx, 6.2 + rh, -4.75], '#7a5a44'))
  add(M.settlement, triGeo([bx + hw, 6.1, 4.75], [bx - hw, 6.1, 4.75], [bx, 6.2 + rh, 4.75], '#7a5a44'))
  add(M.settlement, box(4.2, 4.4, 0.2, { x: bx - 3, y: 2.3, z: 4.85, c: '#4f3a2c' }))
  // Silo
  add(M.settlement, cylGeo(1.9, 1.9, 10, 12, { x: -bx * 0.62, y: 5, z: -7.5, c: '#c8c2b4' }))
  add(M.settlement, cylGeo(0.1, 2.1, 2.2, 12, { x: -bx * 0.62, y: 11.1, z: -7.5, c: '#737a7e' }))
}

function addLandmark(solid, M, mat4, rr, lm) {
  const add = (mat, g) => { g.applyMatrix4(mat4); solid.add(mat, g) }
  if (lm.type === 'tv') {
    // Fernsehturm: Betonschaft, Kanzel, Antenne
    add(M.settlement, cylGeo(2.6, 4.4, 70, 14, { y: 34, c: '#cfcbc2' }))
    add(M.settlementWindows, new THREE.CylinderGeometry(7.0, 5.4, 9.5, 20, 1).translate(0, 75, 0))
    add(M.settlement, new THREE.CylinderGeometry(7.4, 7.4, 1.2, 20).translate(0, 70.8, 0))
    add(M.settlement, new THREE.CylinderGeometry(5.8, 6.8, 1.6, 20).translate(0, 80.2, 0))
    add(M.settlement, cylGeo(0.35, 1.1, 28, 8, { y: 95, c: '#d8d4cc' }))
    add(M.settlement, cylGeo(0.12, 0.3, 16, 6, { y: 116, c: '#e2001a' }))
    add(M.settlement, box(18, 4.5, 12, { y: 2.2, x: 9, c: '#b9b3a8' }))
  } else if (lm.type === 'cathedral') {
    // Dom: zwei gotische Türme, Langhaus, Strebepfeiler
    const stone = '#8f8377', dark = '#6f655c', roof = '#4a4f45'
    add(M.settlement, box(30, 22, 72, { y: 11, c: stone }))
    const hw = 15, rh = 15, sl = Math.hypot(hw, rh), ang = Math.atan2(rh, hw)
    add(M.settlement, box(sl, 0.4, 74, { x: -hw / 2, y: 22 + rh / 2, rz: ang, c: roof }))
    add(M.settlement, box(sl, 0.4, 74, { x: hw / 2, y: 22 + rh / 2, rz: -ang, c: roof }))
    for (const z of [-20, -8, 6, 20]) for (const sx of [-1, 1]) add(M.settlement, box(2.6, 24, 3.6, { x: sx * 15.5, y: 12, z, c: dark }))
    for (let i = -5; i <= 5; i++) for (const sx of [-1, 1]) add(M.settlementWindows, planeGeo(2.4, 9.5, { x: sx * 15.05, y: 13, z: i * 6, ry: sx > 0 ? Math.PI / 2 : -Math.PI / 2, c: '#2b3a48' }))
    for (const sx of [-1, 1]) {
      const tx = sx * 11.5, tz = -42
      add(M.settlement, box(13, 52, 13, { x: tx, y: 26, z: tz, c: stone }))
      add(M.settlement, box(11.5, 40, 11.5, { x: tx, y: 72, z: tz, c: stone }))
      add(M.settlement, box(9, 22, 9, { x: tx, y: 103, z: tz, c: stone }))
      add(M.settlement, cylGeo(0.1, 5.4, 26, 4, { x: tx, y: 127, z: tz, ry: Math.PI / 4, c: '#5d6660' }))
      add(M.settlement, rodGeo([tx, 138, tz], [tx, 145, tz], 0.18, 5, '#c8a240'))
      for (const dz of [-2.2, 2.2]) add(M.settlementWindows, planeGeo(2.2, 17, { x: tx + sx * 13.0, y: 96, z: tz + dz, ry: sx > 0 ? Math.PI / 2 : -Math.PI / 2, c: '#27384a' }))
      add(M.settlementWindows, planeGeo(4.6, 22, { x: tx, y: 46, z: tz + 6.55, c: '#28394a' }))
    }
    add(M.settlementWindows, planeGeo(7, 14, { x: 0, y: 10, z: -36.05, ry: Math.PI, c: '#2a3b4c' }))
  } else if (lm.type === 'frauenkirche') {
    // Münchner Frauenkirche: zwei Türme mit Zwiebelkuppeln, rotes Ziegeldach
    const wall = '#c9a98e', roof = '#8a3f30', copper = '#5f8f7c'
    add(M.settlement, box(24, 24, 68, { y: 12, c: wall }))
    const hw = 12, rh = 14, sl = Math.hypot(hw, rh), ang = Math.atan2(rh, hw)
    add(M.settlement, box(sl, 0.5, 70, { x: -hw / 2, y: 24 + rh / 2, rz: ang, c: roof }))
    add(M.settlement, box(sl, 0.5, 70, { x: hw / 2, y: 24 + rh / 2, rz: -ang, c: roof }))
    for (let i = -5; i <= 5; i++) for (const sx of [-1, 1]) add(M.settlementWindows, planeGeo(2.0, 9.5, { x: sx * 12.05, y: 14, z: i * 6, ry: sx > 0 ? Math.PI / 2 : -Math.PI / 2, c: '#30404e' }))
    for (const sx of [-1, 1]) {
      const tx = sx * 7.6, tz = -36
      add(M.settlement, box(11, 42, 11, { x: tx, y: 21, z: tz, c: wall }))
      add(M.settlement, box(12.5, 1.4, 12.5, { x: tx, y: 42.5, z: tz, c: shadeHex(wall, 0.9) }))
      const dome = new THREE.SphereGeometry(5.6, 14, 10); dome.scale(1, 1.25, 1); dome.translate(tx, 47, tz)
      const domeGeo = dome.toNonIndexed(); { const n = domeGeo.attributes.position.count, arr = new Float32Array(n * 3); const c = new THREE.Color(copper); for (let k = 0; k < n; k++) { arr[k * 3] = c.r; arr[k * 3 + 1] = c.g; arr[k * 3 + 2] = c.b } domeGeo.setAttribute('color', new THREE.BufferAttribute(arr, 3)) }
      add(M.settlement, domeGeo)
      add(M.settlement, cylGeo(0.2, 1.6, 5, 10, { x: tx, y: 55.5, z: tz, c: copper }))
      add(M.settlement, rodGeo([tx, 57, tz], [tx, 62, tz], 0.14, 5, '#c8a240'))
      add(M.settlementWindows, planeGeo(2.6, 5.2, { x: tx + sx * 5.55, y: 34, z: tz, ry: sx > 0 ? Math.PI / 2 : -Math.PI / 2, c: '#2c3d4c' }))
      add(M.settlementWindows, planeGeo(2.6, 5.2, { x: tx, y: 34, z: tz + 5.55, c: '#2c3d4c' }))
    }
    add(M.settlementWindows, planeGeo(6, 13, { x: 0, y: 9, z: -34.05, ry: Math.PI, c: '#2a3b4c' }))
  } else if (lm.type === 'skyline') {
    // Frankfurter Bankenviertel: mehrere Glas-Türme
    const towers = [[0, -26, 16, 16, 150], [24, -8, 14, 14, 110], [-24, -10, 13, 13, 96], [8, -48, 15, 15, 185], [-14, -52, 12, 12, 128], [36, -44, 12, 12, 84]]
    for (let i = 0; i < towers.length; i++) {
      const [x, z, w, dp, h] = towers[i]
      const m = mat4.clone().multiply(new THREE.Matrix4().makeTranslation(x, 0, z))
      addTower(solid, M, m, rr, { w, dp, h, wall: ['#8e99a2', '#a7b0b6', '#6e7a84', '#b9c0c4'][i % 4], glass: GLASS[i % GLASS.length] })
    }
    add(M.settlement, box(60, 12, 40, { y: 6, x: 4, z: -6, c: '#b3aea4' }))
  } else if (lm.type === 'castle') {
    // Nürnberger Burg: Burgmauer, Bergfried, Palas auf einem Hügel
    const stone = '#b3a48e', dark = '#8c7e6c', roof = '#7a4a3c'
    add(M.settlement, box(46, 9, 9, { y: 4.5, z: 18, c: dark }))
    add(M.settlement, box(9, 9, 40, { y: 4.5, x: -22, z: -2, c: dark }))
    add(M.settlement, box(9, 9, 40, { y: 4.5, x: 22, z: -2, c: dark }))
    for (let i = -4; i <= 4; i++) { add(M.settlement, box(3.2, 2.6, 3.2, { x: i * 5.2, y: 10.2, z: 18, c: stone })); if (i % 2 === 0) add(M.settlement, box(3.2, 2.6, 3.2, { x: i * 5.2 + 2.6, y: 10.2, z: 18, c: stone })) }
    add(M.settlement, box(14, 24, 14, { y: 12, x: -6, z: 0, c: stone }))
    add(M.settlement, cylGeo(0.2, 9, 8, 4, { y: 28, x: -6, z: 0, ry: Math.PI / 4, c: roof }))
    add(M.settlement, box(22, 13, 10, { y: 6.5, x: 10, z: -6, c: stone }))
    const hw = 11, rh = 5, sl = Math.hypot(hw, rh), ang = Math.atan2(rh, hw)
    add(M.settlement, box(sl, 0.3, 11, { x: 10 - hw / 2, y: 13 + rh / 2, z: -6, rz: ang, c: roof }))
    add(M.settlement, box(sl, 0.3, 11, { x: 10 + hw / 2, y: 13 + rh / 2, z: -6, rz: -ang, c: roof }))
    for (let i = -1; i <= 1; i++) add(M.settlementWindows, planeGeo(1.8, 3.4, { x: 10 + i * 6, y: 8, z: -0.95, c: '#2c3c4a' }))
  }
}

// ---------- Siedlungsabschnitt bauen ----------
export function addSettlementChunk(solid, M, ctx, P, seedBase) {
  const { chunk, align, plan } = ctx
  const kappa = chunk.kappa, cs = chunk.start, pe = chunk.pose
  const sA = cs - 4, sB = cs + chunk.chunk + 4
  const toWorld = (lx, lz) => ({ x: pe.x + lx * Math.cos(pe.h) - lz * Math.sin(pe.h), z: pe.z + lx * Math.sin(pe.h) + lz * Math.cos(pe.h) })
  const groundAt = (s, d) => {
    const p = arcPoint(kappa, s - cs, d)
    const w = toWorld(p.x, p.z)
    return terrainY(plan, P, s, d, w.x, w.z)
  }
  const data = plan.chunkData(chunk.index)
  const styleProf = P.style || 'plaster'
  const S = STYLES[styleProf] || STYLES.plaster
  const lmList = data.landmarks

  // ---- Wahrzeichen ----
  for (const lm of lmList) {
    if (lm.sM < sA - 80 || lm.sM > sB + 80) continue
    const rr = mulberry32((lm.seed * 977 + 13) | 0)
    // Gelände unter dem gesamten Bauwerk (bis 80 × 80 m) abtasten, damit der Sockel
    // auch am Hang überall trägt und die Ränder nicht schweben.
    let gyMin = Infinity, gyMax = -Infinity
    for (const ds of [-36, -18, 0, 18, 36]) for (const dd of [-36, -18, 0, 18, 36]) {
      const g = groundAt(lm.sM + ds, lm.d + dd)
      gyMin = Math.min(gyMin, g); gyMax = Math.max(gyMax, g)
    }
    const p = arcPoint(kappa, lm.sM - cs, lm.d)
    const m = new THREE.Matrix4().makeRotationY(-p.h).setPosition(p.x, gyMax, p.z)
    const tmpBag = { add: (mat, g) => { g.applyMatrix4(m); solid.add(mat, g) } }
    addLandmark(tmpBag, M, new THREE.Matrix4(), rr, lm)
    addFoundation(solid, M, m, 84, 84, gyMin - 3, gyMax + 0.3)
  }

  for (const o of data.settlements) {
    if (o.kind === 'farm') {
      const rr = mulberry32((o.seed * 733 + chunk.index * 31 + 5) | 0)
      const gy = Math.min(groundAt(o.sC, o.dC), groundAt(o.sC + 10, o.dC), groundAt(o.sC - 10, o.dC), groundAt(o.sC, o.dC + 12), groundAt(o.sC, o.dC - 12))
      const gyMax = Math.max(groundAt(o.sC, o.dC), groundAt(o.sC + 10, o.dC), groundAt(o.sC - 10, o.dC), groundAt(o.sC, o.dC + 12), groundAt(o.sC, o.dC - 12))
      // In den Alpen keine Höfe auf hohen Lagen oder steilen Hängen
      if (P.hillAmp > 120 && (gyMax > 12 || gyMax - gy > 4.5)) continue
      const p = arcPoint(kappa, o.sC - cs, o.dC)
      const yaw = -p.h + (o.side < 0 ? Math.PI : 0) + (rr() - 0.5) * 0.25
      const m = new THREE.Matrix4().makeRotationY(yaw).setPosition(p.x, gyMax + 0.1, p.z)
      addFoundation(solid, M, m, 34, 26, gy - 1.5, gyMax + 0.1)
      addFarm(solid, M, m, rr, { style: styleProf }, null, null)
      continue
    }
    const i0 = Math.ceil((sA - o.sC) / CELL_S), i1 = Math.floor((sB - o.sC) / CELL_S)
    const jMax = Math.floor((o.Rd + 20) / CELL_D)
    for (let i = i0; i <= i1; i++) {
      for (let j = -jMax; j <= jMax; j++) {
        const sCell = o.sC + i * CELL_S, dCell = o.dC + j * CELL_D
        const ex = (sCell - o.sC) / o.Rs, ey = (dCell - o.dC) / o.Rd
        const e = ex * ex + ey * ey
        if (e > 1) continue
        if (sCell < align.leadIn - 40 || sCell > plan.total - 30) continue
        const ad = Math.abs(dCell)
        if (ad < 15 || ad > 440) continue
        // Bahnhofsgebäude und Vorplatz freihalten
        if (plan.inStationZone(sCell, 0) && ad < 34) continue
        // Wasser freihalten
        const wI = waterInfluence(plan, sCell, dCell)
        if (wI && wI.w > 0.12) continue
        // Wahrzeichen freihalten
        if (lmList.some(l => Math.abs(l.sM - sCell) < 54 && Math.abs(l.d - dCell) < 50)) continue
        const rr = mulberry32((hash(o.seed * 3.7 + i * 12.9898 + j * 78.233) * 4294967296) | 0)
        const h0 = rr(), h1 = rr(), h2 = rr(), h3 = rr(), h4 = rr(), h5 = rr(), h6 = rr()
        const edgeFall = 1 - 0.45 * Math.pow(e, 1.5)
        const dens = (o.density ?? 0.6) * edgeFall * (o.kind === 'city' ? (0.62 + 0.5 * (P.settleDensity ?? 0.5)) : 0.8)
        // Gelände am Bauplatz prüfen: Auf hohen Lagen und steilen Hängen über dem Gleis
        // wird nicht gebaut (sonst stehen Häuserreihen wie Treppen am Berg, besonders in den Alpen).
        const p = arcPoint(kappa, sCell - cs, dCell)
        const g1 = groundAt(sCell, dCell)
        const gN = groundAt(sCell, dCell + 8 * (o.side || 1)), gS = groundAt(sCell, dCell - 8 * (o.side || 1))
        const gE = groundAt(sCell + 8, dCell), gW = groundAt(sCell - 8, dCell)
        const gMin = Math.min(g1, gN, gS, gE, gW), gMax = Math.max(g1, gN, gS, gE, gW)
        const alpine = P.hillAmp > 120
        if (g1 > (alpine ? 12 : 38) || gMax - gMin > (alpine ? 4.5 : 9)) continue
        // Kirche im Ortszentrum
        const isVillage = o.kind === 'village' || o.kind === 'hamlet'
        if (isVillage && i === 0 && j === 0 && h0 < (P.church ?? 0.8)) {
          const gyC = g1
          const m = new THREE.Matrix4().makeRotationY(-p.h + (o.side < 0 ? Math.PI : 0)).setPosition(p.x, gyC, p.z)
          addFoundation(solid, M, m, 10, 20, gyC - 2, gyC + 0.3)
          addChurch(solid, M, m, rr, { wall: S.walls[Math.floor(h3 * S.walls.length)], roof: S.roofs[Math.floor(h4 * S.roofs.length)], style: styleProf, towerH: o.kind === 'village' ? 21 + h5 * 7 : 16 + h5 * 5 })
          continue
        }
        if (h0 > dens) continue
        if (isVillage && i === 0 && j === 0) continue
        const faceRight = o.side < 0 ? Math.PI : 0
        let yaw = -p.h + faceRight + (h1 - 0.5) * 0.22
        if (h2 < 0.24 && o.kind !== 'city') yaw += Math.PI / 2
        const m = new THREE.Matrix4().makeRotationY(yaw).setPosition(p.x, gMax + 0.05, p.z)

        const wall = S.walls[Math.floor(h3 * S.walls.length)]
        const roof = S.roofs[Math.floor(h4 * S.roofs.length)]
        const isCity = o.kind === 'city'
        const floorMax = Math.max(1, Math.round(P.maxFloors || 3))
        const towerChance = (P.towerChance || 0) * (isCity ? (1 - e) * 1.8 : 0)
        const blockChance = (P.blockChance || 0.05) * (isCity ? 1 + (1 - e) * 1.2 : 0.25)
        const hallChance = (P.hallChance || 0.03) * (isCity ? 0.8 + e * 0.8 : 0.2)

        if (towerChance > 0.02 && h5 < towerChance) {
          const w = 16 + h6 * 8, dp = 14 + h1 * 6, floors = 10 + Math.floor(h2 * 14)
          const h = floors * 3.3
          addFoundation(solid, M, m, w, dp, gMin, gMax + 0.05)
          addTower(solid, M, m, rr, { w, dp, h, wall: ['#9aa4ac', '#b4bcc0', '#7e8a94', '#c2c8cc'][Math.floor(h3 * 4)], glass: GLASS[Math.floor(h4 * GLASS.length)] })
          continue
        }
        if (hallChance > 0.02 && h5 < hallChance) {
          const w = 26 + h6 * 20, dp = 16 + h1 * 8, h = 8 + h2 * 3.5
          addFoundation(solid, M, m, w, dp, gMin, gMax + 0.05)
          addHall(solid, M, m, rr, { w, dp, h, wall: ['#b8a99a', '#a8a39c', '#c2b4a4', '#94a0a6', '#a67a63'][Math.floor(h3 * 5)], roof: ['#5a6064', '#4c5256', '#6b5a4e'][Math.floor(h4 * 3)] })
          continue
        }
        if (blockChance > 0.02 && h5 < blockChance && (isCity || o.kind === 'village')) {
          const w = (isCity ? 15 : 12) + h6 * 9, dp = (isCity ? 11 : 9.5) + h1 * 5
          const floors = isCity ? 3 + Math.floor(h2 * (floorMax - 1)) : 2 + Math.floor(h2 * 2)
          const h = floors * 3.05 + 0.6
          addFoundation(solid, M, m, w, dp, gMin, gMax + 0.05)
          addBlock(solid, M, m, rr, { w, dp, h, floors, wall: BLOCK_WALLS[Math.floor(h3 * BLOCK_WALLS.length)], roof: BLOCK_ROOFS[Math.floor(h4 * BLOCK_ROOFS.length)], band: h2 < 0.45 })
          continue
        }
        // Wohnhäuser und kleine Nutzbauten
        let kind = 'house'
        if (isCity) {
          const r = h5
          if (r < 0.10) kind = 'shop'
          else if (r < 0.2 && e < 0.75) kind = 'school'
          else if (r < 0.48) kind = 'row'
        } else if (h5 < 0.06) kind = 'school'
        else if (h5 < 0.13) kind = 'shop'
        if (kind === 'shop') {
          const w = 13 + h6 * 7, dp = 9 + h1 * 4, h = 4.2 + h2 * 1.6
          addFoundation(solid, M, m, w, dp, gMin, gMax + 0.05)
          addShop(solid, M, m, rr, { w, dp, h, wall: S.walls[Math.floor(h3 * S.walls.length)], roof: BLOCK_ROOFS[Math.floor(h4 * BLOCK_ROOFS.length)] })
        } else if (kind === 'school') {
          const w = 24 + h6 * 10, dp = 10 + h1 * 3, h = 7.4 + h2 * 1.6
          addFoundation(solid, M, m, w, dp, gMin, gMax + 0.05)
          addSchool(solid, M, m, rr, { w, dp, h, wall: S.walls[Math.floor(h3 * S.walls.length)], roof: BLOCK_ROOFS[Math.floor(h4 * BLOCK_ROOFS.length)], trims: S.trim })
        } else {
          const w = kind === 'row' ? 9 + h6 * 3 : 8.8 + h6 * 4.6
          const dp = kind === 'row' ? 8.5 + h1 * 2.2 : 7.4 + h1 * 3.4
          const floors = kind === 'row' ? 2 + Math.floor(h2 * 2) : (isCity ? 1 + Math.floor(h2 * 2.2) : (h2 < 0.3 ? 2 : 1))
          const h = 2.9 * floors + 0.45
          addFoundation(solid, M, m, w, dp, gMin, gMax + 0.05)
          addHouse(solid, M, m, rr, { w, dp, h, floors, wall, roof, style: styleProf, trim: S.trim })
        }
      }
    }
  }
}
