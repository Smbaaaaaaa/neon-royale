// Ein Weltabschnitt (64 m) entlang der echten Streckenachse:
// Gelände, Gleis, Oberleitung, Bäume, Siedlungen, Bahnhofsteile, Brücken, Windräder.
import * as THREE from 'three'
import { CHUNK } from './config.js'
import {
  arcPoint, boxGeo, rodGeo, createGeoBag, colorize, meshFrom,
  mulberry32, hash, clamp, lerp, sweepProfile, mergeAll,
} from './geometry.js'
import { addStationChunk } from './station.js'
import { getStationStyle } from './world/stationStyles.js'
import { addSettlementChunk } from './world/buildings.js'
import { addBridgeChunk, addOverpassChunk, addTunnelChunk } from './world/structures.js'
import { terrainY, landColor, forestAt } from './world/surface.js'
import { waterInfluence, tunnelAt, tunnelHillAt, tunnelTerrainColumns, tunnelLidAllows, TUNNEL_RIM } from './world/plan.js'
import { createTrafficMesh } from './world/traffic.js'

const Y_AXIS = new THREE.Vector3(0, 1, 0)
// Geländebänder: außen beginnend am Rand der Kammfläche (5,2 m), fein am Gleis, grob in der Ferne
// (bis ~870 m je Seite). Die Kammfläche schließt das Band zwischen -5,2 m und +5,2 m.
const TERRAIN_BANDS = [5.2, 7.2, 10, 14, 19.5, 27, 39, 55, 76, 104, 140, 186, 246, 324, 420, 540, 690, 870]
const TERRAIN_U = 4
const LID_ACROSS = [-TUNNEL_RIM, -TUNNEL_RIM * 0.5, 0, TUNNEL_RIM * 0.5, TUNNEL_RIM]

function worldOf(chunk, u, d) {
  const p = arcPoint(chunk.kappa, u, d)
  const c = Math.cos(chunk.pose.h), s = Math.sin(chunk.pose.h)
  return { x: chunk.pose.x + p.x * c - p.z * s, z: chunk.pose.z + p.x * s + p.z * c }
}

function terrainQuad(kappa, uA, uB, dA, dB, y00, y10, y01, y11, color) {
  // y00=(uA,dA) y10=(uB,dA) y01=(uA,dB) y11=(uB,dB); dA < dB
  const pA = arcPoint(kappa, uA, dA), pB = arcPoint(kappa, uB, dA), pD = arcPoint(kappa, uA, dB), pC = arcPoint(kappa, uB, dB)
  const a = [pA.x, y00, pA.z], b = [pB.x, y10, pB.z], c = [pC.x, y11, pC.z], d = [pD.x, y01, pD.z]
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute([...a, ...d, ...b, ...b, ...d, ...c], 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute([
    uA * 0.085, dA * 0.085, uA * 0.085, dB * 0.085, uB * 0.085, dA * 0.085,
    uB * 0.085, dA * 0.085, uA * 0.085, dB * 0.085, uB * 0.085, dB * 0.085,
  ], 2))
  g.computeVertexNormals()
  colorize(g, color)
  return g
}

// ---------- Gelände ----------
// Zusätzliche Querspalten an Tunnelportalen und im Tunnel, damit der Höhenkamm über der
// Röhre exakt an den Portalwänden beginnt und außen wie innen dieselben Stützstellen hat.
function terrainColumns(chunk, data) {
  const cs = chunk.start
  const vals = [0, CHUNK / TERRAIN_U, (CHUNK * 2) / TERRAIN_U, (CHUNK * 3) / TERRAIN_U, CHUNK]
  const add = (s) => { const u = s - cs; if (u > 0.05 && u < CHUNK - 0.05) vals.push(u) }
  for (const t of data.tunnels || []) {
    for (const u of tunnelTerrainColumns(t, cs, CHUNK)) vals.push(u)
  }
  vals.sort((a, b) => a - b)
  const out = []
  for (const v of vals) if (!out.length || v - out[out.length - 1] > 0.08) out.push(v)
  if (out[0] > 0.001) out.unshift(0)
  if (CHUNK - out[out.length - 1] > 0.001) out.push(CHUNK)
  return out
}

function addTerrain(group, chunk, ctx, P, seed) {
  const { plan } = ctx
  const kappa = chunk.kappa, cs = chunk.start
  const data = plan.chunkData(chunk.index)
  const cols = terrainColumns(chunk, data)
  const geos = []
  const hAt = (u, d) => {
    const w = worldOf(chunk, u, d)
    return terrainY(plan, P, cs + u, d, w.x, w.z)
  }
  const addQuad = (uA, uB, dA, dB) => {
    const y00 = hAt(uA, dA), y10 = hAt(uB, dA), y01 = hAt(uA, dB), y11 = hAt(uB, dB)
    const dC = (dA + dB) / 2, uC = (uA + uB) / 2
    const wc = worldOf(chunk, uC, dC)
    const yc = (y00 + y10 + y01 + y11) / 4
    const col = landColor(plan, P, cs + uC, dC, wc.x, wc.z, yc, seed)
    geos.push(terrainQuad(kappa, uA, uB, dA, dB, y00, y10, y01, y11, col))
  }
  for (let ci = 0; ci < cols.length - 1; ci++) {
    const uA = cols[ci], uB = cols[ci + 1]
    // Äußere Geländebänder beidseits der Trasse
    for (const side of [-1, 1]) {
      for (let j = 0; j < TERRAIN_BANDS.length - 1; j++) {
        const d0 = TERRAIN_BANDS[j], d1 = TERRAIN_BANDS[j + 1]
        const dA = side > 0 ? d0 : -d1, dB = side > 0 ? d1 : -d0
        addQuad(uA, uB, dA, dB)
      }
    }
    // Kammfläche über dem Gleis (bei Tunneln der bewaldete Kamm, sonst die ebene Fläche unter dem Gleisbett)
    if (tunnelLidAllows(cs + uA, cs + uB, plan.tunnels)) {
      for (let j = 0; j < LID_ACROSS.length - 1; j++) addQuad(uA, uB, LID_ACROSS[j], LID_ACROSS[j + 1])
    }
  }
  const geom = mergeAll(geos)
  if (geom) {
    const mesh = new THREE.Mesh(geom, ctx.M.terrain)
    mesh.receiveShadow = true
    mesh.name = 'terrain'
    group.add(mesh)
  }
}

