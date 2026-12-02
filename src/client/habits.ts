import type {Habit} from '../shared/customer.ts'
import type {Point} from '../shared/hair.ts'
import type {Mood, Pose, Prop} from './draw.ts'
import {
  playBeat,
  playBuzz,
  playGiggle,
  playInhale,
  playMumble,
  playRing,
  playSneeze,
  playSnore,
  playSnort,
} from './sound.ts'

type Move = {
  /** Added to the customer's idle sway. */
  pose: Pose
  mood?: Mood
  prop?: Prop
  /** Something to stare at, in canvas space. */
  watch?: Point
}

type Routine = {
  seconds: number
  cues: readonly {at: number; play: () => void}[]
  /** `t` is seconds since it started, `dir` is the side it leans to. */
  move: (t: number, dir: number) => Move
}

const ease = (t: number) => {
  const x = Math.min(1, Math.max(0, t))
  return x * x * (3 - 2 * x)
}

/** Rises over `fade` seconds, holds, and falls again before `end`. */
const hold = (t: number, end: number, fade: number) =>
  ease(t / fade) * ease((end - t) / fade)

const InhaleSeconds = 1.3
const WakeAt = 3
const BeatSeconds = 0.5

/** Every routine gives a warning before the head really moves. */
export const Routines: {[habit in Habit]: Routine} = {
  sneeze: {
    seconds: InhaleSeconds + 0.5,
    cues: [
      {at: 0, play: playInhale},
      {at: InhaleSeconds, play: playSneeze},
    ],
    move(t, dir) {
      if (t < InhaleSeconds) {
        const full = t / InhaleSeconds
        return {
          mood: 'windup',
          pose: {
            x: Math.sin(t * 40) * 0.008 * full,
            y: -0.07 * full,
            tilt: -0.06 * full,
          },
        }
      }
      // Snap forward fast, recover slowly.
      const push = Math.sin(Math.PI * Math.sqrt((t - InhaleSeconds) / 0.5))
      return {
        mood: 'sneeze',
        pose: {x: push * 0.2 * dir, y: push * 0.2, tilt: push * 0.22 * dir},
      }
    },
  },
  nap: {
    seconds: WakeAt + 0.8,
    cues: [
      {at: 0.5, play: playSnore},
      {at: 1.8, play: playSnore},
      {at: WakeAt, play: playSnort},
    ],
    move(t, dir) {
      if (t < WakeAt) {
        const droop = ease(t / WakeAt)
        return {
          mood: 'asleep',
          pose: {
            x: droop * 0.12 * dir,
            y: droop * 0.17,
            tilt: droop * 0.4 * dir,
          },
          prop: {kind: 'zzz', side: dir, time: t},
        }
      }
      // Wide awake, all at once, and a little too high.
      const left = (1 - (t - WakeAt) / 0.8) ** 3
      return {
        mood: 'ouch',
        pose: {x: 0, y: -0.1 * left, tilt: -0.12 * left * dir},
      }
    },
  },
  phone: {
    seconds: 4.6,
    cues: [
      {at: 0, play: playRing},
      {at: 1.4, play: playMumble},
      {at: 2.5, play: playMumble},
      {at: 3.4, play: playMumble},
    ],
    move(t, dir) {
      const lean = hold(t - 0.7, 3.9, 0.45)
      const nod = lean * Math.sin(t * 7) * 0.025
      return {
        mood: lean > 0.8 && Math.sin(t * 17) > 0 ? 'talk' : 'calm',
        pose: {
          x: lean * 0.1 * dir,
          y: lean * 0.03 + nod,
          tilt: lean * 0.34 * dir,
        },
        prop: {
          kind: 'phone',
          side: dir,
          near: hold(t, 4.6, 0.6),
          ringing: t < 0.9,
        },
      }
    },
  },
  dance: {
    seconds: 4.5,
    cues: Array.from({length: 9}, (_, i) => ({
      at: i * BeatSeconds,
      play: () => playBeat(i),
    })),
    move(t, dir) {
      const beat = t / BeatSeconds
      const groove = hold(t, 4.5, 0.9)
      const side = Math.sin((beat * Math.PI) / 2) * dir
      return {
        mood: 'thrilled',
        pose: {
          x: groove * side * 0.13,
          y: groove * Math.abs(Math.sin(beat * Math.PI)) * 0.09,
          tilt: groove * side * 0.16,
        },
        prop: {kind: 'notes', time: t},
      }
    },
  },
  fly: {
    seconds: 4.4,
    cues: [{at: 0, play: playBuzz}],
    move(t, dir) {
      const here = hold(t, 4.4, 0.7)
      const at = {
        x: Math.sin(t * 2.6) * 0.95 * dir + (1 - here) * 1.6 * dir,
        y: 0.2 + Math.sin(t * 5.3) * 0.22 - (1 - here) * 0.8,
      }
      return {
        mood: 'calm',
        pose: {
          x: here * Math.sin(t * 2.6 - 0.35) * 0.15 * dir,
          y: here * Math.sin(t * 5.3 - 0.35) * 0.04,
          tilt: here * Math.sin(t * 2.6 - 0.35) * 0.2 * dir,
        },
        prop: {kind: 'fly', at, time: t},
        watch: at,
      }
    },
  },
  giggle: {
    seconds: 2.8,
    cues: [
      {at: 0.5, play: playGiggle},
      {at: 1.5, play: playGiggle},
    ],
    move(t, dir) {
      const shake = hold(t, 2.8, 0.9)
      return {
        mood: t < 0.5 ? 'talk' : 'thrilled',
        pose: {
          x: shake * Math.sin(t * 23) * 0.035,
          y: shake * (0.05 - Math.abs(Math.sin(t * 12)) * 0.09),
          tilt: shake * (0.14 * dir + Math.sin(t * 12) * 0.05),
        },
      }
    },
  },
}
