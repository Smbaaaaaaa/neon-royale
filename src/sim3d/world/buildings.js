// Gebäude und Siedlungen: Häuser, Blöcke, Hochhäuser, Kirchen, Schulen, Hallen,
// Höfe und Wahrzeichen bekannter Städte. Alles prozedural, regional verschieden.
import * as THREE from 'three'
import { arcPoint, boxGeo, rodGeo, planeGeo, triGeo, cylGeo, mergeAll, colorize } from '../geometry.js'
import { terrainY } from './surface.js'
import { worldAtSD, waterInfluence } from './plan.js'
import { clamp, hash, mulberry32, shadeHex, lerpHex } from './noise.js'
import { CELL_S, CELL_D, ROAD_HALF, WALK_W, streetCellType, isCrossLine, isLengthLine, isParkCell } from './streets.js'
import { carColor } from './traffic.js'

const STYLES = {
  brick: { walls: ['#8f4a3b', '#a05643', '#7c4236', '#b06a52', '#c9b9a6', '#e6dcc9', '#9a5b47'], roofs: ['#5a3c35', '#6f4437', '#4a403d', '#7d4a3c'], trim: '#e9e2d4' },
  timber: { walls: ['#e8dfcf', '#dbcbb3', '#d2bea2', '#efe9dd', '#c8b79c'], roofs: ['#6f4437', '#82493a', '#554c48', '#7d5a48', '#4a4441'], trim: '#5b4031' },
  plaster: { walls: ['#efe7d6', '#e6d8bf', '#e9dcc4', '#dcc9a8', '#f2ede2', '#d9c8ae', '#c9d0c4'], roofs: ['#7a4a3c', '#8a5644', '#5b4a42', '#6b3f35', '#4e4845'], trim: '#f6f1e6' },
  city: { walls: ['#cfc7ba', '#b8b0a5', '#a9a39a', '#dad3c7', '#9c8f82', '#c2b8ab'], roofs: ['#4a4d50', '#3d4144', '#56595b', '#464240'], trim: '#8f867b' },
  chalet: { walls: ['#f0e9dc', '#e6d9c3', '#d9c6aa', '#f4efe6', '#c9a882'], roofs: ['#5c4436', '#6a4b39', '#4d4038', '#7a5841'], trim: '#6b4a35' },
}
// Städte mit eigenem Charakter: Fassaden- und Dachpaletten nach Vorbild
const CITY_STYLES = {
  frankfurt: { walls: ['#c9c4bc', '#b4b1ac', '#d5d0c6', '#9d9a96', '#c2bcb2', '#aeb3b6'], roofs: ['#4a4e52', '#3f4347', '#55595c', '#484440'], trim: '#dedad2' },
  muenchen: { walls: ['#efe4cc', '#ecd8b6', '#f3ecde', '#e6cda6', '#d9c8ac', '#cfd3bd', '#e8d4bd'], roofs: ['#8c4434', '#9b4d39', '#7c3e31', '#6d4138', '#874b3a'], trim: '#f7f1e5' },
  berlin: { walls: ['#dcd5c7', '#c8bfb1', '#bdb4a6', '#e5dfd2', '#b3a99b', '#c4c5c0', '#a89e90', '#d2c8b8'], roofs: ['#494d50', '#3e4245', '#565a5d', '#44403d'], trim: '#ebe5d8' },
  hamburg: { walls: ['#a85a48', '#b86851', '#934b3e', '#e8dfd0', '#d8cbb8', '#c97960', '#f0e9dd'], roofs: ['#4e4f52', '#5b4138', '#41605b', '#3f4447', '#6b473a'], trim: '#f1ebdf' },
  koeln: { walls: ['#e6dac4', '#dcc9ab', '#efe7d8', '#cdbba0', '#d4c7b8', '#bfaa90'], roofs: ['#4c4f52', '#5e443b', '#6b4a3c', '#424649', '#3f5b57'], trim: '#f4eee2' },
  stuttgart: { walls: ['#e8dfce', '#d9cebb', '#efe9dc', '#c9bca8', '#d6c2a6', '#bfb8ac'], roofs: ['#7a4a3c', '#875341', '#594c46', '#6d4137'], trim: '#f2ede2' },
  karlsruhe: { walls: ['#f0e7d2', '#e9dcc0', '#f4efe4', '#dfd1b6', '#e8d9c8', '#d6cdbc'], roofs: ['#8a4e3d', '#7d4638', '#965845', '#5c4a43'], trim: '#faf5ea' },
}

const BLOCK_WALLS = ['#d7d1c6', '#c3bbaf', '#b6b1a8', '#ded8cc', '#a99a8b', '#c8c2b8', '#9fa3a3', '#cfc2b0', '#b4bcc2']
const BLOCK_ROOFS = ['#4a4d50', '#3d4144', '#56595b', '#3a3d40']
const GLASS = ['#3c5a70', '#2f4a5f', '#48687d', '#365268', '#54738a']
const WIN_DARK = '#263a49', WIN_WARM = '#e8c27a', WIN_LIT = '#fff0c0'

const box = (w, h, d, opts) => boxGeo(w, h, d, opts)

// ---------- Bausteine ----------
function addFoundation(solid, M, mat4, w, dp, gMin, gMax) {
  // gMin/gMax sind Geländehöhen; mat4 steht bereits auf der Bauwerks-Basis (meist gMax).
  // Deshalb lokal relativ zur Basis rechnen – sonst würde das Fundament auf Hügeln doppelt
  // so hoch liegen und Gebäude teilweise verschütten.
  const baseY = mat4.elements[13]
  const lo = gMin - baseY, hi = gMax - baseY
  const h = Math.max(0.5, hi - lo + 1.3)
  const g = box(w + 0.25, h, dp + 0.25, { y: (lo - 0.8 + hi + 0.5) / 2, c: '#8d877c' })
  g.applyMatrix4(mat4); solid.add(M.settlement, g)
}

