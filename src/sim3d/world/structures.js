// Brücken, Flüsse, Seen, Straßenüberführungen und alpine Bergkulisse.
import * as THREE from 'three'
import { boxGeo, rodGeo, cylGeo, createGeoBag, colorize, mergeAll } from '../geometry.js'
import { terrainY, mountainColor } from './surface.js'
import { riverS, lakeDist, waterInfluence } from './plan.js'
import { clamp, hash, lerp, smoothstep } from './noise.js'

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
  for (const r of plan.rivers) {
    const half = r.width / 2
    const steps = 44
    const rows = []
    for (let i = 0; i <= steps; i++) {
      const d = -860 + (1720 * i) / steps
      const sC = riverS(r, d)
      const slope = Math.tan(r.angle) + Math.cos(d * 0.0045 + r.phase) * r.meander * 0.0045 + Math.cos(d * 0.0016 + r.phase * 2.3) * r.meander * 1.9 * 0.0016
      const halfS = half * Math.sqrt(1 + slope * slope)
      const a = plan.worldAtSD(sC - halfS, d), b = plan.worldAtSD(sC + halfS, d)
      rows.push([a, b])
    }
    const pos = [], uv = [], idx = []
    for (let i = 0; i <= steps; i++) {
      pos.push(rows[i][0].x, -1.66, rows[i][0].z, rows[i][1].x, -1.66, rows[i][1].z)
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
    const pos = [plan.worldAtSD(l.sL, l.d).x, -1.70, plan.worldAtSD(l.sL, l.d).z]
    const idx = []
    for (let ri = 1; ri <= rings; ri++) {
      const rr = ri / rings
      for (let si = 0; si < segs; si++) {
        const th = (si / segs) * Math.PI * 2
        const w = plan.worldAtSD(l.sL + Math.cos(th) * l.rx * rr, l.d + Math.sin(th) * l.rz * rr)
        pos.push(w.x, -1.70, w.z)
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
export function addBridgeChunk(solid, M, ctx, P) {
  const { chunk, align, plan } = ctx
  const cs = chunk.start, pe = chunk.pose
  const data = plan.chunkData(chunk.index)
  const toWorld = (lx, lz) => ({ x: pe.x + lx * Math.cos(pe.h) - lz * Math.sin(pe.h), z: pe.z + lx * Math.sin(pe.h) + lz * Math.cos(pe.h) })
  for (const r of data.bridgeRivers) {
    const halfSpan = (r.width / 2 + 50) / Math.cos(r.angle) + 6
    const s0 = r.sR - halfSpan, s1 = r.sR + halfSpan
    const a = Math.max(s0, cs - 2), b = Math.min(s1, cs + chunk.chunk + 2)
    if (b <= a) continue
    const addBox = (w, h, d, { x = 0, y = 0, z = 0, c }) => {
      const g = boxGeo(w, h, d, { x: 0, y, z, c }); g.applyMatrix4(new THREE.Matrix4().makeRotationY(-pe.h).setPosition(pe.x, 0, pe.z)); solid.add(M.settlement, g)
    }
    // In Weltkoordinaten relativ zum Abschnitt: Pe + Rotation * (lx, lz)
    const local = (s, d) => {
      const p = { x: d, z: -(s - cs) } // kappa = 0 im Brückenbereich (Brücken liegen nicht in Bahnhofskurven)
      return { lx: p.x, lz: p.z }
    }
    const place = (g, s, y, d) => {
      const l = local(s, d)
      g.applyMatrix4(new THREE.Matrix4().makeRotationY(-pe.h).setPosition(pe.x, 0, pe.z))
      g.translate(l.lx, y, l.lz)
      return g
    }
    // Brückentafel unter dem Gleisbett
    {
      const g = boxGeo(6.6, 0.62, 0, { c: '#8d8c86' })
      const len = b - a, mid = (a + b) / 2
      const deck = new THREE.BoxGeometry(6.6, 0.62, len)
      const col = new THREE.Color('#8d8c86'); const n = deck.attributes.position.count; const arr = new Float32Array(n * 3); for (let i = 0; i < n; i++) { arr[i * 3] = col.r; arr[i * 3 + 1] = col.g; arr[i * 3 + 2] = col.b } deck.setAttribute('color', new THREE.BufferAttribute(arr, 3))
      deck.applyMatrix4(new THREE.Matrix4().makeRotationY(-pe.h).setPosition(pe.x, 0, pe.z))
      deck.translate(0, -0.86, -(mid - cs))
      solid.add(M.settlement, deck); g.dispose()
    }
    // Längsträger und Geländer beidseitig
    for (const d of [-3.55, 3.55]) {
      const len = b - a, mid = (a + b) / 2
      const tp = new THREE.BoxGeometry(0.34, 1.35, len, 1, 1, 1)
      const col = new THREE.Color('#4d585f'); const n = tp.attributes.position.count; const arr = new Float32Array(n * 3); for (let i = 0; i < n; i++) { arr[i * 3] = col.r; arr[i * 3 + 1] = col.g; arr[i * 3 + 2] = col.b } tp.setAttribute('color', new THREE.BufferAttribute(arr, 3))
      tp.applyMatrix4(new THREE.Matrix4().makeRotationY(-pe.h).setPosition(pe.x, 0, pe.z))
      tp.translate(d, -0.15, -(mid - cs))
      solid.add(M.settlement, tp)
      // Geländerstange
      const l = local(mid, d)
      const rail = rodGeo([pe.x + l.lx * Math.cos(pe.h) - l.lz * Math.sin(pe.h), 0.95, pe.z + l.lx * Math.sin(pe.h) + l.lz * Math.cos(pe.h)],
        [pe.x + l.lx * Math.cos(pe.h) - (l.lz + len) * Math.sin(pe.h), 0.95, pe.z + l.lx * Math.sin(pe.h) + (l.lz + len) * Math.cos(pe.h)], 0.045, 5)
      if (rail) { const cg = new THREE.Color('#6f7a80'); const nn = rail.attributes.position.count; const aa = new Float32Array(nn * 3); for (let i = 0; i < nn; i++) { aa[i * 3] = cg.r; aa[i * 3 + 1] = cg.g; aa[i * 3 + 2] = cg.b } rail.setAttribute('color', new THREE.BufferAttribute(aa, 3)); solid.add(M.settlement, rail) }
    }
    // Brückenpfeiler im Flussbett
    const nPiers = Math.max(2, Math.round((2 * halfSpan - 26) / 24))
    for (let k = 0; k <= nPiers; k++) {
      const sP = s0 + 13 + (k * (s1 - s0 - 26)) / nPiers
      if (sP < cs + 1 || sP > cs + chunk.chunk - 1) continue
      for (const d of [-1.9, 1.9]) {
        const col = cylGeo(0.62, 0.74, 5.6, 10, { c: '#9a988f' })
        solid.add(M.settlement, place(col, sP, -3.9, d))
      }
      const cap = boxGeo(6.0, 0.55, 1.5, { c: '#8f8d86' })
      solid.add(M.settlement, place(cap, sP, -1.12, 0))
    }
    // Widerlager an beiden Ufern
    for (const sA of [s0, s1]) {
      if (sA < cs - 1 || sA > cs + chunk.chunk + 1) continue
      const wall = boxGeo(7.6, 6.4, 1.5, { c: '#9b9990' })
      solid.add(M.settlement, place(wall, sA, -3.2, 0))
      const wing = boxGeo(8.8, 0.45, 2.2, { c: '#b0aea4' })
      solid.add(M.settlement, place(wing, sA, 0.32, 0))
    }
  }
}

// ---------- Straßenüberführung mit Rampen und Anschlussstraßen ----------
export function addOverpassChunk(solid, M, ctx, P) {
  const { chunk, align, plan } = ctx
  const cs = chunk.start, pe = chunk.pose
  const data = plan.chunkData(chunk.index)
  const toWorld = (lx, lz) => ({ x: pe.x + lx * Math.cos(pe.h) - lz * Math.sin(pe.h), z: pe.z + lx * Math.sin(pe.h) + lz * Math.cos(pe.h) })
  const groundWorld = (s, d) => {
    const lx = d, lz = -(s - cs)
    const w = toWorld(lx, lz)
    return terrainY(plan, P, s, d, w.x, w.z)
  }
  for (const o of data.overpasses) {
    const sM = o.sM, skew = o.angle
    const lAt = (ds, dd) => { const p = { x: dd, z: -(sM + ds - cs) }; return { lx: p.x, lz: p.z } }
    const frame = new THREE.Matrix4().makeRotationY(-pe.h + skew).setPosition(pe.x, 0, pe.z)
    // Hilfsfunktion: Box im Brückenrahmen (x = quer, z = längs der Straße)
    const addF = (bag, mat, w, h, d, opts) => { const g = boxGeo(w, h, d, opts); g.applyMatrix4(frame); bag.add(mat, g); return g }
    const baseP = lAt(0, 0)
    const shift = new THREE.Matrix4().makeTranslation(baseP.lx, 0, baseP.lz)
    const fMat = new THREE.Matrix4().multiplyMatrices(shift, frame)
    const addFr = (mat, w, h, d, opts) => { const g = boxGeo(w, h, d, opts); g.applyMatrix4(fMat); solid.add(mat, g) }
    const roadW = o.width
    // Deck und Fahrbahn über dem Gleis
    const deckHalf = 9.6
    addFr(M.settlement, deckHalf * 2, 0.6, roadW + 1.6, { y: 7.55, c: '#9c9a93' })
    addFr(M.settlement, deckHalf * 2, 0.05, roadW - 0.6, { y: 7.88, c: '#3d4145' })
    // Brüstungen
    for (const sz of [-1, 1]) {
      addFr(M.settlement, deckHalf * 2, 0.85, 0.28, { y: 8.28, z: sz * (roadW / 2 + 0.56), c: '#b4b2aa' })
      addFr(M.settlement, deckHalf * 2, 0.08, 0.08, { y: 8.78, z: sz * (roadW / 2 + 0.56), c: '#5a6368' })
    }
    // Widerlager links/rechts neben dem Gleis
    for (const sx of [-1, 1]) {
      addFr(M.settlement, 1.1, 7.3, roadW + 2.0, { x: sx * 5.2, y: 3.45, c: '#8f8d87' })
      addFr(M.settlement, 2.2, 0.5, roadW + 2.2, { x: sx * 5.7, y: 7.25, c: '#a7a59d' })
    }
    // Rampen und Anschlussstraßen auf beiden Seiten
    for (const sx of [-1, 1]) {
      const xStart = 9.2
      const steps = [[9.2, 7.86], [14, 7.5], [22, 6.2], [34, 4.0], [48, 2.0], [62, 0.75], [78, 0.32]]
      const pts = []
      for (const [x, yAbs] of steps) {
        const d = sx * x
        const gy = groundWorld(sM, d)
        const y = x < 60 ? Math.max(yAbs + Math.max(0, gy) * 0.0, gy + 0.14) : gy + 0.12
        pts.push({ x: d, y, gy })
      }
      // letzte Punkte ans Gelände anschließen, danach Landstraße
      pts.push({ x: sx * 100, y: groundWorld(sM, sx * 100) + 0.12, gy: 0 })
      pts.push({ x: sx * 130, y: groundWorld(sM, sx * 130) + 0.12, gy: 0 })
      pts.push({ x: sx * 165, y: groundWorld(sM, sx * 165) + 0.12, gy: 0 })
      const toLocalW = (x, y, z) => { const v = new THREE.Vector3(x, y, z).applyMatrix4(fMat); return [v.x, v.y, v.z] }
      for (let i = 0; i < pts.length - 1; i++) {
        const A = pts[i], B = pts[i + 1]
        if (A.x === B.x) continue
        const x0 = A.x, x1 = B.x
        const hwAsphalt = (roadW - 1.0) / 2, hwShoulder = roadW / 2 + 2.6
        const yA = A.y, yB = B.y
        // Fahrbahn
        const a = [x0, yA, -hwAsphalt], b = [x1, yB, -hwAsphalt], c = [x1, yB, hwAsphalt], d = [x0, yA, hwAsphalt]
        const flip = sx > 0
        const asphalt = quad4(...(flip ? [b, a, d, c] : [a, b, c, d]).map(p => toLocalW(p[0], p[1] + 0.02, p[2])), '#3e4246')
        solid.add(M.settlement, asphalt)
        // Bankette/Schultern zum Gelände
        for (const sz of [-1, 1]) {
          const inner = [x0, yA, sz * hwAsphalt], innerB = [x1, yB, sz * hwAsphalt]
          const outA = [x0, A.gy - 0.15, sz * hwShoulder], outB = [x1, B.gy - 0.15, sz * hwShoulder]
          const q = sx * sz > 0
            ? quad4(toLocalW(...inner), toLocalW(...innerB), toLocalW(...outB), toLocalW(...outA), '#6f7f52')
            : quad4(toLocalW(...innerB), toLocalW(...inner), toLocalW(...outA), toLocalW(...outB), '#6f7f52')
          solid.add(M.settlement, q)
        }
      }
      // Landstraße rechts/links der Rampe: Mittelstreifen andeuten
      for (let i = 0; i < 2; i++) {
        // Laternen an der Brücke
        if (i === 0) {
          const lx = sx * 9.0
          addFr(M.settlement, 0.14, 4.6, 0.14, { x: lx, y: 10.1, z: roadW / 2 + 0.56, c: '#6d777c' })
          addFr(M.settlement, 0.5, 0.1, 0.3, { x: lx - sx * 0.25, y: 12.35, z: roadW / 2 + 0.56, c: '#4a5459' })
        }
      }
    }
  }
}

// ---------- Alpine Bergkulisse (weltfest, südlich von München) ----------
export function buildAlpineBackdrop(plan, profile) {
  if (!plan.line?.alpine) return null
  const st = plan.stations.find(s => s.id === 'muenchen-hbf')
  if (!st) return null
  const cx = st.x, cz = st.z
  const hazeColor = profile?.sky?.horizon || '#dfe9ec'
  const group = new THREE.Group()
  group.name = 'alpine-backdrop'
  // Drei Staffelstaffeln südlich von München: Voralpen, mittlere und hohe Alpen.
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
