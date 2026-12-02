/** Tiny synthesized sounds. Only the background music is a file. */
let audio: AudioContext | undefined
let muted = false
let motor: {osc: OscillatorNode; gain: GainNode} | undefined

export function setMuted(next: boolean): void {
  muted = next
  if (muted) setMotor(false, false)
}

/** Browsers only allow audio after a tap, so call this from a pointer event. */
export function audioContext(): AudioContext | undefined {
  if (muted) return
  audio ??= new AudioContext()
  if (audio.state === 'suspended') void audio.resume()
  return audio
}

/** The clippers hum, and bog down when they bite into hair. */
export function setMotor(on: boolean, biting: boolean, razor = false): void {
  if (!on) {
    if (motor && audio)
      motor.gain.gain.setTargetAtTime(0, audio.currentTime, 0.03)
    return
  }
  const ctx = audioContext()
  if (!ctx) return
  if (!motor) {
    const osc = new OscillatorNode(ctx, {type: 'sawtooth', frequency: 120})
    const gain = new GainNode(ctx, {gain: 0})
    osc
      .connect(new BiquadFilterNode(ctx, {type: 'lowpass', frequency: 900}))
      .connect(gain)
      .connect(ctx.destination)
    osc.start()
    motor = {osc, gain}
  }
  // The razor is a thin, high whine that scrapes instead of bogging down.
  motor.osc.type = razor ? 'square' : 'sawtooth'
  const hum = razor ? (biting ? 330 : 270) : biting ? 88 : 120
  motor.gain.gain.setTargetAtTime(
    razor ? (biting ? 0.05 : 0.02) : biting ? 0.11 : 0.045,
    ctx.currentTime,
    0.02,
  )
  motor.osc.frequency.setTargetAtTime(hum, ctx.currentTime, 0.03)
}

export function playInhale(): void {
  const ctx = audioContext()
  if (!ctx) return
  ;[0, 0.45, 0.85].forEach((at, i) => {
    noise(ctx, ctx.currentTime + at, 0.22, 0.1 + i * 0.05, 900 + i * 500, 2400)
  })
}

export function playSneeze(): void {
  const ctx = audioContext()
  if (!ctx) return
  noise(ctx, ctx.currentTime, 0.38, 0.7, 3800, 500)
  tone(ctx, 340, ctx.currentTime, 0.2, 0.3, 'square', 120)
}

export function playSnore(): void {
  const ctx = audioContext()
  if (!ctx) return
  noise(ctx, ctx.currentTime, 0.7, 0.35, 220, 420)
  tone(ctx, 70, ctx.currentTime, 0.6, 0.12, 'sawtooth', 95)
}

export function playSnort(): void {
  const ctx = audioContext()
  if (!ctx) return
  noise(ctx, ctx.currentTime, 0.22, 0.6, 500, 1800)
  tone(ctx, 180, ctx.currentTime, 0.18, 0.2, 'square', 420)
}

export function playRing(): void {
  const ctx = audioContext()
  if (!ctx) return
  for (let i = 0; i < 8; i++)
    tone(
      ctx,
      i % 2 ? 1320 : 1050,
      ctx.currentTime + i * 0.07 + (i > 3 ? 0.16 : 0),
      0.08,
      0.1,
      'square',
    )
}

/** Half a conversation, heard through a wall. */
export function playMumble(): void {
  const ctx = audioContext()
  if (!ctx) return
  for (let i = 0; i < 5; i++) {
    const hz = 110 + Math.random() * 60
    tone(ctx, hz, ctx.currentTime + i * 0.14, 0.13, 0.16, 'triangle', hz * 0.85)
  }
}

export function playBeat(beat: number): void {
  const ctx = audioContext()
  if (!ctx) return
  if (beat % 2) noise(ctx, ctx.currentTime, 0.12, 0.35, 2600, 1500)
  else tone(ctx, 150, ctx.currentTime, 0.2, 0.45, 'sine', 45)
  const bass = [98, 98, 117, 131][beat % 4] ?? 98
  tone(ctx, bass, ctx.currentTime + 0.25, 0.18, 0.2, 'triangle')
  noise(ctx, ctx.currentTime + 0.25, 0.04, 0.2, 7000, 6000)
}