function addWindows(solid, M, mat4, { w, dp, h, floors, front = true, sides = true, warm = 0.06, band = false, trim = null, shutters = false, det = null }) {
  const micro = det || solid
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
        // echte Fensterrahmen: Simse, Sturz und Sprosse als 3D-Bauteile
        const fz = sz * (dp / 2 + 0.075), fc = trim || '#d9d2c4'
        const sill = boxGeo(1.14, 0.075, 0.11, { x, y: y - 0.66, z: fz, c: fc }); sill.applyMatrix4(mat4); micro.add(M.settlement, sill)
        const lintel = boxGeo(1.10, 0.065, 0.085, { x, y: y + 0.65, z: fz, c: fc }); lintel.applyMatrix4(mat4); micro.add(M.settlement, lintel)
        const mull = boxGeo(0.055, 1.24, 0.07, { x, y, z: sz * (dp / 2 + 0.07), c: shadeHex(fc, 0.88) }); mull.applyMatrix4(mat4); micro.add(M.settlement, mull)
        if (shutters) {
          // aufklappbare Fensterläden links und rechts (typisch deutsch, als 3D-Bretter)
          const shC = hash(x * 2.7 + r * 5.3 + w) < 0.42 ? '#506b58' : hash(x * 1.3 + r * 2.1) < 0.5 ? '#7b5a43' : '#6d7f8a'
          for (const sx of [-1, 1]) {
            const panel = boxGeo(0.28, 1.26, 0.065, { x: x + sx * 0.73, y, z: sz * (dp / 2 + 0.072), c: shC }); panel.applyMatrix4(mat4); micro.add(M.settlement, panel)
            const brace = boxGeo(0.22, 0.07, 0.085, { x: x + sx * 0.73, y: y + 0.3, z: sz * (dp / 2 + 0.072), c: shadeHex(shC, 0.8) }); brace.applyMatrix4(mat4); micro.add(M.settlement, brace)
            const brace2 = boxGeo(0.22, 0.07, 0.085, { x: x + sx * 0.73, y: y - 0.3, z: sz * (dp / 2 + 0.072), c: shadeHex(shC, 0.8) }); brace2.applyMatrix4(mat4); micro.add(M.settlement, brace2)
          }
        }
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
  const det = o.det || solid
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
  // Sockelzone, Eingangstür mit Rahmen, Vordach und Hausnummer
  const trim = o.trim || '#ded7c9'
  add(M.settlement, box(w + 0.08, 0.42, dp + 0.08, { y: 0.21, c: shadeHex(wall, 0.74) }))
  const doorX = -w * 0.18
  add(M.settlement, box(1.28, 2.3, 0.12, { x: doorX, y: 1.15, z: hd + 0.03, c: trim }))
  add(M.settlementWindows, planeGeo(1.0, 2.05, { x: doorX, y: 1.05, z: hd + 0.1, c: '#3c3028' }))
  add(M.settlement, box(1.62, 0.12, 0.55, { x: doorX, y: 2.38, z: hd + 0.28, c: roof }))
  add(M.settlement, box(1.5, 0.12, 0.42, { x: doorX, y: 0.08, z: hd + 0.28, c: '#9a958c' }))
  const put = (g) => { g.applyMatrix4(mat4); det.add(M.settlement, g) }
  put(box(0.26, 0.2, 0.04, { x: doorX + 0.95, y: 1.78, z: hd + 0.07, c: '#e9e4d8' }))
  // Regenfallrohr an der Hausecke
  put(rodGeo([hw - 0.12, 0, hd + 0.07], [hw - 0.12, h + 0.05, hd + 0.07], 0.055, 5, trim))
  // Traufe / Dachrinne entlang der Vorderkante
  put(box(w + 0.9, 0.12, 0.16, { y: h - 0.02, z: hd + 0.48, c: shadeHex(roof, 0.72) }))
  add(M.settlement, box(w + 0.12, 0.14, dp + 0.12, { y: 2.86, c: shadeHex(wall, 0.84) }))
  if ((floors || 1) >= 2) add(M.settlement, box(w + 0.1, 0.12, dp + 0.1, { y: h - 0.45, c: shadeHex(wall, 0.86) }))
  addWindows(solid, M, mat4, { w, dp, h, floors: floors || 1, warm: 0.07, sides: w < 9, trim, shutters: true, det })
  // Gaube mit eigenem Fenster auf der Vorderseite
  if (w > 7.6) {
    const dx = w * 0.2, dy = h + rh * 0.38, dz = dp * 0.26
    add(M.settlement, box(1.7, 1.15, 1.5, { x: dx, y: dy, z: dz, c: wall }))
    add(M.settlement, box(1.95, 0.13, 1.75, { x: dx, y: dy + 0.66, z: dz + 0.04, c: roof }))
    add(M.settlementWindows, planeGeo(0.95, 0.82, { x: dx, y: dy + 0.02, z: dz + 0.76, c: '#314b5d' }))
    add(M.settlement, box(1.1, 0.08, 0.1, { x: dx, y: dy - 0.46, z: dz + 0.8, c: trim }))
  }
  // zwei Kamine mit Abdeckplatte
  add(M.settlement, box(0.46, 1.3, 0.46, { x: -w * 0.2, y: h + rh * 0.78 + 0.48, z: -dp * 0.1, c: '#7b6c60' }))
  add(M.settlement, box(0.6, 0.1, 0.6, { x: -w * 0.2, y: h + rh * 0.78 + 1.16, z: -dp * 0.1, c: '#5f5752' }))
  add(M.settlement, box(0.4, 1.05, 0.4, { x: w * 0.24, y: h + rh * 0.55 + 0.4, z: dp * 0.14, c: '#8a7a6c' }))
  // Balkon bei mehrgeschossigen Häusern (Bodenplatte, Geländer, Pfosten)
  if ((floors || 1) >= 2 && w >= 8) {
    // Balkonboden auf die tatsächliche Fensterreihe (Balkontür) abstimmen
    const fRowH = Math.min(3.1, (h - 1.3) / Math.max(1, floors || 1))
    for (let fl = 1; fl < Math.min(floors, 3); fl++) {
      const by = 1.55 + fl * fRowH + fRowH * 0.26 - 0.96
      if (by + 1.15 > h) continue
      const bx = w * 0.16, bw = Math.min(3.4, w * 0.42), bd = 0.85
      add(M.settlement, box(bw, 0.12, bd, { x: bx, y: by, z: hd + bd / 2, c: '#b7b1a6' }))
      put(box(bw, 0.08, 0.08, { x: bx, y: by + 1.0, z: hd + bd, c: '#2f3a40' }))
      for (const lx of [bx - bw / 2 + 0.06, bx, bx + bw / 2 - 0.06]) {
        put(box(0.06, 1.0, 0.06, { x: lx, y: by + 0.52, z: hd + bd, c: '#2f3a40' }))
        put(box(0.05, 1.0, 0.05, { x: lx, y: by + 0.52, z: hd + 0.16, c: '#2f3a40' }))
      }
      // Sichtschutz / Blumenkasten für etwas Wohnlichkeit
      put(box(bw * 0.7, 0.2, 0.18, { x: bx, y: by + 0.38, z: hd + bd + 0.02, c: '#4f6c42' }))
    }
  }
}

function addRowHouse(solid, M, mat4, rr, o) {
  const floors = 3 + (rr() < 0.35 ? 1 : 0)
  addHouse(solid, M, mat4, rr, { ...o, w: o.w * 0.84, dp: o.dp, h: 2.9 * floors + 0.45, floors })
}

function addBlock(solid, M, mat4, rr, o) {
  const { w, dp, h, wall, roof, floors, band } = o
  const det = o.det || solid
  const add = (mat, g) => { g.applyMatrix4(mat4); solid.add(mat, g) }
  const put = (g) => { g.applyMatrix4(mat4); det.add(M.settlement, g) }
  add(M.settlement, box(w, h + 0.5, dp, { y: h / 2 - 0.1, c: wall }))
  add(M.settlement, box(w + 0.5, 0.32, dp + 0.5, { y: h + 0.16, c: roof }))
  add(M.settlement, box(w + 0.14, 0.42, dp + 0.14, { y: Math.min(3.1, h * 0.35), c: shadeHex(wall, 0.86) }))
  const units = 1 + Math.floor(rr() * 3)
  for (let i = 0; i < units; i++) {
    add(M.settlement, box(2.2 + rr() * 2.4, 0.85 + rr() * 1.1, 2.0 + rr() * 2.2, { x: (rr() - 0.5) * w * 0.55, y: h + 0.72, z: (rr() - 0.5) * dp * 0.45, c: '#8c8f8f' }))
  }
  // Staffelgeschoss / Dachterrasse
  if (rr() < 0.45 && w > 13) add(M.settlement, box(w * 0.42, 2.4, dp * 0.44, { x: w * 0.2, y: h + 1.5, z: -dp * 0.12, c: shadeHex(wall, 0.95) }))
  // Sockel, Gesims und echte Fensterrahmen
  add(M.settlement, box(w + 0.12, 0.55, dp + 0.12, { y: 0.28, c: shadeHex(wall, 0.78) }))
  add(M.settlement, box(w + 0.3, 0.22, dp + 0.3, { y: h - 0.25, c: shadeHex(wall, 0.84) }))
  addWindows(solid, M, mat4, { w, dp, h, floors, warm: 0.1, band: band || floors >= 5, trim: '#d8d3c9', det })
  // Ladenzone / Eingang mit Schaufensterrahmen und Markise
  if (rr() < 0.72) {
    add(M.settlement, box(w * 0.62, 2.62, 0.14, { y: 1.5, z: dp / 2 + 0.04, c: '#6e6a63' }))
    add(M.settlementWindows, planeGeo(w * 0.55, 2.2, { x: 0, y: 1.38, z: dp / 2 + 0.12, c: '#31485a' }))
    for (const sx of [-1, 1]) add(M.settlementWindows, planeGeo(0.82, 1.9, { x: sx * w * 0.2, y: 1.45, z: dp / 2 + 0.135, c: rr() < 0.4 ? '#d6b46c' : '#3e5d70' }))
    for (const sx of [-0.34, -0.11, 0.11, 0.34]) put(box(0.07, 2.25, 0.07, { x: w * sx, y: 1.38, z: dp / 2 + 0.15, c: '#2d3438' }))
    const awn = ['#b23a30', '#2f6d54', '#c58a2a', '#3d5f86'][Math.floor(rr() * 4)]
    add(M.settlement, box(w * 0.66, 0.1, 1.15, { y: 2.95, z: dp / 2 + 0.62, rx: 0.22, c: awn }))
    add(M.settlement, box(w * 0.66, 0.24, 0.08, { y: 2.74, z: dp / 2 + 1.15, c: '#ece7da' }))
  }
  // Balkone über dem Ladengeschoss
  const balc = rr() < 0.75 ? 1 + Math.floor(rr() * 2) : 0
  const browH = Math.min(3.1, (h - 1.3) / Math.max(1, floors))
  for (let b = 0; b < balc; b++) {
    if (b + 1 >= floors) continue
    const by = 1.55 + (b + 1) * browH + browH * 0.26 - 0.96
    if (by + 1.4 > h || by > 17) continue
    for (const sx of [-0.28, 0.22]) {
      const bx = sx * w, bw = Math.min(4.0, w * 0.3), bd = 1.0
      add(M.settlement, box(bw, 0.14, bd, { x: bx, y: by, z: dp / 2 + bd / 2, c: '#b9b3a8' }))
      put(box(bw, 0.07, 0.07, { x: bx, y: by + 1.05, z: dp / 2 + bd, c: '#343e43' }))
      for (let k = -2; k <= 2; k++) put(box(0.045, 1.05, 0.045, { x: bx + k * bw * 0.2, y: by + 0.53, z: dp / 2 + bd, c: '#343e43' }))
      put(box(bw * 0.8, 0.26, 0.2, { x: bx, y: by + 0.5, z: dp / 2 + bd + 0.03, c: '#4f6b43' }))
    }
  }
}

