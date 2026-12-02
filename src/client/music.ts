// "Catchy Swing" by Doge, CC0: https://opengameart.org/content/catchy-swing
import {audioContext} from './sound.ts'

const Url = 'music/catchy-swing.mp3'
const Loud = 0.2
/** Under the clippers, so the player can still hear them bite. */
const Quiet = 0.07
/** How much faster the band plays when the clock runs out. */
const Rush = 0.12

let track: Promise<AudioBuffer | undefined> | undefined
let playing: {source: AudioBufferSourceNode; gain: GainNode} | undefined

/** Start the loop. Safe to call on every tap: it only ever starts once. */
export function startMusic(): void {
  const ctx = audioContext()
  if (!ctx || playing) return
  track ??= load(ctx)
  void track.then(buffer => {
    if (!buffer || playing || !audioContext()) return
    const source = new AudioBufferSourceNode(ctx, {buffer, loop: true})
    const gain = new GainNode(ctx, {gain: 0})
    source.connect(gain).connect(ctx.destination)
    source.start()
    gain.gain.setTargetAtTime(Loud, ctx.currentTime, 0.6)
    playing = {source, gain}
  })
}

export function stopMusic(): void {
  playing?.source.stop()
  playing = undefined
}

/** `hurry` runs from 0 to 1 over the last seconds of a cut. */
export function steerMusic(cutting: boolean, hurry: number): void {
  const ctx = audioContext()
  if (!playing || !ctx) return
  const now = ctx.currentTime
  playing.gain.gain.setTargetAtTime(cutting ? Quiet : Loud, now, 0.15)
  playing.source.playbackRate.setTargetAtTime(1 + Rush * hurry, now, 0.3)
}

async function load(ctx: AudioContext): Promise<AudioBuffer | undefined> {
  try {
    const rsp = await fetch(Url)
    if (!rsp.ok) throw Error(`HTTP ${rsp.status}`)
    return await ctx.decodeAudioData(await rsp.arrayBuffer())
  } catch (err) {
    // The game is fine without a band, but say so.
    console.warn('Background music unavailable:', err)
    return undefined
  }
}
