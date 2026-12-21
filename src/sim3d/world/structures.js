// Brücken, Flüsse, Seen, Straßenüberführungen und alpine Bergkulisse.
import * as THREE from 'three'
import { boxGeo, rodGeo, cylGeo, planeGeo, colorize, mergeAll, arcPoint } from '../geometry.js'
import { terrainY, mountainColor } from './surface.js'
import { riverS, lakeDist, waterInfluence, TUNNEL_PORTAL_DEPTH, WATER_RIVER_DROP, WATER_LAKE_DROP } from './plan.js'
import { clamp, hash } from './noise.js'

// ---------- Hilfsgeometrie ----------
function quad4(a, b, c, d, color) {
  // a,b,c,d im Uhrzeigersinn von oben gesehen
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute([...a, ...b, ...c, ...a, ...c, ...d], 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 0, 1, 1, 0, 1], 2))
  g.computeVertexNormals()
  colorize(g, color)
  return g
}

// ---------- Flüsse und Seen: weltfeste Wasserflächen (einmal pro Strecke) ----------
export function buildStaticWater(plan, M) {
  const group = new THREE.Group()
  group.name = 'static-water'
  const geos = []
  // Der Wasserspiegel liegt 1,66 m (Fluss) bzw. 1,70 m (See) unter dem örtlichen Gleis.
  // Die Trasse ist im 3D-Raum angehoben und geneigt; die Wasserflächen folgen ihr deshalb
  // mit der Höhe der Abschnittslage an ihrer Bogenlänge (sonst lägen sie unter dem Gelände).
  const railY = (s) => (plan.align?.poseAt ? plan.align.poseAt(s).y : 0)
  for (const r of plan.rivers) {
    const half = r.width / 2
    const steps = 44
    const rows = []
    for (let i = 0; i <= steps; i++) {
      const d = -860 + (1720 * i) / steps
      const sC = riverS(r, d)
      const slope = Math.tan(r.angle) + Math.cos(d * 0.0045 + r.phase) * r.meander * 0.0045 + Math.cos(d * 0.0016 + r.phase * 2.3) * r.meander * 1.9 * 0.0016
      const halfS = half * Math.sqrt(1 + slope * slope)
      const sA = sC - halfS, sB = sC + halfS
      rows.push([plan.worldAtSD(sA, d), plan.worldAtSD(sB, d), sA, sB])
    }
    const pos = [], uv = [], idx = []
    for (let i = 0; i <= steps; i++) {
      const [a, b, sA, sB] = rows[i]
      pos.push(a.x, railY(sA) - WATER_RIVER_DROP, a.z, b.x, railY(sB) - WATER_RIVER_DROP, b.z)
      uv.push(0, i * 0.2, 1, i * 0.2)
      if (i < steps) { const k = i * 2; idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2) }
    }
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
    g.setIndex(idx); g.computeVertexNormals()
    geos.push(g)
  }
  for (const l of plan.lakes) {
    const rings = 4, segs = 30
    const center = plan.worldAtSD(l.sL, l.d)
    const pos = [center.x, railY(l.sL) - WATER_LAKE_DROP, center.z]
    const idx = []
    for (let ri = 1; ri <= rings; ri++) {
      const rr = ri / rings
      for (let si = 0; si < segs; si++) {
        const th = (si / segs) * Math.PI * 2
        const sL = l.sL + Math.cos(th) * l.rx * rr
        const w = plan.worldAtSD(sL, l.d + Math.sin(th) * l.rz * rr)
        pos.push(w.x, railY(sL) - WATER_LAKE_DROP, w.z)
      }
    }
    for (let si = 0; si < segs; si++) idx.push(0, 1 + si, 1 + ((si + 1) % segs))
    for (let ri = 1; ri < rings; ri++) {
      const a0 = 1 + (ri - 1) * segs, b0 = 1 + ri * segs
      for (let si = 0; si < segs; si++) {
        const s2 = (si + 1) % segs
        idx.push(a0 + si, b0 + si, a0 + s2, a0 + s2, b0 + si, b0 + s2)
      }
    }
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
    g.setIndex(idx); g.computeVertexNormals()
    geos.push(g)
  }
  if (geos.length) {
    const merged = mergeAll(geos)
    if (merged) {
      const mesh = new THREE.Mesh(merged, M.water)
      mesh.name = 'water'; mesh.receiveShadow = true
      group.add(mesh)
    }
  }
  return group
}