function addTower(solid, M, mat4, rr, o) {
  const { w, dp, h, wall, glass } = o
  const det = o.det || solid
  const add = (mat, g) => { g.applyMatrix4(mat4); solid.add(mat, g) }
  const put = (g) => { g.applyMatrix4(mat4); det.add(M.settlement, g) }
  add(M.settlement, box(w, h, dp, { y: h / 2 - 0.2, c: wall }))
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) add(M.settlement, box(1.1, h + 0.6, 1.1, { x: sx * (w / 2 - 0.3), y: h / 2, z: sz * (dp / 2 - 0.3), c: wall }))
  // Glasflächen über die volle Höhe (leicht vor der Wand)
  for (const sz of [-1, 1]) add(M.settlementWindows, planeGeo(w * 0.9, h * 0.92, { x: 0, y: h * 0.5, z: sz * (dp / 2 + 0.06), ry: sz > 0 ? 0 : Math.PI, c: glass }))
  for (const sx of [-1, 1]) add(M.settlementWindows, planeGeo(dp * 0.9, h * 0.92, { x: sx * (w / 2 + 0.06), y: h * 0.5, z: 0, ry: sx > 0 ? Math.PI / 2 : -Math.PI / 2, c: glass }))
  // Geschossbänder
  const bands = Math.min(18, Math.floor(h / 5))
  for (let i = 1; i <= bands; i++) add(M.settlement, box(w + 0.24, 0.3, dp + 0.24, { y: (h * 0.92 * i) / (bands + 1), c: shadeHex(wall, 0.82) }))
  // vertikale Glas-/Betonrippen für eine klarere Silhouette (Feindetail, LOD-Stufe fern)
  for (const sz of [-1, 1]) for (const fx of [-0.44, 0, 0.44]) put(box(0.32, h * 0.94, 0.22, { x: w * fx, y: h * 0.5, z: sz * (dp / 2 + 0.16), c: shadeHex(wall, 0.9) }))
  for (const sx of [-1, 1]) for (const fz of [-0.44, 0, 0.44]) put(box(0.22, h * 0.94, 0.32, { x: sx * (w / 2 + 0.16), y: h * 0.5, z: dp * fz, c: shadeHex(wall, 0.9) }))
  add(M.settlement, box(w + 0.6, 0.6, dp + 0.6, { y: h + 0.15, c: '#5a5f63' }))
  add(M.settlement, box(w * 0.42, 3.0, dp * 0.42, { y: h + 1.8, c: '#6d7276' }))
  add(M.settlement, box(w * 0.56, 0.7, dp * 0.56, { x: w * 0.24, y: 0.6, z: dp / 2 + 0.3, c: shadeHex(wall, 0.7) }))
  add(M.settlement, rodGeo([0, h + 3.2, 0], [0, h + 3.2 + 9 + rr() * 9, 0], 0.16, 6, '#c9ced2'))
}

