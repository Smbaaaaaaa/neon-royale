import * as THREE from 'three'
import { CHUNK, VIEW_AHEAD, VIEW_BEHIND } from './config.js'
import { clamp } from './geometry.js'
import { getRoutePlan } from './world/plan.js'
import { buildChunk, applyChunkLod, updateChunkSignals } from './chunks.js'
import { createStationKit } from './station.js'
import { buildStaticWater, buildAlpineBackdrop } from './world/structures.js'
import { updateTraffic } from './world/traffic.js'
import { updateWalkers } from './people.js'

/**
 * Lädt Weltabschnitte entlang der echten Streckenachse nach und entlädt sie wieder.
 * Die Abschnittslagen sind für die gesamte Strecke vorberechnet – dadurch funktionieren
 * auch große Sprünge (z. B. Teleport, freie Fahrt, ICE Spezial) ohne Lücken.
 */
export class WorldStreamer {
  constructor(scene, materials) {
    this.scene = scene
    this.M = materials
    this.chunks = new Map()
    this.plan = null
    this.align = null
    this.kit = null
    this.staticGroup = null
    this.seed = 1
    this.themeName = 'nord'
    this.initialized = false
  }

  reset(route, themeName, theme) {
    this.disposeChunks()
    if (this.staticGroup) { this.scene.remove(this.staticGroup); this._disposeGroup(this.staticGroup); this.staticGroup = null }
    if (this.kit) { this.kit.dispose(); this.kit = null }
    this.plan = getRoutePlan(route.id)
    this.align = this.plan.align
    this.themeName = themeName
    this.seed = route.seed ?? this.plan.line.seed ?? 1
    this.kit = createStationKit(route, this.M)
    this.staticGroup = buildStaticWater(this.plan, this.M)
    const backdrop = buildAlpineBackdrop(this.plan, this.plan.profileAt(this.align.lastStationS))
    if (backdrop) this.staticGroup.add(backdrop)
    this.scene.add(this.staticGroup)
    this.initialized = true
  }

  _addChunk(idx) {
    const align = this.align
    const pose = align.chunkPoses[idx]
    if (!pose) return
    const start = idx * CHUNK
    const chunk = { index: idx, start, chunk: CHUNK, kappa: pose.kappa, pose }
    const group = buildChunk(chunk, {
      plan: this.plan, align, M: this.M, kit: this.kit,
      line: this.plan.line, themeName: this.themeName, seed: this.seed,
    })
    // Abschnitte sind starre, um die Längsneigung gekippte Scheiben: erst neigen, dann drehen.
    group.position.set(pose.x, pose.y ?? 0, pose.z)
    group.rotation.order = 'YXZ'
    group.rotation.y = -pose.h
    group.rotation.x = pose.pitch ?? 0
    this.scene.add(group)
    this.chunks.set(idx, { index: idx, start, kappa: pose.kappa, pose, group, rotors: group.userData.rotors || [] })
  }

  update(visualS, time, dt) {
    if (!this.initialized || !this.align) return
    const n = this.align.nChunks
    const cur = clamp(Math.floor(Math.max(0, visualS) / CHUNK), 0, n - 1)
    const minIdx = Math.max(0, cur - VIEW_BEHIND)
    const maxIdx = Math.min(n - 1, cur + VIEW_AHEAD)
    // Entladen (auch vorausliegende Abschnitte nach einem Sprung)
    for (const [idx, ch] of this.chunks) {
      if (idx < minIdx || idx > maxIdx) {
        this.scene.remove(ch.group)
        this._disposeGroup(ch.group)
        this.chunks.delete(idx)
      }
    }
    // Nachladen – zuerst der aktuelle Abschnitt, dann abwechselnd vor und zurück
    if (!this.chunks.has(cur)) this._addChunk(cur)
    let guard = 0
    for (let step = 1; step <= Math.max(VIEW_AHEAD, VIEW_BEHIND) + 2 && guard < 48; step++) {
      for (const idx of [cur + step, cur - step]) {
        if (idx < minIdx || idx > maxIdx || this.chunks.has(idx)) continue
        this._addChunk(idx); guard++
        if (guard >= 48) break
      }
    }
    // Windräder drehen
    const step = Math.min(0.05, dt) * 0.9
    // Detailstufen, Signale, Fahrzeuge und Reisende aktualisieren
    for (const ch of this.chunks.values()) {
      const ud = ch.group.userData
      if (step > 0) for (const r of ch.rotors) r.rotor.rotation.x += r.speed * step
      const tier = Math.abs(ch.index - cur) <= 2 ? 0 : 1
      if (ch.lodTier !== tier) { ch.lodTier = tier; applyChunkLod(ch.group, tier) }
      if (ud.signals) updateChunkSignals(ud.signals, visualS)
      if (tier === 0) {
        if (ud.traffic) updateTraffic(ud.traffic, time)
        if (ud.walkers) updateWalkers(ud.walkers, time)
      }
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

  /** Weltposition und Fahrtrichtung an der Bogenlänge S (Meter ab Streckenanfang). */
  poseAt(S) {
    if (!this.align) return { x: 0, z: -S, h: 0 }
    return this.align.poseAt(S)
  }

  forwardAt(S) {
    const h = this.poseAt(S).h
    return new THREE.Vector3(Math.sin(h), 0, -Math.cos(h))
  }

  /** Aktuelle Landschaft an der Bogenlänge S. */
  profileAt(S) {
    return this.plan ? this.plan.profileAt(S) : null
  }

  dispose() {
    this.disposeChunks()
    if (this.staticGroup) { this.scene.remove(this.staticGroup); this._disposeGroup(this.staticGroup); this.staticGroup = null }
    if (this.kit) { this.kit.dispose(); this.kit = null }
    this.initialized = false
  }
}