// ---------- Eisenbahnbrücke über einen Fluss (Abschnittsweise) ----------
// Alle Teile werden in Abschnittskoordinaten gebaut (x = quer, z = -(s - cs), y = Höhe).
// Die Abschnittsgruppe setzt der WorldStreamer an die vorberechnete Abschnittslage.
// Brückenbereiche werden in alignment.js gerade gehalten, damit Brückentafel, Träger
// und Pfeiler exakt unter dem Gleis liegen.
export function addBridgeChunk(solid, M, ctx) {
  const { chunk, plan } = ctx
  const cs = chunk.start, ce = cs + chunk.chunk
  const data = plan.chunkData(chunk.index)
  for (const r of data.bridgeRivers) {
    const s0 = r.bridgeS0, s1 = r.bridgeS1
    const a = Math.max(s0, cs - 2), b = Math.min(s1, ce + 2)
    if (b <= a) continue
    const len = b - a, zMid = -((a + b) / 2 - cs)
    const addBox = (w, h, d, x, y, z, c) => solid.add(M.settlement, boxGeo(w, h, d, { x, y, z, c }))
    // Brückentafel unter dem Gleisbett
    addBox(6.6, 0.62, len, 0, -0.86, zMid, '#8d8c86')
    // Längsträger und Geländer beidseitig
    for (const d of [-3.55, 3.55]) {
      addBox(0.34, 1.35, len, d, -0.15, zMid, '#4d585f')
      const rail = rodGeo([d, 0.95, -(a - cs)], [d, 0.95, -(b - cs)], 0.045, 5, '#6f7a80')
      if (rail) solid.add(M.settlement, rail)
    }
    // Brückenpfeiler im Flussbett (nur die Pfeiler, die in diesem Abschnitt liegen)
    const nPiers = Math.max(2, Math.round((s1 - s0 - 26) / 28))
    for (let k = 0; k <= nPiers; k++) {
      const sP = s0 + 13 + (k * (s1 - s0 - 26)) / nPiers
      if (sP < cs + 1 || sP > ce - 1) continue
      const zP = -(sP - cs)
      for (const d of [-1.9, 1.9]) solid.add(M.settlement, cylGeo(0.62, 0.74, 5.6, 10, { x: d, y: -3.9, z: zP, c: '#9a988f' }))
      addBox(6.0, 0.55, 1.5, 0, -1.12, zP, '#8f8d86')
    }
    // Widerlager an beiden Ufern
    for (const sA of [s0, s1]) {
      if (sA < cs - 1 || sA > ce + 1) continue
      const zA = -(sA - cs)
      addBox(7.6, 6.4, 1.5, 0, -3.2, zA, '#9b9990')
      addBox(8.8, 0.45, 2.2, 0, 0.32, zA, '#b0aea4')
    }
    // ---------- Brückenart: Bogen, Fachwerk oder Vollwandträger ----------
    // Breite Flüsse erhalten einen Bogen über dem Gleis, mittlere ein Fachwerk, kleine Flüsse
    // bleiben beim Vollwandträger. Alle Stahlteile sind echte 3D-Bauteile.
    const span = s1 - s0
    const style = r.width >= 44 ? 'arch' : r.width >= 26 ? 'truss' : 'plate'
    const steelCol = '#52646c'
    const inChunkS = (s) => s > cs - 1 && s < ce + 1
    const addRod = (aPt, bPt, rad, col) => { const g = rodGeo(aPt, bPt, rad, 5, col); if (g) solid.add(M.settlement, g) }
    // Geländerpfosten auf dem Deck
    for (let sP = Math.ceil((a + 1) / 6) * 6; sP < b - 1; sP += 6) {
      const zP = -(sP - cs)
      for (const d of [-3.55, 3.55]) addBox(0.09, 0.92, 0.09, d, 0.5, zP, '#5f6b71')
    }
    if (style === 'arch') {
      const kN = 14, sA = s0 + 7, sB = s1 - 7
      const archH = Math.min(6.8, Math.max(4.4, (span - 14) / 9.5))
      const node = (k) => ({ s: sA + ((sB - sA) * k) / kN, y: 0.95 + archH * Math.sin((Math.PI * k) / kN) })
      for (let k = 0; k < kN; k++) {
        const A = node(k), B = node(k + 1)
        const mid = (A.s + B.s) / 2
        if (inChunkS(mid)) {
          for (const d of [-4.15, 4.15]) addRod([d, A.y, -(A.s - cs)], [d, B.y, -(B.s - cs)], 0.16, steelCol)
          // Windverband in der Bogenebene: diagonale Kopplung der beiden Bögen
          addRod([-4.15, A.y, -(A.s - cs)], [4.15, B.y, -(B.s - cs)], 0.05, '#66777e')
        }
      }
      for (let k = 0; k <= kN; k++) {
        const N = node(k)
        if (!inChunkS(N.s)) continue
        const zN = -(N.s - cs)
        if (k >= 2 && k <= kN - 2) {
          for (const d of [-4.15, 4.15]) addRod([d, 0.92, zN], [d, N.y, zN], 0.045, '#5c6d75')
        }
        if (k > 0 && k < kN) {
          addBox(0.3, 0.32, 0.42, -4.15, N.y, zN, steelCol)
          addBox(0.3, 0.32, 0.42, 4.15, N.y, zN, steelCol)
        }
        if (k === 3 || k === kN - 3 || k === kN / 2) addRod([-4.15, N.y + 0.06, zN], [4.15, N.y + 0.6, zN], 0.075, steelCol)
        // steinerne Bogenanfänger an den Ufern
        if (k === 0 || k === kN) {
          for (const d of [-4.15, 4.15]) {
            addBox(0.85, 3.4, 1.3, d, 1.2, zN, '#9b9990')
            addBox(1.1, 0.35, 1.55, d, 3.05, zN, '#b0aea4')
          }
        }
      }
    } else if (style === 'truss') {
      const kN = 10, sA = s0 + 7, sB = s1 - 7
      const node = (k) => ({ s: sA + ((sB - sA) * k) / kN })
      for (let k = 0; k < kN; k++) {
        const A = node(k), B = node(k + 1)
        if (!inChunkS((A.s + B.s) / 2)) continue
        const zA = -(A.s - cs), zB = -(B.s - cs)
        for (const d of [-3.95, 3.95]) {
          addRod([d, 3.7, zA], [d, 3.7, zB], 0.1, steelCol)
          if (k % 2 === 0) addRod([d, 0.9, zA], [d, 3.7, zB], 0.065, '#63757d')
          else addRod([d, 3.7, zA], [d, 0.9, zB], 0.065, '#63757d')
        }
        addRod([-3.95, 3.75, zA], [3.95, 3.75, zB], 0.045, '#66777e')
      }
      for (let k = 0; k <= kN; k++) {
        const N = node(k)
        if (!inChunkS(N.s)) continue
        const zN = -(N.s - cs)
        for (const d of [-3.95, 3.95]) {
          addRod([d, 0.9, zN], [d, 3.7, zN], 0.075, steelCol)
          addBox(0.34, 0.4, 0.45, d, 3.72, zN, steelCol)
        }
        if (k > 0 && k < kN) addRod([-3.95, 3.7, zN], [3.95, 3.7, zN], 0.055, steelCol)
      }
    } else {
      // Vollwandträger: aussteifende Rippen auf den Außenseiten
      for (let sR = Math.ceil((a + 2) / 7) * 7; sR < b - 2; sR += 7) {
        const zR = -(sR - cs)
        for (const d of [-3.75, 3.75]) addBox(0.07, 1.2, 0.17, d, -0.15, zR, '#5d6a70')
      }
    }
    // Laternen an beiden Brückenenden
    for (const sL of [s0 + 2.2, s1 - 2.2]) {
      if (!inChunkS(sL)) continue
      const zL = -(sL - cs)
      for (const d of [-4.05, 4.05]) {
        addRod([d, 0.35, zL], [d, 5.0, zL], 0.055, '#4c575d')
        addRod([d, 4.95, zL], [d - Math.sign(d) * 1.1, 5.25, zL], 0.04, '#4c575d')
        addBox(0.55, 0.14, 0.3, d - Math.sign(d) * 1.25, 5.2, zL, '#f4ebc8')
        addBox(0.5, 0.3, 0.5, d, 0.35, zL, '#8f8d86')
      }
    }
  }
}