// ---------- Gleis + Schwellen ----------
function addTrack(group, chunk, M) {
  const { kappa } = chunk
  const ballast = sweepProfile(kappa, [
    { d: -3.2, y: -0.48 }, { d: -2.25, y: -0.15 }, { d: 2.25, y: -0.15 }, { d: 3.2, y: -0.48 },
  ], { u0: 0, u1: CHUNK, steps: 10, along: 0.42, across: 1.15 })
  const ballastMesh = new THREE.Mesh(ballast, M.ballast)
  ballastMesh.receiveShadow = true; ballastMesh.name = 'ballast'
  group.add(ballastMesh)

  const railGeos = [], footGeos = []
  for (const side of [-1, 1]) {
    const c = side * 0.7175
    railGeos.push(sweepProfile(kappa, [
      { d: c - 0.037, y: -0.148 }, { d: c - 0.037, y: 0.0 }, { d: c + 0.037, y: 0.0 }, { d: c + 0.037, y: -0.148 },
    ], { u0: 0, u1: CHUNK, steps: 12, along: 0.2, across: 1.2 }))
    footGeos.push(sweepProfile(kappa, [
      { d: c - 0.085, y: -0.152 }, { d: c - 0.085, y: -0.128 }, { d: c + 0.085, y: -0.128 }, { d: c + 0.085, y: -0.152 },
    ], { u0: 0, u1: CHUNK, steps: 10, along: 0.2, across: 1.2 }))
  }
  const railMesh = new THREE.Mesh(mergeAll(railGeos), M.rail); railMesh.receiveShadow = true; railMesh.name = 'rails'; group.add(railMesh)
  const footMesh = new THREE.Mesh(mergeAll(footGeos), M.railRust); footMesh.name = 'rail-feet'; group.add(footMesh)

  const spacing = 0.65
  const count = Math.floor(CHUNK / spacing) + 1
  const sleepers = new THREE.InstancedMesh(new THREE.BoxGeometry(2.5, 0.15, 0.27), M.sleeper, count)
  const mat4 = new THREE.Matrix4(), quat = new THREE.Quaternion(), scale = new THREE.Vector3(1, 1, 1), pos = new THREE.Vector3()
  const rng = mulberry32(chunk.index * 977 + 1337)
  const col = new THREE.Color()
  for (let i = 0; i < count; i++) {
    const u = 0.35 + i * spacing
    const p = arcPoint(kappa, u, 0)
    pos.set(p.x, -0.222, p.z)
    quat.setFromAxisAngle(Y_AXIS, -p.h)
    mat4.compose(pos, quat, scale)
    sleepers.setMatrixAt(i, mat4)
    const v = 0.86 + rng() * 0.22
    col.setRGB(v, v * 0.985, v * 0.95)
    sleepers.setColorAt(i, col)
  }
  sleepers.instanceMatrix.needsUpdate = true
  if (sleepers.instanceColor) sleepers.instanceColor.needsUpdate = true
  sleepers.receiveShadow = true; sleepers.name = 'sleepers'
  sleepers.computeBoundingSphere?.()
  group.add(sleepers)

  // Schienenbefestigung: vier Klemmplatten je Schwelle als eigene Instanzen
  const clipParts = []
  for (const sx of [-0.7175, 0.7175]) for (const dz of [-0.17, 0.17]) {
    clipParts.push(boxGeo(0.15, 0.05, 0.12, { x: sx, y: 0.025, z: dz }))
    clipParts.push(boxGeo(0.06, 0.06, 0.09, { x: sx, y: 0.06, z: dz }))
  }
  const clips = new THREE.InstancedMesh(mergeAll(clipParts), M.steel, count)
  for (let i = 0; i < count; i++) {
    const u = 0.35 + i * spacing
    const p = arcPoint(kappa, u, 0)
    pos.set(p.x, -0.147, p.z)
    quat.setFromAxisAngle(Y_AXIS, -p.h)
    mat4.compose(pos, quat, scale)
    clips.setMatrixAt(i, mat4)
  }
  clips.instanceMatrix.needsUpdate = true
  clips.receiveShadow = true; clips.name = 'rail-clips'
  clips.computeBoundingSphere?.()
  group.add(clips)
}

