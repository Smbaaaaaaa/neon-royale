// Synthetische Fahrgeräusche mit Web Audio (keine Audiodateien nötig):
// Rollen, Fahrtwind, Antrieb/Inverter, Bremsenquietschen, Türsignal, Signalhorn und
// Bahnhofsatmosphäre. Jede Lautstärke folgt Geschwindigkeit, Perspektive (Führerstand
// oder außen) und Fahrtzustand; nichts läuft dauerhaft mit gleicher Lautstärke.
export function createAudio() {
  let ctx = null, master = null, nodes = null
  let running = false
  let prevDoors = null, prevStation = '', prevPlaying = false

  function noiseBuffer(seconds = 3) {
    const len = Math.floor(ctx.sampleRate * seconds)
    const buf = ctx.createBuffer(1, len, ctx.sampleRate)
    const d = buf.getChannelData(0)
    // Rosa Rauschen (vereinfachter Paul-Kellet-Filter): weicher als weißes Rauschen
    let b0 = 0, b1 = 0, b2 = 0
    for (let i = 0; i < len; i++) {
      const w = Math.random() * 2 - 1
      b0 = 0.99765 * b0 + w * 0.099046
      b1 = 0.963 * b1 + w * 0.2965164
      b2 = 0.57 * b2 + w * 1.0526913
      d[i] = (b0 + b1 + b2 + w * 0.1848) * 0.2
    }
    return buf
  }

  function build() {
    const AC = window.AudioContext || window.webkitAudioContext
    if (!AC) return false
    ctx = new AC()
    master = ctx.createGain(); master.gain.value = 0
    const comp = ctx.createDynamicsCompressor()
    comp.threshold.value = -16; comp.knee.value = 16; comp.ratio.value = 5
    comp.attack.value = 0.01; comp.release.value = 0.25
    master.connect(comp); comp.connect(ctx.destination)
    const pink = noiseBuffer(3)
    const mkNoise = () => { const s = ctx.createBufferSource(); s.buffer = pink; s.loop = true; s.start(); return s }
    const gain = (v = 0) => { const g = ctx.createGain(); g.gain.value = v; return g }
    const filt = (type, freq, q = 0.7) => { const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q; return f }
    const osc = (type, freq) => { const o = ctx.createOscillator(); o.type = type; o.frequency.value = freq; o.start(); return o }

    // 1) Tiefes Rollen (Wagenkasten und Schienen)
    const rumS = mkNoise(), rumF = filt('lowpass', 110, 0.8), rumG = gain(0)
    rumS.connect(rumF); rumF.connect(rumG); rumG.connect(master)
    // 2) Roll- und Laufgeräusch (Mitte)
    const rollS = mkNoise(), rollF = filt('bandpass', 420, 0.55), rollG = gain(0)
    rollS.connect(rollF); rollF.connect(rollG); rollG.connect(master)
    // 3) Fahrtwind (nur bei hohem Tempo)
    const windS = mkNoise(), windF = filt('highpass', 1100, 0.4), windG = gain(0)
    windS.connect(windF); windF.connect(windG); windG.connect(master)
    // 4) Antrieb: Traktionsstrom (Sägezahn + Dreieck) und leises Inverter-Pfeifen
    const trOsc = osc('sawtooth', 46), trOsc2 = osc('triangle', 92)
    const trF = filt('lowpass', 240, 1.2), trG = gain(0)
    trOsc.connect(trF); trOsc2.connect(trF); trF.connect(trG); trG.connect(master)
    const whOsc = osc('sine', 180), whOsc2 = osc('sine', 540), whG = gain(0)
    whOsc.connect(whG); whOsc2.connect(whG); whG.connect(master)
    // 5) Bahnhofsatmosphäre (Stimmengewirr / Hall)
    const stS = mkNoise(), stF = filt('bandpass', 500, 0.35), stG = gain(0)
    stS.connect(stF); stF.connect(stG); stG.connect(master)
    // 6) Bremsenquietschen (schmalbandig)
    const brS = mkNoise(), brF = filt('bandpass', 2500, 14), brG = gain(0)
    brS.connect(brF); brF.connect(brG); brG.connect(master)

    nodes = { pink, rumF, rumG, rollF, rollG, windF, windG, trOsc, trOsc2, trF, trG, whOsc, whOsc2, whG, stF, stG, brF, brG }
    return true
  }

  const tgt = (param, v, tau = 0.14) => { try { param.setTargetAtTime(v, ctx.currentTime, tau) } catch { /* egal */ } }

  /** Einzelner Ton mit weichem Ein-/Ausblenden (für Türsignal, Hinweis, Horn). */
  function tone(freq, dur, vol = 0.15, type = 'sine', delay = 0, glideTo = null) {
    if (!ctx || !running) return
    try {
      const t0 = ctx.currentTime + delay
      const o = ctx.createOscillator(), g = ctx.createGain()
      o.type = type; o.frequency.setValueAtTime(freq, t0)
      if (glideTo) o.frequency.exponentialRampToValueAtTime(glideTo, t0 + dur)
      g.gain.setValueAtTime(0.0001, t0)
      g.gain.exponentialRampToValueAtTime(vol, t0 + 0.02)
      g.gain.setValueAtTime(vol, t0 + Math.max(0.03, dur * 0.55))
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur)
      o.connect(g); g.connect(master); o.start(t0); o.stop(t0 + dur + 0.05)
    } catch { /* egal */ }
  }

  /** Kurzer gefilterter Rauschimpuls (Türklack, Luftstoß). */
  function burst(freq, q, dur, vol) {
    if (!ctx || !running || !nodes) return
    try {
      const t0 = ctx.currentTime
      const s = ctx.createBufferSource(); s.buffer = nodes.pink; s.loop = true
      const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = q
      const g = ctx.createGain()
      g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(vol, t0 + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur)
      s.connect(f); f.connect(g); g.connect(master); s.start(t0, Math.random() * 2); s.stop(t0 + dur + 0.05)
    } catch { /* egal */ }
  }

  const chime = () => { tone(988, 0.26, 0.14, 'sine', 0); tone(784, 0.34, 0.14, 'sine', 0.19); tone(1319, 0.18, 0.05, 'triangle', 0.01) }
  const doorClunk = () => { burst(170, 1.2, 0.2, 0.3); tone(72, 0.16, 0.18, 'sine') }

  return {
    set(on) {
      try { if (!ctx) build(); if (!ctx) return } catch { return }
      running = on
      if (on) { ctx.resume?.(); master.gain.setTargetAtTime(0.62, ctx.currentTime, 0.3) }
      else master.gain.setTargetAtTime(0, ctx.currentTime, 0.12)
    },
    /** Wird pro Frame mit dem Zeichnungszustand aufgerufen (drawState, playing). */
    update(s, playing) {
      if (!ctx || !running || !nodes || !s) return
      const t = ctx.currentTime
      const max = Math.max(1, s.train?.maxSpeed || 250)
      const speedKmh = Math.max(0, s.speed || 0)
      const special = !!s.train?.special
      const ratio = Math.min(1, speedKmh / max)
      const vNorm = special ? Math.pow(ratio, 0.6) : Math.min(1, speedKmh / 260) // auf 260 km/h bezogen
      const cab = s.camera === 'cab'
      const persp = cab ? 0.72 : 1 // im Führerstand gedämpfter, außen kräftiger
      const active = playing && s.stage === 'driving' ? 1 : 0
      const power = active && s.lastInput === 'power'
      const brake = active && s.lastInput === 'brake' && speedKmh > 1

      // Rollen, Laufgeräusch, Fahrtwind
      tgt(nodes.rumG.gain, active * persp * (0.1 + 0.75 * Math.pow(vNorm, 1.25)) * 0.85 + (brake ? 0.04 : 0), 0.15)
      tgt(nodes.rumF.frequency, 85 + vNorm * 150, 0.2)
      tgt(nodes.rollG.gain, active * persp * (0.04 + 0.5 * Math.pow(vNorm, 1.15)) * 0.5, 0.15)
      tgt(nodes.rollF.frequency, 380 + vNorm * 950, 0.2)
      tgt(nodes.windG.gain, active * (cab ? 0.5 : 1) * Math.pow(vNorm, 2.2) * 0.26, 0.25)
      // Antrieb: unter Last kräftiger, im Rollen nur leises Grundbrummen
      const trac = active * (power ? 1 : 0.18)
      tgt(nodes.trG.gain, trac * persp * (0.1 + 0.14 * Math.max(0, 1 - vNorm * 0.6)), 0.12)
      tgt(nodes.trOsc.frequency, 38 + vNorm * 120 + (power ? 16 : 0), 0.18)
      tgt(nodes.trOsc2.frequency, 76 + vNorm * 240 + (power ? 26 : 0), 0.18)
      tgt(nodes.trF.frequency, 190 + vNorm * 520 + (power ? 160 : 0), 0.2)
      // Inverter-Pfeifen: leise, bei hoher Last deutlicher
      const whine = active * (0.012 + (power ? 0.02 : 0.004)) * persp * (0.35 + 0.65 * vNorm)
      tgt(nodes.whG.gain, speedKmh > 2 ? whine : 0, 0.15)
      tgt(nodes.whOsc.frequency, 150 + vNorm * 760 + (power ? 60 : 0), 0.2)
      tgt(nodes.whOsc2.frequency, 450 + vNorm * 2280 + (power ? 180 : 0), 0.2)
      // Bahnhofsatmosphäre: nur am Bahnsteig und bei langsamer Fahrt
      const station = active && s.stationName && speedKmh < 40 ? 1 - Math.min(1, speedKmh / 40) : 0
      tgt(nodes.stG.gain, station * 0.2 * (s.doorsOpen ? 1.25 : 1), 0.35)
      tgt(nodes.stF.frequency, 460 + Math.sin(t * 1.7) * 70 + station * 90, 0.3)
      // Bremsenquietschen: nur bei aktiver Bremsung unter etwa 75 km/h, dezent
      const sq = brake && speedKmh < 75 ? Math.min(1, (75 - speedKmh) / 55) * 0.09 : 0
      tgt(nodes.brG.gain, sq * (cab ? 0.6 : 1), 0.18)
      tgt(nodes.brF.frequency, 2350 + Math.sin(t * 2.3) * 240 + Math.min(600, speedKmh * 4), 0.2)

      // Türen: Schließen mit Warnsignal und Klack, Öffnen mit Klack
      if (active && prevDoors !== null && s.doorsOpen !== prevDoors) {
        if (!s.doorsOpen) { chime(); doorClunk() } else doorClunk()
      }
      prevDoors = s.doorsOpen
      // Hinweis-Ton, wenn in Fahrt der nächste Halt wechselt
      if (active && s.stationName && s.stationName !== prevStation) {
        if (prevStation && speedKmh > 20) { tone(880, 0.24, 0.06, 'sine', 0); tone(1108, 0.28, 0.06, 'sine', 0.16) }
        prevStation = s.stationName
      }
      if (!active && prevPlaying) { prevDoors = null }
      prevPlaying = !!active
    },
    /** Signalhorn (Taste H): kräftiger Zweiklang mit kurzem Anschwellen. */
    horn() {
      if (!ctx || !running) return
      tone(370, 0.9, 0.2, 'sawtooth', 0, 392)
      tone(440, 0.9, 0.16, 'sawtooth', 0.01, 466)
      tone(554, 0.85, 0.06, 'triangle', 0.02)
      burst(700, 2.5, 0.5, 0.05)
    },
    dispose() { try { running = false; ctx?.close() } catch { /* egal */ } ctx = null; nodes = null; master = null },
  }
}
