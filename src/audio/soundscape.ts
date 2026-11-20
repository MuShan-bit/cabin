// Locally synthesized soundscapes start only after a visitor presses play.
export type Track = 'breeze' | 'rain'
let context: AudioContext
let bus: GainNode | null = null
let voices: AudioScheduledSourceNode[] = []
let timer: number | undefined
let active: Track | null = null
const tracks = {
  breeze: [
    [146.83, 220, 277.18, 329.63],
    [130.81, 196, 246.94, 293.66],
    [110, 164.81, 220, 261.63],
    [123.47, 185, 246.94, 293.66],
  ],
  rain: [
    [130.81, 196, 261.63, 311.13],
    [116.54, 174.61, 233.08, 293.66],
    [103.83, 155.56, 207.65, 261.63],
  ],
}
function stop() {
  clearInterval(timer)
  if (!bus) return
  const old = bus,
    now = context.currentTime
  old.gain.cancelScheduledValues(now)
  old.gain.setTargetAtTime(0, now, 0.14)
  for (const voice of voices) {
    try {
      voice.stop(now + 0.55)
    } catch {
      /* A completed note may have stopped already. */
    }
  }
  setTimeout(() => old.disconnect(), 650)
  bus = null
  voices = []
}
export const currentTrack = () => active
export async function toggleTrack(name: Track = 'breeze') {
  const stopping = name === active
  stop()
  active = stopping ? null : name
  if (!active) return
  try {
    context ??= new AudioContext()
    await context.resume()
    if (active !== name) return
    bus = context.createGain()
    bus.gain.setValueAtTime(0, context.currentTime)
    bus.gain.linearRampToValueAtTime(0.22, context.currentTime + 1.2)
    bus.connect(context.destination)
    const size = context.sampleRate * 4
    const buffer = context.createBuffer(1, size, context.sampleRate)
    const data = buffer.getChannelData(0)
    let previous = 0
    for (let i = 0; i < size; i++) {
      previous = (previous + 0.04 * (Math.random() * 2 - 1)) / 1.02
      data[i] = previous
    }
    const noise = context.createBufferSource()
    noise.buffer = buffer
    noise.loop = true
    const filter = context.createBiquadFilter()
    filter.type = 'lowpass'
    filter.frequency.value = name === 'rain' ? 2400 : 650
    noise.connect(filter).connect(bus)
    noise.start()
    voices.push(noise)
    const output = bus
    let measure = 0
    const play = () => {
      const now = context.currentTime,
        chord = tracks[name][measure++ % tracks[name].length]
      chord.forEach((frequency, index) => {
        const osc = context.createOscillator(),
          envelope = context.createGain()
        const start = now + index * 0.34
        osc.type = 'sine'
        osc.frequency.value = frequency
        envelope.gain.setValueAtTime(0, start)
        envelope.gain.linearRampToValueAtTime(0.095, start + 0.9)
        envelope.gain.exponentialRampToValueAtTime(0.0001, start + 6.6)
        osc.connect(envelope).connect(output)
        osc.start(start)
        osc.stop(start + 6.7)
        voices.push(osc)
        osc.onended = () => {
          osc.disconnect()
          envelope.disconnect()
          voices = voices.filter((v) => v !== osc)
        }
      })
    }
    play()
    timer = setInterval(play, 5600)
  } catch (err) {
    stop()
    active = null
    throw err
  }
}
