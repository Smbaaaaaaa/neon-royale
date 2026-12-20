// Prüft die Geo-Weltbasis (Streckenachsen, Landschaftsplan) ohne Browser und ohne Three.js.
// Aufruf: node scripts/check-world.mjs
import { LINES, STATIONS, LINE_REAL_KM, projectGeo, SCALE } from '../src/sim3d/world/geo.js'
import { getAlignment, platformLengthFor } from '../src/sim3d/world/alignment.js'
import { getRoutePlan, RANK_RADIUS, riverS } from '../src/sim3d/world/plan.js'
import { REGIONS } from '../src/sim3d/world/regions.js'

let failures = 0
const fail = (msg) => { failures++; console.error('  FEHLER: ' + msg) }
const ok = (cond, msg) => { if (!cond) fail(msg) }
const finite = (v) => typeof v === 'number' && Number.isFinite(v)

const MAX_GRADE = 24 + 1e-6
const CURVE_LIMIT = 1 / 650 + 1e-9
const STATION_RANK = new Set(['metro', 'hbf', 'bhf', 'halt'])

console.log(`Deutschland-Weltprüfung · ${Object.keys(LINES).length} Strecken, ${Object.keys(STATIONS).length} Bahnhöfe`)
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

// 2. Strecken
const stationLines = new Map()
const singleSideCities = []
for (const line of Object.values(LINES)) {
  const a = getAlignment(line.id)
  const p = getRoutePlan(line.id)
  console.log(`\nStrecke ${line.id} (${line.name}): ${a.lengthKm.toFixed(2)} km im Spiel, real ca. ${LINE_REAL_KM[line.id]} km, ${a.stations.length} Halte, ${a.nChunks} Abschnitte, ${p.settlements.length} Siedlungen, ${p.rivers.length} Flüsse, ${p.turbines.length} Windräder, ${p.overpasses.length} Überführungen`)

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
  ok(maxG <= MAX_GRADE, `Neigung überschreitet ±24 ‰ (${maxG.toFixed(1)} ‰)`)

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
  for (const t of p.turbines) ok(t.sM > 0 && t.sM < a.totalLen && Math.abs(t.d) < 420, 'Windrad außerhalb des Geländestreifens')

  // Abschnittsdaten: Stichprobe über die ganze Strecke
  for (let idx = 0; idx < a.nChunks; idx += Math.max(1, Math.floor(a.nChunks / 40))) {
    const d = p.chunkData(idx)
    ok(Array.isArray(d.stations) && Array.isArray(d.settlements) && Array.isArray(d.bridgeRivers) && Array.isArray(d.overpasses) && Array.isArray(d.landmarks) && Array.isArray(d.turbines), `Abschnitt ${idx}: Daten unvollständig`)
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