// ---------- Oberleitung (folgt der Kurve, setzt an Tunneln aus) ----------
function addCatenary(group, chunk, M, withMast, plan) {
  const { kappa, index, start } = chunk
  // Freie Streckenabschnitte in diesem Abschnitt (Tunnel erhalten ihren eigenen Fahrdraht)
  const cuts = []
  for (const t of plan?.tunnels || []) {
    const a = t.s0 + 0.4 - start, b = t.s1 - 0.4 - start
    if (b > 0 && a < CHUNK) cuts.push([Math.max(0, a), Math.min(CHUNK, b)])
  }
  cuts.sort((p, q) => p[0] - q[0])
  const spans = []
  let cursor = 0
  for (const [a, b] of cuts) {
    if (a > cursor + 0.05) spans.push([cursor, Math.min(a, CHUNK)])
    cursor = Math.max(cursor, b)
  }
  if (cursor < CHUNK - 0.05) spans.push([cursor, CHUNK])
  if (!spans.length) return

  const wireGeos = []
  const contactAt = (u) => {
    const sAbs = start + u
    const seg = Math.floor(sAbs / CHUNK)
    const t = (sAbs - seg * CHUNK) / CHUNK
    const stag = lerp(seg % 2 === 0 ? 0.18 : -0.18, seg % 2 === 0 ? -0.18 : 0.18, t)
    const p = arcPoint(kappa, u, stag)
    return [p.x, 5.45, p.z]
  }
  for (const [ua, ub] of spans) {
    const len = ub - ua
    const N = Math.max(1, Math.ceil(len / 8))
    let prevC = null, prevM = null
    for (let i = 0; i <= N; i++) {
      const u = ua + (len * i) / N
      const c = contactAt(u)
      const t = i / N
      const up = arcPoint(kappa, u, 0)
      const m = [up.x, 6.36 - 0.85 * (1 - Math.pow(2 * t - 1, 2)), up.z]
      if (prevC) wireGeos.push(rodGeo(prevC, c, 0.021, 4))
      if (prevM) wireGeos.push(rodGeo(prevM, m, 0.015, 4))
      if (i > 0 && i < N && i % 2 === 0) wireGeos.push(rodGeo(m, c, 0.011, 4))
      prevC = c; prevM = m
    }
  }
  const wireMesh = meshFrom(wireGeos, M.wire, { castShadow: false, receiveShadow: false, name: 'catenary-wire' })
  if (wireMesh) group.add(wireMesh)
  if (!withMast) return

  const u = CHUNK * 0.45
  // Im Tunnel übernimmt die Tunneldecke die Aufhängung – kein Mast in der Röhre
  if (cuts.some(([a, b]) => u > a - 2.2 && u < b + 2.2)) return
  const side = index % 2 === 0 ? 1 : -1
  const p = arcPoint(kappa, u, side * 3.55)
  const h = p.h
  const frame = new THREE.Matrix4().makeRotationY(-h).setPosition(p.x, 0, p.z)
  const mastParts = []
  const addM = (g) => { g.applyMatrix4(frame); mastParts.push(g) }
  // Zweibeiniger Gittermast mit Quer- und Diagonalstreben
  addM(boxGeo(0.8, 0.66, 0.74, { y: -0.24 }))
  addM(boxGeo(0.36, 0.16, 0.52, { y: 0.16 }))
  for (const lx of [-0.2, 0.2]) addM(boxGeo(0.13, 7.3, 0.22, { x: lx, y: 3.15 }))
  for (let k = 0; k < 5; k++) {
    const y0 = 0.55 + k * 1.28, y1 = y0 + 1.28
    addM(boxGeo(0.53, 0.075, 0.1, { y: y0 }))
    addM(rodGeo([-0.2, y0, 0], [0.2, y1, 0], 0.032, 5))
  }
  addM(boxGeo(0.95, 0.09, 0.16, { y: 6.92 }))
  addM(boxGeo(0.34, 0.09, 0.2, { x: 0.28, y: 7.32 }))
  // Spanngewicht an jedem dritten Mast (Fahrdraht-Nachspannung)
  if (index % 3 === 0) {
    addM(boxGeo(0.62, 0.08, 0.1, { x: 0.22, y: 5.7 }))
    addM(rodGeo([0.44, 0.2, 0], [0.44, 5.7, 0], 0.02, 4))
    for (let w = 0; w < 4; w++) addM(new THREE.CylinderGeometry(0.17, 0.17, 0.11, 10).translate(0.44, 1.36 + w * 0.13, 0))
    addM(boxGeo(0.12, 0.16, 0.12, { x: 0.44, y: 1.2 }))
  }
  const aStart = new THREE.Vector3(p.x, 6.62, p.z)
  const contact = arcPoint(kappa, u, lerp(-side * 0.18, side * 0.18, 0.45))
  const aEnd = new THREE.Vector3(contact.x, 5.98, contact.z)
  const stay = new THREE.Vector3(p.x, 7.32, p.z)
  const stayEnd = new THREE.Vector3(lerp(aStart.x, aEnd.x, 0.62), 6.36, lerp(aStart.z, aEnd.z, 0.62))
  mastParts.push(rodGeo(aStart, aEnd, 0.046, 6))
  mastParts.push(rodGeo(stay, stayEnd, 0.032, 6))
  mastParts.push(rodGeo(aEnd, new THREE.Vector3(contact.x, 5.45, contact.z), 0.026, 5))
  const mastMesh = meshFrom(mastParts, M.steel, { castShadow: true, receiveShadow: true, name: 'catenary-mast' })
  if (mastMesh) group.add(mastMesh)
  const ins = [
    rodGeo(aStart.clone().lerp(aEnd, 0.2), aStart.clone().lerp(aEnd, 0.32), 0.09, 8),
    rodGeo(stay.clone().lerp(stayEnd, 0.18), stay.clone().lerp(stayEnd, 0.3), 0.08, 8),
  ]
  const insMesh = meshFrom(ins, M.concrete, { castShadow: false, receiveShadow: false, name: 'insulators' })
  if (insMesh) group.add(insMesh)
}

