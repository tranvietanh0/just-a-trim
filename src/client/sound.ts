/** Tiny synthesized sounds, so there are no audio files to load. */
let audio: AudioContext | undefined
let muted = false
let motor: {osc: OscillatorNode; gain: GainNode} | undefined

export function setMuted(next: boolean): void {
  muted = next
  if (muted) setMotor(false, false)
}

/** Browsers only allow audio after a tap, so call this from a pointer event. */
function ready(): AudioContext | undefined {
  if (muted) return
  audio ??= new AudioContext()
  if (audio.state === 'suspended') void audio.resume()
  return audio
}

/** The clippers hum, and bog down when they bite into hair. */
export function setMotor(on: boolean, biting: boolean): void {
  if (!on) {
    if (motor && audio)
      motor.gain.gain.setTargetAtTime(0, audio.currentTime, 0.03)
    return
  }
  const ctx = ready()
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
  motor.gain.gain.setTargetAtTime(biting ? 0.11 : 0.045, ctx.currentTime, 0.02)
  motor.osc.frequency.setTargetAtTime(biting ? 88 : 120, ctx.currentTime, 0.03)
}

export function playInhale(): void {
  const ctx = ready()
  if (!ctx) return
  ;[0, 0.45, 0.85].forEach((at, i) => {
    noise(ctx, ctx.currentTime + at, 0.22, 0.1 + i * 0.05, 900 + i * 500, 2400)
  })
}

export function playSneeze(): void {
  const ctx = ready()
  if (!ctx) return
  noise(ctx, ctx.currentTime, 0.38, 0.7, 3800, 500)
  tone(ctx, 340, ctx.currentTime, 0.2, 0.3, 'square', 120)
}

export function playReview(stars: number): void {
  const ctx = ready()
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