// ---------- Frankfurter Skyline: eigenständige Hochhausformen ----------
function addSignatureTower(add, M, rr, { x, z, w, dp, h, wall, glass, style, rot = 0 }) {
  const m = new THREE.Matrix4().makeRotationY(rot).setPosition(x, 0, z)
  const put = (mat, g) => { g.applyMatrix4(m); add(mat, g) }
  const glassBox = (gw, gh, gd, yy, col = glass) => put(M.settlementWindows, box(gw, gh, gd, { y: yy, c: col }))
  const glassCyl = (r0, r1, hh, yy, col = glass, seg = 20) => put(M.settlementWindows, colorize(new THREE.CylinderGeometry(r0, r1, hh, seg).translate(0, yy, 0), col))
  if (style === 'pyramid') {
    // Messeturm-Charakter: massiger Schaft, gestufter Abschluss, steile Pyramide
    put(M.settlement, box(w, h - 18, dp, { y: (h - 18) / 2, c: wall }))
    put(M.settlement, box(w + 0.3, 0.8, dp + 0.3, { y: h * 0.42, c: shadeHex(wall, 0.78) }))
    put(M.settlement, box(w + 0.3, 0.8, dp + 0.3, { y: h - 20, c: shadeHex(wall, 0.78) }))
    glassBox(w * 0.86, h - 22, dp + 0.14, (h - 18) / 2)
    glassBox(w + 0.14, h - 22, dp * 0.86, (h - 18) / 2)
    put(M.settlement, box(w * 0.82, 6, dp * 0.82, { y: h - 15, c: '#7f8a92' }))
    put(M.settlement, box(w * 0.62, 6, dp * 0.62, { y: h - 9, c: '#96a0a7' }))
    const pyr = new THREE.CylinderGeometry(0.15, Math.max(w, dp) * 0.52, 13, 4).rotateY(Math.PI / 4).translate(0, h - 2.2, 0)
    put(M.settlement, colorize(pyr, '#5e7d80'))
    put(M.settlement, rodGeo([0, h + 4, 0], [0, h + 20, 0], 0.18, 6, '#cdd3d6'))
    put(M.settlement, box(2.6, 2.2, 2.6, { y: 1.1, z: dp / 2 + 1.2, c: '#6f787e' }))
  } else if (style === 'round') {
    // Main-Tower-Charakter: runder Schaft, Aussichtsplattform, offene Krone
    const r = Math.min(w, dp) * 0.5
    put(M.settlement, colorize(new THREE.CylinderGeometry(r * 0.88, r, h - 10, 20).translate(0, (h - 10) / 2, 0), wall))
    glassCyl(r * 0.89, r * 0.9, h - 24, (h - 10) / 2, glass, 20)
    for (let i = 1; i <= 9; i++) put(M.settlement, colorize(new THREE.CylinderGeometry(r * 0.93, r * 0.93, 0.42, 20).translate(0, ((h - 16) * i) / 10, 0), shadeHex(wall, 0.82)))
    put(M.settlement, colorize(new THREE.CylinderGeometry(r * 1.20, r * 1.04, 2.0, 22).translate(0, h - 12, 0), '#9ca7ad'))
    glassCyl(r * 1.08, r * 1.08, 2.6, h - 10, '#5d829b', 22)
    put(M.settlement, colorize(new THREE.CylinderGeometry(r * 0.92, r * 0.98, 6.5, 20).translate(0, h - 5.6, 0), '#8e979c'))
    for (let k = 0; k < 8; k++) { const a = (k / 8) * Math.PI * 2; put(M.settlement, box(0.4, 7.5, 0.7, { x: Math.cos(a) * r * 0.88, y: h + 0.4, z: Math.sin(a) * r * 0.88, ry: -a, c: '#c7ccce' })) }
    put(M.settlement, colorize(new THREE.CylinderGeometry(r * 0.9, r * 0.9, 0.6, 20).translate(0, h + 4.2, 0), '#c7ccce'))
    put(M.settlement, rodGeo([0, h + 4, 0], [0, h + 26, 0], 0.22, 6, '#d5dadd'))
    put(M.settlement, box(w * 0.9, 9, dp * 0.72, { y: 4.5, c: wall }))
    glassBox(w * 0.96, 6.6, dp * 0.78, 4.5, '#3f6077')
  } else if (style === 'twin') {
    // Zwillings-Türme mit verbindendem Glasatrium
    for (const sx of [-1, 1]) {
      const tx = sx * w * 0.33, th = h - (sx > 0 ? 0 : 12)
      put(M.settlement, box(w * 0.46, th, dp, { x: tx, y: th / 2, c: wall }))
      put(M.settlementWindows, box(w * 0.42, th - 8, dp + 0.12, { x: tx, y: th / 2, c: glass }))
      put(M.settlementWindows, box(w * 0.5, th - 8, dp * 0.86, { x: tx, y: th / 2, c: glass }))
      for (let i = 1; i <= 7; i++) put(M.settlement, box(w * 0.5, 0.42, dp + 0.3, { x: tx, y: (th * i) / 8, c: shadeHex(wall, 0.8) }))
      put(M.settlement, box(w * 0.5, 3.0, dp * 0.86, { x: tx, y: th + 1.5, c: '#879197' }))
      put(M.settlement, rodGeo([tx, th + 3, 0], [tx, th + 15, 0], 0.16, 6, '#cdd2d5'))
    }
    glassBox(w * 0.44, h - 26, dp * 0.7, (h - 26) / 2 + 6, '#52728a')
    for (let i = 1; i <= 5; i++) put(M.settlement, box(w * 0.46, 0.5, dp * 0.76, { y: 8 + i * 8, c: '#aeb6ba' }))
    put(M.settlement, box(w * 1.5, 10, dp + 0.8, { y: 5, c: shadeHex(wall, 0.86) }))
  } else if (style === 'crown') {
    // Kantiger Turm mit zurückgesetztem Staffelgeschoss und offener Krone
    put(M.settlement, box(w, h - 16, dp, { y: (h - 16) / 2, c: wall }))
    glassBox(w * 0.9, h - 22, dp + 0.12, (h - 16) / 2)
    glassBox(w + 0.12, h - 22, dp * 0.9, (h - 16) / 2)
    for (let i = 1; i <= 12; i++) put(M.settlement, box(w + 0.24, 0.32, dp + 0.24, { y: ((h - 18) * i) / 13, c: shadeHex(wall, 0.83) }))
    put(M.settlement, box(w * 0.82, 8, dp * 0.82, { y: h - 12, c: shadeHex(wall, 0.96) }))
    put(M.settlementWindows, box(w * 0.76, 6.4, dp * 0.88, { y: h - 12, c: glass }))
    put(M.settlement, box(w * 0.64, 5, dp * 0.64, { y: h - 5.5, c: '#9ba4a9' }))
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) put(M.settlement, box(0.55, 11, 0.55, { x: sx * w * 0.36, y: h + 0.5, z: sz * dp * 0.36, c: '#d0d5d7' }))
    put(M.settlement, box(w * 0.82, 0.5, 0.7, { y: h + 6.0, z: dp * 0.36, c: '#d0d5d7' }))
    put(M.settlement, box(w * 0.82, 0.5, 0.7, { y: h + 6.0, z: -dp * 0.36, c: '#d0d5d7' }))
    put(M.settlement, rodGeo([0, h - 3, 0], [0, h + 30, 0], 0.2, 6, '#d5dadd'))
    put(M.settlement, box(w * 1.15, 12, dp * 0.9, { y: 6, c: shadeHex(wall, 0.84) }))
    glassBox(w * 1.2, 8.5, dp * 0.94, 6, '#3b596e')
  } else {
    // 'slant': geneigter, stufenförmiger Abschluss
    put(M.settlement, box(w, h - 10, dp, { y: (h - 10) / 2, c: wall }))
    glassBox(w * 0.9, h - 18, dp + 0.12, (h - 10) / 2)
    glassBox(w + 0.12, h - 18, dp * 0.9, (h - 10) / 2)
    for (let i = 1; i <= 11; i++) put(M.settlement, box(w + 0.24, 0.3, dp + 0.24, { y: ((h - 14) * i) / 12, c: shadeHex(wall, 0.82) }))
    put(M.settlement, box(w * 0.78, 7, dp * 0.78, { x: -w * 0.08, y: h - 6.5, c: shadeHex(wall, 0.94) }))
    put(M.settlement, box(w * 0.52, 6, dp * 0.52, { x: -w * 0.18, y: h - 3.0, c: shadeHex(wall, 0.88) }))
    glassBox(w * 0.56, 4.5, dp * 0.8, h - 6.5, '#4a6c85')
    put(M.settlement, rodGeo([-w * 0.18, h, 0], [-w * 0.18, h + 17, 0], 0.17, 6, '#cdd2d5'))
    put(M.settlement, box(w * 1.1, 9, dp * 5 / 6, { y: 4.5, c: shadeHex(wall, 0.8) }))
  }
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
  addWindows(solid, M, mat4, { w, dp, h, floors: 2, warm: 0.05, band: true, det: o.det || null })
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
  addHouse(solid, M, mat4, rr, { w: 9.5, dp: 7.5, h: 5.2, floors: 2, wall, roof, style: o.style, trim: S.trim, det: o.det || null })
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
    if (lm.stationId === 'berlin-hbf') {
      // Berliner Fernsehturm: hoher Betonschaft, markante Kugelkanzel, langer Antennenmast
      add(M.settlement, cylGeo(2.8, 5.2, 78, 16, { y: 39, c: '#d2cec5' }))
      add(M.settlement, cylGeo(3.1, 4.6, 16, 14, { y: 16, c: '#c7c2b8' }))
      const ball = colorize(new THREE.SphereGeometry(9.2, 22, 14).scale(1, 0.92, 1).translate(0, 84, 0), '#9fb0bb')
      add(M.settlementWindows, ball)
      add(M.settlement, new THREE.TorusGeometry(9.0, 0.42, 8, 26).rotateX(Math.PI / 2).translate(0, 80.5, 0))
      add(M.settlement, new THREE.TorusGeometry(8.6, 0.36, 8, 26).rotateX(Math.PI / 2).translate(0, 88.0, 0))
      add(M.settlement, cylGeo(1.0, 2.2, 22, 10, { y: 101, c: '#d8d4cc' }))
      add(M.settlement, cylGeo(0.3, 0.9, 30, 8, { y: 124, c: '#e3dfd7' }))
      add(M.settlement, cylGeo(0.1, 0.3, 18, 6, { y: 145, c: '#e2001a' }))
      add(M.settlement, box(22, 6.5, 15, { y: 3.2, x: 12, c: '#b9b3a8' }))
      add(M.settlement, box(18, 3.4, 11, { y: 8.0, x: 8, c: '#9aa5ad' }))
    } else {
      // Stuttgarter Fernsehturm: schlanker Schaft, Tragrohr, Kanzel, Antenne
      add(M.settlement, cylGeo(1.8, 3.2, 48, 14, { y: 23, c: '#cfcbc2' }))
      add(M.settlement, rodGeo([0, 46, 0], [0, 70, 0], 1.5, 12, '#c4c0b8'))
      add(M.settlementWindows, colorize(new THREE.CylinderGeometry(5.4, 4.5, 7.2, 20).translate(0, 61, 0), '#6f8796'))
      add(M.settlement, new THREE.CylinderGeometry(5.9, 5.9, 0.9, 20).translate(0, 57.2, 0))
      add(M.settlement, new THREE.CylinderGeometry(4.7, 5.2, 1.2, 20).translate(0, 65.0, 0))
      add(M.settlement, rodGeo([0, 68, 0], [0, 104, 0], 0.42, 8, '#d8d4cc'))
      add(M.settlement, cylGeo(0.12, 0.35, 22, 6, { y: 116, c: '#d8d4cc' }))
      add(M.settlement, box(18, 4.5, 12, { y: 2.2, x: 9, c: '#b9b3a8' }))
    }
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
    // Frankfurter Bankenviertel: eigenständige Turmformen, dicht gestaffelt und aus der Ferne lesbar.
    // (Messeturm-Pyramide, Main-Tower-Rundturm, Zwillingspaar, Kronenturm, gestufter Quader)
    const towers = [
      { x: 2, z: -30, w: 18, dp: 18, h: 176, wall: '#8b98a2', glass: '#3f5f78', style: 'pyramid', rot: 0.06 },
      { x: 27, z: -12, w: 19, dp: 19, h: 158, wall: '#a9b2b8', glass: '#42637c', style: 'round', rot: 0.2 },
      { x: -25, z: -14, w: 18, dp: 16, h: 126, wall: '#77838d', glass: '#38556d', style: 'twin', rot: -0.08 },
      { x: 10, z: -56, w: 19, dp: 19, h: 148, wall: '#9aa5ac', glass: '#466882', style: 'crown', rot: 0.1 },
      { x: -14, z: -58, w: 17, dp: 17, h: 132, wall: '#6f7c87', glass: '#36536b', style: 'slant', rot: -0.12 },
      { x: 42, z: -48, w: 15, dp: 15, h: 104, wall: '#b1b8bc', glass: '#4c6d85', style: 'pyramid', rot: 0.2 },
      { x: -44, z: -46, w: 15, dp: 16, h: 92, wall: '#8e979e', glass: '#3d5a70', style: 'crown', rot: 0.05 },
      { x: 22, z: -88, w: 20, dp: 18, h: 118, wall: '#a3acb2', glass: '#45657d', style: 'slant', rot: 0 },
      { x: -6, z: -92, w: 21, dp: 18, h: 86, wall: '#7a858d', glass: '#365066', style: 'twin', rot: 0 },
    ]
    for (const t of towers) addSignatureTower(add, M, rr, t)
    // Sockelgebäude, Bankeingänge und niedrigere Blockrandbebauung zwischen den Türmen
    add(M.settlement, box(66, 14, 34, { y: 7, x: 4, z: -4, c: '#b3aea4' }))
    add(M.settlementWindows, planeGeo(60, 9, { x: 4, y: 7.5, z: 13.08, c: '#3d596e' }))
    for (let i = 0; i < 10; i++) {
      const lx = -48 + (i % 5) * 24 + (i > 4 ? 9 : 0), lz = 20 + Math.floor(i / 5) * 18
      add(M.settlement, box(18, 16 + (i % 3) * 7, 13, { x: lx, y: 8 + (i % 3) * 3.5, z: lz, c: ['#c8bfb0', '#b4b0a8', '#d3c7b4', '#a7a29a'][i % 4] }))
      add(M.settlementWindows, planeGeo(15, 11 + (i % 3) * 6, { x: lx, y: 9 + (i % 3) * 3.5, z: lz + 6.56, c: '#39566c' }))
    }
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

