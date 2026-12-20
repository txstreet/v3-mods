// Optional sound made locally. Allocate audio only on a deliberate gesture.
export function audio() {
  let context: AudioContext | undefined
  let noise: AudioBuffer | undefined
  let last = -1
  return {
    unlock() {
      if (typeof AudioContext === 'undefined') return
      const ctx = (context ??= new AudioContext())
      if (ctx.state === 'suspended') void ctx.resume()
      if (noise) return
      noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate)
      const channel = noise.getChannelData(0)
      for (let i = 0; i < channel.length; i++) channel[i] = Math.random() * 2 - 1
    },
    play(repair: boolean, strength: number) {
      const ctx = context
      if (!ctx || !noise || ctx.state !== 'running' || ctx.currentTime - last < 0.08) return
      const t = (last = ctx.currentTime)
      const tail = repair ? 0.26 : 0.5 + strength * 0.29
      const volume = ctx.createGain()
      volume.gain.setValueAtTime(0.001, t)
      volume.gain.exponentialRampToValueAtTime(repair ? 0.05 : 0.13, t + 0.012)
      volume.gain.exponentialRampToValueAtTime(0.0001, t + tail)
      volume.connect(ctx.destination)
      const bass = ctx.createOscillator()
      bass.frequency.setValueAtTime(repair ? 370 : 123, t)
      bass.frequency.exponentialRampToValueAtTime(repair ? 740 : 35, t + tail * 0.5)
      bass.connect(volume)
      bass.start(t)
      bass.stop(t + tail)
      if (repair) return
      const crack = ctx.createBufferSource()
      crack.buffer = noise
      const tone = ctx.createBiquadFilter()
      tone.type = 'lowpass'
      tone.frequency.setValueAtTime(3300, t)
      tone.frequency.exponentialRampToValueAtTime(128, t + tail * 0.6)
      crack.connect(tone)
      tone.connect(volume)
      crack.start(t)
      crack.stop(t + tail)
    },
    dispose() {
      void context?.close()
      context = undefined
      noise = undefined
      last = -1
    },
  }
}
