// Prüft die Geo-Weltbasis (Streckenachsen, Landschaftsplan) ohne Browser und ohne Three.js.
// Aufruf: node scripts/check-world.mjs
import { LINES, STATIONS, LINE_REAL_KM, projectGeo, SCALE } from '../src/sim3d/world/geo.js'
import { getAlignment, platformLengthFor } from '../src/sim3d/world/alignment.js'
import { getRoutePlan, RANK_RADIUS, riverS, tunnelAt, tunnelHillAt, tunnelTerrainColumns, tunnelLidAllows, TUNNEL_RIM, TUNNEL_GAP, TUNNEL_PORTAL_DEPTH, WATER_RIVER_DROP, WATER_LAKE_DROP } from '../src/sim3d/world/plan.js'
import { terrainY } from '../src/sim3d/world/surface.js'
import { REGIONS } from '../src/sim3d/world/regions.js'
import { STATION_STYLES, getStationStyle, placeTitle } from '../src/sim3d/world/stationStyles.js'
import { readFileSync } from 'node:fs'

let failures = 0
const fail = (msg) => { failures++; console.error('  FEHLER: ' + msg) }
const ok = (cond, msg) => { if (!cond) fail(msg) }
const finite = (v) => typeof v === 'number' && Number.isFinite(v)

const MAX_GRADE = 22 + 1e-6 // ‰, Obergrenze für sichtbare Trasse und Fahrphysik
const CURVE_LIMIT = 1 / 650 + 1e-9
const STATION_RANK = new Set(['metro', 'hbf', 'bhf', 'halt'])

console.log(`Deutschland-Weltprüfung · ${Object.keys(LINES).length} Strecken, ${Object.keys(STATIONS).length} Bahnhöfe, ${Object.keys(STATION_STYLES).length} Bahnhofsstile`)
console.log(`Maßstab 1:${SCALE}, Regionen: ${Object.keys(REGIONS).length}`)

// 1. Bahnhofsdaten
for (const [id, st] of Object.entries(STATIONS)) {
  ok(finite(st.lat) && st.lat > 46.5 && st.lat < 55.5, `${id}: Breitengrad außerhalb Deutschlands (${st.lat})`)
  ok(finite(st.lon) && st.lon > 5.5 && st.lon < 15.5, `${id}: Längengrad außerhalb Deutschlands (${st.lon})`)
  ok(finite(st.ele) && st.ele > -10 && st.ele < 1200, `${id}: unplausible Höhe (${st.ele} m)`)
  ok(STATION_RANK.has(st.rank), `${id}: unbekannter Rang "${st.rank}"`)
  ok(Array.isArray(st.map) && st.map.length === 2, `${id}: Kartenposition fehlt`)
  ok(typeof st.name === 'string' && st.name.length > 1, `${id}: Name fehlt`)
}

