import * as THREE from 'three'
import { STATION, CHUNK } from './config.js'
import {
  boxGeo, rodGeo, planeGeo, archShape, createGeoBag, colorize,
} from './geometry.js'
import {
  makePlatformSignTexture, makeHangingSignTexture, makeDepartureBoardTexture,
  makeClockTexture, makeStationTitleTexture,
} from './textures.js'

/**
 * Beschilderung und Anzeigen des Startbahnhofs.
 * Die Texte kommen aus den Streckendaten; die Architektur ist ein eigener, vereinfachter Entwurf.
 */
export function createStationKit(route, M) {
  const name = route.from || 'Bahnhof'
  const platformLabel = route.stations?.[0]?.platform || 'Gleis 14'
  const platformNum = (platformLabel.match(/\d+/) || ['14'])[0]
  const tPlatform = makePlatformSignTexture(name, platformLabel)
  const tHanging = makeHangingSignTexture(name, platformNum)
  const tBoard = makeDepartureBoardTexture(route, '08:12')
  const tClock = makeClockTexture('08:12')
  const tTitle = makeStationTitleTexture(name)

  const mat = (opts) => new THREE.MeshStandardMaterial({ roughness: 0.62, metalness: 0.05, ...opts })
  const mats = {
    platformSign: mat({ map: tPlatform, polygonOffset: true, polygonOffsetFactor: -3 }),
    hangingSign: mat({ map: tHanging, roughness: 0.5, polygonOffset: true, polygonOffsetFactor: -3 }),
    title: mat({ map: tTitle, transparent: true, roughness: 0.68, metalness: 0.12, polygonOffset: true, polygonOffsetFactor: -4, alphaTest: 0.04 }),
    board: new THREE.MeshBasicMaterial({ map: tBoard, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -3 }),
    clock: new THREE.MeshBasicMaterial({ map: tClock, transparent: true, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -3 }),
  }
  return {
    name, platformLabel, platformNum, mats,
    dispose() {
      tPlatform.dispose(); tHanging.dispose(); tBoard.dispose(); tClock.dispose(); tTitle.dispose()
      for (const m of Object.values(mats)) m.dispose()
    },
  }
}

function canopyY(x) {
  const dx = Math.max(-1, Math.min(1, (x - STATION.canopyCx) / STATION.canopyRx))
  return STATION.canopyY0 + STATION.canopyRy * Math.sqrt(Math.max(0, 1 - dx * dx))
}

function archPoint(theta) {
  return {
    x: STATION.canopyCx + STATION.canopyRx * Math.cos(theta),
    y: STATION.canopyY0 + STATION.canopyRy * Math.sin(theta),
  }
}

