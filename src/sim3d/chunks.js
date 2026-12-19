import * as THREE from 'three'
import { CHUNK, STATION } from './config.js'
import {
  arcPoint, boxGeo, rodGeo, triGeo, createGeoBag, colorize, meshFrom,
  mulberry32, hash, smoothstep, clamp, lerp, sweepProfile, mergeAll,
} from './geometry.js'
import { addStationChunk } from './station.js'

const Y_AXIS = new THREE.Vector3(0, 1, 0)
const TERRAIN_BANDS = [3.0, 7, 13, 22, 36, 58, 90, 135, 200, 270]

// ---------- Höhenfunktion (deterministisch, auch für Bäume & Häuser) ----------
export function terrainHeight(theme, sAbs, d, seed) {
  const ad = Math.abs(d)
  if (ad <= 9) return -0.5
  const ramp = smoothstep(12, 135, ad)
  const roll = 0.5 + 0.30 * Math.sin(sAbs * 0.011 + ad * 0.017 + seed * 2.1)
    + 0.20 * Math.sin(sAbs * 0.027 - ad * 0.031 + seed * 4.7)
  return -0.5 + ramp * (0.35 + theme.terrainAmp * (roll - 0.18))
}

function terrainQuad(kappa, uA, uB, dA, dB, yA0, yB0, yA1, yB1, color) {
  // dA < dB; yA0 = (uA,dA), yB0 = (uB,dA), yA1 = (uA,dB), yB1 = (uB,dB)
  const pA = arcPoint(kappa, uA, dA), pB = arcPoint(kappa, uB, dA), pD = arcPoint(kappa, uA, dB), pC = arcPoint(kappa, uB, dB)
  const a = [pA.x, yA0, pA.z], b = [pB.x, yB0, pB.z], c = [pC.x, yB1, pC.z], d = [pD.x, yA1, pD.z]
  const g = new THREE.BufferGeometry()
  // Beide Dreiecke müssen von oben sichtbar sein (FrontSide): (a, d, b) und (b, d, c).
  g.setAttribute('position', new THREE.Float32BufferAttribute([...a, ...d, ...b, ...b, ...d, ...c], 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute([
    uA * 0.085, dA * 0.085, uA * 0.085, dB * 0.085, uB * 0.085, dA * 0.085,
    uB * 0.085, dA * 0.085, uA * 0.085, dB * 0.085, uB * 0.085, dB * 0.085,
  ], 2))
  g.computeVertexNormals()
  colorize(g, color)
  return g
}

// ---------- Terrain + Felder ----------
function addTerrain(group, chunk, theme, seed, M) {
  const { kappa, start } = chunk
  const geos = []
  const cTmp = new THREE.Color()
  for (const side of [-1, 1]) {
    for (let si = 0; si < 4; si++) {
      const uA = si * 14, uB = uA + 14
      for (let j = 0; j < TERRAIN_BANDS.length - 1; j++) {
        const d0 = TERRAIN_BANDS[j], d1 = TERRAIN_BANDS[j + 1]
        const dNear = side > 0 ? d0 : -d1
        const dFar = side > 0 ? d1 : -d0
        const ys = (u, d) => terrainHeight(theme, start + u, d, seed)
        let color
        if (j <= 1) color = theme.grass[Math.floor(hash(j * 3.3 + side * 5.1 + seed + 0.7) * theme.grass.length)]
        else {
          const block = Math.floor((start + uA + 1000) / 28)
          const pick = hash(block * 7.31 + j * 11.9 + side * 17.3 + seed * 3.7)
          color = theme.fields[Math.floor(pick * theme.fields.length) % theme.fields.length]
        }
        const v = 0.93 + 0.12 * hash(j * 1.7 + si * 3.1 + side * 9.2 + seed)
        cTmp.set(color)
        geos.push(terrainQuad(kappa, uA, uB, dNear, dFar,
          ys(uA, dNear), ys(uB, dNear), ys(uA, dFar), ys(uB, dFar), cTmp.clone().multiplyScalar(v)))
      }
    }
  }
  const geom = mergeAll(geos)
  if (geom) {
    const mesh = new THREE.Mesh(geom, M.terrain)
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
  ], { u0: 0, u1: CHUNK, steps: 8, along: 0.42, across: 1.15 })
  const ballastMesh = new THREE.Mesh(ballast, M.ballast)
  ballastMesh.receiveShadow = true; ballastMesh.name = 'ballast'
  group.add(ballastMesh)

  const railGeos = [], footGeos = []
  for (const side of [-1, 1]) {
    const c = side * 0.7175
    railGeos.push(sweepProfile(kappa, [
      { d: c - 0.037, y: -0.148 }, { d: c - 0.037, y: 0.0 }, { d: c + 0.037, y: 0.0 }, { d: c + 0.037, y: -0.148 },
    ], { u0: 0, u1: CHUNK, steps: 10, along: 0.2, across: 1.2 }))
    footGeos.push(sweepProfile(kappa, [
      { d: c - 0.085, y: -0.152 }, { d: c - 0.085, y: -0.128 }, { d: c + 0.085, y: -0.128 }, { d: c + 0.085, y: -0.152 },
    ], { u0: 0, u1: CHUNK, steps: 8, along: 0.2, across: 1.2 }))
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

// ---------- Oberleitung ----------
function addCatenary(group, chunk, M) {
  const { kappa, index, start } = chunk
  const wireGeos = []
  const staggerA = index % 2 === 0 ? 0.18 : -0.18
  const staggerB = -staggerA
  // Fahrdraht
  wireGeos.push(rodGeo([staggerA, 5.45, 0], [staggerB, 5.45, -CHUNK], 0.022, 4))
  // Tragseil mit Durchhang + Hänger
  const segs = 4
  const messAt = (t) => [lerp(staggerA, staggerB, t) * 0.45, 6.32 - 0.42 * 4 * t * (1 - t), -t * CHUNK]
  let prev = null
  for (let i = 0; i <= segs; i++) {
    const t = i / segs, pt = messAt(t)
    if (prev) wireGeos.push(rodGeo(prev, pt, 0.015, 4))
    if (i > 0 && i < segs) wireGeos.push(rodGeo(pt, [lerp(staggerA, staggerB, t), 5.47, pt[2]], 0.011, 4))
    prev = pt
  }
  for (const t of [0.25, 0.75]) {
    const pt = messAt(t)
    wireGeos.push(rodGeo(pt, [lerp(staggerA, staggerB, t), 5.47, pt[2]], 0.010, 4))
  }
  const wireMesh = meshFrom(wireGeos, M.wire, { castShadow: false, receiveShadow: false, name: 'catenary-wire' })
  if (wireMesh) group.add(wireMesh)

  // Innerhalb der Bahnhofshalle übernehmen die Bogenbinder die Aufhängung.
  if (start < STATION.facadeEnd - 2) return

  const side = index % 3 === 0 ? -1 : 1
  const u = 14
  const p = arcPoint(kappa, u, side * 3.55)
  const h = p.h
  const frame = new THREE.Matrix4().makeRotationY(-h).setPosition(p.x, 0, p.z)
  const mastParts = []
  const addM = (g) => { g.applyMatrix4(frame); mastParts.push(g) }
  addM(boxGeo(0.6, 0.56, 0.6, { y: -0.22 }))
  addM(boxGeo(0.24, 7.3, 0.26, { y: 3.15 }))
  addM(boxGeo(0.08, 7.2, 0.36, { x: 0.12, y: 3.15 }))
  addM(boxGeo(0.36, 7.2, 0.06, { y: 3.15 }))
  addM(boxGeo(0.9, 0.09, 0.16, { y: 6.85 }))
  // Ausleger in Chunk-Koordinaten zur Gleismitte
  const aStart = new THREE.Vector3(p.x, 6.6, p.z)
  const contact = arcPoint(kappa, u, lerp(staggerA, staggerB, u / CHUNK))
  const aEnd = new THREE.Vector3(contact.x, 5.96, contact.z)
  const stay = new THREE.Vector3(p.x, 7.3, p.z)
  const stayEnd = new THREE.Vector3(lerp(aStart.x, aEnd.x, 0.62), 6.34, lerp(aStart.z, aEnd.z, 0.62))
  mastParts.push(rodGeo(aStart, aEnd, 0.046, 6))
  mastParts.push(rodGeo(stay, stayEnd, 0.032, 6))
  mastParts.push(rodGeo(aEnd, new THREE.Vector3(contact.x, 5.46, contact.z), 0.026, 5))
  const mastMesh = meshFrom(mastParts, M.steel, { castShadow: true, receiveShadow: true, name: 'catenary-mast' })
  if (mastMesh) group.add(mastMesh)
  const ins = [
    rodGeo(aStart.clone().lerp(aEnd, 0.2), aStart.clone().lerp(aEnd, 0.32), 0.09, 8),
    rodGeo(stay.clone().lerp(stayEnd, 0.18), stay.clone().lerp(stayEnd, 0.3), 0.08, 8),
  ]
  const insMesh = meshFrom(ins, M.concrete, { castShadow: false, receiveShadow: false, name: 'insulators' })
  if (insMesh) group.add(insMesh)
}

// ---------- Bäume & Büsche ----------
let _foliageGeo = null, _coniferGeo = null, _trunkGeo = null, _bushGeo = null, _bladeGeo = null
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
    new THREE.ConeGeometry(0.95, 1.35, 8).translate(0, 0.55, 0),
    new THREE.ConeGeometry(0.75, 1.25, 8).translate(0, 1.12, 0),
    new THREE.ConeGeometry(0.52, 1.15, 8).translate(0, 1.68, 0),
    new THREE.ConeGeometry(0.32, 0.95, 8).translate(0, 2.15, 0),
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
function getBladeGeo() {
  if (_bladeGeo) return _bladeGeo
  const shape = new THREE.Shape()
  shape.moveTo(0.52, 0.6)
  shape.quadraticCurveTo(0.42, 9, 0.24, 18.5)
  shape.quadraticCurveTo(0.16, 22.3, 0.02, 23.6)
  shape.quadraticCurveTo(-0.13, 22.4, -0.25, 18.0)
  shape.quadraticCurveTo(-0.42, 9, -0.5, 0.6)
  shape.closePath()
  const single = new THREE.ExtrudeGeometry(shape, { depth: 0.32, bevelEnabled: false, steps: 1, curveSegments: 6 }).translate(0, 0, -0.16)
  const arr = []
  for (let i = 0; i < 3; i++) arr.push(single.clone().rotateZ((i * Math.PI * 2) / 3).rotateY(Math.PI / 2))
  _bladeGeo = shared(mergeAll(arr))
  return _bladeGeo
}

function addInstances(group, geo, material, items, { cast = true, receive = false, name = 'instances' } = {}) {
  if (!items.length) return null
  const mesh = new THREE.InstancedMesh(geo, material, items.length)
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), p = new THREE.Vector3(), s = new THREE.Vector3()
  const c = new THREE.Color()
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

function addVegetation(group, chunk, theme, seed, M, { hasBridge = false, isStationArea = false } = {}) {
  const { kappa, start, index } = chunk
  const rng = mulberry32(index * 7919 + Math.round(seed * 1000) + 55)
  const trunks = [], crowns = [], conifers = [], bushes = []
  const leafCols = theme.leaves
  const addTree = (u, d, extraConifer = 0.05) => {
    const ad = Math.abs(d)
    if (ad < 9.5) return
    if (hasBridge && u > 22 && u < 34 && ad < 17) return
    const p = arcPoint(kappa, u, d)
    const ground = terrainHeight(theme, start + u, d, seed)
    const isConifer = rng() < (theme.conifer + extraConifer)
    const yaw = rng() * Math.PI * 2
    if (isConifer) {
      const R = 1.65 + rng() * 1.1
      const H = 1.9 + rng() * 0.9
      const trunkH = 2.3 + rng() * 1.6
      trunks.push({ x: p.x, y: ground, z: p.z, yaw, sx: 1.15, sy: trunkH, sz: 1.15, color: '#5a4332', shade: 0.86 + rng() * 0.2 })
      conifers.push({ x: p.x, y: ground + trunkH * 0.5, z: p.z, yaw, sx: R, sy: R * H * 0.62, sz: R, color: theme.forest, shade: 0.82 + rng() * 0.3 })
    } else {
      const R = 2.15 + rng() * 1.55
      const H = 2.7 + rng() * 2.2
      const trunkH = H * 0.82 + R * 0.4
      trunks.push({ x: p.x, y: ground, z: p.z, yaw, sx: 1.3 + R * 0.13, sy: trunkH, sz: 1.3 + R * 0.13, color: '#5c4635', shade: 0.84 + rng() * 0.22 })
      crowns.push({
        x: p.x, y: ground + H * 0.82 + R * 0.18, z: p.z, yaw, sx: R * (0.92 + rng() * 0.2), sy: R * (0.82 + rng() * 0.2), sz: R * (0.92 + rng() * 0.2),
        color: leafCols[Math.floor(rng() * leafCols.length)], shade: 0.86 + rng() * 0.28,
      })
    }
  }
  const count = Math.round(theme.treeDensity * (isStationArea ? 0.45 : 1))
  for (let i = 0; i < count; i++) {
    const side = rng() > 0.5 ? 1 : -1
    const u = 2 + rng() * (CHUNK - 4)
    let d = side * (10.5 + Math.pow(rng(), 1.45) * 100)
    if (isStationArea) {
      if (side > 0) d = 36 + rng() * 70
      else d = -(76 + rng() * 55)
    }
    addTree(u, d)
  }
  if (!isStationArea && hash(index * 9.17 + seed) < 0.42) {
    const side = hash(index * 3.7) > 0.5 ? 1 : -1
    const cu = 8 + rng() * 38, cd = side * (24 + rng() * 48)
    const n = 5 + Math.floor(rng() * 7)
    for (let i = 0; i < n; i++) {
      const a = rng() * Math.PI * 2, r = 3 + rng() * 15
      addTree(clamp(cu + Math.sin(a) * r * 0.7, 1, CHUNK - 1), cd + Math.cos(a) * r * 0.8, 0.15)
    }
  }
  if (!isStationArea) {
    for (let i = 0; i < theme.bushDensity; i++) {
      const side = rng() > 0.5 ? 1 : -1
      const u = 2 + rng() * (CHUNK - 4)
      const d = side * (5.6 + rng() * 5.2)
      const p = arcPoint(kappa, u, d)
      const y = terrainHeight(theme, start + u, d, seed)
      const s = 0.65 + rng() * 0.85
      bushes.push({
        x: p.x, y, z: p.z, yaw: rng() * 6.28, sx: s * (0.9 + rng() * 0.4), sy: s * (0.65 + rng() * 0.4), sz: s,
        color: leafCols[Math.floor(rng() * leafCols.length)], shade: 0.8 + rng() * 0.28,
      })
    }
  }
  addInstances(group, getTrunkGeo(), M.trunk, trunks, { cast: true, name: 'tree-trunks' })
  addInstances(group, getFoliageGeo(), M.foliage, crowns, { cast: true, name: 'tree-crowns' })
  addInstances(group, getConiferGeo(), M.foliage, conifers, { cast: true, name: 'tree-conifers' })
  addInstances(group, getBushGeo(), M.foliage, bushes, { cast: false, name: 'bushes' })
}

// ---------- Siedlungen / Gebäude ----------
const HOUSE_WALLS = ['#e6dcc9', '#d8c8b1', '#cbb69e', '#efeae1', '#b77b64', '#d8d0c4', '#c9c2b6']
const HOUSE_ROOFS = ['#6f4437', '#82493a', '#554c48', '#3f3e40', '#7d5a48']
const BLOCK_WALLS = ['#d7d1c6', '#c3bbaf', '#b6b1a8', '#ded8cc', '#a99a8b', '#c8c2b8', '#9fa3a3']
const BLOCK_ROOFS = ['#4a4d50', '#3d4144', '#56595b']

function addBuilding(solid, rng, mat4, { w, dp, h, wallColor, roofColor, kind }, settlementMats) {
  const wall = [], roof = [], win = []
  const add = (arr, g) => { g.applyMatrix4(mat4); arr.push(g) }
  add(wall, boxGeo(w, h + 0.6, dp, { y: h / 2 - 0.3, c: wallColor }))
  if (kind === 'block') {
    add(roof, boxGeo(w + 0.5, 0.28, dp + 0.5, { y: h + 0.12, c: roofColor }))
    add(roof, boxGeo(w * 0.3, 0.8, dp * 0.28, { x: w * 0.15, y: h + 0.65, z: -dp * 0.15, c: '#8c8f8f' }))
    add(roof, boxGeo(w + 0.12, 0.35, dp + 0.12, { y: 2.8, c: '#8f867b' }))
  } else {
    const rh = 2.2 + rng() * 1.35, hw = w / 2, hd = dp / 2
    const slopeLen = Math.hypot(hw + 0.35, rh + 0.28)
    const ang = Math.atan2(rh, hw)
    add(roof, boxGeo(slopeLen, 0.16, dp + 0.7, { x: -hw / 2, y: h + rh / 2 + 0.05, rz: ang, c: roofColor }))
    add(roof, boxGeo(slopeLen, 0.16, dp + 0.7, { x: hw / 2, y: h + rh / 2 + 0.05, rz: -ang, c: roofColor }))
    add(roof, boxGeo(0.2, 0.16, dp + 0.74, { y: h + rh + 0.05, c: roofColor }))
    add(wall, triGeo([-hw, h, -hd], [hw, h, -hd], [0, h + rh, -hd], wallColor))
    add(wall, triGeo([hw, h, hd], [-hw, h, hd], [0, h + rh, hd], wallColor))
    add(roof, boxGeo(0.55, 1.15, 0.55, { x: w * 0.2, y: h + rh * 0.72 + 0.5, z: dp * 0.18, c: '#8a7a6c' }))
  }
  const rows = Math.max(1, Math.round((h - 1.3) / 2.9))
  const colsX = Math.max(1, Math.floor(w / 2.7))
  const colsZ = Math.max(1, Math.floor(dp / 2.9))
  const rowH = (h - 1.2) / rows
  for (let r = 0; r < rows; r++) {
    const wy = 1.45 + r * rowH + rowH * 0.28
    if (wy + 0.65 > (kind === 'block' ? h - 0.3 : h - 0.2)) continue
    for (let c = 0; c < colsX; c++) {
      const wz = -dp / 2 + (c + 0.5) * (dp / colsX)
      for (const sx of [-1, 1]) {
        const lit = rng() < 0.08
        add(win, boxGeo(0.07, 1.25, 0.95, { x: sx * (w / 2 + 0.03), y: wy, z: wz, c: lit ? '#e8c27a' : '#263a49' }))
      }
    }
    for (let c = 0; c < colsZ; c++) {
      const wx = -w / 2 + (c + 0.5) * (w / colsZ)
      for (const sz of [-1, 1]) {
        const lit = rng() < 0.07
        add(win, boxGeo(0.95, 1.25, 0.07, { x: wx, y: wy, z: sz * (dp / 2 + 0.03), c: lit ? '#e8c27a' : '#263a49' }))
      }
    }
  }
  add(win, boxGeo(0.08, 2.1, 1.05, { x: -(w / 2 + 0.035), y: 1.05, z: 0, c: '#3c3028' }))
  for (const g of wall) solid.add(settlementMats.wall, g)
  for (const g of roof) solid.add(settlementMats.wall, g)
  for (const g of win) solid.add(settlementMats.win, g)
}

function addSettlements(solid, ctx, chunk, theme, themeName, seed) {
  const { kappa, start, index } = ctx
  const M = ctx.M
  const settlementMats = { wall: M.settlement, win: M.settlementWindows }
  const isStationChunk = start <= STATION.facadeEnd && start + CHUNK >= STATION.start - 28
  const addBlock = (rr, u, d, minH, varH) => {
    const p = arcPoint(kappa, u, d)
    const ground = terrainHeight(theme, start + u, d, seed)
    const m = new THREE.Matrix4().makeRotationY(rr() * 0.5 - 0.25).setPosition(p.x, ground, p.z)
    addBuilding(solid, rr, m, {
      w: 15 + rr() * 9, dp: 11 + rr() * 5, h: minH + rr() * varH,
      wallColor: BLOCK_WALLS[Math.floor(rr() * BLOCK_WALLS.length)], roofColor: BLOCK_ROOFS[Math.floor(rr() * BLOCK_ROOFS.length)], kind: 'block',
    }, settlementMats)
  }
  if (start < STATION.facadeEnd) {
    // Stadtsilhouette links hinter dem Bahnhof
    const rr = mulberry32(index * 613 + 71)
    const n = 2 + Math.floor(rr() * 2)
    for (let i = 0; i < n; i++) addBlock(rr, 5 + rr() * 46, -(28 + rr() * 42), 13, 14)
    return
  }
  if (start + CHUNK >= STATION.start - 28) return
  const rng = mulberry32(index * 431 + Math.round(seed * 1000) + 17)
  if (rng() > theme.buildingDensity) return
  const side = rng() > 0.5 ? 1 : -1
  const count = 2 + Math.floor(rng() * 3)
  for (let i = 0; i < count; i++) {
    const u = clamp(5 + (i + rng() * 0.75) * (CHUNK / (count + 0.4)), 4, CHUNK - 4)
    const blockChance = themeName === 'west' ? 0.45 : themeName === 'alpen' ? 0.12 : 0.16
    if (rng() < blockChance) {
      const d = side * (36 + rng() * 30)
      const p = arcPoint(kappa, u, d)
      const ground = terrainHeight(theme, start + u, d, seed)
      const m = new THREE.Matrix4().makeRotationY(-p.h + (rng() - 0.5) * 0.3).setPosition(p.x, ground, p.z)
      addBuilding(solid, rng, m, {
        w: 14 + rng() * 8, dp: 10 + rng() * 4, h: 11 + rng() * Math.min(11, theme.buildingDensity * 11),
        wallColor: BLOCK_WALLS[Math.floor(rng() * BLOCK_WALLS.length)], roofColor: BLOCK_ROOFS[Math.floor(rng() * BLOCK_ROOFS.length)], kind: 'block',
      }, settlementMats)
    } else {
      const d = side * (26 + rng() * 28)
      const p = arcPoint(kappa, u, d)
      const ground = terrainHeight(theme, start + u, d, seed)
      const m = new THREE.Matrix4().makeRotationY(-p.h + (rng() - 0.5) * 0.35).setPosition(p.x, ground, p.z)
      addBuilding(solid, rng, m, {
        w: 8.5 + rng() * 5, dp: 7.2 + rng() * 4, h: 4.9 + rng() * 2.8,
        wallColor: HOUSE_WALLS[Math.floor(rng() * HOUSE_WALLS.length)], roofColor: HOUSE_ROOFS[Math.floor(rng() * HOUSE_ROOFS.length)], kind: 'house',
      }, settlementMats)
    }
  }
}

// ---------- Windräder ----------
function addWindTurbine(group, chunk, theme, seed, M, rng) {
  const { kappa, start } = chunk
  const side = rng() > 0.5 ? 1 : -1
  const d = side * (82 + rng() * 72), u = 10 + rng() * 36
  const p = arcPoint(kappa, u, d)
  const ground = terrainHeight(theme, start + u, d, seed) - 0.4
  const H = 68 + rng() * 22
  const yaw = -p.h + (rng() - 0.5) * 0.9
  const g = new THREE.Group()
  g.position.set(p.x, ground, p.z); g.rotation.y = yaw
  const towerParts = [
    new THREE.CylinderGeometry(1.15, 2.4, H, 16).translate(0, H / 2, 0),
    new THREE.BoxGeometry(1.8, 1.3, 2.2).translate(0, H - 1.0, 0),
    boxGeo(4.4, 1.9, 2.2, { x: -0.6, y: H + 0.25, z: 0 }),
  ]
  const towerMesh = meshFrom(towerParts, M.turbine, { castShadow: false, receiveShadow: false, name: 'turbine' })
  if (towerMesh) g.add(towerMesh)
  g.add(new THREE.Mesh(boxGeo(6.2, 0.5, 6.2, { y: 0.15 }), M.turbineBase))
  const rotor = new THREE.Group()
  rotor.position.set(1.7, H + 0.25, 0)
  const hub = new THREE.Mesh(new THREE.SphereGeometry(0.85, 12, 8), M.turbine)
  hub.scale.set(1.5, 1, 1); rotor.add(hub)
  rotor.add(new THREE.Mesh(getBladeGeo(), M.turbine))
  rotor.rotation.x = rng() * Math.PI * 2
  g.add(rotor)
  group.add(g)
  group.userData.rotors = group.userData.rotors || []
  group.userData.rotors.push({ rotor, speed: 0.45 + rng() * 0.45 })
}

// ---------- Signale, Balisen, Schilder, Brücken ----------
function addTrackside(group, solid, chunk, theme, themeName, M, hasBridge) {
  const { kappa, index } = chunk
  // Balisen zwischen den Schienen
  const balGeos = []
  for (const u of [10.5, 39.5]) {
    const p = arcPoint(kappa, u, 0)
    balGeos.push(boxGeo(0.46, 0.055, 0.36, { x: p.x, y: -0.125, z: p.z, ry: -p.h }))
  }
  solid.add(M.balise, mergeAll(balGeos))

  if (index % 5 === 2 && index > 2) {
    const u = 47, d = 5.6
    const p = arcPoint(kappa, u, d)
    solid.add(M.relay, boxGeo(0.95, 1.35, 0.52, { x: p.x, y: 0.18, z: p.z, ry: -p.h }))
    solid.add(M.steel, boxGeo(0.99, 0.06, 0.56, { x: p.x, y: 0.88, z: p.z, ry: -p.h }))
  }

  // Tempolimit-Schild (Vorderseite für den herannahenden Zug, Rückseite grau)
  if (index >= 3 && index % 4 === 2) {
    const u = 36, d = 4.15
    const p = arcPoint(kappa, u, d), h = p.h
    solid.add(M.signPost, rodGeo([p.x, -0.45, p.z], [p.x, 2.85, p.z], 0.045, 6))
    const num = themeName === 'west' ? 300 : themeName === 'alpen' ? 200 : 250
    const nx = -Math.sin(h), nz = Math.cos(h) // Normale der Vorderseite (+Z lokal)
    const front = new THREE.Mesh(new THREE.PlaneGeometry(1.0, 1.0), M.speedSign(num))
    front.position.set(p.x + nx * 0.012, 2.72, p.z + nz * 0.012); front.rotation.y = -h
    group.add(front)
    const back = new THREE.Mesh(new THREE.CircleGeometry(0.5, 24), M.signPost)
    back.position.set(p.x - nx * 0.016, 2.72, p.z - nz * 0.016); back.rotation.y = Math.PI - h
    group.add(back)
  }

  // Ks-Signal – statisch grün (Steuerung folgt in Phase 5)
  if (index >= 6 && index % 6 === 1 && !hasBridge) {
    const u = 43, d = 4.05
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
      // Lampen sitzen im lokalen Signalkopf; erst die Mastmatrix anwenden, dann bündeln.
      const g = new THREE.CircleGeometry(0.105, 20).translate(0.18, y, 0.215)
      g.applyMatrix4(frame)
      solid.add(mat, g)
    }
    const plate = new THREE.PlaneGeometry(0.42, 0.3)
    const pm = new THREE.Mesh(plate, M.whitePlate)
    pm.position.set(0.18, 3.86, 0.25).applyMatrix4(frame); pm.rotation.y = -h
    group.add(pm)
  }

  // Straßenüberführung
  if (hasBridge) {
    const zc = -28
    solid.add(M.overpass, boxGeo(27, 0.55, 6.4, { x: 0, y: 7.8, z: zc }))
    solid.add(M.asphalt, boxGeo(27, 0.05, 5.2, { x: 0, y: 8.1, z: zc }))
    for (const sz of [-3.12, 3.12]) {
      solid.add(M.overpass, boxGeo(27, 0.55, 0.16, { x: 0, y: 8.55, z: zc + sz }))
      solid.add(M.steel, boxGeo(27, 0.07, 0.08, { x: 0, y: 8.95, z: zc + sz }))
    }
    for (const px of [-5.9, 5.9]) {
      solid.add(M.overpass, boxGeo(0.95, 7.8, 5.9, { x: px, y: 3.6, z: zc }))
      solid.add(M.overpass, boxGeo(1.35, 0.45, 6.2, { x: px, y: 7.25, z: zc }))
    }
    for (let i = -3; i <= 3; i++) solid.add(M.safetyLine, boxGeo(1.8, 0.02, 0.14, { x: i * 3.7, y: 8.13, z: zc }))
    for (const lx of [-10.5, 10.5]) {
      solid.add(M.signPost, rodGeo([lx, 8.2, zc + 2.7], [lx, 11.4, zc + 2.7], 0.055, 6))
      solid.add(M.signPost, rodGeo([lx, 11.4, zc + 2.7], [lx, 11.5, zc + 1.9], 0.05, 6))
      solid.add(M.lampWarm, boxGeo(0.32, 0.08, 0.55, { x: lx, y: 11.44, z: zc + 1.7 }))
    }
  }
}

// ---------- Hauptfunktion: ein Weltabschnitt ----------
export function buildChunk(chunk, opts) {
  const { theme, themeName, M, seed } = opts
  const { index, start } = chunk
  const group = new THREE.Group()
  group.name = `chunk-${index}`
  const ctx = { group, M, kappa: chunk.kappa, start, index }
  const solid = createGeoBag()
  const isStationArea = start <= STATION.facadeEnd + 40 && start + CHUNK >= STATION.start - 28
  const hasBridge = index >= 12 && index % 11 === 4

  addTerrain(group, chunk, theme, seed, M)
  addTrack(group, chunk, M)
  addCatenary(group, chunk, M)
  addTrackside(group, solid, chunk, theme, themeName, M, hasBridge)
  addSettlements(solid, ctx, chunk, theme, themeName, seed)
  solid.flush(group, { cast: true, receive: true, prefix: 'solid' })

  addVegetation(group, chunk, theme, seed, M, { hasBridge, isStationArea })

  const rngT = mulberry32(index * 1777 + Math.round(seed * 999) + 9)
  if (!isStationArea && start > 60 && rngT() < theme.turbineDensity) addWindTurbine(group, chunk, theme, seed, M, rngT)

  if (opts.kit && start <= STATION.facadeEnd + CHUNK && start + CHUNK >= STATION.start) {
    addStationChunk(group, chunk, opts.kit, M, opts.route)
  }
  return group
}
