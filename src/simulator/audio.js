// Kleine synthetische Fahrgeräusche: Rollgeräusch plus tiefer Antriebs-Brummton.
export function createAudio() {
  let ctx = null, master = null, filter = null, noiseGain = null, osc = null, oscGain = null
  let running = false
  function ensure() {
    if (ctx) return
    const AC = window.AudioContext || window.webkitAudioContext
    if (!AC) return
    ctx = new AC()
    master = ctx.createGain(); master.gain.value = 0; master.connect(ctx.destination)
    const len = ctx.sampleRate * 2
    const buf = ctx.createBuffer(1, len, ctx.sampleRate)
    const d = buf.getChannelData(0)
    let last = 0
    for (let i = 0; i < len; i++) { const white = Math.random() * 2 - 1; last = (last + 0.02 * white) / 1.02; d[i] = last * 3.2 }
    const src = ctx.createBufferSource(); src.buffer = buf; src.loop = true
    filter = ctx.createBiquadFilter(); filter.type = 'lowpass'; filter.frequency.value = 260; filter.Q.value = 0.7
    noiseGain = ctx.createGain(); noiseGain.gain.value = 0.35
    src.connect(filter); filter.connect(noiseGain); noiseGain.connect(master); src.start()
    osc = ctx.createOscillator(); osc.type = 'sawtooth'; osc.frequency.value = 46
    oscGain = ctx.createGain(); oscGain.gain.value = 0.028
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 180
    osc.connect(lp); lp.connect(oscGain); oscGain.connect(master); osc.start()
  }
  return {
    set(on) {
      try { ensure(); if (!ctx) return } catch { return }
      running = on
      if (on) { ctx.resume?.(); master.gain.setTargetAtTime(0.55, ctx.currentTime, 0.3) }
      else master.gain.setTargetAtTime(0, ctx.currentTime, 0.12)
    },
    update(ratio, active) {
      if (!ctx || !running) return
      const t = ctx.currentTime, r = Math.max(0, Math.min(1, ratio)), drive = active ? 1 : 0.25
      filter.frequency.setTargetAtTime(180 + r * 1400, t, 0.2)
      noiseGain.gain.setTargetAtTime((0.12 + r * 0.55) * drive, t, 0.25)
      osc.frequency.setTargetAtTime(42 + r * 190, t, 0.2)
      oscGain.gain.setTargetAtTime((0.02 + r * 0.035) * drive, t, 0.25)
    },
    dispose() { try { running = false; ctx?.close() } catch { /* ignore */ } ctx = null },
  }
}
