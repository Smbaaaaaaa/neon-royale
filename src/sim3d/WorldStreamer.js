import * as THREE from 'three'
import { CHUNK, START_CHUNK, VIEW_AHEAD, VIEW_BEHIND } from './config.js'
import { arcPoint, localToWorld, clamp } from './geometry.js'
import { buildChunk } from './chunks.js'
import { createStationKit } from './station.js'

/**
 * Lädt Weltabschnitte rund um den Zug nach und entlädt sie hinter ihm.
 * Die Chunks werden sequenziell entlang einer aus sanften Bögen zusammengesetzten Trasse
 * angeordnet, damit Kurven, Oberleitung und Landschaft ohne sichtbare Sprünge anschließen.
 */
export class WorldStreamer {
  constructor(scene, materials) {
    this.scene = scene
    this.M = materials
    this.chunks = new Map()
    this.route = null
    this.theme = null
    this.themeName = 'nord'
    this.kit = null
    this.seed = 1
    this.nextIndex = START_CHUNK
    this.cursorPose = { x: 0, z: 0, h: 0 }
    this.resetCalls = 0
    this.geometryCount = 0
  }

  curvatureFor(idx) {
    // Bahnhofsbereich und Zulauf gerade halten
    if (idx < 3) return 0
    const s = this.seed
    const v = Math.sin(idx * 0.53 + s * 2.3) * 0.62 + Math.sin(idx * 0.21 + s * 1.7) * 0.38
    const dead = 0.28
    if (Math.abs(v) < dead) return 0
    const mag = (Math.abs(v) - dead) / (1 - dead)
    return Math.sign(v) * mag * 0.00064 * (this.theme?.curve || 1)
  }

  reset(route, themeName, theme) {
    this.disposeChunks()
    if (this.kit) { this.kit.dispose(); this.kit = null }
    this.route = route
    this.themeName = themeName
    this.theme = theme
    this.seed = route.seed || 1
    this.kit = createStationKit(route, this.M)
    this.nextIndex = START_CHUNK
    this.cursorPose = { x: 0, z: 0, h: 0 }
    this.resetCalls++
    this.initialized = true
  }

  _addNextChunk() {
    const idx = this.nextIndex
    const pose = { ...this.cursorPose }
    const kappa = this.curvatureFor(idx)
    const start = idx * CHUNK
    const chunk = { index: idx, start, kappa, pose }
    const group = buildChunk(chunk, {
      theme: this.theme, themeName: this.themeName, seed: this.seed,
      M: this.M, kit: this.kit, route: this.route,
    })
    group.position.set(pose.x, 0, pose.z)
    group.rotation.y = -pose.h
    this.scene.add(group)
    // Endpose für den nächsten Abschnitt
    const end = arcPoint(kappa, CHUNK, 0)
    const w = localToWorld(pose, end.x, end.z)
    this.cursorPose = { x: w.x, z: w.z, h: pose.h + end.h }
    this.chunks.set(idx, {
      index: idx, start, kappa, pose, group,
      rotors: group.userData.rotors || [],
    })
    this.nextIndex = idx + 1
    this.geometryCount++
  }

  update(visualS, time, dt) {
    if (!this.initialized) return
    const cur = Math.floor(Math.max(0, visualS) / CHUNK)
    const minIdx = cur - VIEW_BEHIND
    const maxIdx = cur + VIEW_AHEAD
    // Entladen
    for (const [idx, ch] of this.chunks) {
      if (idx < minIdx) {
        this.scene.remove(ch.group)
        this._disposeGroup(ch.group)
        this.chunks.delete(idx)
      }
    }
    // Nachladen (begrenzt pro Frame, damit ein Sprung nicht blockiert)
    let guard = 0
    while (this.nextIndex <= maxIdx && guard < 40) { this._addNextChunk(); guard++ }
    // Windräder drehen
    const step = Math.min(0.05, dt) * 0.9
    for (const ch of this.chunks.values()) {
      for (const r of ch.rotors) r.rotor.rotation.x += r.speed * step
    }
  }

  _disposeGroup(group) {
    group.traverse((o) => {
      if (o.isMesh || o.isInstancedMesh || o.isLine) {
        const g = o.geometry
        if (g && !g.userData.shared) g.dispose()
        if (o.isInstancedMesh) o.dispose?.()
      }
    })
  }

  disposeChunks() {
    for (const ch of this.chunks.values()) {
      this.scene.remove(ch.group)
      this._disposeGroup(ch.group)
    }
    this.chunks.clear()
  }

  /** Weltposition und Fahrtrichtung an der Bogenlänge S (Meter ab Start). */
  poseAt(S) {
    const s = Math.max(0, S)
    const idx = Math.floor(s / CHUNK)
    const ch = this.chunks.get(idx)
    if (!ch) return { x: 0, z: -s, h: 0 }
    const u = s - idx * CHUNK
    const l = arcPoint(ch.kappa, u, 0)
    const w = localToWorld(ch.pose, l.x, l.z)
    return { x: w.x, z: w.z, h: ch.pose.h + l.h }
  }

  forwardAt(S) {
    const h = this.poseAt(S).h
    return new THREE.Vector3(Math.sin(h), 0, -Math.cos(h))
  }

  dispose() {
    this.disposeChunks()
    if (this.kit) { this.kit.dispose(); this.kit = null }
    this.initialized = false
  }
}