// ---------- Bäume & Sträucher ----------
let _foliageGeo = null, _poplarGeo = null, _coniferGeo = null, _trunkGeo = null, _bushGeo = null
function shared(geo) { geo.userData.shared = true; return geo }
function lumpyBlob(x, y, z, sx, sy, sz, seed, detail = 1) {
  const g = new THREE.IcosahedronGeometry(1, detail)
  const pos = g.attributes.position
  for (let i = 0; i < pos.count; i++) {
    const px = pos.getX(i), py = pos.getY(i), pz = pos.getZ(i)
    // zwei Frequenzen: grobe Asymmetrie + feine Blattbüschel
    const n = 1 + (hash(i * 3.7 + seed * 9.1) - 0.5) * 0.26 + Math.sin(px * 4.1 + py * 3.3 + seed) * 0.07
    pos.setXYZ(i, px * n * sx + x, py * n * sy + y, pz * n * sz + z)
  }
  g.computeVertexNormals()
  return g
}
// Laubbaum: vielteilige, asymmetrische Krone mit unteren und oberen Blattballen
function getFoliageGeo() {
  if (_foliageGeo) return _foliageGeo
  const blobs = [
    [0.00, 0.05, 0.00, 0.95, 0.90, 0.95], [0.62, 0.12, 0.22, 0.68, 0.62, 0.66], [-0.56, 0.18, -0.18, 0.72, 0.66, 0.70],
    [0.10, 0.56, 0.30, 0.64, 0.56, 0.62], [-0.22, 0.50, -0.46, 0.66, 0.58, 0.64], [0.26, -0.28, -0.42, 0.68, 0.56, 0.66],
    [-0.38, -0.24, 0.42, 0.70, 0.58, 0.68], [0.52, -0.16, 0.46, 0.54, 0.48, 0.54], [-0.08, 0.82, -0.08, 0.50, 0.44, 0.50],
  ].map(([x, y, z, sx, sy, sz], i) => lumpyBlob(x, y, z, sx, sy, sz, i * 1.7 + 0.4))
  _foliageGeo = shared(mergeAll(blobs))
  return _foliageGeo
}
// Säulenpappel / schmale Laubbaumart: hoch und schmal, mit gestufter Krone
function getPoplarGeo() {
  if (_poplarGeo) return _poplarGeo
  const blobs = [
    [0.00, -1.25, 0.00, 0.72, 0.55, 0.70], [0.10, -0.75, 0.08, 0.86, 0.62, 0.82], [-0.08, -0.22, -0.05, 0.92, 0.68, 0.88],
    [0.06, 0.35, 0.04, 0.82, 0.62, 0.80], [-0.04, 0.85, -0.04, 0.65, 0.55, 0.64], [0.02, 1.28, 0.02, 0.42, 0.44, 0.42],
  ].map(([x, y, z, sx, sy, sz], i) => lumpyBlob(x, y, z, sx, sy, sz, i * 2.3 + 7.1))
  // auf y = 0…3,8 anheben, damit die Krone exakt am Stammfuß verankert werden kann
  _poplarGeo = shared(mergeAll(blobs).translate(0, 2.0, 0))
  return _poplarGeo
}
// Fichte/Tanne: fünf unregelmäßige, überhängende Nadelquirl-Etagen, auf Höhe 0..1 normiert
function getConiferGeo() {
  if (_coniferGeo) return _coniferGeo
  const tiers = []
  const defs = [[0.50, 0.42, 0.10], [0.43, 0.40, 0.28], [0.35, 0.38, 0.46], [0.27, 0.36, 0.64], [0.18, 0.34, 0.82]]
  defs.forEach(([r, h, yBase], ti) => {
    const g = new THREE.ConeGeometry(r, h, 9, 2, false)
    const pos = g.attributes.position
    for (let i = 0; i < pos.count; i++) {
      const px = pos.getX(i), py = pos.getY(i), pz = pos.getZ(i)
      const ang = Math.atan2(pz, px)
      const rim = 1 - Math.abs(py) / (h * 0.5) // 1 am unteren Rand
      const jag = 1 + (0.13 * Math.sin(ang * 3 + ti * 1.7) + (hash(i * 5.3 + ti * 9.7) - 0.5) * 0.16) * rim
      const droop = -Math.max(0, -py / (h * 0.5)) * 0.035 * (ti < 3 ? 1.3 : 0.8) * (0.6 + hash(i * 2.1 + ti) * 0.6)
      pos.setXYZ(i, px * jag, py + droop, pz * jag)
    }
    g.computeVertexNormals()
    g.translate(0, yBase + h * 0.5, 0)
    tiers.push(g)
  })
  _coniferGeo = shared(mergeAll(tiers))
  return _coniferGeo
}
// Stamm mit drei sichtbaren Hauptästen (wird je Baum in der Höhe skaliert)
function getTrunkGeo() {
  if (_trunkGeo) return _trunkGeo
  const parts = [new THREE.CylinderGeometry(0.085, 0.20, 1, 7).translate(0, 0.5, 0)]
  parts.push(rodGeo([0, 0.56, 0], [0.40, 0.88, 0.12], 0.052, 5))
  parts.push(rodGeo([0, 0.64, 0], [-0.38, 0.94, -0.08], 0.048, 5))
  parts.push(rodGeo([0, 0.72, 0], [0.06, 0.97, -0.36], 0.042, 5))
  _trunkGeo = shared(mergeAll(parts))
  return _trunkGeo
}
function getBushGeo() {
  if (_bushGeo) return _bushGeo
  const parts = [
    lumpyBlob(0, 0.42, 0, 1.0, 0.62, 0.95, 1.2), lumpyBlob(0.58, 0.32, 0.16, 0.70, 0.52, 0.68, 4.8),
    lumpyBlob(-0.52, 0.30, -0.12, 0.66, 0.48, 0.64, 8.3), lumpyBlob(0.08, 0.58, -0.34, 0.56, 0.44, 0.54, 12.1),
  ]
  _bushGeo = shared(mergeAll(parts))
  return _bushGeo
}
function addInstances(group, geo, material, items, { cast = true, receive = false, name = 'instances' } = {}) {
  if (!items.length) return null
  const mesh = new THREE.InstancedMesh(geo, material, items.length)
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), p = new THREE.Vector3(), s = new THREE.Vector3(), c = new THREE.Color()
  items.forEach((it, i) => {
    p.set(it.x, it.y, it.z); q.setFromAxisAngle(Y_AXIS, it.yaw || 0)
    s.set(it.sx ?? it.s ?? 1, it.sy ?? it.s ?? 1, it.sz ?? it.s ?? 1)
    m.compose(p, q, s); mesh.setMatrixAt(i, m)
    c.set(it.color || '#ffffff'); if (it.shade) c.multiplyScalar(it.shade)
    mesh.setColorAt(i, c)
  })
  mesh.instanceMatrix.needsUpdate = true
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
  mesh.castShadow = cast; mesh.receiveShadow = receive; mesh.name = name
  mesh.computeBoundingSphere?.()
  group.add(mesh)
  return mesh
}

