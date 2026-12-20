// Streckenachse: baut aus den echten Geo-Stützpunkten eine glatte, begehbare Trasse.
// Reines JS (kein Three, kein React) – auch in Node prüfbar.
import { CHUNK } from '../config.js'
import { STATIONS, LINES, projectGeo, SCALE } from './geo.js'
import { REGIONS, blendRegion } from './regions.js'
import { clamp, lerp, smoothstep, hash, mulberry32, hashCode } from './noise.js'

const LEAD_IN = 340
const LEAD_OUT = 300
const CURVE_LIMIT = 1 / 650 // kleinster Kurvenradius im Spiel (Meter)
const BLEND_M = 620 // Übergangsbereich zwischen zwei Landschaftsregionen

/** Flussmitte (Bogenlänge) beim Querabstand d – dieselbe Formel nutzt der Streckenplan. */
export function riverS(r, d) {
  return r.sR + d * Math.tan(r.angle)
    + Math.sin(d * 0.0045 + r.phase) * r.meander
    + Math.sin(d * 0.0016 + r.phase * 2.3) * r.meander * 1.9
}

const arcPoint = (kappa, u, d = 0) => {
  const h = kappa * u
  if (Math.abs(kappa) < 1e-7) return { x: d, z: -u, h: 0 }
  const r = 1 / kappa
  return { x: r * (1 - Math.cos(h)) + d * Math.cos(h), z: -r * Math.sin(h) + d * Math.sin(h), h }
}
const localToWorld = (pose, lx, lz) => {
  const c = Math.cos(pose.h), s = Math.sin(pose.h)
  return { x: pose.x + lx * c - lz * s, z: pose.z + lx * s + lz * c }
}

function crPoint(p0, p1, p2, p3, t) {
  const t2 = t * t, t3 = t2 * t
  const f = (a, b, c, d) => 0.5 * ((2 * b) + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (-a + 3 * b - 3 * c + d) * t3)
  return { x: f(p0.x, p1.x, p2.x, p3.x), z: f(p0.z, p1.z, p2.z, p3.z) }
}

/** Bahnhöfe einer Strecke in Fahrtreihenfolge. */
export function lineStationIds(line) {
  return line.waypoints.filter(w => typeof w === 'string')
}