// 1b. Bahnhofsstile: jeder Halt hat ein eigenes Aussehen, das in seinen Bahnhofsbereich passt
const styleIds = Object.keys(STATION_STYLES)
for (const id of Object.keys(STATIONS)) ok(styleIds.includes(id), `${id}: kein eigener Bahnhofsstil`)
for (const id of styleIds) ok(!!STATIONS[id], `Stil für unbekannten Bahnhof ${id}`)
const HALL_TYPES = new Set(['arch', 'vault', 'flat', 'wave', 'small'])
const ROOF_TYPES = new Set(['gable', 'hip', 'flat'])
const BUILD_KINDS = new Set(['hist', 'classic', 'brick', 'postwar', 'glass', 'alpine', 'halt', 'hundert', 'cube', 'pavilion', 'none'])
for (const [id, st] of Object.entries(STATIONS)) {
  const s = getStationStyle(st)
  const pl = platformLengthFor(st)
  const B = s.b, H = s.h
  ok(B && typeof B === 'object', `${id}: Gebäudestil fehlt`)
  ok(H && HALL_TYPES.has(H.type), `${id}: unbekannter Hallentyp ${H && H.type}`)
  if (!B || B.kind === 'none') continue
  ok(BUILD_KINDS.has(B.kind), `${id}: unbekannter Gebäudetyp ${B.kind}`)
  ok(ROOF_TYPES.has(B.roofType), `${id}: unbekannter Dachtyp ${B.roofType}`)
  ok(finite(B.start) && finite(B.len) && B.len >= 20, `${id}: Gebäudelänge unplausibel`)
  ok(B.start >= -6, `${id}: Gebäude beginnt vor dem Bahnhofsbereich (${B.start})`)
  ok(B.start + B.len <= pl + 30, `${id}: Gebäude ragt aus dem Bahnhofsbereich (${B.start + B.len} > ${pl + 30})`)
  ok(B.x >= 11 && B.x + B.depth <= 33, `${id}: Gebäude reicht in den Stadtbereich (x+d=${B.x + B.depth})`)
  ok(B.h >= 4.5 && B.h <= 24, `${id}: Gebäudehöhe unplausibel (${B.h})`)
  ok(typeof B.wall === 'string' && typeof B.roof === 'string', `${id}: Farben fehlen`)
  const ris = B.risalit ? (Array.isArray(B.risalit) ? B.risalit : [B.risalit]) : []
  for (const r of ris) ok(r.w > 2 && r.w < B.len * 0.6 && (r.at ?? 0.5) > 0 && (r.at ?? 0.5) < 1, `${id}: Risalit unplausibel`)
  for (const at of (B.tower ? (B.tower.twin ? [B.tower.at - B.tower.twin, B.tower.at + B.tower.twin] : [B.tower.at ?? 0.5]) : [])) {
    ok(at > 0 && at < 1, `${id}: Turmposition außerhalb des Gebäudes (${at})`)
  }
  if (B.annex) {
    ok(B.annex.start >= 6 && B.annex.start + B.annex.len <= pl + 30, `${id}: Anbau außerhalb des Bahnhofsbereichs`)
  }
  if (H.type === 'arch' || H.type === 'vault') {
    const y0 = H.y0 ?? 4.9, ry = H.ry ?? 7.8, rx = H.rx ?? 11.4, cx = H.cx ?? 0.7
    ok(y0 >= 4.2 && y0 + ry >= 9.5 && y0 + ry <= 18, `${id}: Hallenhöhe unplausibel (${y0 + ry})`)
    ok(cx - rx <= -10.5 && cx + rx >= 10.5, `${id}: Halle deckt nicht beide Bahnsteige ab`)
  }
  // Kleine Halle = kurzer Halt-Bahnsteig (160 m): das Gebäude muss davor enden.
  if (H.type === 'small') ok(B.start + B.len <= 156, `${id}: Gebäude reicht über den Halt-Bahnsteig hinaus (${B.start + B.len})`)
  // NamensTafel: frei von Risalit, Turm und Portikus und vollständig am Gebäude.
  if (B.sign === 'facade' || B.sign === 'glass' || B.sign === 'roof') {
    const maxW = B.sign === 'roof' ? Math.min(B.titleW ?? 22, B.len * 0.5) : Math.min(B.titleW ?? 21, B.len * 0.42)
    const t = placeTitle(B, maxW)
    const dc = t.at * B.len, textHalf = Math.max(1.5, t.tw * 0.4)
    ok(dc - t.tw / 2 >= 0.6 && dc + t.tw / 2 <= B.len - 0.6, `${id}: Namenstafel ragt aus dem Gebäude (${dc.toFixed(1)} ± ${(t.tw / 2).toFixed(1)} von ${B.len})`)
    const obs = [
      ...ris.map(r => ({ at: r.at ?? 0.5, half: r.w / 2 })),
      ...(B.tower ? (B.tower.twin ? [B.tower.at - B.tower.twin, B.tower.at + B.tower.twin] : [B.tower.at ?? 0.5]).map(at => ({ at, half: (B.tower.w ?? 5) / 2 })) : []),
      ...(B.portico ? [{ at: B.portico.at ?? 0.5, half: (B.portico.w ?? 10) / 2 }] : []),
    ]
    for (const o of obs) ok(Math.abs(dc - o.at * B.len) > o.half + textHalf + 0.4, `${id}: Namenstafel liegt hinter Risalit, Turm oder Portikus`)
  }
}