function addVegetation(group, chunk, ctx, P, seed) {
  const { plan } = ctx
  const { kappa, index, start } = chunk
  const rng = mulberry32(index * 7919 + Math.round(seed * 1000) + 55)
  const data = plan.chunkData(index)
  const trunks = [], crowns = [], poplars = [], conifers = [], bushes = []
  const leafCols = P.leaves
  const count = Math.round(P.treeDensity * 2.35)
  const addTree = (u, d, coniferBoost = 0, sizeBoost = 1) => {
    const ad = Math.abs(d)
    if (ad < 11.5) return
    // Nicht in Portalnähe (auch nicht vor der Portalansicht) oder in der Röhre pflanzen
    if (tunnelAt(plan, start + u, 46) && ad < 22) return
    const w = worldOf(chunk, u, d)
    const ground = terrainY(plan, P, start + u, d, w.x, w.z)
    const wi = waterInfluence(plan, start + u, d)
    if (wi && wi.w > 0.04) return
    if (P.hillAmp > 120 && ground > 108) return
    const p = arcPoint(kappa, u, d)
    const yaw = rng() * Math.PI * 2
    const isConifer = rng() < clamp((P.conifer || 0.2) + coniferBoost, 0, 1)
    const leaf = leafCols[Math.floor(rng() * leafCols.length)]
    if (isConifer) {
      // Fichte/Tanne: schlanker Stamm, breite untere Äste, spitz zulaufende Krone
      const R = (1.35 + rng() * 0.80) * sizeBoost, H = (4.6 + rng() * 3.6) * sizeBoost
      const trunkH = H * (0.34 + rng() * 0.1)
      trunks.push({ x: p.x, y: ground, z: p.z, yaw, sx: 0.95, sy: H * 0.86, sz: 0.95, color: '#5a4332', shade: 0.82 + rng() * 0.2 })
      const needle = ['#2c5038', '#346042', '#3d6a45', '#294a36'][Math.floor(rng() * 4)]
      conifers.push({ x: p.x, y: ground + trunkH, z: p.z, yaw, sx: R, sy: H * 0.80, sz: R, color: needle, shade: 0.86 + rng() * 0.26 })
    } else if (rng() < 0.16) {
      // Säulenpappel: hohe, schmale Krone – belebt Feldraine und Ufer
      const R = (1.20 + rng() * 0.55) * Math.min(1.15, sizeBoost), H = (6.2 + rng() * 2.6) * sizeBoost
      const trunkH = H * 0.36
      trunks.push({ x: p.x, y: ground, z: p.z, yaw, sx: 0.95, sy: trunkH + 0.8, sz: 0.95, color: '#5c4635', shade: 0.86 + rng() * 0.18 })
      poplars.push({
        x: p.x, y: ground + trunkH - 0.25, z: p.z, yaw,
        sx: R * (0.86 + rng() * 0.16), sy: R * (1.22 + rng() * 0.24), sz: R * (0.86 + rng() * 0.16),
        color: leafCols[Math.floor(rng() * leafCols.length)], shade: 0.94 + rng() * 0.22,
      })
    } else {
      // Laubbaum: breite, vielteilige Krone mit sichtbarem Stamm und Ästen
      const R = (2.15 + rng() * 1.55) * sizeBoost, H = (2.8 + rng() * 2.2) * sizeBoost
      const trunkH = H * 0.82 + R * 0.32
      trunks.push({ x: p.x, y: ground, z: p.z, yaw, sx: 1.05 + R * 0.11, sy: trunkH + R * 0.15, sz: 1.05 + R * 0.11, color: '#5c4635', shade: 0.84 + rng() * 0.22 })
      crowns.push({
        x: p.x, y: ground + H * 0.82 + R * 0.18, z: p.z, yaw,
        sx: R * (0.92 + rng() * 0.20), sy: R * (0.82 + rng() * 0.20), sz: R * (0.92 + rng() * 0.20),
        color: leaf, shade: 0.86 + rng() * 0.30,
      })
    }
  }
  const settlements = data.settlements
  const inSettle = (s, d) => settlements.some(o => {
    const x = (s - o.sC) / (o.Rs + 12), y = (d - o.dC) / (o.Rd + 12)
    return x * x + y * y < 1
  })
  for (let i = 0; i < count; i++) {
    const side = rng() > 0.5 ? 1 : -1
    const u = 1 + rng() * (CHUNK - 2)
    const s = start + u
    const ad = 12 + Math.pow(rng(), 1.35) * 230
    const d = side * ad
    const w = worldOf(chunk, u, d)
    const f = forestAt(P, w.x, w.z, seed)
    const onTunnelHill = tunnelHillAt(plan, s, d) > 2
    const accept = f > 0 ? 0.92 : onTunnelHill ? 0.74 : 0.12
    if (rng() > accept) continue
    if (inSettle(s, d)) continue
    // Bahnhofsbereich freihalten (Empfangsgebäude, Vorplatz, Bauten bis 32 m quer zum Gleis)
    if (ad < 32 && plan.stationZones.some(z => s > z.s0 && s < z.s1)) continue
    // Freihaltung an Überführungen: samt Rampenböschung (bis ~19 m quer zur Straße, bis ~64 m seitlich)
    if (data.overpasses.some(o => Math.abs(s - o.sM) < 19 && ad < 64)) continue
    addTree(u, d, (f > 0 ? 0.25 * (P.conifer > 0.5 ? 1 : 0) : 0) + (onTunnelHill ? 0.24 : 0), 0.85 + rng() * 0.45)
  }
  // Bewaldeter Tunnelkamm: eigener, dichterer Bewuchs auf dem Hügel über der Röhre
  for (const t of data.tunnels) {
    const sa = Math.max(start + 2, t.s0 + 12), sb = Math.min(start + CHUNK - 2, t.s1 - 12)
    if (sb <= sa) continue
    const fade = t.fade ?? 56
    for (let i = 0; i < 24; i++) {
      const s = sa + rng() * (sb - sa)
      const side = rng() > 0.5 ? 1 : -1
      const ad = 13 + rng() * Math.max(8, fade - 20)
      if (tunnelHillAt(plan, s, side * ad) < 1.5) continue
      if (rng() > 0.84) continue
      addTree(s - start, side * ad, 0.45, 0.95 + rng() * 0.45)
    }
  }
  // Sträucher am Gleisrand
  for (let i = 0; i < (P.bushDensity || 6) * 2; i++) {
    const side = rng() > 0.5 ? 1 : -1
    const u = 2 + rng() * (CHUNK - 4)
    const d = side * (5.8 + rng() * 6.0)
    // Im Bereich von Tunnel, Portal und Tunnelhügel keine Sträucher ins Bauwerk setzen
    if (tunnelAt(plan, start + u, 30)) continue
    // Auch an Überführungen samt Widerlager und Rampenböschung frei halten
    const sb = start + u
    if (data.overpasses.some(o => Math.abs(sb - o.sM) < 19 && Math.abs(d) < 16)) continue
    // Auf Bahnsteigen und vor Empfangsgebäuden keine Sträucher pflanzen
    if (plan.stationZones.some(z => sb > z.s0 && sb < z.s1)) continue
    const w = worldOf(chunk, u, d)
    const wi = waterInfluence(plan, start + u, d)
    if (wi && wi.w > 0.03) continue
    const p = arcPoint(kappa, u, d)
    const y = terrainY(plan, P, start + u, d, w.x, w.z)
    const s = 0.65 + rng() * 0.85
    bushes.push({
      x: p.x, y, z: p.z, yaw: rng() * 6.28, sx: s * (0.9 + rng() * 0.4), sy: s * (0.65 + rng() * 0.4), sz: s,
      color: leafCols[Math.floor(rng() * leafCols.length)], shade: 0.78 + rng() * 0.3,
    })
  }
  addInstances(group, getTrunkGeo(), ctx.M.trunk, trunks, { cast: true, name: 'tree-trunks' })
  addInstances(group, getFoliageGeo(), ctx.M.foliage, crowns, { cast: true, name: 'tree-crowns' })
  addInstances(group, getPoplarGeo(), ctx.M.foliage, poplars, { cast: true, name: 'tree-poplars' })
  addInstances(group, getConiferGeo(), ctx.M.foliage, conifers, { cast: true, name: 'tree-conifers' })
  addInstances(group, getBushGeo(), ctx.M.foliage, bushes, { cast: false, name: 'bushes' })
}