// ---------- Straßenüberführung mit Rampen und Anschlussstraßen ----------
export function addOverpassChunk(solid, M, ctx, P) {
  const { chunk, plan } = ctx
  const cs = chunk.start
  const data = plan.chunkData(chunk.index)
  for (const o of data.overpasses) {
    const sM = o.sM, skew = o.angle, roadW = o.width
    // Rahmen der Straße in Abschnittskoordinaten: Ursprung auf dem Gleis, um `skew` gedreht
    const p = arcPoint(chunk.kappa, sM - cs, 0)
    const fMat = new THREE.Matrix4().makeRotationY(-p.h + skew).setPosition(p.x, 0, p.z)
    const addFr = (w, h, d, opts) => solid.add(M.settlement, boxGeo(w, h, d, opts).applyMatrix4(fMat))
    const localPt = (x, y, z) => { const v = new THREE.Vector3(x, y, z).applyMatrix4(fMat); return [v.x, v.y, v.z] }
    const groundAt = (d) => { const w = plan.worldAtSD(sM, d); return terrainY(plan, P, sM, d, w.x, w.z) }
    const deckHalf = 9.6
    // Deck und Fahrbahn über dem Gleis
    addFr(deckHalf * 2, 0.6, roadW + 1.6, { y: 7.55, c: '#9c9a93' })
    addFr(deckHalf * 2, 0.05, roadW - 0.6, { y: 7.88, c: '#3d4145' })
    // Brüstungen
    for (const sz of [-1, 1]) {
      addFr(deckHalf * 2, 0.85, 0.28, { y: 8.28, z: sz * (roadW / 2 + 0.56), c: '#b4b2aa' })
      addFr(deckHalf * 2, 0.08, 0.08, { y: 8.78, z: sz * (roadW / 2 + 0.56), c: '#5a6368' })
    }
    // Widerlager links/rechts neben dem Gleis
    for (const sx of [-1, 1]) {
      addFr(1.1, 7.3, roadW + 2.0, { x: sx * 5.2, y: 3.45, c: '#8f8d87' })
      addFr(2.2, 0.5, roadW + 2.2, { x: sx * 5.7, y: 7.25, c: '#a7a59d' })
    }
    // Rampen und Anschlussstraßen auf beiden Seiten
    for (const sx of [-1, 1]) {
      const steps = [[9.2, 7.86], [14, 7.5], [22, 6.2], [34, 4.0], [48, 2.0], [62, 0.75], [78, 0.32]]
      const pts = []
      for (const [x, yAbs] of steps) {
        const d = sx * x, gy = groundAt(d)
        pts.push({ x: d, y: x < 60 ? Math.max(yAbs, gy + 0.14) : gy + 0.12, gy })
      }
      // letzte Punkte ans Gelände anschließen, danach Landstraße
      for (const x of [100, 130, 165]) { const d = sx * x, gy = groundAt(d); pts.push({ x: d, y: gy + 0.12, gy }) }
      for (let i = 0; i < pts.length - 1; i++) {
        const A = pts[i], B = pts[i + 1]
        const x0 = A.x, x1 = B.x
        const hwAsphalt = (roadW - 1.0) / 2
        const yA = A.y, yB = B.y
        // Fahrbahn
        const a = [x0, yA, -hwAsphalt], b = [x1, yB, -hwAsphalt], c = [x1, yB, hwAsphalt], d = [x0, yA, hwAsphalt]
        const flip = sx > 0
        const asphalt = quad4(...(flip ? [b, a, d, c] : [a, b, c, d]).map(q => localPt(q[0], q[1] + 0.02, q[2])), '#3e4246')
        solid.add(M.settlement, asphalt)
        // Böschungen: echte Schrägen vom Fahrbahnrand ins Gelände statt senkrechter Flächen
        const embW = (p) => clamp((p.y - p.gy) * 1.45, 1.4, 13)
        const wA = embW(A), wB = embW(B)
        const footYA = Math.max(A.gy - 0.12, A.y - wA / 1.45), footYB = Math.max(B.gy - 0.12, B.y - wB / 1.45)
        for (const sz of [-1, 1]) {
          const inner = [x0, yA, sz * hwAsphalt], innerB = [x1, yB, sz * hwAsphalt]
          const outA = [x0, footYA, sz * (hwAsphalt + wA)], outB = [x1, footYB, sz * (hwAsphalt + wB)]
          const out2A = [x0, A.gy - 0.16, sz * (hwAsphalt + wA + 3.4)], out2B = [x1, B.gy - 0.16, sz * (hwAsphalt + wB + 3.4)]
          if (sx * sz > 0) {
            solid.add(M.settlement, quad4(localPt(...inner), localPt(...innerB), localPt(...outB), localPt(...outA), '#6f7f52'))
            solid.add(M.settlement, quad4(localPt(...outA), localPt(...outB), localPt(...out2B), localPt(...out2A), '#7a8a5c'))
          } else {
            solid.add(M.settlement, quad4(localPt(...innerB), localPt(...inner), localPt(...outA), localPt(...outB), '#6f7f52'))
            solid.add(M.settlement, quad4(localPt(...outB), localPt(...outA), localPt(...out2A), localPt(...out2B), '#7a8a5c'))
          }
          // Schutzplanke auf der Böschungskante, wo die Straße deutlich über dem Gelände liegt
          const railZ = sz * (hwAsphalt - 0.32)
          if (A.y - A.gy > 1.4 || B.y - B.gy > 1.4) {
            const rail = rodGeo(localPt(x0, yA + 0.62, railZ), localPt(x1, yB + 0.62, railZ), 0.055, 4, '#a9b0b3')
            if (rail) solid.add(M.settlement, rail)
            addFr(0.08, 0.8, 0.08, { x: x0, y: yA + 0.4, z: railZ, c: '#8d9599' })
          }
        }
      }
      // Laterne an der Brücke
      addFr(0.14, 4.6, 0.14, { x: sx * 9.0, y: 10.1, z: roadW / 2 + 0.56, c: '#6d777c' })
      addFr(0.5, 0.1, 0.3, { x: sx * 9.0 - sx * 0.25, y: 12.35, z: roadW / 2 + 0.56, c: '#4a5459' })
    }
    // ---------- Fahrzeuge auf der Überführung (nur im Abschnitt, der die Mitte der Brücke enthält) ----------
    if (ctx.traffic && ctx.traffic.car && sM >= chunk.start && sM < chunk.start + chunk.chunk) {
      const F = ctx.traffic
      const range = 46, stepY = 2, nY = Math.round(range / stepY) + 1
      const rampBase = (ax) => {
        if (ax <= 9.4) return 7.9
        const st = [[9.2, 7.86], [14, 7.5], [22, 6.2], [34, 4.0], [48, 2.0]]
        for (let k = 0; k < st.length - 1; k++) {
          if (ax <= st[k + 1][0]) { const t = (ax - st[k][0]) / (st[k + 1][0] - st[k][0]); return st[k][1] + (st[k + 1][1] - st[k][1]) * t }
        }
        return 1.8
      }
      const makeTab = (sx) => {
        const arr = new Float32Array(nY)
        for (let k = 0; k < nY; k++) {
          const ax = k * stepY
          arr[k] = ax <= 9.4 ? 7.9 : Math.max(rampBase(ax), groundAt(sx * ax) + 0.14)
        }
        return arr
      }
      const ysPos = makeTab(1), ysNeg = makeTab(-1)
      const rot = -p.h + skew, cosR = Math.cos(rot), sinR = Math.sin(rot)
      const colors = ['#c9cdd1', '#b23a30', '#3d5f86', '#2e3944', '#ddd8cb', '#e0b23c']
      for (let c = 0; c < 3; c++) {
        const dir = c % 2 === 0 ? 1 : -1, isVan = c === 2
        const item = {
          mode: 'overpass', ox: p.x, oz: p.z, cos: cosR, sin: sinR, rot,
          lane: dir > 0 ? 1.55 : -1.55, range, dir,
          speed: 8.5 + hash(sM * 0.37 + c * 5.1) * 4.5, phase: hash(sM * 1.13 + c * 2.7),
          ysPos, ysNeg, yStep: stepY, scale: isVan ? 0.94 : 0.92 + hash(sM + c) * 0.12,
          color: isVan ? '#e6e3dc' : colors[Math.floor(hash(sM * 0.71 + c * 3.3) * colors.length) % colors.length],
        }
        ;(isVan ? F.van : F.car).push(item)
      }
    }
  }
}