// ---------- Straßen, Parks und Stadtverkehr ----------
const TREE_LEAVES = ['#4d7844', '#5b8748', '#41693e', '#6b8e4c']
const STREET_COL = {
  asphalt: '#3f4448', walk: '#c8c4b9', curb: '#8e8c85', verge: '#7d915c', line: '#e9e5d7',
  grass: '#6f8d54', path: '#cfc4a7', stone: '#b7b1a4',
}

/** Farbiges Viereck mit vier Eckpunkten [x, y, z]. */
function coloredQuad(pts, color) {
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute([...pts[0], ...pts[1], ...pts[2], ...pts[0], ...pts[2], ...pts[3]], 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 0, 1, 1, 0, 1], 2))
  g.computeVertexNormals()
  colorize(g, color)
  return g
}

/** Kleiner Stadtbaum (Stamm + zwei niedrige Blattballen) für Grünstreifen und Parks. */
function addSmallTree(bag, M, x, y, z, sc, leafCol) {
  const c1 = new THREE.IcosahedronGeometry(1, 0); c1.scale(1.2 * sc, 1.02 * sc, 1.2 * sc); c1.translate(0, 3.55 * sc, 0); colorize(c1, leafCol)
  const c2 = new THREE.IcosahedronGeometry(1, 0); c2.scale(0.85 * sc, 0.75 * sc, 0.85 * sc); c2.translate(0.42 * sc, 4.3 * sc, 0.2 * sc); colorize(c2, shadeHex(leafCol, 1.08))
  const tr = cylGeo(0.11 * sc, 0.18 * sc, 2.9 * sc, 6, { y: 1.45 * sc, c: '#6b523d' })
  const merged = mergeAll([tr, c1, c2])
  merged.translate(x, y, z)
  bag.add(M.settlement, merged)
}

/** Längster zusammenhängender Bereich einer Zellreihe (für durchgehende Straßen). */
function longestRun(vals) {
  if (!vals || !vals.length) return null
  const a = [...new Set(vals)].sort((x, y) => x - y)
  let best = [a[0], a[0]], start = a[0], prev = a[0]
  for (let k = 1; k < a.length; k++) {
    if (a[k] === prev + 1) prev = a[k]
    else { if (prev - start > best[1] - best[0]) best = [start, prev]; start = a[k]; prev = a[k] }
  }
  if (prev - start > best[1] - best[0]) best = [start, prev]
  return best
}