// ---------- Windräder ----------
let _bladeGeo = null
function getBladeGeo() {
  if (_bladeGeo) return _bladeGeo
  const shape = new THREE.Shape()
  shape.moveTo(0.52, 0.6)
  shape.quadraticCurveTo(0.42, 9, 0.24, 18.5)
  shape.quadraticCurveTo(0.16, 22.3, 0.02, 23.6)
  shape.quadraticCurveTo(-0.13, 22.4, -0.25, 18.0)
  shape.quadraticCurveTo(-0.42, 9, -0.5, 0.6)
  shape.closePath()
  const single = new THREE.ExtrudeGeometry(shape, { depth: 0.32, bevelEnabled: false, steps: 1, curveSegments: 5 }).translate(0, 0, -0.16)
  const arr = []
  for (let i = 0; i < 3; i++) arr.push(single.clone().rotateZ((i * Math.PI * 2) / 3).rotateY(Math.PI / 2))
  _bladeGeo = shared(mergeAll(arr))
  return _bladeGeo
}

function addTurbines(group, chunk, ctx, P) {
  const { plan } = ctx
  const data = plan.chunkData(chunk.index)
  if (!data.turbines.length) return
  for (const t of data.turbines) {
    const u = t.sM - chunk.start
    const p = arcPoint(chunk.kappa, u, t.d)
    const w = worldOf(chunk, u, t.d)
    const ground = terrainY(plan, P, t.sM, t.d, w.x, w.z) - 0.5
    const H = (64 + hash(t.sM * 0.37) * 24) * t.size
    const g = new THREE.Group()
    g.position.set(p.x, ground, p.z); g.rotation.y = t.yaw
    const parts = [
      new THREE.CylinderGeometry(1.05 * t.size, 2.2 * t.size, H, 12).translate(0, H / 2, 0),
      new THREE.BoxGeometry(1.7, 1.25, 2.1).translate(0, H - 1.0, 0),
      boxGeo(4.0, 1.7, 2.0, { x: -0.55, y: H + 0.25, z: 0 }),
    ]
    const tower = meshFrom(parts, ctx.M.turbine, { castShadow: false, receiveShadow: false, name: 'turbine' })
    if (tower) g.add(tower)
    g.add(new THREE.Mesh(boxGeo(5.6, 0.5, 5.6, { y: 0.2 }), ctx.M.turbineBase))
    const rotor = new THREE.Group()
    rotor.position.set(1.55, H + 0.25, 0)
    const hub = new THREE.Mesh(new THREE.SphereGeometry(0.8, 10, 7), ctx.M.turbine); hub.scale.set(1.5, 1, 1); rotor.add(hub)
    const blades = new THREE.Mesh(getBladeGeo(), ctx.M.turbine); blades.scale.setScalar(t.size); rotor.add(blades)
    rotor.rotation.x = hash(t.sM * 1.7) * Math.PI * 2
    g.add(rotor)
    group.add(g)
    group.userData.rotors = group.userData.rotors || []
    group.userData.rotors.push({ rotor, speed: 0.45 + hash(t.sM * 2.9) * 0.45 })
  }
}

