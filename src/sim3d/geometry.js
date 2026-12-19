import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

// ---------- Zufall & Mathe ----------
export function mulberry32(seed) {
  let a = seed >>> 0
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v))
export const lerp = (a, b, t) => a + (b - a) * t
export const smoothstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t) }
export function hash(n) { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x) }
export function hash2(a, b) { return hash(a * 12.9898 + b * 78.233 + 37.719) }

// ---------- Geometrie-Normalisierung ----------
function ensureUv(g) {
  if (!g.attributes.uv) {
    const n = g.attributes.position.count
    g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n * 2), 2))
  }
  return g
}
export function colorize(g, color) {
  const c = color instanceof THREE.Color ? color : new THREE.Color(color)
  const n = g.attributes.position.count
  const arr = new Float32Array(n * 3)
  for (let i = 0; i < n; i++) { arr[i * 3] = c.r; arr[i * 3 + 1] = c.g; arr[i * 3 + 2] = c.b }
  g.setAttribute('color', new THREE.BufferAttribute(arr, 3))
  return g
}

/** Alle Flächen müssen dieselben Attribute besitzen, sonst kann Three.js sie nicht mergen. */
function normalizeForMerge(list) {
  const hasColor = list.some(g => g.attributes.color)
  const out = list.map(g => {
    const c = g.index ? g : g.clone()
    ensureUv(c)
    if (hasColor && !c.attributes.color) colorize(c, '#ffffff')
    return c
  })
  const allIndexed = out.every(g => g.index)
  const allPlain = out.every(g => !g.index)
  if (!allIndexed && !allPlain) return out.map(g => (g.index ? g.toNonIndexed() : g))
  return out
}

export function mergeAll(list) {
  const geos = list.filter(Boolean)
  if (!geos.length) return null
  const norm = normalizeForMerge(geos)
  const merged = mergeGeometries(norm, false)
  if (!merged) {
    // Notfall: einzeln zusammenfügen, falls Attribute abweichen.
    const clean = norm.map(g => {
      const o = new THREE.BufferGeometry()
      o.setAttribute('position', g.attributes.position)
      o.setAttribute('normal', g.attributes.normal)
      return o.index ? o.setIndex(g.index) : o
    })
    return mergeGeometries(clean, false)
  }
  return merged
}

export function meshFrom(geos, material, opts = {}) {
  const list = (Array.isArray(geos) ? geos : [geos]).filter(Boolean)
  const merged = mergeAll(list)
  if (!merged) return null
  const mesh = new THREE.Mesh(merged, material)
  mesh.castShadow = !!opts.castShadow
  mesh.receiveShadow = !!opts.receiveShadow
  if (opts.name) mesh.name = opts.name
  return mesh
}

/** Sammelt Geometrien nach Material und erzeugt daraus möglichst wenige Meshes (Draw-Call-Budget). */
export function createGeoBag() {
  const map = new Map()
  return {
    add(material, geo) {
      if (!geo) return geo
      let arr = map.get(material)
      if (!arr) { arr = []; map.set(material, arr) }
      arr.push(geo)
      return geo
    },
    flush(group, { cast = true, receive = true, prefix = 'bag' } = {}) {
      for (const [material, geos] of map) {
        const canCast = cast && !material.transparent && !material.isMeshBasicMaterial && !material.userData?.noShadow
        const mesh = meshFrom(geos, material, { castShadow: canCast, receiveShadow: receive })
        if (mesh) { mesh.name = `${prefix}:${material.name || 'mat'}`; group.add(mesh) }
      }
      map.clear()
    },
  }
}

// ---------- Primitive ----------
export function boxGeo(w, h, d, { x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, c = null } = {}) {
  const g = new THREE.BoxGeometry(w, h, d)
  if (rx) g.rotateX(rx); if (ry) g.rotateY(ry); if (rz) g.rotateZ(rz)
  g.translate(x, y, z)
  if (c) colorize(g, c)
  return g
}

export function cylGeo(rTop, rBottom, h, radial = 10, { x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, c = null, open = false } = {}) {
  const g = new THREE.CylinderGeometry(rTop, rBottom, h, radial, 1, open)
  if (rx) g.rotateX(rx); if (ry) g.rotateY(ry); if (rz) g.rotateZ(rz)
  g.translate(x, y, z)
  if (c) colorize(g, c)
  return g
}

const _up = new THREE.Vector3(0, 1, 0)
export function rodGeo(a, b, r, radial = 6, c = null) {
  const va = a.isVector3 ? a : new THREE.Vector3(a[0], a[1], a[2])
  const vb = b.isVector3 ? b : new THREE.Vector3(b[0], b[1], b[2])
  const dir = vb.clone().sub(va); const len = dir.length()
  if (len < 1e-5) return null
  const g = new THREE.CylinderGeometry(r, r, len, radial, 1, false)
  const q = new THREE.Quaternion().setFromUnitVectors(_up, dir.clone().normalize())
  g.applyQuaternion(q)
  g.translate((va.x + vb.x) / 2, (va.y + vb.y) / 2, (va.z + vb.z) / 2)
  if (c) colorize(g, c)
  return g
}