// ---------- Siedlungsabschnitt bauen ----------
export function addSettlementChunk(solid, M, ctx, P, seedBase) {
  const { chunk, align, plan } = ctx
  const detailBag = ctx.detailBag || null
  const traffic = ctx.traffic || null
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
  const SDefault = STYLES[styleProf] || STYLES.plaster
  const lmList = data.landmarks
  const stationNames = new Map((plan.stations || []).map(st => [st.id, st.name]))
  const stationName = (id) => stationNames.get(id) || ''
  const cityKeyOf = (o) => {
    if (o.kind !== 'city') return null
    const n = stationName(o.stationId).toLowerCase()
    if (n.includes('frankfurt')) return 'frankfurt'
    if (n.includes('münchen') || n.includes('muenchen')) return 'muenchen'
    if (n.includes('berlin')) return 'berlin'
    if (n.includes('hamburg')) return 'hamburg'
    if (n.includes('köln') || n.includes('koeln')) return 'koeln'
    if (n.includes('stuttgart')) return 'stuttgart'
    if (n.includes('karlsruhe')) return 'karlsruhe'
    return null
  }

  const detailOf = detailBag || solid
  const CH = chunk.chunk || 64
  const toLocal = (s, d) => arcPoint(kappa, s - cs, d)
  const cellBase = { s: 0, d: 0 }
  const surf = (bag, color, corners, yOff) => {
    const pts = corners.map(([s, d]) => { const p = toLocal(s, d); return [p.x, groundAt(s, d) + yOff, p.z] })
    bag.add(M.settlement, coloredQuad(pts, color))
  }
  const strip = (bag, color, du0, du1, dd0, dd1, off) => {
    const a = Math.min(du0, du1), b = Math.max(du0, du1), c = Math.min(dd0, dd1), e2 = Math.max(dd0, dd1)
    surf(bag, color, [[cellBase.s + a, cellBase.d + c], [cellBase.s + b, cellBase.d + c], [cellBase.s + b, cellBase.d + e2], [cellBase.s + a, cellBase.d + e2]], off)
  }

  function addParkedCar(s, d, axis, rng) {
    if (!traffic) return
    const p = toLocal(s, d), p2 = axis === 'd' ? toLocal(s, d + 0.8) : toLocal(s + 0.8, d)
    const yaw = Math.atan2(-(p2.z - p.z), p2.x - p.x)
    const isVan = rng() < 0.16
    const it = {
      mode: 'static', x: p.x, y: groundAt(s, d) + 0.14, z: p.z,
      yaw: yaw + (rng() < 0.5 ? Math.PI : 0), scale: isVan ? 0.94 : 0.9 + rng() * 0.12,
      color: isVan ? ['#e8e6df', '#dad7cf', '#c3c7ca'][Math.floor(rng() * 3)] : carColor(rng()),
    }
    ;(isVan ? traffic.van : traffic.car).push(it)
  }

  function addStreetCell(i, j, kind, sCell, dCell, rng) {
    cellBase.s = sCell; cellBase.d = dCell
    const hs = CELL_S / 2, hd = CELL_D / 2, R = ROAD_HALF, S1 = R + WALK_W
    const cross = kind === 'cross' || kind === 'junction'
    const along = kind === 'length' || kind === 'junction'
    if (cross) {
      strip(solid, STREET_COL.asphalt, -R, R, -hd, hd, 0.10)
      if (kind === 'cross') {
        for (const sx of [-1, 1]) {
          strip(solid, STREET_COL.walk, sx * R, sx * S1, -hd, hd, 0.17)
          strip(solid, STREET_COL.curb, sx * (R - 0.02), sx * (R + 0.22), -hd, hd, 0.19)
          strip(solid, STREET_COL.verge, sx * S1, sx * hs, -hd, hd, 0.13)
        }
        for (const dd of [-6.6, 0, 6.6]) strip(solid, STREET_COL.line, -0.07, 0.07, dd - 1.2, dd + 1.2, 0.115)
      }
    }
    if (along) {
      strip(solid, STREET_COL.asphalt, -hs, hs, -R, R, kind === 'junction' ? 0.112 : 0.10)
      if (kind === 'length') {
        for (const sz of [-1, 1]) {
          strip(solid, STREET_COL.walk, -hs, hs, sz * R, sz * S1, 0.17)
          strip(solid, STREET_COL.curb, -hs, hs, sz * (R - 0.02), sz * (R + 0.22), 0.19)
          strip(solid, STREET_COL.verge, -hs, hs, sz * S1, sz * hd, 0.13)
        }
        for (const du of [-6.6, 0, 6.6]) strip(solid, STREET_COL.line, du - 1.2, du + 1.2, -0.07, 0.07, 0.115)
      }
    }
    if (kind === 'junction') {
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
        strip(solid, STREET_COL.walk, sx * R, sx * hs, sz * R, sz * hd, 0.17)
        strip(solid, STREET_COL.curb, sx * (R - 0.02), sx * (R + 0.22), sz * R, sz * hd, 0.19)
        strip(solid, STREET_COL.curb, sx * R, sx * hs, sz * (R - 0.02), sz * (R + 0.24), 0.19)
      }
      // Zebrastreifen über beide Straßen
      for (const side of [-1, 1]) for (let k = 0; k < 4; k++) {
        const off = R + 1.0 + k * 0.85
        strip(solid, STREET_COL.line, -R + 0.5, R - 0.5, side * off, side * (off + 0.45), 0.125)
        strip(solid, STREET_COL.line, side * off, side * (off + 0.45), -R + 0.5, R - 0.5, 0.125)
      }
    }
    // ---- Straßenlaterne ----
    if (rng() < (kind === 'junction' ? 0.9 : 0.62)) {
      let ls, ld, ts, td
      if (kind === 'cross') { const sx = rng() < 0.5 ? 1 : -1, dd = (rng() < 0.5 ? 1 : -1) * (hd - 2.4); ls = sCell + sx * (S1 + 0.9); ld = dCell + dd; ts = sCell; td = dCell + dd }
      else if (kind === 'length') { const sz = rng() < 0.5 ? 1 : -1, du = (rng() < 0.5 ? 1 : -1) * (hs - 2.2); ls = sCell + du; ld = dCell + sz * (S1 + 0.9); ts = sCell + du; td = dCell }
      else { const sx = rng() < 0.5 ? 1 : -1, sz = rng() < 0.5 ? 1 : -1; ls = sCell + sx * (R + 2.0); ld = dCell + sz * (R + 2.0); ts = sCell; td = dCell }
      const p = toLocal(ls, ld), gy = groundAt(ls, ld), c = toLocal(ts, td)
      const dx = c.x - p.x, dz = c.z - p.z, dl = Math.hypot(dx, dz) || 1, ux = dx / dl, uz = dz / dl
      solid.add(M.settlement, boxGeo(0.3, 0.5, 0.3, { x: p.x, y: gy + 0.25, z: p.z, c: '#6e6f6b' }))
      solid.add(M.settlement, boxGeo(0.13, 5.5, 0.13, { x: p.x, y: gy + 2.95, z: p.z, c: '#4b555b' }))
      const arm = rodGeo([p.x, gy + 5.6, p.z], [p.x + ux * 1.0, gy + 5.75, p.z + uz * 1.0], 0.05, 5, '#4b555b')
      if (arm) solid.add(M.settlement, arm)
      solid.add(M.settlement, boxGeo(0.62, 0.12, 0.3, { x: p.x + ux * 1.05, y: gy + 5.73, z: p.z + uz * 1.05, ry: Math.atan2(-uz, ux), c: '#f4ebc8' }))
    }
    // ---- Bäume im Grünstreifen ----
    const nTrees = kind === 'junction' ? 0 : (rng() < 0.75 ? 1 : 0) + (rng() < 0.35 ? 1 : 0)
    for (let t = 0; t < nTrees; t++) {
      let ts, td
      if (kind === 'cross') { const sx = rng() < 0.5 ? 1 : -1; ts = sCell + sx * (S1 + 0.5 + rng() * 1.0); td = dCell + (rng() * 2 - 1) * (hd - 2.4) }
      else { const sz = rng() < 0.5 ? 1 : -1; td = dCell + sz * (S1 + 0.45 + rng() * 0.8); ts = sCell + (rng() * 2 - 1) * (hs - 2.4) }
      const p = toLocal(ts, td), gy = groundAt(ts, td)
      addSmallTree(detailOf, M, p.x, gy, p.z, 0.82 + rng() * 0.36, TREE_LEAVES[Math.floor(rng() * TREE_LEAVES.length)])
    }
    // ---- Geparkte Fahrzeuge am Fahrbahnrand ----
    if (traffic && kind === 'cross') {
      for (const sx of [-1, 1]) {
        if (rng() > 0.55) continue
        const slot = [-6.6, 0, 6.6][Math.floor(rng() * 3)]
        addParkedCar(sCell + sx * 3.4, dCell + slot, 'd', rng)
      }
    } else if (traffic && kind === 'length') {
      for (const sz of [-1, 1]) {
        if (rng() > 0.55) continue
        const slot = [-7.2, 0, 7.2][Math.floor(rng() * 3)]
        addParkedCar(sCell + slot, dCell + sz * 3.4, 's', rng)
      }
    }
  }

  function addParkCell(sCell, dCell, rng) {
    cellBase.s = sCell; cellBase.d = dCell
    const hs = CELL_S / 2, hd = CELL_D / 2
    strip(solid, STREET_COL.grass, -hs, hs, -hd, hd, 0.13)
    strip(solid, STREET_COL.path, 3.4, hs, -1.25, 1.25, 0.18)
    strip(solid, STREET_COL.path, -1.25, 1.25, 3.4, hd, 0.18)
    const c = toLocal(sCell, dCell), gy = groundAt(sCell, dCell)
    const plaza = new THREE.CylinderGeometry(3.95, 4.2, 0.9, 18).translate(c.x, gy - 0.22, c.z)
    solid.add(M.settlement, colorize(plaza, STREET_COL.stone))
    if (M.water) {
      const basin = new THREE.CylinderGeometry(1.75, 1.95, 0.56, 14).translate(c.x, gy + 0.5, c.z)
      solid.add(M.settlement, colorize(basin, '#a9a498'))
      const water = new THREE.CylinderGeometry(1.5, 1.5, 0.06, 14).translate(c.x, gy + 0.8, c.z)
      solid.add(M.water, water)
      solid.add(M.settlement, colorize(new THREE.CylinderGeometry(0.2, 0.32, 1.25, 10).translate(c.x, gy + 1.2, c.z), '#b3aea2'))
      solid.add(M.settlement, colorize(new THREE.CylinderGeometry(0.62, 0.24, 0.24, 12).translate(c.x, gy + 1.86, c.z), '#b3aea2'))
    }
    // Bänke und Blumenbeete (Bänke entlang der d-Achse ausgerichtet, damit sie auch in Kurven passen)
    for (const [du, dd] of [[6.4, -3.6], [-3.8, 6.2]]) {
      const p = toLocal(sCell + du, dCell + dd), y = groundAt(sCell + du, dCell + dd)
      const q = toLocal(sCell + du, dCell + dd + 1)
      const mB = new THREE.Matrix4().makeRotationY(Math.atan2(q.x - p.x, q.z - p.z)).setPosition(p.x, y, p.z)
      const addB = (g) => solid.add(M.settlement, g.applyMatrix4(mB))
      addB(boxGeo(0.55, 0.1, 2.1, { y: 0.55, c: '#7a5b3c' }))
      addB(boxGeo(0.1, 0.52, 2.1, { x: -0.26, y: 0.86, c: '#7a5b3c' }))
      for (const dz of [-0.8, 0.8]) addB(boxGeo(0.5, 0.55, 0.08, { y: 0.28, z: dz, c: '#3a444a' }))
    }
    for (const [du, dd, col] of [[-5.8, -5.2, '#b6513f'], [-6.6, 4.2, '#d7a43a'], [4.6, 5.9, '#8a4f7a']]) {
      const p = toLocal(sCell + du, dCell + dd), y = groundAt(sCell + du, dCell + dd)
      solid.add(M.settlement, boxGeo(1.9, 0.32, 1.1, { x: p.x, y: y + 0.28, z: p.z, c: '#6c8752' }))
      solid.add(M.settlement, boxGeo(1.5, 0.16, 0.8, { x: p.x, y: y + 0.5, z: p.z, c: col }))
    }
    for (const [du, dd] of [[-6.2, -1.6], [5.6, -6.2], [-5.8, 6.6], [6.6, 5.4], [1.8, -6.4]]) {
      const p = toLocal(sCell + du, dCell + dd), y = groundAt(sCell + du, dCell + dd)
      addSmallTree(detailOf, M, p.x, y, p.z, 0.9 + rng() * 0.4, TREE_LEAVES[Math.floor(rng() * TREE_LEAVES.length)])
    }
  }

  function sampleRoadYs(sFrom, dFrom, sTo, dTo, step) {
    const len = Math.hypot(sTo - sFrom, dTo - dFrom)
    const n = Math.max(2, Math.ceil(len / step) + 1)
    const arr = new Float32Array(n)
    for (let k = 0; k < n; k++) {
      const t = k / (n - 1)
      arr[k] = groundAt(sFrom + (sTo - sFrom) * t, dFrom + (dTo - dFrom) * t) + 0.09
    }
    return { ys: arr, yStep: len / (n - 1) }
  }

  function addLineTraffic(crossValid, lengthValid, o) {
    if (!traffic) return
    const LANE = 1.33 // Spurmitte: genug Abstand zu den geparkten Fahrzeugen (Mitte bei ±3,4 m)
    const rng = mulberry32((hash(o.seed * 5.1 + chunk.index * 3.7) * 4294967296) | 0)
    for (const [i, js] of crossValid) {
      const run = longestRun(js)
      if (!run || run[1] - run[0] < 1) continue
      const sLine = o.sC + i * CELL_S
      const dMin = o.dC + run[0] * CELL_D - 8.2, dMax = o.dC + run[1] * CELL_D + 8.2
      for (const dir of [1, -1]) {
        if (rng() < 0.15) continue
        // Rechtsverkehr: in +d-Richtung liegt die rechte Spur bei kleinerem s
        const lane = dir > 0 ? -LANE : LANE
        const { ys, yStep } = sampleRoadYs(sLine + lane, dMin, sLine + lane, dMax, 5)
        const isVan = rng() < 0.22
        ;(isVan ? traffic.van : traffic.car).push({
          mode: 'cross', kappa, sRel: sLine - cs, dMin, dMax, lane, dir,
          speed: 6.2 + rng() * 3.4, phase: rng(), ys, yStep, scale: isVan ? 0.94 : 0.9 + rng() * 0.12,
          color: isVan ? '#e6e3dc' : carColor(rng()),
        })
      }
    }
    for (const [j, is] of lengthValid) {
      const run = longestRun(is)
      if (!run || run[1] - run[0] < 1) continue
      const dLine = o.dC + j * CELL_D
      const uMin = Math.max(1, o.sC + run[0] * CELL_S - cs - 7.5)
      const uMax = Math.min(CH - 1, o.sC + run[1] * CELL_S - cs + 7.5)
      if (uMax - uMin < 18) continue
      for (const dir of [1, -1]) {
        if (rng() < 0.25) continue
        const lane = dir > 0 ? LANE : -LANE
        const { ys, yStep } = sampleRoadYs(cs + uMin, dLine + lane, cs + uMax, dLine + lane, 4)
        const r = rng()
        const kind = r < 0.09 ? 'bus' : r < 0.27 ? 'van' : 'car'
        ;traffic[kind].push({
          mode: 'length', kappa, cs, d: dLine, lane, uMin, uMax, dir,
          speed: kind === 'bus' ? 5.4 + rng() * 1.6 : 6.2 + rng() * 3.0, phase: rng(), ys, yStep,
          scale: kind === 'bus' ? 1 : kind === 'van' ? 0.94 : 0.9 + rng() * 0.12,
          color: kind === 'bus' ? ['#e3b23c', '#cfd3d6', '#3b6f9c'][Math.floor(rng() * 3)] : kind === 'van' ? '#e6e3dc' : carColor(rng()),
        })
      }
    }
  }

  // ---- Wahrzeichen ----
  for (const lm of lmList) {
    if (lm.sM < sA - 80 || lm.sM > sB + 80) continue
    const rr = mulberry32((lm.seed * 977 + 13) | 0)
    // Gelände unter dem gesamten Bauwerk abtasten. Die Frankfurter Skyline reicht mit ihren
    // Türmen bis rund 100 m nach hinten, deshalb wird dort die gesamte Grundfläche erfasst
    // und das gemeinsame Sockelgeschoss entsprechend groß und versetzt gegründet.
    const skyline = lm.type === 'skyline'
    const ext = skyline ? 100 : 36
    const steps = skyline ? 8 : 4
    let gyMin = Infinity, gyMax = -Infinity
    for (let i = 0; i <= steps; i++) for (let j = 0; j <= steps; j++) {
      const g = groundAt(lm.sM + -ext + (2 * ext * i) / steps, lm.d + -ext + (2 * ext * j) / steps)
      gyMin = Math.min(gyMin, g); gyMax = Math.max(gyMax, g)
    }
    const p = arcPoint(kappa, lm.sM - cs, lm.d)
    const m = new THREE.Matrix4().makeRotationY(-p.h).setPosition(p.x, gyMax, p.z)
    const tmpBag = { add: (mat, g) => { g.applyMatrix4(m); solid.add(mat, g) } }
    addLandmark(tmpBag, M, new THREE.Matrix4(), rr, lm)
    if (skyline) {
      const mFound = m.clone().multiply(new THREE.Matrix4().makeTranslation(0, 0, -28))
      addFoundation(solid, M, mFound, 144, 152, gyMin - 2, gyMax + 0.3)
    } else {
      addFoundation(solid, M, m, 84, 84, gyMin - 3, gyMax + 0.3)
    }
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
      addFarm(solid, M, m, rr, { style: styleProf, det: detailOf }, null, null)
      continue
    }
    const i0 = Math.ceil((sA - o.sC) / CELL_S), i1 = Math.floor((sB - o.sC) / CELL_S)
    const jMax = Math.floor((o.Rd + 20) / CELL_D)
    const isCityS = o.kind === 'city'
    const cityKeyS = cityKeyOf(o)
    const crossValid = new Map(), lengthValid = new Map()
    for (let i = i0; i <= i1; i++) {
      for (let j = -jMax; j <= jMax; j++) {
        const sCell = o.sC + i * CELL_S, dCell = o.dC + j * CELL_D
        // Jede Zelle gehört genau einem Abschnitt [cs, cs + CH), sonst würden Straßen,
        // Häuser und Fahrzeuge an Abschnittsgrenzen doppelt gebaut.
        if (sCell < cs - 1e-6 || sCell >= cs + CH - 1e-6) continue
        const ex = (sCell - o.sC) / o.Rs, ey = (dCell - o.dC) / o.Rd
        const e = ex * ex + ey * ey
        const streetKind = isCityS ? streetCellType(i, j) : null
        if (e > (streetKind ? 1.08 : 1)) continue
        if (sCell < align.leadIn - 40 || sCell > plan.total - 30) continue
        const ad = Math.abs(dCell)
        if (ad < 16 || ad > 440) continue
        // Bahnhofsgebäude und Vorplatz freihalten
        if (plan.inStationZone(sCell, 0) && ad < 34) continue
        // Wasser freihalten
        const wI = waterInfluence(plan, sCell, dCell)
        if (wI && wI.w > 0.12) continue
        // Wahrzeichen freihalten (Skyline mit großer Sockelfläche)
        if (lmList.some(l => Math.abs(l.sM - sCell) < (l.type === 'skyline' ? 132 : 58) && Math.abs(l.d - dCell) < (l.type === 'skyline' ? 104 : 52))) continue
        // Gelände am Bauplatz prüfen: Auf hohen Lagen und steilen Hängen über dem Gleis
        // wird nicht gebaut (sonst stehen Häuserreihen wie Treppen am Berg, besonders in den Alpen).
        const p = arcPoint(kappa, sCell - cs, dCell)
        const g1 = groundAt(sCell, dCell)
        const gN = groundAt(sCell, dCell + 8 * (o.side || 1)), gS = groundAt(sCell, dCell - 8 * (o.side || 1))
        const gE = groundAt(sCell + 8, dCell), gW = groundAt(sCell - 8, dCell)
        const gMin = Math.min(g1, gN, gS, gE, gW), gMax = Math.max(g1, gN, gS, gE, gW)
        const alpine = P.hillAmp > 120
        // ---- Straßen und Parks in Städten ----
        if (streetKind) {
          if (alpine ? (g1 > 14 || gMax - gMin > 7) : gMax - gMin > 8.5) continue
          addStreetCell(i, j, streetKind, sCell, dCell, mulberry32((hash(o.seed * 2.3 + i * 7.13 + j * 5.77 + 3.1) * 4294967296) | 0))
          if (isCrossLine(i)) { let a = crossValid.get(i); if (!a) crossValid.set(i, a = []); a.push(j) }
          if (isLengthLine(j)) { let a = lengthValid.get(j); if (!a) lengthValid.set(j, a = []); a.push(i) }
          continue
        }
        if (e > 1) continue
        if (isCityS && isParkCell(i, j)) {
          if (alpine ? (g1 > 14 || gMax - gMin > 6) : gMax - gMin > 8) continue
          addParkCell(sCell, dCell, mulberry32((hash(o.seed * 4.1 + i * 3.17 + j * 9.31) * 4294967296) | 0))
          continue
        }
        const rr = mulberry32((hash(o.seed * 3.7 + i * 12.9898 + j * 78.233) * 4294967296) | 0)
        const h0 = rr(), h1 = rr(), h2 = rr(), h3 = rr(), h4 = rr(), h5 = rr(), h6 = rr()
        const edgeFall = 1 - 0.45 * Math.pow(e, 1.5)
        const dens = Math.min(0.97, (o.density ?? 0.6) * edgeFall * (isCityS ? (0.62 + 0.5 * (P.settleDensity ?? 0.5)) * 1.9 : 0.8))
        if (g1 > (alpine ? 12 : 38) || gMax - gMin > (alpine ? 4.5 : 9)) continue
        // Kirche im Ortszentrum
        const isVillage = o.kind === 'village' || o.kind === 'hamlet'
        if (isVillage && i === 0 && j === 0 && h0 < (P.church ?? 0.8)) {
          const gyC = g1
          const m = new THREE.Matrix4().makeRotationY(-p.h + (o.side < 0 ? Math.PI : 0)).setPosition(p.x, gyC, p.z)
          addFoundation(solid, M, m, 10, 20, gyC - 2, gyC + 0.3)
          addChurch(solid, M, m, rr, { wall: SDefault.walls[Math.floor(h3 * SDefault.walls.length)], roof: SDefault.roofs[Math.floor(h4 * SDefault.roofs.length)], style: styleProf, towerH: o.kind === 'village' ? 21 + h5 * 7 : 16 + h5 * 5 })
          continue
        }
        if (h0 > dens) continue
        if (isVillage && i === 0 && j === 0) continue
        const faceRight = o.side < 0 ? Math.PI : 0
        let yaw = -p.h + faceRight + (h1 - 0.5) * 0.22
        if (h2 < 0.24 && o.kind !== 'city') yaw += Math.PI / 2
        const m = new THREE.Matrix4().makeRotationY(yaw).setPosition(p.x, gMax + 0.05, p.z)

        const cityKey = cityKeyS
        const S = (cityKey && CITY_STYLES[cityKey]) || STYLES[styleProf] || STYLES.plaster
        // Jede Großstadt bekommt eine eigene Mischung aus Wohnblöcken, Türmen und Gewerbe
        const cityTone = cityKey === 'frankfurt' ? 'office' : cityKey === 'berlin' ? 'block' : cityKey === 'muenchen' ? 'wohn' : cityKey === 'hamburg' ? 'kontor' : cityKey === 'koeln' ? 'wohn' : cityKey === 'stuttgart' ? 'hang' : cityKey === 'karlsruhe' ? 'wohn' : 'wohn'
        const wall = S.walls[Math.floor(h3 * S.walls.length)]
        const roof = S.roofs[Math.floor(h4 * S.roofs.length)]
        const isCity = isCityS
        const innerCity = e < 0.5
        const floorMax = Math.max(1, Math.round((cityKey === 'frankfurt' || cityKey === 'berlin' ? 6 : cityKey === 'muenchen' ? 5 : P.maxFloors || 3)))
        let towerChance = (P.towerChance || 0) * (isCity ? (1 - e) * 1.8 : 0)
        let blockChance = (P.blockChance || 0.05) * (isCity ? 1 + (1 - e) * 1.2 : 0.25)
        let hallChance = (P.hallChance || 0.03) * (isCity ? 0.8 + e * 0.8 : 0.2)
        if (isCity) {
          if (cityTone === 'office') { towerChance *= 2.4; blockChance *= 1.25; hallChance *= 1.3 }
          else if (cityTone === 'block') { towerChance *= 1.7; blockChance *= 1.55; hallChance *= 0.8 }
          else if (cityTone === 'wohn') { towerChance *= 0.25; blockChance *= 1.18; hallChance *= 0.55 }
          else if (cityTone === 'kontor') { towerChance *= 0.5; blockChance *= 1.35; hallChance *= 1.25 }
          else if (cityTone === 'hang') { towerChance *= 0.4; blockChance *= 1.2; hallChance *= 0.9 }
          // Stadtteile: Altstadt München, Plattenbau-Ring Berlin, Bahnhofsviertel Frankfurt, Kontorhäuser Hamburg
          if (cityKey === 'muenchen' && innerCity) { towerChance *= 0.25; hallChance *= 0.45; blockChance *= 0.85 }
          else if (cityKey === 'berlin' && !innerCity) { towerChance *= 0.4; blockChance *= 1.45 }
          else if (cityKey === 'frankfurt' && innerCity) { towerChance *= 0.5; blockChance *= 1.55; hallChance *= 0.55 }
          else if (cityKey === 'hamburg' && innerCity) { hallChance *= 1.45; blockChance *= 1.15 }
        }

        if (towerChance > 0.02 && h5 < towerChance) {
          const w = 16 + h6 * 8, dp = 14 + h1 * 6, floors = 10 + Math.floor(h2 * 14)
          const h = floors * 3.3
          addFoundation(solid, M, m, w, dp, gMin, gMax + 0.05)
          addTower(solid, M, m, rr, { w, dp, h, wall: ['#9aa4ac', '#b4bcc0', '#7e8a94', '#c2c8cc'][Math.floor(h3 * 4)], glass: GLASS[Math.floor(h4 * GLASS.length)], det: detailOf })
          continue
        }
        if (hallChance > 0.02 && h5 < hallChance) {
          const w = 26 + h6 * 20, dp = 16 + h1 * 8, h = 8 + h2 * 3.5
          addFoundation(solid, M, m, w, dp, gMin, gMax + 0.05)
          addHall(solid, M, m, rr, { w, dp, h, wall: ['#b8a99a', '#a8a39c', '#c2b4a4', '#94a0a6', '#a67a63'][Math.floor(h3 * 5)], roof: ['#5a6064', '#4c5256', '#6b5a4e'][Math.floor(h4 * 3)] })
          continue
        }
        if (blockChance > 0.02 && h5 < blockChance && (isCity || o.kind === 'village')) {
          const platten = cityKey === 'berlin' && !innerCity // Plattenbau im Außenring: gleichmäßige Geschosshöhe, Fensterbänder
          const w = (isCity ? 15 : 12) + h6 * 9, dp = (isCity ? 11 : 9.5) + h1 * 5
          const floors = isCity ? (platten ? 4 + Math.floor(h2 * 3) : 3 + Math.floor(h2 * (floorMax - 1))) : 2 + Math.floor(h2 * 2)
          const h = floors * 3.05 + 0.6
          addFoundation(solid, M, m, w, dp, gMin, gMax + 0.05)
          addBlock(solid, M, m, rr, { w, dp, h, floors, wall: BLOCK_WALLS[Math.floor(h3 * BLOCK_WALLS.length)], roof: BLOCK_ROOFS[Math.floor(h4 * BLOCK_ROOFS.length)], band: platten || h2 < 0.45, det: detailOf })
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
          addSchool(solid, M, m, rr, { w, dp, h, wall: S.walls[Math.floor(h3 * S.walls.length)], roof: BLOCK_ROOFS[Math.floor(h4 * BLOCK_ROOFS.length)], trims: S.trim, det: detailOf })
        } else if (isCity && e < 0.85 && (kind === 'row' || (kind === 'house' && e < 0.72)) && rr() < 0.84) {
          // Doppelhäuser: zwei schmalere Reihenhäuser teilen sich die Zelle. Zusammen mit den
          // Straßen- und Parkzellen behalten die Städte so ihre frühere Baudichte.
          for (const off of [-5.05, 5.05]) {
            const w2 = 8.2 + rr() * 1.5
            const dp2 = kind === 'row' ? 8.4 + rr() * 2.2 : 7.4 + rr() * 2.8
            const fl2 = kind === 'row' ? 2 + Math.floor(rr() * 2) : (rr() < 0.3 ? 2 : 1)
            const h2b = 2.9 * fl2 + 0.45
            const p2 = arcPoint(kappa, sCell + off - cs, dCell)
            const m2 = new THREE.Matrix4().makeRotationY(yaw).setPosition(p2.x, gMax + 0.05, p2.z)
            addFoundation(solid, M, m2, w2, dp2, gMin, gMax + 0.05)
            addHouse(solid, M, m2, rr, {
              w: w2, dp: dp2, h: h2b, floors: fl2,
              wall: S.walls[Math.floor(rr() * S.walls.length)], roof: S.roofs[Math.floor(rr() * S.roofs.length)],
              style: styleProf, trim: S.trim, det: detailOf,
            })
          }
        } else {
          const w = kind === 'row' ? 9 + h6 * 3 : 8.8 + h6 * 4.6
          const dp = kind === 'row' ? 8.5 + h1 * 2.2 : 7.4 + h1 * 3.4
          const floors = kind === 'row' ? 2 + Math.floor(h2 * 2) : (isCity ? 1 + Math.floor(h2 * 2.2) : (h2 < 0.3 ? 2 : 1))
          const h = 2.9 * floors + 0.45
          addFoundation(solid, M, m, w, dp, gMin, gMax + 0.05)
          addHouse(solid, M, m, rr, { w, dp, h, floors, wall, roof, style: styleProf, trim: S.trim, det: detailOf })
        }
      }
    }
    if (isCityS) addLineTraffic(crossValid, lengthValid, o)
  }
}