// ---------- Gleisnahe Ausrüstung: Balisen, Relais, Signale, Tempotafeln ----------
function addTrackside(group, solid, chunk, ctx, P) {
  const { kappa, index } = chunk
  const { M, plan } = ctx
  const inTunnel = (s, margin = 0) => tunnelAt(plan, s, margin)
  const balGeos = []
  for (const u of [11, CHUNK - 13]) {
    if (inTunnel(chunk.start + u, 1.5)) continue
    const p = arcPoint(kappa, u, 0)
    balGeos.push(boxGeo(0.46, 0.055, 0.36, { x: p.x, y: -0.125, z: p.z, ry: -p.h }))
  }
  if (balGeos.length) solid.add(M.balise, mergeAll(balGeos))

  if (index % 7 === 3 && !inTunnel(chunk.start + CHUNK - 10, 3)) {
    const u = CHUNK - 10, d = 5.6
    const p = arcPoint(kappa, u, d)
    solid.add(M.relay, boxGeo(0.95, 1.35, 0.52, { x: p.x, y: 0.18, z: p.z, ry: -p.h }))
    solid.add(M.steel, boxGeo(0.99, 0.06, 0.56, { x: p.x, y: 0.88, z: p.z, ry: -p.h }))
  }

  // Tempolimit-Schild (richtet sich nach der Landschaft)
  const limit = P.hillAmp > 120 ? 160 : P.hillAmp > 60 ? 180 : P.hillAmp > 32 ? 200 : (P.label || '').includes('Ruhr') || (P.label || '').includes('Rheinland') ? 180 : 250
  if (index >= 4 && index % 5 === 2 && !inTunnel(chunk.start + CHUNK - 18, 3)) {
    const u = CHUNK - 18, d = 4.2
    const p = arcPoint(kappa, u, d), h = p.h
    solid.add(M.signPost, rodGeo([p.x, -0.45, p.z], [p.x, 2.85, p.z], 0.045, 6))
    const nx = -Math.sin(h), nz = Math.cos(h)
    const front = new THREE.Mesh(new THREE.PlaneGeometry(1.0, 1.0), M.speedSign(limit))
    front.position.set(p.x + nx * 0.012, 2.72, p.z + nz * 0.012); front.rotation.y = -h
    group.add(front)
    const back = new THREE.Mesh(new THREE.CircleGeometry(0.5, 20), M.signPost)
    back.position.set(p.x - nx * 0.016, 2.72, p.z - nz * 0.016); back.rotation.y = Math.PI + Math.PI - h - Math.PI
    back.rotation.y = Math.PI - h
    group.add(back)
  }

  // Ks-Signal mit fahrspurabhängiger Stellung: grün voraus, rot nach der Vorbeifahrt,
  // gelb für weiter zurückliegende Signale. Der Signalstern bleibt im Sammelmesh, nur die
  // aktive Linse ist ein eigenes kleines Mesh mit wechselndem Material.
  if (index >= 8 && index % 7 === 4 && !inTunnel(chunk.start + CHUNK - 20, 3)) {
    const u = CHUNK - 20, d = 4.05
    const p = arcPoint(kappa, u, d), h = p.h
    const frame = new THREE.Matrix4().makeRotationY(-h).setPosition(p.x, 0, p.z)
    const parts = [], lensParts = []
    const addPart = (g) => { g.applyMatrix4(frame); parts.push(g) }
    addPart(boxGeo(0.34, 0.5, 0.34, { y: -0.25 }))
    addPart(boxGeo(0.56, 0.2, 0.56, { y: 0.06 }))
    addPart(rodGeo([0.18, 0, 0], [0.18, 5.1, 0], 0.07, 6))
    addPart(boxGeo(0.74, 1.72, 0.3, { x: 0.18, y: 5.05, z: 0.05 }))
    addPart(boxGeo(0.95, 0.1, 0.55, { x: 0.18, y: 5.95, z: 0.05 }))
    addPart(boxGeo(0.84, 0.06, 0.42, { x: 0.18, y: 6.02, z: 0.2 }))
    addPart(boxGeo(0.5, 0.38, 0.06, { x: 0.18, y: 3.86, z: 0.21 }))
    solid.add(M.signPost, mergeAll(parts))
    for (const y of [5.58, 5.18, 4.82, 4.5]) {
      const g = new THREE.CircleGeometry(0.105, 18).translate(0.18, y, 0.215)
      g.applyMatrix4(frame)
      lensParts.push(g)
    }
    solid.add(M.signalOff, mergeAll(lensParts))
    const lens = new THREE.Mesh(new THREE.CircleGeometry(0.112, 18), M.signalGreen)
    lens.matrixAutoUpdate = false
    const at = (y) => frame.clone().multiply(new THREE.Matrix4().makeTranslation(0.18, y, 0.225))
    const mats = { green: at(5.58), yellow: at(5.18), red: at(4.82) }
    const signals = { mesh: lens, sAbs: chunk.start + u, mats, mats3: { green: M.signalGreen, yellow: M.signalYellow, red: M.signalRed }, _aspect: '' }
    lens.matrix.copy(mats.green)
    lens.name = 'signal-lens'
    group.add(lens)
    group.userData.signals = group.userData.signals || []
    group.userData.signals.push(signals)
    const pm = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.3), M.whitePlate)
    pm.position.set(0.18, 3.86, 0.25).applyMatrix4(frame); pm.rotation.y = -h
    group.add(pm)
  }
}