function archGridGeometry(theta0, theta1, zA, zB, nTheta = 22) {
  const pos = [], uv = [], idx = []
  for (let i = 0; i <= nTheta; i++) {
    const th = theta0 + (theta1 - theta0) * (i / nTheta)
    const p = archPoint(th)
    pos.push(p.x, p.y, zA, p.x, p.y, zB)
    uv.push(i / nTheta * 4, 0, i / nTheta * 4, 1)
  }
  for (let i = 0; i < nTheta; i++) {
    const a = i * 2, b = a + 1, c = a + 2, d = a + 3
    idx.push(a, c, b, b, c, d)
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  g.setIndex(idx); g.computeVertexNormals()
  return g
}

/** Doppelseitiges Schild aus zwei korrekt lesbaren Einzelflächen. */
function addDoubleFacedSign(bag, material, w, h, x, y, z, facing = 'z') {
  if (facing === 'z') {
    bag.add(material, planeGeo(w, h, { x, y, z: z - 0.012, ry: Math.PI }))
    bag.add(material, planeGeo(w, h, { x, y, z: z + 0.012 }))
  } else {
    bag.add(material, planeGeo(w, h, { x: x - 0.012, y, z, ry: -Math.PI / 2 }))
    bag.add(material, planeGeo(w, h, { x: x + 0.012, y, z, ry: Math.PI / 2 }))
  }
}

function archPanelGeometry(w, h, r, x, base, zCenter) {
  const g = new THREE.ShapeGeometry(archShape(w, h, r), 18)
  g.rotateY(-Math.PI / 2)
  g.translate(x, base, zCenter - w / 2)
  return g
}

/**
 * Ergänzt einen Weltabschnitt um Bahnsteig, Bahnsteighalle und Empfangsgebäude.
 * Läuft nur in den geraden Abschnitten des Startbahnhofs (kappa = 0).
 */
export function addStationChunk(group, chunk, kit, M, route) {
  const s0 = chunk.start, s1 = s0 + CHUNK
  if (s1 <= STATION.start - 2 || s0 >= STATION.facadeEnd + 2) return
  const zOf = (s) => -(s - s0)
  const solid = createGeoBag(), glass = createGeoBag()

  // ---------- Bahnsteig ----------
  {
    const a = Math.max(STATION.platformStart, s0), b = Math.min(STATION.platformEnd, s1)
    if (b - a > 0.5) {
      const len = b - a, zc = zOf((a + b) / 2)
      const x0 = STATION.platformX0, x1 = STATION.platformX1
      const width = x1 - x0, cx = (x0 + x1) / 2
      // Unterbau + Deckschicht
      solid.add(M.concreteDark, boxGeo(width - 0.22, 0.68, len, { x: cx, y: -0.12, z: zc }))
      solid.add(M.platformTop, boxGeo(width, 0.16, len, { x: cx, y: STATION.platformY - 0.08, z: zc }))
      // Bahnsteigkante, Sicherheitslinie, Taststreifen
      solid.add(M.concreteDark, boxGeo(0.30, 0.30, len, { x: x0 + 0.15, y: STATION.platformY - 0.14, z: zc }))
      solid.add(M.safetyLine, boxGeo(0.15, 0.018, len, { x: x0 + 0.55, y: STATION.platformY + 0.009, z: zc }))
      glass.add(M.tactile, boxGeo(0.42, 0.018, len, { x: x0 + 1.02, y: STATION.platformY + 0.012, z: zc }))
      // Gegenbahnsteig auf der linken Gleisseite (gleiche Höhe, nur mit Kante/Sicherheitslinie)
      const lx0 = -x1, lx1 = -x0, lcx = -cx
      solid.add(M.concreteDark, boxGeo(width - 0.22, 0.68, len, { x: lcx, y: -0.12, z: zc }))
      solid.add(M.platformTop, boxGeo(width, 0.16, len, { x: lcx, y: STATION.platformY - 0.08, z: zc }))
      solid.add(M.concreteDark, boxGeo(0.30, 0.30, len, { x: lx1 - 0.15, y: STATION.platformY - 0.14, z: zc }))
      solid.add(M.safetyLine, boxGeo(0.15, 0.018, len, { x: lx1 - 0.55, y: STATION.platformY + 0.009, z: zc }))
      glass.add(M.tactile, boxGeo(0.42, 0.018, len, { x: lx1 - 1.02, y: STATION.platformY + 0.012, z: zc }))
      // Abschlusskante am Bahnsteigende
      if (b >= STATION.platformEnd - 0.6) {
        solid.add(M.concreteDark, boxGeo(width, 1.0, 0.4, { x: cx, y: 0.05, z: zOf(b) + 0.2 }))
        solid.add(M.concreteDark, boxGeo(width, 1.0, 0.4, { x: lcx, y: 0.05, z: zOf(b) + 0.2 }))
      }
    }
  }

  // ---------- Bahnsteighalle (Bogen mit Stahlbindern und Glasdach) ----------
  {
    const a = Math.max(STATION.start, s0), b = Math.min(STATION.facadeEnd, s1)
    if (b - a > 1) {
      const zA = zOf(a), zB = zOf(b)
      // Dachhaut
      glass.add(M.shedGlass, archGridGeometry(0.055, Math.PI - 0.055, zA, zB, 24))
      // Längspfetten
      const purlinXs = [-9.4, -6.8, -4.2, -1.6, STATION.canopyCx, 2.5, 5.2, 7.7, 9.8]
      for (const x of purlinXs) {
        solid.add(M.shedSteel, rodGeo([x, canopyY(x) - 0.10, zA], [x, canopyY(x) - 0.10, zB], 0.052, 6))
      }
      // Binder (Rippen) im 14-m-Raster
      const k0 = Math.ceil((a - STATION.start) / STATION.bay), k1 = Math.floor((b - STATION.start) / STATION.bay)
      const ribZs = []
      const thetaSegs = 20
      for (let k = k0; k <= k1; k++) {
        const sRib = STATION.start + k * STATION.bay
        const zR = zOf(sRib); ribZs.push(zR)
        let prev = archPoint(0.04)
        for (let i = 1; i <= thetaSegs; i++) {
          const th = 0.04 + (Math.PI - 0.08) * (i / thetaSegs)
          const p = archPoint(th)
          solid.add(M.shedSteel, rodGeo([prev.x, prev.y, zR], [p.x, p.y, zR], 0.115, 6))
          prev = p
        }
        // Stützen auf rechtem und linkem Bahnsteig
        for (const [cx, baseY] of [[8.25, STATION.platformY], [-7.35, STATION.platformY]]) {
          const topY = canopyY(cx) - 0.12
          solid.add(M.shedSteel, boxGeo(0.26, topY - baseY, 0.26, { x: cx, y: (topY + baseY) / 2, z: zR }))
          solid.add(M.stoneDark, boxGeo(0.52, 0.5, 0.52, { x: cx, y: baseY + 0.25, z: zR }))
          solid.add(M.shedSteel, boxGeo(0.62, 0.16, 0.62, { x: cx, y: topY - 0.06, z: zR }))
          // Kopfstrebe zum Bogen
          const mid = archPoint(Math.PI * 0.5)
          solid.add(M.shedSteel, rodGeo([cx, topY - 0.3, zR], [cx, canopyY(cx) + 0.55, zR], 0.06, 5))
        }
      }
      // Windverbände zwischen benachbarten Bogen
      if (ribZs.length >= 2) {
        const braces = 10
        for (let r = 0; r < ribZs.length - 1; r++) {
          for (let i = 0; i < braces; i++) {
            const t0 = 0.28 + (Math.PI - 0.56) * (i / braces), t1 = 0.28 + (Math.PI - 0.56) * ((i + 1) / braces)
            const pA = archPoint(t0), pB = archPoint(t1)
            if (r % 2 === 0) solid.add(M.shedSteel, rodGeo([pA.x, pA.y + 0.08, ribZs[r]], [pB.x, pB.y + 0.08, ribZs[r + 1]], 0.032, 5))
            else solid.add(M.shedSteel, rodGeo([pB.x, pB.y + 0.08, ribZs[r]], [pA.x, pA.y + 0.08, ribZs[r + 1]], 0.032, 5))
          }
        }
      }
      // Hallenlampen: an jedem zweiten Binder zwei Leuchten über dem Bahnsteig
      for (let k = k0; k <= k1; k++) {
        if ((k + 100) % 2 !== 0) continue
        const zR = zOf(STATION.start + k * STATION.bay)
        for (const lx of [4.15, 7.25]) {
          const ceilY = canopyY(lx) - 0.15
          const lampY = 8.35
          if (ceilY - lampY < 0.4) continue
          solid.add(M.shedSteel, rodGeo([lx, ceilY, zR], [lx, lampY + 0.05, zR], 0.026, 5))
          solid.add(M.shedSteel, boxGeo(1.05, 0.09, 0.32, { x: lx, y: lampY, z: zR }))
          glass.add(M.lampWarm, boxGeo(0.86, 0.028, 0.2, { x: lx, y: lampY - 0.064, z: zR }))
        }
      }
    }
  }

  // ---------- Hängeschilder, Abfahrtstafeln, Uhren ----------
  const sHanging = [-336, -252, -168, -84, 2]
  for (const s of sHanging) {
    if (s < s0 + 2.2 || s > s1 - 2.2) continue
    const z = zOf(s), x = 5.35, y = 5.1
    solid.add(M.stationRoof, boxGeo(3.32, 0.80, 0.11, { x, y, z }))
    for (const dx of [-1.25, 1.25]) solid.add(M.shedSteel, rodGeo([x + dx, y + 0.4, z], [x + dx, canopyY(x + dx) - 0.14, z], 0.022, 5))
    addDoubleFacedSign(glass, kit.mats.hangingSign, 3.16, 0.68, x, y, z, 'z')
  }
  const sBoards = [-24, -148, -272]
  for (const s of sBoards) {
    if (s < s0 + 1.7 || s > s1 - 1.7) continue
    const z = zOf(s), x = 6.25, y = 5.85, w = 2.75, h = 1.85
    solid.add(M.stationRoof, boxGeo(w + 0.14, h + 0.14, 0.16, { x, y, z }))
    for (const dx of [-1.2, 1.2]) solid.add(M.shedSteel, rodGeo([x + dx, y + h / 2, z], [x + dx, canopyY(x + dx) - 0.14, z], 0.03, 5))
    addDoubleFacedSign(glass, kit.mats.board, w, h, x, y, z, 'z')
  }
  const sClocks = [-6, -76, -158, -242, -326]
  for (const s of sClocks) {
    if (s < s0 + 1 || s > s1 - 1) continue
    const z = zOf(s), x = 4.85, y = 5.25
    solid.add(M.stationRoof, new THREE.CylinderGeometry(0.56, 0.56, 0.16, 28).rotateX(Math.PI / 2).translate(x, y, z))
    solid.add(M.shedSteel, rodGeo([x, y + 0.5, z], [x, canopyY(x) - 0.14, z], 0.026, 5))
    const face = new THREE.CircleGeometry(0.5, 44)
    glass.add(kit.mats.clock, face.clone().rotateY(Math.PI).translate(x, y, z - 0.085))
    glass.add(kit.mats.clock, face.clone().translate(x, y, z + 0.085))
  }

  // ---------- Bahnsteig-Namensschilder auf Pfosten ----------
  const sPosts = [-352, -290, -218, -110, -46, 18]
  for (const s of sPosts) {
    if (s < s0 + 1.6 || s > s1 - 1.6) continue
    const z = zOf(s), x = 3.55, y = 3.15, w = 2.25, h = 0.68
    solid.add(M.signPost, boxGeo(0.09, 2.85, 0.09, { x: x + 0.05, y: 1.95, z }))
    solid.add(M.stationRoof, boxGeo(0.09, h + 0.08, w + 0.08, { x: x, y, z }))
    addDoubleFacedSign(glass, kit.mats.platformSign, w, h, x, y, z, 'x')
    // kleines Bahnsteignummern-Feld darunter
    solid.add(M.stationRoof, boxGeo(0.07, 0.26, 0.5, { x: x, y: y - 0.56, z: z + w / 2 + 0.35 }))
  }

  // ---------- Bänke und Abfalleimer ----------
  for (let k = 0; k < 4; k++) {
    const s = STATION.start + 21 + k * STATION.bay
    if (s < s0 + 1.5 || s > s1 - 1.5) continue
    const z = zOf(s), x = 7.45, top = STATION.platformY
    solid.add(M.benchWood, boxGeo(0.52, 0.075, 2.25, { x, y: top + 0.47, z }))
    solid.add(M.benchWood, boxGeo(0.08, 0.5, 2.25, { x: x + 0.31, y: top + 0.75, z, rz: -0.1 }))
    for (const dz of [-0.9, 0.9]) {
      solid.add(M.benchMetal, boxGeo(0.48, 0.46, 0.07, { x, y: top + 0.23, z: z + dz }))
      solid.add(M.benchMetal, boxGeo(0.07, 0.54, 0.07, { x: x + 0.3, y: top + 0.7, z: z + dz }))
    }
    solid.add(M.benchMetal, boxGeo(0.06, 0.05, 2.2, { x: x + 0.28, y: top + 1.0, z }))
    // Abfalleimer
    solid.add(M.trashBin, new THREE.CylinderGeometry(0.23, 0.2, 0.82, 12).translate(x + 0.1, top + 0.41, z + 1.65))
    solid.add(M.benchMetal, new THREE.CylinderGeometry(0.25, 0.25, 0.06, 12).translate(x + 0.1, top + 0.85, z + 1.65))
  }

  // ---------- Empfangsgebäude mit Bogengliederung ----------
  {
    const a = Math.max(STATION.start, s0), b = Math.min(STATION.facadeEnd + 1, s1)
    if (b - a > 1) {
      const len = b - a, zc = zOf((a + b) / 2), fx = STATION.facadeX
      const wallTop = 12.7, wallBase = -0.6
      solid.add(M.stone, boxGeo(STATION.facadeDepth, wallTop - wallBase, len, { x: fx + STATION.facadeDepth / 2, y: (wallTop + wallBase) / 2, z: zc }))
      // Sockel, Gesimse, Fries
      solid.add(M.stoneDark, boxGeo(0.28, 1.25, len, { x: fx - 0.1, y: STATION.platformY + 0.62, z: zc }))
      solid.add(M.stoneDark, boxGeo(0.5, 0.34, len, { x: fx - 0.18, y: 10.95, z: zc }))
      solid.add(M.stone, boxGeo(0.62, 0.34, len, { x: fx - 0.24, y: 12.55, z: zc }))
      solid.add(M.stone, boxGeo(0.26, 0.22, len, { x: fx - 0.1, y: 4.35, z: zc }))
      // Dach (Mansarde)
      const zn = zOf(a), zf = zOf(b)
      const frontSlope = [fx - 0.45, 12.72, 0, 14.35, 15.75, 13.35, 22.5, 15.75, 24.35, 12.72]
      const strip = (x0, y0, x1, y1) => {
        const g = new THREE.BufferGeometry()
        g.setAttribute('position', new THREE.Float32BufferAttribute([
          x0, y0, zn, x1, y1, zn, x1, y1, zf,
          x0, y0, zn, x1, y1, zf, x0, y0, zf,
        ], 3))
        g.computeVertexNormals()
        return g
      }
      solid.add(M.stationRoof, strip(frontSlope[0], frontSlope[1], frontSlope[3], frontSlope[4]))
      solid.add(M.stationRoof, strip(frontSlope[3], frontSlope[4], frontSlope[6], frontSlope[7]))
      solid.add(M.stationRoof, strip(frontSlope[6], frontSlope[7], frontSlope[8], frontSlope[9]))
      // Giebelwände an den Chunkgrenzen vermeiden sichtbare Lücken: dünne Traufbretter
      solid.add(M.stationRoof, boxGeo(0.18, 0.3, len, { x: fx - 0.42, y: 12.72, z: zc }))

      // Bogfenster im 7-m-Raster
      const kMin = Math.ceil((a + 3.4 + 376) / 7) - 1
      for (let k = kMin; k <= kMin + 12; k++) {
        const sWin = -376 + k * 7
        if (sWin < a + 3.35 || sWin > b - 3.35 || sWin > 34) continue
        const zw = zOf(sWin)
        // oberes Bogenfenster
        solid.add(M.stoneDark, archPanelGeometry(3.24, 6.02, 1.62, fx - 0.03, 4.52, zw))
        glass.add(M.stationGlass, archPanelGeometry(2.64, 5.56, 1.32, fx - 0.06, 4.75, zw))
        solid.add(M.stationRoof, boxGeo(0.07, 5.36, 0.075, { x: fx - 0.085, y: 4.75 + 2.68, z: zw }))
        solid.add(M.stationRoof, boxGeo(0.07, 0.075, 2.64, { x: fx - 0.085, y: 4.75 + 2.55, z: zw }))
        solid.add(M.stationRoof, boxGeo(0.07, 0.075, 2.64, { x: fx - 0.085, y: 4.75 + 4.22, z: zw }))
        // unteres Fenster / Eingang
        if (k % 2 === 0) {
          solid.add(M.stoneDark, archPanelGeometry(2.64, 3.12, 1.3, fx - 0.03, 1.25, zw))
          glass.add(M.stationGlass, archPanelGeometry(2.12, 2.72, 1.05, fx - 0.06, 1.45, zw))
          solid.add(M.stationRoof, boxGeo(0.07, 2.58, 0.07, { x: fx - 0.085, y: 1.45 + 1.29, z: zw }))
        } else {
          solid.add(M.stoneDark, archPanelGeometry(2.64, 3.12, 1.3, fx - 0.03, 1.25, zw))
          solid.add(M.stationRoof, boxGeo(0.08, 2.45, 1.75, { x: fx - 0.075, y: 2.38, z: zw }))
          solid.add(M.benchMetal, boxGeo(0.05, 0.06, 0.34, { x: fx - 0.13, y: 2.12, z: zw - 0.42 }))
        }
        // Pilaster zwischen den Achsen
        solid.add(M.stone, boxGeo(0.16, 9.8, 0.42, { x: fx - 0.06, y: 5.45, z: zw + 3.5 }))
        // Wandleuchte über dem unteren Fenster
        solid.add(M.stationRoof, boxGeo(0.2, 0.1, 0.55, { x: fx - 0.22, y: 4.12, z: zw }))
        glass.add(M.lampWarm, boxGeo(0.06, 0.05, 0.42, { x: fx - 0.31, y: 4.07, z: zw }))
      }

      // Großer Bahnhofsname am Fries
      const sTitle = -84
      if (sTitle >= a + 7 && sTitle <= b - 7) {
        glass.add(kit.mats.title, planeGeo(25, 1.24, { x: fx - 0.04, y: 11.72, z: zOf(sTitle), ry: -Math.PI / 2 }))
      }
    }
  }

  solid.flush(group, { cast: true, receive: true, prefix: 'station' })
  glass.flush(group, { cast: false, receive: false, prefix: 'station-detail' })
}
