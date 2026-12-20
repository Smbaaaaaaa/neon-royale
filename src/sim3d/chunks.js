// Ein Weltabschnitt (64 m) entlang der echten Streckenachse:
// Gelände, Gleis, Oberleitung, Bäume, Siedlungen, Bahnhofsteile, Brücken, Windräder.
import * as THREE from 'three'
import { CHUNK } from './config.js'
import {
  arcPoint, boxGeo, rodGeo, createGeoBag, colorize, meshFrom,
  mulberry32, hash, clamp, lerp, sweepProfile, mergeAll,
} from './geometry.js'
import { addStationChunk } from './station.js'
import { addSettlementChunk } from './world/buildings.js'
import { addBridgeChunk, addOverpassChunk } from './world/structures.js'
import { terrainY, landColor, forestAt } from './world/surface.js'
import { waterInfluence } from './world/plan.js'

const Y_AXIS = new THREE.Vector3(0, 1, 0)
// Geländebänder: fein am Gleis, grob in der Ferne (bis ~870 m je Seite)
const TERRAIN_BANDS = [3.0, 6.5, 11.5, 18, 27, 39, 55, 76, 104, 140, 186, 246, 324, 420, 540, 690, 870]
const TERRAIN_U = 4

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
function addTerrain(group, chunk, ctx, P, seed) {
  const { plan } = ctx
  const kappa = chunk.kappa, cs = chunk.start
  const geos = []
  const hAt = (u, d) => {
    const w = worldOf(chunk, u, d)
    return terrainY(plan, P, cs + u, d, w.x, w.z)
  }
  for (const side of [-1, 1]) {
    for (let si = 0; si < TERRAIN_U; si++) {
      const uA = (si * CHUNK) / TERRAIN_U, uB = ((si + 1) * CHUNK) / TERRAIN_U
      for (let j = 0; j < TERRAIN_BANDS.length - 1; j++) {
        const d0 = TERRAIN_BANDS[j], d1 = TERRAIN_BANDS[j + 1]
        const dNear = side > 0 ? d0 : -d1
        const dFar = side > 0 ? d1 : -d0
        const y00 = hAt(uA, dNear), y10 = hAt(uB, dNear), y01 = hAt(uA, dFar), y11 = hAt(uB, dFar)
        const dC = (d0 + d1) / 2 * side, uC = (uA + uB) / 2
        const wc = worldOf(chunk, uC, dC)
        const yc = (y00 + y10 + y01 + y11) / 4
        const col = landColor(plan, P, cs + uC, dC, wc.x, wc.z, yc, seed)
        geos.push(terrainQuad(kappa, uA, uB, dNear, dFar, y00, y10, y01, y11, col))
      }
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
}

// ---------- Oberleitung (folgt der Kurve) ----------
function addCatenary(group, chunk, M, withMast) {
  const { kappa, index } = chunk
  const wireGeos = []
  const N = 8
  const contactAt = (u) => {
    const t = u / CHUNK
    const stag = lerp(index % 2 === 0 ? 0.18 : -0.18, index % 2 === 0 ? -0.18 : 0.18, t)
    const p = arcPoint(kappa, u, stag)
    return [p.x, 5.45, p.z]
  }
  let prevC = null, prevM = null
  for (let i = 0; i <= N; i++) {
    const u = (i / N) * CHUNK
    const c = contactAt(u)
    const t = i / N
    const up = arcPoint(kappa, u, 0)
    const m = [up.x, 6.36 - 0.85 * (1 - Math.pow(2 * t - 1, 2)), up.z]
    if (prevC) wireGeos.push(rodGeo(prevC, c, 0.021, 4))
    if (prevM) wireGeos.push(rodGeo(prevM, m, 0.015, 4))
    if (i > 0 && i < N && i % 2 === 0) wireGeos.push(rodGeo(m, c, 0.011, 4))
    prevC = c; prevM = m
  }
  const wireMesh = meshFrom(wireGeos, M.wire, { castShadow: false, receiveShadow: false, name: 'catenary-wire' })
  if (wireMesh) group.add(wireMesh)
  if (!withMast) return

  const u = CHUNK * 0.45
  const side = index % 2 === 0 ? 1 : -1
  const p = arcPoint(kappa, u, side * 3.55)
  const h = p.h
  const frame = new THREE.Matrix4().makeRotationY(-h).setPosition(p.x, 0, p.z)
  const mastParts = []
  const addM = (g) => { g.applyMatrix4(frame); mastParts.push(g) }
  addM(boxGeo(0.62, 0.58, 0.62, { y: -0.22 }))
  addM(boxGeo(0.24, 7.3, 0.26, { y: 3.15 }))
  addM(boxGeo(0.08, 7.2, 0.36, { x: 0.12, y: 3.15 }))
  addM(boxGeo(0.36, 7.2, 0.06, { y: 3.15 }))
  addM(boxGeo(0.95, 0.09, 0.16, { y: 6.92 }))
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
let _foliageGeo = null, _coniferGeo = null, _trunkGeo = null, _bushGeo = null
function shared(geo) { geo.userData.shared = true; return geo }
function getFoliageGeo() {
  if (_foliageGeo) return _foliageGeo
  const blobs = [
    [0, 0, 0, 1.0, 0.92, 1.0], [0.56, 0.18, 0.18, 0.72, 0.68, 0.72], [-0.5, 0.22, -0.16, 0.78, 0.72, 0.76],
    [0.06, 0.52, 0.34, 0.66, 0.62, 0.66], [-0.12, 0.36, -0.5, 0.68, 0.6, 0.68], [0.22, -0.3, -0.36, 0.7, 0.6, 0.7],
  ].map(([x, y, z, sx, sy, sz]) => {
    const g = new THREE.IcosahedronGeometry(1, 1)
    const pos = g.attributes.position
    for (let i = 0; i < pos.count; i++) {
      const n = 1 + (hash(i * 3.7 + x * 9.1 + y * 4.3) - 0.5) * 0.22
      pos.setXYZ(i, pos.getX(i) * n * sx + x, pos.getY(i) * n * sy + y, pos.getZ(i) * n * sz + z)
    }
    g.computeVertexNormals()
    return g
  })
  _foliageGeo = shared(mergeAll(blobs))
  return _foliageGeo
}
function getConiferGeo() {
  if (_coniferGeo) return _coniferGeo
  _coniferGeo = shared(mergeAll([
    new THREE.ConeGeometry(0.95, 1.35, 7).translate(0, 0.55, 0),
    new THREE.ConeGeometry(0.75, 1.25, 7).translate(0, 1.12, 0),
    new THREE.ConeGeometry(0.52, 1.15, 7).translate(0, 1.68, 0),
    new THREE.ConeGeometry(0.32, 0.95, 7).translate(0, 2.15, 0),
  ]))
  return _coniferGeo
}
function getTrunkGeo() {
  if (!_trunkGeo) _trunkGeo = shared(new THREE.CylinderGeometry(0.11, 0.19, 1, 6).translate(0, 0.5, 0))
  return _trunkGeo
}
function getBushGeo() {
  if (_bushGeo) return _bushGeo
  const a = new THREE.IcosahedronGeometry(1, 1); a.scale(1.0, 0.68, 0.95).translate(0, 0.55, 0)
  const b = new THREE.IcosahedronGeometry(0.72, 1).translate(0.55, 0.42, 0.15)
  _bushGeo = shared(mergeAll([a, b]))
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
  const trunks = [], crowns = [], conifers = [], bushes = []
  const leafCols = P.leaves
  const count = Math.round(P.treeDensity * 1.9)
  const addTree = (u, d, coniferBoost = 0, sizeBoost = 1) => {
    const ad = Math.abs(d)
    if (ad < 11.5) return
    const w = worldOf(chunk, u, d)
    const ground = terrainY(plan, P, start + u, d, w.x, w.z)
    const wi = waterInfluence(plan, start + u, d)
    if (wi && wi.w > 0.04) return
    if (P.hillAmp > 120 && ground > 108) return
    const p = arcPoint(kappa, u, d)
    const yaw = rng() * Math.PI * 2
    const isConifer = rng() < clamp((P.conifer || 0.2) + coniferBoost, 0, 1)
    if (isConifer) {
      const R = (1.45 + rng() * 0.95) * sizeBoost, H = (2.0 + rng() * 0.95) * sizeBoost
      const trunkH = 2.2 + rng() * 1.6
      trunks.push({ x: p.x, y: ground, z: p.z, yaw, sx: 1.1, sy: trunkH, sz: 1.1, color: '#5a4332', shade: 0.86 + rng() * 0.2 })
      conifers.push({ x: p.x, y: ground + trunkH * 0.5, z: p.z, yaw, sx: R, sy: R * H * 0.62, sz: R, color: P.forest, shade: 0.8 + rng() * 0.34 })
    } else {
      const R = (2.0 + rng() * 1.5) * sizeBoost, H = (2.6 + rng() * 2.1) * sizeBoost
      const trunkH = H * 0.82 + R * 0.4
      trunks.push({ x: p.x, y: ground, z: p.z, yaw, sx: 1.25 + R * 0.13, sy: trunkH, sz: 1.25 + R * 0.13, color: '#5c4635', shade: 0.84 + rng() * 0.22 })
      crowns.push({
        x: p.x, y: ground + H * 0.82 + R * 0.18, z: p.z, yaw,
        sx: R * (0.9 + rng() * 0.22), sy: R * (0.8 + rng() * 0.22), sz: R * (0.9 + rng() * 0.22),
        color: leafCols[Math.floor(rng() * leafCols.length)], shade: 0.84 + rng() * 0.3,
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
    const accept = f > 0 ? 0.92 : 0.12
    if (rng() > accept) continue
    if (inSettle(s, d)) continue
    if (data.overpasses.some(o => Math.abs(s - o.sM) < 8 && ad < 60)) continue
    addTree(u, d, f > 0 ? 0.25 * (P.conifer > 0.5 ? 1 : 0) : 0, 0.85 + rng() * 0.45)
  }
  // Sträucher am Gleisrand
  for (let i = 0; i < (P.bushDensity || 6) * 2; i++) {
    const side = rng() > 0.5 ? 1 : -1
    const u = 2 + rng() * (CHUNK - 4)
    const d = side * (5.8 + rng() * 6.0)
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
  const balGeos = []
  for (const u of [11, CHUNK - 13]) {
    const p = arcPoint(kappa, u, 0)
    balGeos.push(boxGeo(0.46, 0.055, 0.36, { x: p.x, y: -0.125, z: p.z, ry: -p.h }))
  }
  solid.add(M.balise, mergeAll(balGeos))

  if (index % 7 === 3) {
    const u = CHUNK - 10, d = 5.6
    const p = arcPoint(kappa, u, d)
    solid.add(M.relay, boxGeo(0.95, 1.35, 0.52, { x: p.x, y: 0.18, z: p.z, ry: -p.h }))
    solid.add(M.steel, boxGeo(0.99, 0.06, 0.56, { x: p.x, y: 0.88, z: p.z, ry: -p.h }))
  }

  // Tempolimit-Schild (richtet sich nach der Landschaft)
  const limit = P.hillAmp > 120 ? 160 : P.hillAmp > 60 ? 180 : P.hillAmp > 32 ? 200 : (P.label || '').includes('Ruhr') || (P.label || '').includes('Rheinland') ? 180 : 250
  if (index >= 4 && index % 5 === 2) {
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

  // Ks-Signal (vorerst statisch grün, Phase 5)
  if (index >= 8 && index % 7 === 4) {
    const u = CHUNK - 20, d = 4.05
    const p = arcPoint(kappa, u, d), h = p.h
    const frame = new THREE.Matrix4().makeRotationY(-h).setPosition(p.x, 0, p.z)
    const parts = []
    const addPart = (g) => { g.applyMatrix4(frame); parts.push(g) }
    addPart(boxGeo(0.3, 0.45, 0.3, { y: -0.25 }))
    addPart(rodGeo([0.18, 0, 0], [0.18, 5.1, 0], 0.07, 6))
    addPart(boxGeo(0.74, 1.72, 0.3, { x: 0.18, y: 5.05, z: 0.05 }))
    addPart(boxGeo(0.95, 0.1, 0.55, { x: 0.18, y: 5.95, z: 0.05 }))
    addPart(boxGeo(0.5, 0.38, 0.06, { x: 0.18, y: 3.86, z: 0.21 }))
    solid.add(M.signPost, mergeAll(parts))
    for (const [mat, y] of [[M.signalGreen, 5.58], [M.signalOff, 5.18], [M.signalOff, 4.82], [M.signalOff, 4.5]]) {
      const g = new THREE.CircleGeometry(0.105, 18).translate(0.18, y, 0.215)
      g.applyMatrix4(frame)
      solid.add(mat, g)
    }
    const pm = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.3), M.whitePlate)
    pm.position.set(0.18, 3.86, 0.25).applyMatrix4(frame); pm.rotation.y = -h
    group.add(pm)
  }
  void plan
}

// ---------- Hauptfunktion: ein Weltabschnitt ----------
export function buildChunk(chunk, ctx) {
  const { plan, M, seed } = ctx
  const { index } = chunk
  const group = new THREE.Group()
  group.name = `chunk-${index}`
  const P = plan.profileAt(chunk.start + CHUNK / 2)
  const data = plan.chunkData(index)

  addTerrain(group, chunk, ctx, P, seed)
  addTrack(group, chunk, M)
  const hasCanopy = data.stations.some(z => z.st.rank !== 'halt')
  addCatenary(group, chunk, M, !hasCanopy)

  const solid = createGeoBag()
  addTrackside(group, solid, chunk, ctx, P)
  for (const zone of data.stations) addStationChunk(group, chunk, zone, ctx.kit, M)
  addBridgeChunk(solid, M, { chunk, align: plan.align, plan, M }, P)
  addOverpassChunk(solid, M, { chunk, align: plan.align, plan, M }, P)
  addSettlementChunk(solid, M, { chunk, align: plan.align, plan, M }, P, seed)
  solid.flush(group, { cast: true, receive: true, prefix: 'solid' })

  addVegetation(group, chunk, ctx, P, seed)
  addTurbines(group, chunk, ctx, P)
  return group
}