// ---------- Detailstufen (LOD) ----------
let _lowGeos = null
/** Stark vereinfachte Kronen für mittlere Entfernung (deutlich weniger Dreiecke). */
function getLowFoliage() {
  if (_lowGeos) return _lowGeos
  const blob = (x, y, z, sx, sy, sz) => { const g = new THREE.IcosahedronGeometry(1, 0); g.scale(sx, sy, sz); g.translate(x, y, z); return g }
  const conA = new THREE.ConeGeometry(0.5, 0.56, 6).translate(0, 0.34, 0)
  const conB = new THREE.ConeGeometry(0.33, 0.5, 6).translate(0, 0.74, 0)
  _lowGeos = {
    crowns: mergeAll([blob(0, 0.1, 0, 1.2, 1.0, 1.2), blob(0.5, 0.55, 0.2, 0.85, 0.75, 0.85)]),
    poplars: mergeAll([blob(0, 1.0, 0, 0.72, 0.9, 0.72), blob(0, 2.65, 0, 0.5, 0.95, 0.5)]),
    conifers: mergeAll([conA, conB]),
  }
  for (const g of Object.values(_lowGeos)) g.userData.shared = true
  return _lowGeos
}

/** Detailstufe eines Abschnitts anwenden: 0 = nah (alles), 1 = fern (Low-Poly-Kronen, keine Kleinteile). */
export function applyChunkLod(group, tier) {
  const lod = group.userData.lod
  if (!lod) return
  const near = tier === 0
  for (const m of lod.details) m.visible = near
  for (const s of lod.swap) s.mesh.geometry = near ? s.full : s.low
}

/** Signalstellung aktualisieren: grün vor dem Zug, rot kurz dahinter, gelb weiter zurück. */
export function updateChunkSignals(signals, worldS) {
  for (const sg of signals) {
    const ds = sg.sAbs - worldS
    const aspect = ds >= -3 ? 'green' : ds > -640 ? 'red' : 'yellow'
    if (sg._aspect === aspect) continue
    sg._aspect = aspect
    sg.mesh.material = sg.mats3[aspect]
    sg.mesh.matrix.copy(sg.mats[aspect])
    sg.mesh.matrixWorldNeedsUpdate = true
  }
}

// ---------- Hauptfunktion: ein Weltabschnitt ----------
export function buildChunk(chunk, ctx) {
  const { plan, M, seed } = ctx
  const { index } = chunk
  const group = new THREE.Group()
  group.name = `chunk-${index}`
  const P = plan.profileAt(chunk.start + CHUNK / 2)
  const data = plan.chunkData(index)
  // Feindetails (Fensterrahmen, Geländer, Stadtbäume) und Straßenverkehr sammeln
  const detailBag = createGeoBag()
  const traffic = { car: [], van: [], bus: [] }
  const cctx = { chunk, align: plan.align, plan, M, detailBag, traffic }

  addTerrain(group, chunk, ctx, P, seed)
  addTrack(group, chunk, M)
  // Oberleitungsmasten nur weglassen, wo eine Halle oder ein Dach den Bahnsteig überspannt (Hallentyp im Stil).
  const hasCanopy = data.stations.some(z => getStationStyle(z.st).h.type !== 'small')
  addCatenary(group, chunk, M, !hasCanopy, plan)

  const solid = createGeoBag()
  addTrackside(group, solid, chunk, ctx, P)
  for (const zone of data.stations) addStationChunk(group, chunk, zone, ctx.kit, M)
  addBridgeChunk(solid, M, { chunk, align: plan.align, plan, M }, P)
  addOverpassChunk(solid, M, cctx, P)
  addTunnelChunk(solid, M, { chunk, align: plan.align, plan, M }, P)
  addSettlementChunk(solid, M, cctx, P, seed)
  solid.flush(group, { cast: true, receive: true, prefix: 'solid' })
  detailBag.flush(group, { cast: true, receive: true, prefix: 'settlement-detail' })

  addVegetation(group, chunk, ctx, P, seed)
  addTurbines(group, chunk, ctx, P)

  // Straßenverkehr: ein InstancedMesh je Fahrzeugart und Abschnitt
  const trafficHandles = []
  for (const kind of ['car', 'van', 'bus']) {
    const tr = createTrafficMesh(group, M, kind, traffic[kind])
    if (tr) trafficHandles.push(tr)
  }
  if (trafficHandles.length) group.userData.traffic = trafficHandles

  // LOD-Listen: Feindetails und Kleinteile nur im Nahbereich, Kronen fern als Low-Poly
  const lod = { details: [], swap: [] }
  const low = getLowFoliage()
  for (const o of group.children) {
    const n = o.name || ''
    if (n.startsWith('settlement-detail:') || n === 'rail-clips' || n === 'tree-trunks' || n === 'bushes' || n.startsWith('people-') || n.startsWith('traffic-')) {
      lod.details.push(o)
    }
    if (o.isInstancedMesh && n === 'tree-crowns') lod.swap.push({ mesh: o, full: o.geometry, low: low.crowns })
    else if (o.isInstancedMesh && n === 'tree-poplars') lod.swap.push({ mesh: o, full: o.geometry, low: low.poplars })
    else if (o.isInstancedMesh && n === 'tree-conifers') lod.swap.push({ mesh: o, full: o.geometry, low: low.conifers })
  }
  group.userData.lod = lod
  return group
}