// 1c. Jedes Feld der Stiltabelle wird in station.js auch gelesen – keine stillen Felder.
const stationSrc = readFileSync(new URL('../src/sim3d/station.js', import.meta.url), 'utf8')
const styleKeys = new Set()
const collectKeys = (o) => {
  if (!o || typeof o !== 'object') return
  for (const [k, v] of Object.entries(o)) {
    styleKeys.add(k)
    if (['risalit', 'tower', 'portico', 'annex'].includes(k)) (Array.isArray(v) ? v : [v]).forEach(collectKeys)
  }
}
for (const s of Object.values(STATION_STYLES)) { collectKeys(s.b); collectKeys(s.h) }
for (const k of [...styleKeys].sort()) {
  ok(new RegExp('\\.' + k + '\\b').test(stationSrc), `Stilfeld "${k}" wird in station.js nicht gelesen`)
}

// 2. Strecken
const stationLines = new Map()
const singleSideCities = []
for (const line of Object.values(LINES)) {
  const a = getAlignment(line.id)
  const p = getRoutePlan(line.id)
  console.log(`\nStrecke ${line.id} (${line.name}): ${a.lengthKm.toFixed(2)} km im Spiel, real ca. ${LINE_REAL_KM[line.id]} km, ${a.stations.length} Halte, ${a.nChunks} Abschnitte, ${p.settlements.length} Siedlungen, ${p.rivers.length} Flüsse, ${p.turbines.length} Windräder, ${p.overpasses.length} Überführungen, ${a.tunnels.length} Tunnel`)
  console.log(`  Höhenprofil: max. Neigung ${(a.maxGrade * 1000).toFixed(2)} ‰, größte Höhe ${Math.max(...a.heights).toFixed(1)} m, Endhöhe ${a.heights[a.heights.length - 1].toFixed(1)} m`)

  // Bahnhofsfolge
  const ids = line.waypoints.filter(w => typeof w === 'string')
  ok(ids.length === a.stations.length, 'Bahnhofsanzahl stimmt nicht mit den Stützpunkten überein')
  for (let i = 0; i < a.stations.length; i++) {
    const st = a.stations[i]
    ok(st.id === ids[i], `Reihenfolge der Bahnhöfe weicht ab (${st.id} != ${ids[i]})`)
    ok(finite(st.km), `${st.id}: km fehlt`)
    if (i > 0) ok(st.km > a.stations[i - 1].km + 0.05, `${st.id}: Halteabstand zu klein`)
    ok(finite(st.x) && finite(st.z) && finite(st.h), `${st.id}: keine Weltlage`)
    if (!stationLines.has(st.id)) stationLines.set(st.id, new Set())
    stationLines.get(st.id).add(line.id)
  }
  ok(Math.abs(a.stations[0].km) < 1e-9, 'erster Bahnhof muss bei km 0 liegen')
  ok(Math.abs(a.lengthKm - a.stations[a.stations.length - 1].km) < 1e-9, 'Streckenlänge muss am letzten Bahnhof enden')
  const realRatio = LINE_REAL_KM[line.id] / a.lengthKm
  ok(realRatio > 8 && realRatio < 12.5, `Maßstab weicht stark von 1:10 ab (1:${realRatio.toFixed(1)})`)

  // Auslauf muss Bahnsteig und Bahnhofsgebäude des Zielbahnhofs aufnehmen
  const last = a.stations[a.stations.length - 1]
  ok(a.leadOut >= platformLengthFor(last) + 60, `Auslauf zu kurz (${a.leadOut.toFixed(0)} m für ${last.id})`)
  ok(a.leadIn >= 300, 'Einlauf zu kurz')

  // Krümmung, Stetigkeit, Gradienten
  let maxK = 0
  for (let i = 0; i < a.nChunks; i++) maxK = Math.max(maxK, Math.abs(a.chunkPoses[i].kappa))
  ok(maxK <= CURVE_LIMIT, `Kurvenradius unterschreitet 650 m (κ=${maxK.toExponential(2)})`)
  for (let i = 0; i < a.nChunks; i++) {
    const cp = a.chunkPoses[i]
    ok(finite(cp.x) && finite(cp.z) && finite(cp.h), `Abschnitt ${i}: Lage ungültig`)
    if (i > 0) {
      const prev = a.chunkPoses[i - 1]
      const gap = Math.hypot(cp.x - prev.x, cp.z - prev.z)
      ok(gap < 80, `Lücke zwischen Abschnitt ${i - 1} und ${i} (${gap.toFixed(1)} m)`)
    }
  }
  for (let s = 0; s <= a.totalLen; s += 25) {
    const pose = a.poseAt(s)
    ok(finite(pose.x) && finite(pose.z) && finite(pose.h), `poseAt(${s}) ungültig`)
  }
  let maxG = 0
  for (const g of a.grades) { maxG = Math.max(maxG, Math.abs(g)); ok(finite(g), 'Gradient nicht endlich') }
  ok(maxG <= MAX_GRADE, `Neigung überschreitet ±22 ‰ (${maxG.toFixed(2)} ‰)`)
  ok(a.maxGrade * 1000 <= MAX_GRADE, `sichtbare Trasse überschreitet ±22 ‰ (${(a.maxGrade * 1000).toFixed(2)} ‰)`)

  // Sichtbares Höhenprofil: 3D-Trasse, Fahrphysik und Bahnhöfe passen zusammen
  for (let s = 0; s <= a.totalLen; s += 20) {
    const pose = a.poseAt(s)
    ok(finite(pose.y) && finite(pose.pitch) && finite(pose.grade), `Höhenlage bei s=${s} ungültig`)
    ok(Math.abs(pose.pitch) <= Math.atan(22 / 1000) + 1e-6, `Längsneigung bei s=${s} zu steil`)
    ok(Math.abs(a.gradeAtS(s)) <= 22 / 1000 + 1e-6, `Abschnittsneigung bei s=${s} zu steil`)
  }
  let maxSeam = 0
  for (let i = 1; i < a.nChunks; i++) {
    const s = i * a.chunk
    const step = Math.abs(a.poseAt(s + 0.001).y - a.poseAt(s - 0.001).y)
    maxSeam = Math.max(maxSeam, step)
    ok(step < 0.01, `Höhensprung an Abschnittsgrenze ${i} (${(step * 1000).toFixed(1)} mm)`)
  }
  for (let i = 0; i < a.grades.length; i++) {
    const km = Math.min(i * a.gradeStep, a.lengthKm)
    const direct = a.gradeAtS(a.firstStationS + km * 1000) * 1000
    ok(Math.abs(a.grades[i] - direct) < 0.02, `Fahrphysik-Neigung bei km ${km} weicht von der Trasse ab`)
  }
  for (const st of a.stations) {
    ok(finite(st.y), `${st.id}: Spielhöhe fehlt`)
    ok(Math.abs(a.poseAt(st.sM).y - st.y) < 0.05, `${st.id}: Trassenhöhe weicht von der Bahnhofshöhe ab`)
    const pl = platformLengthFor(st)
    for (let ds = -18; ds <= pl + 4; ds += 6) {
      ok(Math.abs(a.gradeAtS(st.sM + ds)) < 1e-9, `${st.id}: Bahnsteig bei ${ds} m nicht waagerecht`)
    }
  }

  // Landschaftsprofil an jeder Stelle der Strecke
  for (let s = 0; s <= a.totalLen; s += 50) {
    const P = a.profileAt(s)
    ok(P && P.label && P.sky && Array.isArray(P.grass) && Array.isArray(P.leaves) && Array.isArray(P.fields), `Profil bei s=${s} unvollständig`)
    ok(finite(P.hillAmp) && finite(P.fogNear) && finite(P.fogFar) && P.fogFar > P.fogNear, `Profil bei s=${s} hat ungültige Werte`)
  }
  ok(a.zones.length >= 2, 'zu wenige Landschaftszonen')

  // Plan: Bahnhöfe, Siedlungen, Bauwerke
  for (const st of a.stations) {
    const radius = RANK_RADIUS[st.rank] || 200
    ok(radius > 0, `${st.id}: kein Siedlungsradius`)
    if (st.rank !== 'halt') {
      const own = p.settlements.filter(o => o.stationId === st.id && o.kind === 'city')
      ok(own.length >= 1, `${st.id}: Stadtgebiet fehlt`)
      if (own.length < 2) singleSideCities.push(st.id)
      for (const o of own) {
        ok(o.Rd >= 85, `${st.id}: Stadtgebiet zu schmal (Rd=${o.Rd})`)
        ok(Math.abs(o.dC) + o.Rd <= 450, `${st.id}: Stadtgebiet reicht über den bebauten Streifen hinaus`)
        ok(Math.abs(o.dC) - o.Rd >= 30, `${st.id}: Stadtgebiet überdeckt den Bahnhofsbereich`)
      }
    }
  }
  for (const o of p.settlements) {
    ok(finite(o.sC) && finite(o.dC) && finite(o.Rs) && finite(o.Rd), 'Siedlung mit ungültigen Werten')
    ok(o.s1 > 0 && o.s0 < a.totalLen, 'Siedlung liegt außerhalb der Strecke')
    ok(Math.abs(o.dC) + o.Rd <= 450, `Siedlung liegt zu weit neben der Strecke (${o.kind}, d=${Math.round(o.dC)}, Rd=${Math.round(o.Rd)})`)
    ok(o.Rs > 20 && o.Rd > 20, 'Siedlung ist zu klein')
  }
  for (const r of p.rivers) {
    ok(r.sR > a.leadIn + 100 && r.sR < a.totalLen - 200, `Fluss ${r.name}: Lage außerhalb der Strecke`)
    ok(r.width >= 12 && r.width <= 120, `Fluss ${r.name}: unplausible Breite`)
    ok(Math.abs(r.angle) < 0.6, `Fluss ${r.name}: Winkel zu steil`)
    // Brücke: muss den Fluss über die ganze Brückentafelbreite (±10 m) überspannen
    ok(r.bridgeS1 > r.bridgeS0 + r.width / Math.cos(r.angle) + 30, `Brücke ${r.name}: Spannweite zu kurz`)
    const half = r.width / 2 / Math.cos(r.angle)
    for (let dd = -10; dd <= 10; dd += 2.5) {
      const sc = riverS(r, dd)
      ok(sc - half > r.bridgeS0 && sc + half < r.bridgeS1, `Brücke ${r.name}: Fluss bei d=${dd} m nicht vollständig überspannt`)
    }
    // Brückenbereich muss gerade sein (sonst liegt die Brückentafel nicht auf dem Gleis)
    const c0 = Math.floor(r.bridgeS0 / a.chunk), c1 = Math.floor(r.bridgeS1 / a.chunk)
    for (let c = c0; c <= c1; c++) ok(a.chunkPoses[c].kappa === 0, `Brücke ${r.name}: Abschnitt ${c} ist nicht gerade`)
    // Und die Brücke muss in jedem Abschnitt ihrer Spannweite auch gebaut werden
    for (let c = c0; c <= c1; c++) ok(p.chunkData(c).bridgeRivers.some(x => x.id === r.id), `Brücke ${r.name}: fehlt in Abschnitt ${c}`)
  }
  for (let i = 0; i < p.lakes.length; i++) for (let j = i + 1; j < p.lakes.length; j++) {
    const A = p.lakes[i], B = p.lakes[j]
    const sepS = Math.abs(A.sL - B.sL) > A.rx + B.rx, sepD = Math.abs(A.d - B.d) > A.rz + B.rz
    ok(sepS || sepD, `Seen ${A.name} und ${B.name} überlappen sich`)
  }
  for (const l of p.lakes) {
    ok(l.sL > 200 && l.sL < a.totalLen - 200, `See ${l.name}: Lage außerhalb der Strecke`)
    ok(Math.abs(l.d) + l.rz <= 860, `See ${l.name}: reicht über den Geländestreifen hinaus`)
  }
  for (const o of p.overpasses) {
    ok(o.sM > 0 && o.sM < a.totalLen, 'Überführung außerhalb der Strecke')
    ok(!p.inStationZone(o.sM, 100), 'Überführung liegt zu nah an einem Bahnhof')
    ok(p.rivers.every(r => o.sM < r.bridgeS0 - 30 || o.sM > r.bridgeS1 + 30), 'Überführung liegt im Brückenbereich eines Flusses')
    const oc = Math.floor(o.sM / a.chunk)
    ok(p.chunkData(oc).overpasses.some(x => x.sM === o.sM), 'Überführung fehlt in ihrem Abschnitt')
  }
  for (const l of p.landmarks) ok(l.sM > 0 && l.sM < a.totalLen && finite(l.d), 'Wahrzeichen außerhalb der Strecke')
  for (const t of p.turbines) ok(t.sM > 0 && t.sM < a.totalLen && Math.abs(t.d) < 420, 'Windrad außerhalb des Geländestreifs')

  // Wasserflächen folgen der angehobenen Trasse: Der Spiegel muss über dem Flussbett bzw.
  // Seegrund liegen und unter dem Gleis bleiben (sonst wären Flüsse und Seen unsichtbar).
  for (const r of p.rivers) {
    const sC = (r.bridgeS0 + r.bridgeS1) / 2
    const P = p.profileAt(sC), w = p.worldAtSD(sC, 0)
    const bed = terrainY(p, P, sC, 0, w.x, w.z)
    ok(-WATER_RIVER_DROP > bed + 0.5, `Fluss ${r.name}: Wasserspiegel liegt nicht über dem Flussbett (${bed.toFixed(2)} m)`) //
    ok(-WATER_RIVER_DROP < -0.9, `Fluss ${r.name}: Wasserspiegel zu hoch über dem Gleis`)
    ok(finite(a.poseAt(sC).y), `Fluss ${r.name}: keine Trassenhöhe am Fluss`)
  }
  for (const l of p.lakes) {
    const P = p.profileAt(l.sL), w = p.worldAtSD(l.sL, l.d)
    const bed = terrainY(p, P, l.sL, l.d, w.x, w.z)
    ok(-WATER_LAKE_DROP > bed + 0.5, `See ${l.name}: Wasserspiegel liegt nicht über dem Seegrund (${bed.toFixed(2)} m)`) //
    ok(-WATER_LAKE_DROP < -0.9, `See ${l.name}: Wasserspiegel zu hoch über dem Gleis`)
  }

  // Tunnel: Lage, Geradehaltung, Bau in jedem Abschnitt, Höhenkamm über der Röhre, freie Portale
  ok(a.tunnels.length === (line.tunnels || []).length, 'nicht alle Tunnel der Strecke wurden angelegt')
  for (const t of a.tunnels) {
    ok(typeof t.name === 'string' && t.name.length > 3, 'Tunnel ohne Namen')
    ok(t.s1 - t.s0 >= 500, `Tunnel ${t.name}: zu kurz (${(t.s1 - t.s0).toFixed(0)} m)`)
    ok(t.s0 > a.leadIn + 200 && t.s1 < a.lastStationS - 200, `Tunnel ${t.name}: liegt nicht zwischen den Bahnhöfen`)
    for (const st of a.stations) ok(st.sM < t.s0 - 200 || st.sM > t.s1 + 120, `Tunnel ${t.name}: zu nah am Bahnhof ${st.id}`)
    ok(p.settlements.every(o => o.s1 < t.s0 - 20 || o.s0 > t.s1 + 20), `Tunnel ${t.name}: Siedlung im Tunnelbereich`)
    ok(p.overpasses.every(o => o.sM < t.s0 - 30 || o.sM > t.s1 + 30), `Tunnel ${t.name}: Überführung im Tunnelbereich`)
    ok(p.rivers.every(r => r.bridgeS1 < t.s0 - 10 || r.bridgeS0 > t.s1 + 10), `Tunnel ${t.name}: Brücke im Tunnelbereich`)
    ok(p.turbines.every(x => x.sM < t.s0 - 20 || x.sM > t.s1 + 20), `Tunnel ${t.name}: Windrad im Tunnelbereich`)
    const c0 = Math.floor((t.s0 - 14) / a.chunk), c1 = Math.floor((t.s1 + 14) / a.chunk)
    for (let c = c0; c <= c1; c++) ok(a.chunkPoses[c].kappa === 0, `Tunnel ${t.name}: Abschnitt ${c} ist nicht gerade`)
    for (let c = Math.floor(t.s0 / a.chunk); c <= Math.floor(t.s1 / a.chunk); c++) {
      ok(p.chunkData(c).tunnels.some(x => x.id === t.id), `Tunnel ${t.name}: fehlt in Abschnitt ${c}`)
    }
    const sMid = (t.s0 + t.s1) / 2
    const r0 = Math.max(t.s0, Math.ceil(t.s0 / a.chunk) * a.chunk), r1 = Math.min(t.s1, Math.floor(t.s1 / a.chunk) * a.chunk)
    for (let s = r0; s <= r1 + 0.01; s += 10) {
      ok(tunnelAt(p, s)?.id === t.id, `Tunnel ${t.name}: nicht durchgehend an s=${s.toFixed(0)}`)
    }
    ok(tunnelHillAt(p, sMid, 0) > 12, `Tunnel ${t.name}: zu wenig Berg über der Röhre (${tunnelHillAt(p, sMid, 0).toFixed(1)} m)`)
    // Kamm und äußerer Hang müssen am Rand (TUNNEL_RIM) nahtlos aneinander anschließen
    ok(Math.abs(tunnelHillAt(p, sMid, TUNNEL_RIM + 0.01) - tunnelHillAt(p, sMid, TUNNEL_RIM - 0.01)) < 0.01, `Tunnel ${t.name}: Sprung zwischen Kamm und Hang`)
    for (let s = t.s0 + TUNNEL_GAP; s <= t.s1 - TUNNEL_GAP + 0.01; s += 20) {
      const h = tunnelHillAt(p, s, 0)
      ok(h > 7.8, `Tunnel ${t.name}: Kamm liegt bei s=${s.toFixed(0)} nicht über der Röhre (${h.toFixed(1)} m)`)
    }
    ok(tunnelHillAt(p, t.s0 - 4, 0) === 0, `Tunnel ${t.name}: Kamm versperrt die Einfahrt`)
    ok(tunnelHillAt(p, t.s1 + 4, 0) === 0, `Tunnel ${t.name}: Kamm versperrt die Ausfahrt`)
    ok(tunnelHillAt(p, sMid, (t.fade ?? 56) + 8) === 0, `Tunnel ${t.name}: Hügel reicht zu weit`)
    // Geländefläche im Korridor |d| < 5,2 m: normaler Boden bis zur Portalvorderkante, Wanddicke
    // (1,7 m) verdeckt, dahinter durchgehend Kamm bis zur Ausfahrt, danach wieder Boden.
    const hwP = TUNNEL_PORTAL_DEPTH / 2
    const spans = []
    for (let c = Math.floor((t.s0 - 80) / a.chunk); c <= Math.floor((t.s1 + 80) / a.chunk); c++) {
      const cs = c * a.chunk
      const us = [0, 16, 32, 48, 64, ...tunnelTerrainColumns(t, cs, a.chunk)].sort((x, y) => x - y)
      const uu = []
      for (const u of us) if (!uu.length || u - uu[uu.length - 1] > 0.08) uu.push(u)
      for (let i = 0; i < uu.length - 1; i++) {
        const sA = cs + uu[i], sB = cs + uu[i + 1]
        if (sB > t.s0 - 80 && sA < t.s1 + 80 && tunnelLidAllows(sA, sB, p.tunnels)) spans.push([sA, sB])
      }
    }
    const covered = (s) => spans.some(([x, y]) => s >= x - 1e-6 && s <= y + 1e-6)
    for (let s = t.s0 - 70; s < t.s0 - hwP - 0.01; s += 0.5) ok(covered(s), `Tunnel ${t.name}: Geländelücke vor dem Portal bei s=${s.toFixed(1)}`)
    for (let s = t.s0 + hwP + 0.01; s <= t.s1 - hwP - 0.01; s += 0.5) ok(covered(s), `Tunnel ${t.name}: Kammfläche fehlt bei s=${s.toFixed(1)}`)
    for (let s = t.s1 + hwP + 0.02; s <= t.s1 + 70; s += 0.5) ok(covered(s), `Tunnel ${t.name}: Geländelücke nach dem Portal bei s=${s.toFixed(1)}`)
    ok(!tunnelLidAllows(t.s0 - hwP + 0.05, t.s0 + hwP - 0.05, p.tunnels), `Tunnel ${t.name}: Fläche in der Torwand`)
    // Neben dem Portal darf kein hoher Geländekeil direkt am Gleis stehen; der Hügel läuft seitlich aus.
    for (const side of [-1, 1]) {
      for (const s of [t.s0 - 30, t.s0 - 12, t.s1 + 12, t.s1 + 30]) {
        ok(tunnelHillAt(p, s, side * (TUNNEL_RIM + 1.0)) < 0.6, `Tunnel ${t.name}: zu steile Geländewand neben dem Portal bei s=${s.toFixed(0)}`)
      }
      ok(tunnelHillAt(p, t.s0 - 20, side * 40) > 1.0, `Tunnel ${t.name}: Hügel läuft neben dem Portal nicht aus`)
    }
  }

  // Abschnittsdaten: Stichprobe über die ganze Strecke
  for (let idx = 0; idx < a.nChunks; idx += Math.max(1, Math.floor(a.nChunks / 40))) {
    const d = p.chunkData(idx)
    ok(Array.isArray(d.stations) && Array.isArray(d.settlements) && Array.isArray(d.bridgeRivers) && Array.isArray(d.overpasses) && Array.isArray(d.landmarks) && Array.isArray(d.turbines) && Array.isArray(d.tunnels), `Abschnitt ${idx}: Daten unvollständig`)
  }
}

// 3. Netzverbindungen
const shared = [...stationLines.entries()].filter(([, s]) => s.size > 1)
console.log('\nVerknüpfte Bahnhöfe: ' + shared.map(([id, s]) => `${STATIONS[id].name} (${[...s].join(' + ')})`).join(', '))
ok(shared.length >= 2, 'Die Strecken teilen sich zu wenige Bahnhöfe')

// 4. Projektion: Hamburger und Münchner Breite
const hh = projectGeo(53.553, 10.007), m = projectGeo(48.14, 11.56)
const distKm = Math.hypot(m.x - hh.x, m.z - hh.z) / 1000
const realKm = 612 * 1.15 // Luftlinie HH–München ~612 km, Bahnstrecke länger
ok(distKm > 55 && distKm < 75, `Luftlinie Hamburg–München im Spiel unplausibel (${distKm.toFixed(1)} km)`)

if (singleSideCities.length) console.log('\nBahnhöfe mit nur einem Stadtgebiet (Fluss/Überlappung): ' + singleSideCities.join(', '))
if (failures) {
  console.error(`\n${failures} Prüfung(en) fehlgeschlagen.`)
  process.exit(1)
}
console.log('\nAlle Prüfungen bestanden.')