export function planeGeo(w, h, { x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, c = null } = {}) {
  const g = new THREE.PlaneGeometry(w, h)
  if (rx) g.rotateX(rx); if (ry) g.rotateY(ry); if (rz) g.rotateZ(rz)
  g.translate(x, y, z)
  if (c) colorize(g, c)
  return g
}

export function triGeo(a, b, c, color = null) {
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute([...a, ...b, ...c], 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 1], 2))
  g.computeVertexNormals()
  if (color) colorize(g, color)
  return g
}

export function quadGeo(a, b, c, d, color = null) {
  // a,b,c,d gegen den Uhrzeigersinn von oben gesehen (Flächennormale nach oben bei y-konstantem Quadrat)
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute([...a, ...b, ...c, ...a, ...c, ...d], 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 0, 1, 1, 0, 1], 2))
  g.computeVertexNormals()
  if (color) colorize(g, color)
  return g
}

export function archShape(w, h, r) {
  // Rechteck mit halbrundem Abschluss oben, Ursprung unten links
  const s = new THREE.Shape()
  s.moveTo(0, 0); s.lineTo(w, 0); s.lineTo(w, h - r)
  s.absarc(w / 2, h - r, w / 2, 0, Math.PI, false)
  s.lineTo(0, 0)
  return s
}

/** Spiegelt eine Geometrie an der Z-Ebene (z -> L - z) inklusive korrekter Windung. */
export function mirrorGeometryZ(geo, L) {
  const g = geo.clone()
  g.scale(1, 1, -1)
  g.translate(0, 0, L)
  if (g.index) {
    const idx = g.index.array
    for (let i = 0; i < idx.length; i += 3) { const t = idx[i + 1]; idx[i + 1] = idx[i + 2]; idx[i + 2] = t }
    g.index.needsUpdate = true
  } else {
    for (const name of ['position', 'normal', 'uv', 'color']) {
      const attr = g.attributes[name]; if (!attr) continue
      const s = attr.itemSize, a = attr.array
      for (let i = 0; i < attr.count; i += 3) {
        for (let k = 0; k < s; k++) {
          const i1 = (i + 1) * s + k, i2 = (i + 2) * s + k
          const tmp = a[i1]; a[i1] = a[i2]; a[i2] = tmp
        }
      }
      attr.needsUpdate = true
    }
  }
  return g
}

// ---------- Streckengeometrie (Bogen im lokalen Chunk) ----------
/** Punkt im lokalen Chunk-Koordinatensystem. u = Bogenlänge nach vorn, d = Querabstand (positiv rechts). */
export function arcPoint(kappa, u, d = 0) {
  const h = kappa * u
  if (Math.abs(kappa) < 1e-7) return { x: d, z: -u, h: 0 }
  const r = 1 / kappa
  return { x: r * (1 - Math.cos(h)) + d * Math.cos(h), z: -r * Math.sin(h) + d * Math.sin(h), h }
}

/** Lokale Chunk-Koordinaten -> Weltkoordinaten (Chunk-Ursprung = Startpunkt, Blick nach -Z). */
export function localToWorld(pose, lx, lz) {
  const c = Math.cos(pose.h), s = Math.sin(pose.h)
  return { x: pose.x + lx * c - lz * s, z: pose.z + lx * s + lz * c }
}

export function localMatrix(kappa, u, d = 0, y = 0, yaw = 0, sx = 1, sy = 1, sz = 1) {
  const p = arcPoint(kappa, u, d)
  const m = new THREE.Matrix4()
  const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, -p.h + yaw, 0))
  m.compose(new THREE.Vector3(p.x, y, p.z), q, new THREE.Vector3(sx, sy, sz))
  return m
}

/** Profil entlang eines Bogens ziehen. profile = [{d, y}] von links nach rechts. */
export function sweepProfile(kappa, profile, { u0 = 0, u1 = 56, steps = 8, along = 0.4, across = 0.8 } = {}) {
  const ringCount = steps + 1, pn = profile.length
  const positions = [], uvs = []
  const vAcc = [0]
  for (let j = 1; j < pn; j++) {
    vAcc[j] = vAcc[j - 1] + Math.hypot(profile[j].d - profile[j - 1].d, profile[j].y - profile[j - 1].y)
  }
  for (let i = 0; i < ringCount; i++) {
    const u = lerp(u0, u1, i / steps)
    for (let j = 0; j < pn; j++) {
      const p = arcPoint(kappa, u, profile[j].d)
      positions.push(p.x, profile[j].y, p.z)
      uvs.push(u * along, vAcc[j] * across)
    }
  }
  const idx = []
  for (let i = 0; i < steps; i++) {
    for (let j = 0; j < pn - 1; j++) {
      const a = i * pn + j, b = (i + 1) * pn + j, c = i * pn + j + 1, d = (i + 1) * pn + j + 1
      idx.push(a, c, b, b, c, d)
    }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2))
  g.setIndex(idx)
  g.computeVertexNormals()
  return g
}

/** Flaches Band (z.B. Fahrbahn, Bankett) mit fester Höhe entlang des Bogens. */
export function ribbonGeo(kappa, d0, d1, y, { u0 = 0, u1 = 56, steps = 8, along = 0.4, across = 1 } = {}) {
  return sweepProfile(kappa, [{ d: d0, y }, { d: d1, y }], { u0, u1, steps, along, across })
}
