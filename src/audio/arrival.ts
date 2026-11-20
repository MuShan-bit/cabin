type Cue = 'appear' | 'disperse'

/** A short bell with an independently decaying overtone. */
function ring(
  context: AudioContext,
  frequency: number,
  start: number,
  length: number,
  level: number,
  pan: number,
) {
  const stereo = context.createStereoPanner()
  stereo.pan.value = pan
  stereo.connect(context.destination)
  for (const [ratio, gain, decay] of [
    [1, level, length],
    [2.7, level * 0.15, length * 0.48],
  ]) {
    const tone = context.createOscillator(),
      envelope = context.createGain()
    tone.frequency.value = frequency * ratio
    envelope.gain.setValueAtTime(0.0001, start)
    envelope.gain.exponentialRampToValueAtTime(gain, start + 0.013)
    envelope.gain.exponentialRampToValueAtTime(0.0001, start + decay)
    tone.connect(envelope).connect(stereo)
    tone.start(start)
    tone.stop(start + decay + 0.01)
    tone.onended = () => {
      tone.disconnect()
      envelope.disconnect()
    }
  }
  window.setTimeout(
    () => stereo.disconnect(),
    (start - context.currentTime + length + 0.1) * 1000,
  )
}

function playCue(context: AudioContext, cue: Cue) {
  const start = context.currentTime + 0.012
  if (cue === 'appear') {
    for (const [i, frequency] of [659.25, 880, 1108.73].entries())
      ring(
        context,
        frequency,
        start + i * 0.085,
        0.43,
        0.047 - i * 0.005,
        -0.32 + i * 0.09,
      )
  } else {
    for (const [i, frequency] of [1396.91, 1174.66, 880, 698.46, 523.25].entries())
      ring(context, frequency, start + i * 0.072, 0.3, 0.028 - i * 0.003, -0.2 + i * 0.2)
  }
}

export function prepareArrivalSound() {
  let context: AudioContext | undefined,
    finished = false
  let pending: { cue: Cue; expires: number } | null = null
  const listeners = new AbortController()
  function playPending() {
    if (
      !finished &&
      !document.hidden &&
      context?.state === 'running' &&
      pending &&
      performance.now() < pending.expires
    ) {
      const { cue } = pending
      pending = null
      playCue(context, cue)
    }
  }
  function unlock() {
    if (finished || !window.AudioContext) return
    try {
      context ??= new AudioContext()
      if (context.state === 'running') playPending()
      else
        void context
          .resume()
          .then(playPending)
          .catch(() => {})
    } catch {
      /* The visual sequence also runs on devices without an audio output. */
    }
  }
  for (const event of ['pointerdown', 'pointerup', 'keydown'])
    window.addEventListener(event, unlock, { capture: true, signal: listeners.signal })
  return {
    cue(cue: Cue) {
      pending = { cue, expires: performance.now() + 450 }
      unlock()
    },
    dispose() {
      finished = true
      pending = null
      listeners.abort()
      void context?.close().catch(() => {})
    },
  }
}