// ---------- Tunnel: Portalwände, Röhre, Rippen, Gehwege, Leuchtleisten, Kabel und Fahrdraht ----------
// Alle Teile werden in Abschnittskoordinaten gebaut (x = quer, z = Längsrichtung, y = Höhe).
// Tunnelbereiche werden in alignment.js gerade gehalten, deshalb genügt für die Röhre die
// Längsachse des Abschnitts.
const TUBE = { hw: 4.8, spring: 2.85, bottom: -0.38, archSegs: 12 }
const PORTAL = {
  openR: 5.05, openSpring: 2.9, openBottom: -1.0,
  outerHalf: 9.6, outerTopHalf: 8.3, outerBottom: -1.3, outerShoulder: 6.1, outerTop: 12.4, depth: TUNNEL_PORTAL_DEPTH,
}

/** Querschnitt des Tunnelbogens von links unten über die Krone nach rechts unten. */
function archProfile(hw, spring, bottom, segs = 12) {
  const pts = [[-hw, bottom]]
  for (let k = 0; k <= segs; k++) {
    const th = Math.PI * (1 - k / segs)
    pts.push([hw * Math.cos(th), spring + hw * Math.sin(th)])
  }
  pts.push([hw, bottom])
  return pts
}

/** Bandförmige Bogenfläche (Röhrenauskleidung oder Rippe) zwischen zwei Bogenlängen a und b. */
function archShellGeo(profile, zA, zB, steps = 1, along = 0.12, across = 0.2) {
  const pn = profile.length, pos = [], uv = [], idx = []
  const vAcc = [0]
  for (let j = 1; j < pn; j++) vAcc[j] = vAcc[j - 1] + Math.hypot(profile[j][0] - profile[j - 1][0], profile[j][1] - profile[j - 1][1])
  for (let i = 0; i <= steps; i++) {
    const t = i / steps, z = zA + (zB - zA) * t
    for (let j = 0; j < pn; j++) {
      pos.push(profile[j][0], profile[j][1], z)
      uv.push(z * along, vAcc[j] * across)
    }
  }
  for (let i = 0; i < steps; i++) {
    for (let j = 0; j < pn - 1; j++) {
      const a = i * pn + j, b = (i + 1) * pn + j, c = a + 1, d = b + 1
      idx.push(a, c, b, b, c, d)
    }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  g.setIndex(idx); g.computeVertexNormals()
  return g
}

function tunnelArchHole(R, spring, bottom) {
  const p = new THREE.Path()
  p.moveTo(-R, bottom)
  p.lineTo(-R, spring)
  p.absarc(0, spring, R, Math.PI, 0, true)
  p.lineTo(R, bottom)
  p.closePath()
  return p
}

function addTunnelPortal(solid, M, chunk, sP, isEntry, name) {
  const cs = chunk.start
  const zP = -(sP - cs)
  const side = isEntry ? 1 : -1 // Außenseite: Einfahrt zeigt nach +z (kleinere Bogenlänge), Ausfahrt nach -z
  const { openR, openSpring, openBottom, outerHalf, outerTopHalf, outerBottom, outerShoulder, outerTop, depth } = PORTAL

  // Portalwand mit Bogenöffnung
  const face = new THREE.Shape()
  face.moveTo(-outerHalf, outerBottom); face.lineTo(outerHalf, outerBottom)
  face.lineTo(outerHalf, outerShoulder); face.lineTo(outerTopHalf, outerShoulder + 2.4)
  face.lineTo(outerTopHalf, outerTop); face.lineTo(-outerTopHalf, outerTop)
  face.lineTo(-outerTopHalf, outerShoulder + 2.4); face.lineTo(-outerHalf, outerShoulder)
  face.closePath()
  face.holes.push(tunnelArchHole(openR, openSpring, openBottom))
  const faceGeo = new THREE.ExtrudeGeometry(face, { depth, bevelEnabled: false, curveSegments: 22, steps: 1 })
  faceGeo.translate(0, 0, zP - depth / 2)
  solid.add(M.tunnelPortal, faceGeo)

  // Vorgeblendeter Bogenkranz um die Öffnung (auf der Außenseite)
  const ringR = openR + 0.82
  const ring = new THREE.Shape()
  ring.moveTo(-ringR, openBottom); ring.lineTo(-ringR, openSpring)
  ring.absarc(0, openSpring, ringR, Math.PI, 0, true)
  ring.lineTo(ringR, openBottom); ring.closePath()
  ring.holes.push(tunnelArchHole(openR, openSpring, openBottom))
  const ringDepth = 0.62
  const ringGeo = new THREE.ExtrudeGeometry(ring, { depth: ringDepth, bevelEnabled: false, curveSegments: 22, steps: 1 })
  const front = zP + side * (depth / 2)
  ringGeo.translate(0, 0, side > 0 ? front - 0.2 : front - ringDepth + 0.2)
  solid.add(M.tunnelPortalTrim, ringGeo)

  // Dachgesims, Wangenmauern und Sockel
  solid.add(M.tunnelPortalTrim, boxGeo(outerTopHalf * 2 + 0.8, 0.58, depth + 0.8, { y: outerTop + 0.27, z: zP }))
  // Wangenmauern und Sockel (die Portalwand selbst bildet die Schulter; ein zusätzliches
  // Gesims auf halber Höhe stünde frei vor der Wand).
  for (const sx of [-1, 1]) {
    solid.add(M.tunnelPortal, boxGeo(1.35, 5.6, depth + 0.6, { x: sx * (outerHalf - 0.25), y: 1.55, z: zP }))
    solid.add(M.tunnelPortalTrim, boxGeo(1.75, 0.45, depth + 0.95, { x: sx * (outerHalf - 0.1), y: 4.55, z: zP }))
    // Kleine Leuchte über der Öffnung
    solid.add(M.tunnelLamp, boxGeo(0.8, 0.1, 0.14, { x: sx * 2.7, y: openSpring + openR - 0.55, z: front + side * 0.05 }))
  }

  // Namensschild über dem Bogen
  const signY = 10.55
  solid.add(M.tunnelPortalTrim, boxGeo(7.8, 1.18, 0.16, { x: 0, y: signY, z: zP + side * (depth / 2 + 0.04) }))
  solid.add(M.tunnelSign(name), planeGeo(7.4, 0.96, {
    x: 0, y: signY, z: zP + side * (depth / 2 + 0.135), ry: side > 0 ? 0 : Math.PI,
  }))
}

export function addTunnelChunk(solid, M, ctx) {
  const { chunk, plan } = ctx
  const cs = chunk.start, ce = cs + chunk.chunk
  const data = plan.chunkData(chunk.index)
  for (const t of data.tunnels) {
    // Röhre und Innenausbau (nur der Teil in diesem Abschnitt)
    const tubeA = t.s0 - 2.1, tubeB = t.s1 + 2.1
    const a = Math.max(tubeA, cs), b = Math.min(tubeB, ce)
    if (b - a > 0.05) {
      const zA = -(a - cs), zB = -(b - cs), zMid = (zA + zB) / 2, len = b - a
      const steps = Math.max(1, Math.ceil(len / 8))
      solid.add(M.tunnelLining, archShellGeo(archProfile(TUBE.hw, TUBE.spring, TUBE.bottom, TUBE.archSegs), zA, zB, steps))

      // Gehwege beidseits des Gleises, Kabelkanäle und Handläufe
      for (const sx of [-1, 1]) {
        solid.add(M.tunnelWalk, boxGeo(0.95, 0.22, len, { x: sx * (TUBE.hw - 0.48), y: 0.02, z: zMid }))
        solid.add(M.tunnelRib, boxGeo(0.15, 0.28, len, { x: sx * (TUBE.hw - 0.075), y: 0.98, z: zMid }))
        const rail = rodGeo([sx * (TUBE.hw - 0.3), 1.32, zA], [sx * (TUBE.hw - 0.3), 1.32, zB], 0.035, 5)
        if (rail) solid.add(M.steel, rail)
      }

      // Betonrippen im gleichmäßigen Abstand (12 m), auch über Abschnittsgrenzen hinweg
      const ribProfile = archProfile(TUBE.hw - 0.2, TUBE.spring, 0.05, TUBE.archSegs)
      for (let k = Math.ceil((a + 1.4) / 12); k * 12 <= b - 1.4; k++) {
        const z = -(k * 12 - cs)
        solid.add(M.tunnelRib, archShellGeo(ribProfile, z + 0.32, z - 0.32, 1))
      }

      // Warme Leuchtleisten an beiden Bogenflanken (alle 8 m)
      for (let k = Math.ceil((a + 2.2) / 8); k * 8 <= b - 2.2; k++) {
        const z = -(k * 8 - cs)
        for (const sx of [-1, 1]) {
          solid.add(M.tunnelLamp, boxGeo(0.3, 0.075, 2.0, { x: sx * 3.35, y: 5.82, z }))
          solid.add(M.tunnelRib, boxGeo(0.42, 0.06, 2.16, { x: sx * 3.35, y: 5.89, z }))
        }
      }

      // Fahrdraht und Aufhängungen an der Röhrendecke
      const wire = rodGeo([0, 5.45, zA], [0, 5.45, zB], 0.022, 4)
      if (wire) solid.add(M.wire, wire)
      for (let k = Math.ceil((a + 3) / 12); k * 12 <= b - 3; k++) {
        const z = -(k * 12 - cs)
        const hanger = rodGeo([0, 5.45, z], [0, TUBE.spring + TUBE.hw - 0.25, z], 0.022, 4)
        if (hanger) solid.add(M.wire, hanger)
        solid.add(M.steel, boxGeo(1.05, 0.08, 0.14, { y: TUBE.spring + TUBE.hw - 0.22, z }))
      }
    }

    // Portale: Einfahrt und Ausfahrt gehören jeweils in den Abschnitt, in dem sie liegen
    if (t.s0 >= cs && t.s0 < ce) addTunnelPortal(solid, M, chunk, t.s0, true, t.name)
    if (t.s1 >= cs && t.s1 < ce) addTunnelPortal(solid, M, chunk, t.s1, false, t.name)
  }
}

// ---------- Alpine Bergkulisse (weltfest, südlich des Streckenendes) ----------
export function buildAlpineBackdrop(plan, profile) {
  if (!plan.line?.alpine) return null
  // Bei den Strecken nach München steht die Kulisse südlich von München, bei der
  // Alpenstrecke hinter dem Endbahnhof Mittenwald.
  const st = plan.stations[plan.stations.length - 1]
  if (!st) return null
  const cx = st.x, cz = st.z
  const hazeColor = profile?.sky?.horizon || '#dfe9ec'
  const group = new THREE.Group()
  group.name = 'alpine-backdrop'
  group.position.y = Number.isFinite(st.y) ? st.y : 0 // Bergfuß liegt auf Höhe des letzten Bahnhofs
  // Drei Bergstaffeln südlich von München: Voralpen, mittlere und hohe Alpen.
  // Die Maße sind auf den 1:10-Maßstab abgestimmt: Die Berge beginnen dicht hinter dem
  // Streckenende und steigen so steil an, dass sie vom Zug aus als Panorama wirken.
  const layers = [
    { zOff: 1500, depth: 1500, hBase: 240, hVar: 330, x0: -9000, x1: 12000, colStep: 130, haze: 0.06, seed: 3.1 },
    { zOff: 3600, depth: 3200, hBase: 520, hVar: 640, x0: -15000, x1: 19000, colStep: 200, haze: 0.18, seed: 7.7 },
    { zOff: 7600, depth: 4600, hBase: 760, hVar: 760, x0: -22000, x1: 27000, colStep: 280, haze: 0.34, seed: 13.3 },
  ]
  for (const L of layers) {
    const cols = Math.ceil((L.x1 - L.x0) / L.colStep)
    const rows = 4 // Fuß, Hang, Gipfel, Rückseite
    const pos = [], col = [], idx = []
    const z0 = cz + L.zOff
    const hMax = L.hBase + L.hVar
    for (let i = 0; i <= cols; i++) {
      const x = cx + L.x0 + i * L.colStep
      const a = i / cols
      // Gipfelhöhe: mehrere Frequenzen + Rauschanteil
      const n = 0.5 + 0.24 * Math.sin(a * 23 + L.seed) + 0.16 * Math.sin(a * 51 + L.seed * 2.3) + 0.12 * Math.sin(a * 107 + L.seed * 4.1)
      const jag = Math.pow(Math.abs(Math.sin(a * 17 + L.seed * 1.7)), 1.6)
      const h = L.hBase + L.hVar * clamp(0.25 + 0.55 * n + 0.35 * jag * (0.5 + 0.5 * hash(i * 3.7 + L.seed)), 0.05, 1.15)
      const shade = 0.92 + 0.14 * hash(i * 7.3 + L.seed)
      const pts = [
        [x, 0, z0],
        [x, h * 0.46, z0 + L.depth * 0.4],
        [x, h, z0 + L.depth * 0.56],
        [x, h * 0.62, z0 + L.depth * 0.86],
      ]
      for (let k = 0; k < rows; k++) {
        pos.push(pts[k][0], pts[k][1], pts[k][2])
        const hn = pts[k][1] / hMax
        const c = mountainColor(hn, L.haze + (k === 0 ? 0.1 : 0), hazeColor)
        const rgb = new THREE.Color(c).multiplyScalar(shade)
        col.push(rgb.r, rgb.g, rgb.b)
      }
    }
    for (let i = 0; i < cols; i++) for (let k = 0; k < rows - 1; k++) {
      const a = i * rows + k, b = (i + 1) * rows + k, c = a + 1, d = b + 1
      idx.push(a, c, b, b, c, d)
    }
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3))
    g.setIndex(idx); g.computeVertexNormals()
    const mat = new THREE.MeshBasicMaterial({ vertexColors: true, fog: false, side: THREE.DoubleSide, toneMapped: true })
    const mesh = new THREE.Mesh(g, mat)
    mesh.frustumCulled = false
    mesh.renderOrder = -1
    group.add(mesh)
  }
  return group
}