export function playBuzz(): void {
  const ctx = audioContext()
  if (!ctx) return
  for (let i = 0; i < 5; i++)
    tone(
      ctx,
      i % 2 ? 250 : 205,
      ctx.currentTime + i * 0.82,
      0.85,
      0.05,
      'sawtooth',
      i % 2 ? 205 : 250,
    )
}

export function playGiggle(): void {
  const ctx = audioContext()
  if (!ctx) return
  for (let i = 0; i < 5; i++)
    tone(
      ctx,
      560 - i * 35,
      ctx.currentTime + i * 0.15,
      0.1,
      0.16,
      'triangle',
      430 - i * 30,
    )
}

/** Short, breathy pants, the warning before a dog shakes. */
export function playPant(): void {
  const ctx = audioContext()
  if (!ctx) return
  for (let i = 0; i < 4; i++)
    noise(ctx, ctx.currentTime + i * 0.22, 0.12, 0.25, 1400, 700)
}

export function playShake(): void {
  const ctx = audioContext()
  if (!ctx) return
  noise(ctx, ctx.currentTime, 0.5, 0.5, 300, 2600)
  tone(ctx, 90, ctx.currentTime, 0.4, 0.15, 'sine', 60)
}

/** A phone notification, two quick pings. */
export function playPing(): void {
  const ctx = audioContext()
  if (!ctx) return
  tone(ctx, 1560, ctx.currentTime, 0.12, 0.12, 'sine')
  tone(ctx, 1960, ctx.currentTime + 0.12, 0.2, 0.12, 'sine')
}

export function playSqueal(): void {
  const ctx = audioContext()
  if (!ctx) return
  tone(ctx, 700, ctx.currentTime, 0.35, 0.16, 'triangle', 1300)
}

/** A knitting needle tick. */
export function playClick(): void {
  const ctx = audioContext()
  if (!ctx) return
  noise(ctx, ctx.currentTime, 0.025, 0.5, 3200, 2400)
}

/** A ball of wool landing on the floor. */
export function playPlop(): void {
  const ctx = audioContext()
  if (!ctx) return
  tone(ctx, 260, ctx.currentTime, 0.22, 0.3, 'sine', 90)
}

export function playReview(stars: number): void {
  const ctx = audioContext()
  if (!ctx) return
  const scale = [392, 494, 587, 784, 988]
  for (let i = 0; i < stars; i++)
    tone(
      ctx,
      scale[i] ?? 392,
      ctx.currentTime + i * 0.14,
      0.2,
      0.16,
      'triangle',
    )
  if (stars <= 2)
    tone(
      ctx,
      220,
      ctx.currentTime + stars * 0.14 + 0.1,
      0.6,
      0.2,
      'sawtooth',
      90,
    )
}

function noise(
  ctx: AudioContext,
  at: number,
  length: number,
  volume: number,
  from: number,
  to: number,
): void {
  const buffer = ctx.createBuffer(1, ctx.sampleRate * length, ctx.sampleRate)
  const data = buffer.getChannelData(0)
  for (let i = 0; i < data.length; i++)
    data[i] = (Math.random() * 2 - 1) * (1 - i / data.length)
  const source = new AudioBufferSourceNode(ctx, {buffer})
  const filter = new BiquadFilterNode(ctx, {type: 'bandpass', Q: 0.9})
  filter.frequency.setValueAtTime(from, at)
  filter.frequency.exponentialRampToValueAtTime(to, at + length)
  source
    .connect(filter)
    .connect(new GainNode(ctx, {gain: volume}))
    .connect(ctx.destination)
  source.start(at)
}

function tone(
  ctx: AudioContext,
  hz: number,
  at: number,
  length: number,
  volume: number,
  type: OscillatorType,
  slideTo = hz,
): void {
  const osc = new OscillatorNode(ctx, {type, frequency: hz})
  const gain = new GainNode(ctx, {gain: 0})
  osc.frequency.setValueAtTime(hz, at)
  osc.frequency.exponentialRampToValueAtTime(slideTo, at + length)
  gain.gain.setValueAtTime(volume, at)
  gain.gain.exponentialRampToValueAtTime(0.001, at + length)
  osc.connect(gain).connect(ctx.destination)
  osc.start(at)
  osc.stop(at + length)
}