export function buildAlignment(line) {
  // 1. Stützpunkte in Spielkoordinaten
  const wps = []
  for (const w of line.waypoints) {
    if (typeof w === 'string') {
      const st = STATIONS[w]
      if (!st) throw new Error(`Unbekannter Bahnhof: ${w}`)
      const p = projectGeo(st.lat, st.lon)
      wps.push({ x: p.x, z: p.z, stationId: w })
    } else {
      const p = projectGeo(w[0], w[1])
      wps.push({ x: p.x, z: p.z })
    }
  }
  // Ein-/Auslaufstrecke in Verlängerung der Endtangenten
  const dir = (a, b) => { const dx = b.x - a.x, dz = b.z - a.z, l = Math.hypot(dx, dz) || 1; return { x: dx / l, z: dz / l } }
  const t0 = dir(wps[0], wps[1]), t1 = dir(wps[wps.length - 2], wps[wps.length - 1])
  // Auslauf hinter dem Zielbahnhof: so lang, dass Bahnsteig, Halle und Bahnhofsgebäude
  // auch bei großen Kopfbahnhöfen (metro, 430 m Bahnsteig) vollständig auf der Trasse liegen.
  const lastWp = wps[wps.length - 1]
  const lastRank = lastWp.stationId ? STATIONS[lastWp.stationId] : null
  const leadOut = Math.max(LEAD_OUT, lastRank ? platformLengthFor(lastRank) + 70 : 0)
  const pts = [
    { x: wps[0].x - t0.x * LEAD_IN, z: wps[0].z - t0.z * LEAD_IN },
    ...wps,
    { x: lastWp.x + t1.x * leadOut, z: lastWp.z + t1.z * leadOut },
  ]

  // 2. Catmull-Rom-Verlauf (dicht) + Bogenlänge an jedem Stützpunkt
  const dense = [{ x: pts[0].x, z: pts[0].z }]
  let acc = 0
  const sAtWp = []
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i - 1] || { x: 2 * pts[i].x - pts[i + 1].x, z: 2 * pts[i].z - pts[i + 1].z }
    const p1 = pts[i], p2 = pts[i + 1]
    const p3 = pts[i + 2] || { x: 2 * p2.x - p1.x, z: 2 * p2.z - p1.z }
    const chord = Math.hypot(p2.x - p1.x, p2.z - p1.z)
    const sub = clamp(Math.ceil(chord / 5), 6, 220)
    for (let k = 1; k <= sub; k++) {
      const q = crPoint(p0, p1, p2, p3, k / sub)
      acc += Math.hypot(q.x - dense[dense.length - 1].x, q.z - dense[dense.length - 1].z)
      dense.push(q)
    }
    if (i < wps.length) sAtWp[i] = acc // Segment i endet an Stützpunkt wp[i]
  }
  const totalGeo = acc

  // 3. Gleichmäßig abtasten (4 m) und Fahrtrichtungen berechnen
  const STEP = 4
  const n = Math.floor(totalGeo / STEP)
  const ux = new Float64Array(n + 1), uz = new Float64Array(n + 1), uh = new Float64Array(n + 1)
  let di = 0, dAcc = 0
  for (let i = 0; i <= n; i++) {
    const target = i * STEP
    while (di < dense.length - 2) {
      const seg = Math.hypot(dense[di + 1].x - dense[di].x, dense[di + 1].z - dense[di].z)
      if (dAcc + seg >= target) break
      dAcc += seg; di++
    }
    const seg = Math.hypot(dense[di + 1].x - dense[di].x, dense[di + 1].z - dense[di].z) || 1
    const t = clamp((target - dAcc) / seg, 0, 1)
    ux[i] = lerp(dense[di].x, dense[di + 1].x, t)
    uz[i] = lerp(dense[di].z, dense[di + 1].z, t)
  }
  const sampleXZ = (s) => {
    const f = clamp(s / STEP, 0, n), i = Math.floor(f), t = f - i
    return { x: lerp(ux[i], ux[Math.min(n, i + 1)], t), z: lerp(uz[i], uz[Math.min(n, i + 1)], t) }
  }
  const rawHeading = (s) => {
    const a = sampleXZ(Math.max(0, s - 6)), b = sampleXZ(Math.min(totalGeo, s + 6))
    return Math.atan2(b.x - a.x, -(b.z - a.z))
  }
  // Richtungen entpacken (kein Sprung bei ±π) und leicht glätten
  let prev = rawHeading(0)
  for (let i = 0; i <= n; i++) {
    let h = rawHeading(i * STEP)
    while (h - prev > Math.PI) h -= Math.PI * 2
    while (h - prev < -Math.PI) h += Math.PI * 2
    prev = h; uh[i] = h
  }
  for (let pass = 0; pass < 2; pass++) {
    const c = Float64Array.from(uh)
    for (let i = 1; i < n; i++) uh[i] = (c[i - 1] + 2 * c[i] + c[i + 1]) / 4
  }
  const headingAt = (s) => {
    const f = clamp(s / STEP, 0, n), i = Math.floor(f), t = f - i
    return lerp(uh[i], uh[Math.min(n, i + 1)], t)
  }

  // 4. Abschnittsweise Krümmung, an Bahnhöfen gerade
  const totalLen = totalGeo
  const nChunks = Math.max(1, Math.ceil(totalLen / CHUNK))
  const kappa = new Float64Array(nChunks)
  for (let i = 0; i < nChunks; i++) {
    const a = headingAt(i * CHUNK), b = headingAt(Math.min(totalLen, (i + 1) * CHUNK))
    kappa[i] = clamp((b - a) / CHUNK, -CURVE_LIMIT, CURVE_LIMIT)
  }
  // Krümmung über drei Abschnitte glätten
  for (let pass = 0; pass < 2; pass++) {
    const c = Float64Array.from(kappa)
    for (let i = 1; i < nChunks - 1; i++) kappa[i] = 0.25 * c[i - 1] + 0.5 * c[i] + 0.25 * c[i + 1]
  }

  // 5. Bahnhofspositionen (Bogenlänge aus den Geo-Stützpunkten)
  const stations = []
  const idxOfWp = new Map()
  for (let j = 0; j < wps.length; j++) {
    const id = wps[j].stationId
    if (!id) continue
    const sGeo = sAtWp[j]
    if (sGeo == null) continue
    idxOfWp.set(id, stations.length)
    stations.push({ ...STATIONS[id], sM: sGeo })
  }
  // Flussquerungen: Lage, Mäander und Brückenbereich. Die Brücke deckt den Fluss über die
  // ganze Brückentafelbreite (±10 m) plus Uferabstand ab; der Streckenplan übernimmt die Werte.
  const rivers = []
  {
    const rng = mulberry32(hashCode(line.id) + 1337)
    for (const r of line.rivers || []) {
      const idx = idxOfWp.get(r.near)
      const st = idx != null ? stations[idx] : null
      const sR = clamp((st ? st.sM : totalLen * 0.5) + r.offset, stations[0].sM + 120, totalLen - 260)
      const rv = { id: 'river-' + rivers.length, name: r.name, sR, width: r.width, angle: r.angle, depth: 4.4, phase: rng() * 6.283, meander: 18 + rng() * 26 }
      const half = r.width / 2, cosA = Math.cos(r.angle)
      let bMin = Infinity, bMax = -Infinity
      for (let dd = -10; dd <= 10; dd += 2.5) {
        const sc = riverS(rv, dd)
        bMin = Math.min(bMin, sc - half / cosA); bMax = Math.max(bMax, sc + half / cosA)
      }
      rv.bridgeS0 = bMin - 16; rv.bridgeS1 = bMax + 16
      rivers.push(rv)
    }
  }

  // Bahnhofsbereiche und Brücken gerade halten
  const straightRanges = stations.map(st => {
    const len = platformLengthFor(st)
    return [st.sM - 26, st.sM + len + 34]
  })
  for (const r of rivers) straightRanges.push([r.bridgeS0 - 12, r.bridgeS1 + 12])
  for (let i = 0; i < nChunks; i++) {
    const a = i * CHUNK, b = a + CHUNK
    for (const [r0, r1] of straightRanges) {
      if (b > r0 && a < r1) { kappa[i] = 0; break }
    }
  }

  // 6. Abschnittslagen durch Integration der Krümmung
  const chunkPoses = new Array(nChunks)
  const p0 = sampleXZ(0)
  let pose = { x: p0.x, z: p0.z, h: headingAt(0) }
  for (let i = 0; i < nChunks; i++) {
    chunkPoses[i] = { x: pose.x, z: pose.z, h: pose.h, kappa: kappa[i] }
    const e = arcPoint(kappa[i], CHUNK, 0)
    const w = localToWorld(pose, e.x, e.z)
    pose = { x: w.x, z: w.z, h: pose.h + e.h }
  }
  const endPose = { x: pose.x, z: pose.z, h: pose.h }
  const poseAt = (S) => {
    const s = clamp(S, 0, totalLen)
    const c = clamp(Math.floor(s / CHUNK), 0, nChunks - 1)
    const cp = chunkPoses[c], u = s - c * CHUNK
    const l = arcPoint(cp.kappa, u, 0)
    const w = localToWorld(cp, l.x, l.z)
    return { x: w.x, z: w.z, h: cp.h + l.h }
  }
  for (const st of stations) {
    const p = poseAt(st.sM)
    st.x = p.x; st.z = p.z; st.h = p.h
  }
  const firstStationS = stations[0].sM
  const lastStationS = stations[stations.length - 1].sM
  const lengthKm = (lastStationS - firstStationS) / 1000
  for (const st of stations) st.km = (st.sM - firstStationS) / 1000

  // 7. Landschaftszonen
  const zones = []
  let zStart = 0
  for (const r of line.regions || []) {
    const idx = idxOfWp.get(r.until)
    const endS = idx != null ? stations[idx].sM : totalLen
    zones.push({ startS: zStart, endS, region: r.region, label: r.label || REGIONS[r.region]?.label || '' })
    zStart = endS
  }
  if (zones.length && zones[zones.length - 1].endS < totalLen) {
    const last = zones[zones.length - 1]
    zones.push({ startS: last.endS, endS: totalLen, region: last.region, label: last.label })
  }
  if (!zones.length) zones.push({ startS: 0, endS: totalLen, region: 'north', label: REGIONS.north.label })

  const blendCache = new Map()
  function profileAt(s) {
    const q = clamp(s, 0, totalLen)
    let zi = 0
    while (zi < zones.length - 1 && q > zones[zi].endS) zi++
    const z = zones[zi]
    let keyA = z.region, keyB = z.region, t = 0, label = z.label
    if (zi < zones.length - 1) {
      const b = z.endS
      if (q > b - BLEND_M) {
        const raw = smoothstep(b - BLEND_M, b + BLEND_M, q)
        keyB = zones[zi + 1].region; t = raw; label = raw < 0.5 ? z.label : zones[zi + 1].label
      }
    }
    if (zi > 0) {
      const b = z.startS
      if (q < b + BLEND_M) {
        const raw = smoothstep(b - BLEND_M, b + BLEND_M, q)
        keyA = zones[zi - 1].region; keyB = z.region; t = raw; label = raw < 0.5 ? zones[zi - 1].label : z.label
      }
    }
    if (keyA === keyB) {
      const R = REGIONS[keyA] || REGIONS.north
      return { ...R, label }
    }
    // Zwischenergebnisse quantisiert cachen (wird pro Frame und pro Abschnitt gefragt)
    const tq = Math.round(clamp(t, 0, 1) * 40) / 40
    const ck = `${keyA}|${keyB}|${tq}`
    let P = blendCache.get(ck)
    if (!P) { P = blendRegion(keyA, keyB, tq); blendCache.set(ck, P) }
    if (label !== P.label) return { ...P, label }
    return P
  }

  // 8. Neigungsprofil aus den echten Bahnhofshöhen (für die Fahrphysik)
  const gradeStep = 0.25 // km
  const gCount = Math.max(2, Math.ceil(lengthKm / gradeStep) + 1)
  const grades = new Float32Array(gCount)
  const eleAt = (km) => {
    if (km <= 0) return stations[0].ele
    for (let i = 1; i < stations.length; i++) {
      if (km <= stations[i].km) {
        const a = stations[i - 1], b = stations[i]
        const t = (km - a.km) / Math.max(1e-6, b.km - a.km)
        return lerp(a.ele, b.ele, smoothstep(0, 1, t))
      }
    }
    return stations[stations.length - 1].ele
  }
  const raw = new Float32Array(gCount)
  for (let i = 0; i < gCount; i++) {
    const km = i * gradeStep
    const d = 0.12
    // Höhen bleiben echte Meter, die Strecke ist 1:10 verkürzt → 10-faches reales Gefälle.
    raw[i] = clamp((eleAt(km + d) - eleAt(km - d)) / (2 * d), -24, 24)
  }
  for (let i = 0; i < gCount; i++) {
    let sum = 0, w = 0
    for (let j = -3; j <= 3; j++) {
      const k = clamp(i + j, 0, gCount - 1), ww = 4 - Math.abs(j)
      sum += raw[k] * ww; w += ww
    }
    grades[i] = sum / w
  }
  function gradientAtM(sM) {
    const km = clamp(sM / 1000, 0, lengthKm)
    const f = km / gradeStep, i = Math.floor(f), t = f - i
    return lerp(grades[i], grades[Math.min(gCount - 1, i + 1)], t)
  }

  return {
    line, totalLen, nChunks, chunkPoses, stations, zones, rivers, idxOfWp,
    poseAt, profileAt, gradientAtM, grades, gradeStep,
    firstStationS, lastStationS, lengthKm, leadIn: stations[0].sM, leadOut: totalLen - lastStationS,
    endPose, scale: SCALE, chunk: CHUNK,
  }
}

export function platformLengthFor(st) {
  return st.rank === 'metro' ? 430 : st.rank === 'hbf' ? 370 : st.rank === 'bhf' ? 300 : 170
}

const alignCache = new Map()
export function getAlignment(lineOrId) {
  const line = typeof lineOrId === 'string' ? LINES[lineOrId] : lineOrId
  if (!line) throw new Error('Unbekannte Strecke')
  if (!alignCache.has(line.id)) alignCache.set(line.id, buildAlignment(line))
  return alignCache.get(line.id)
}
