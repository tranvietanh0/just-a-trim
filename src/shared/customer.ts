import type {Request} from './api.ts'
import {Bins, type Haircut, MaxReach, type Texture} from './hair.ts'
import {makeRng, type Rng, range, shuffle} from './rng.ts'

export type Face = {
  skin: string
  blush: string
  jaw: number
  eyes: number
  nose: 'round' | 'long' | 'wide'
  extra: 'none' | 'glasses' | 'moustache' | 'freckles' | 'dog'
  hair: readonly [string, string, string]
  cape: string
}

/** What a customer does instead of sitting still. */
export type Habit =
  | 'sneeze'
  | 'nap'
  | 'phone'
  | 'dance'
  | 'fly'
  | 'giggle'
  | 'shake'
  | 'scroll'
  | 'wriggle'
  | 'knit'

export type Customer = {
  day: number
  name: string
  face: Face
  texture: Texture
  seed: number
  style: string
  ask: string
  before: Haircut
  asked: Haircut
  habit: Habit
  /** Seconds into the cut at which the customer starts to move. */
  acts: number[]
}

export const CutSeconds = 40

type Person = {name: string; habit: Habit; face: Face; texture: Texture}

const People: readonly Person[] = [
  {
    name: 'Gary',
    habit: 'sneeze',
    face: {
      skin: '#f6c9a0',
      blush: '#ef9a7d',
      jaw: 1.05,
      eyes: 0.1,
      nose: 'round',
      extra: 'moustache',
      hair: ['#ef7d2d', '#f79a4b', '#d9641a'],
      cape: '#e8433f',
    },
    texture: {curl: 0.02, droop: 0.06},
  },
  {
    name: 'Priya',
    habit: 'giggle',
    face: {
      skin: '#b9774a',
      blush: '#a25a36',
      jaw: 0.9,
      eyes: 0.115,
      nose: 'long',
      extra: 'none',
      hair: ['#4a3563', '#5f4680', '#38274d'],
      cape: '#ffc93c',
    },
    texture: {curl: 0.012, droop: 0.12},
  },
  {
    name: 'Big Dean',
    habit: 'phone',
    face: {
      skin: '#f2b79b',
      blush: '#e58b74',
      jaw: 1.18,
      eyes: 0.08,
      nose: 'wide',
      extra: 'freckles',
      hair: ['#f4c93a', '#ffe071', '#dba91d'],
      cape: '#2b8a7e',
    },
    texture: {curl: 0.03, droop: 0.04},
  },
  {
    name: 'Mabel',
    habit: 'nap',
    face: {
      skin: '#f9d9c3',
      blush: '#f2a9a0',
      jaw: 0.94,
      eyes: 0.105,
      nose: 'round',
      extra: 'glasses',
      hair: ['#f0609e', '#ff8bbb', '#d24282'],
      cape: '#3d5bd1',
    },
    texture: {curl: 0.045, droop: 0.05},
  },
  {
    name: 'Kofi',
    habit: 'dance',
    face: {
      skin: '#7c4a30',
      blush: '#693a24',
      jaw: 1,
      eyes: 0.11,
      nose: 'wide',
      extra: 'glasses',
      hair: ['#1f9e8a', '#3cc2ac', '#147a6a'],
      cape: '#ff8a3d',
    },
    texture: {curl: 0.05, droop: 0.02},
  },
  {
    name: 'Lars',
    habit: 'fly',
    face: {
      skin: '#fbdcc4',
      blush: '#f0a693',
      jaw: 0.88,
      eyes: 0.09,
      nose: 'long',
      extra: 'moustache',
      hair: ['#a5552f', '#c06d43', '#87401f'],
      cape: '#7a4fc4',
    },
    texture: {curl: 0.015, droop: 0.1},
  },
  {
    name: 'Biscuit',
    habit: 'shake',
    face: {
      skin: '#d9a066',
      blush: '#c98a55',
      jaw: 0.98,
      eyes: 0.095,
      nose: 'round',
      extra: 'dog',
      hair: ['#8a5a2b', '#b07a43', '#6b4220'],
      cape: '#6e56d1',
    },
    texture: {curl: 0.03, droop: 0.02},
  },
  {
    name: 'Chloe',
    habit: 'scroll',
    face: {
      skin: '#f7d2b4',
      blush: '#f09c8c',
      jaw: 0.96,
      eyes: 0.1,
      nose: 'long',
      extra: 'none',
      hair: ['#e0b45a', '#f1cf7f', '#b78d37'],
      cape: '#f06aa0',
    },
    texture: {curl: 0.02, droop: 0.09},
  },
  {
    name: 'Ollie',
    habit: 'wriggle',
    face: {
      skin: '#e9b48f',
      blush: '#e88f7a',
      jaw: 0.78,
      eyes: 0.13,
      nose: 'round',
      extra: 'freckles',
      hair: ['#7a4a2a', '#9a6638', '#5c3619'],
      cape: '#4ec47a',
    },
    texture: {curl: 0.06, droop: 0.01},
  },
  {
    name: 'Granny Ruth',
    habit: 'knit',
    face: {
      skin: '#e8c2a2',
      blush: '#dc9e8a',
      jaw: 0.92,
      eyes: 0.09,
      nose: 'long',
      extra: 'glasses',
      hair: ['#d9dde6', '#eef1f6', '#b3b9c6'],
      cape: '#9c3d8f',
    },
    texture: {curl: 0.04, droop: 0.07},
  },
]

/** `x` runs from -1 at the left ear to 1 at the right ear, 0 is the crown. */
type Style = {name: string; ask: string; reach: (x: number) => number}

const bump = (x: number, at: number, width: number) =>
  Math.exp(-(((x - at) / width) ** 2))

const Styles: readonly Style[] = [
  {
    name: 'The Mohawk',
    ask: 'My kids say I’m boring. Fix that.',
    reach: x => (Math.abs(x) < 0.2 ? 0.68 : 0.05),
  },
  {
    name: 'The Horns',
    ask: 'Two horns, please. It’s for a job interview.',
    reach: x => 0.07 + 0.6 * bump(Math.abs(x), 0.42, 0.13),
  },
  {
    name: 'The Divorce',
    ask: 'We split everything down the middle. Hair too.',
    reach: x => (x < 0 ? 0.05 : 0.58),
  },
  {
    name: 'The Mouse',
    ask: 'Round ears. Not a word to the lawyers.',
    reach: x =>
      0.06 +
      0.5 * Math.sqrt(Math.max(0, 1 - ((Math.abs(x) - 0.45) / 0.22) ** 2)),
  },
  {
    name: 'The Egg',
    ask: 'I want to look like an egg. Don’t ask.',
    reach: x => 0.06 + 0.64 * Math.max(0, 1 - Math.abs(x)) ** 1.3,
  },
  {
    name: 'The Crown',
    ask: 'Five points. I’m the king of my building.',
    reach: x => 0.14 + 0.44 * Math.abs(Math.cos(x * Math.PI * 2)) ** 1.5,
  },
  {
    name: 'The Landing Strip',
    ask: 'Like a mohawk, but the opposite.',
    reach: x => (Math.abs(x) < 0.24 ? 0.04 : 0.5),
  },
  {
    name: 'The Ramp',
    ask: 'My skateboard needs somewhere to go.',
    reach: x => 0.06 + 0.32 * (x + 1),
  },
  {
    name: 'The Sensible One',
    ask: 'Just a trim. Same all over. Easy, right?',
    reach: () => 0.24,
  },
  {
    name: 'The Shark',
    ask: 'One fin. I want the pool to myself.',
    reach: x => 0.06 + (x > -0.4 && x < 0.2 ? 1.1 * (x + 0.4) : 0),
  },
  {
    name: 'The Antenna',
    ask: 'The signal in my flat is terrible.',
    reach: x => (Math.abs(x) < 0.09 ? 0.76 : 0.08),
  },
  {
    name: 'The Spaniel',
    ask: 'My dog has ears like this and everyone loves him.',
    reach: x => (Math.abs(x) > 0.62 ? 0.6 : 0.09),
  },
  {
    name: 'The Castle',
    ask: 'Medieval, but professional.',
    reach: x => (Math.floor((x + 1) * 3.5) % 2 ? 0.14 : 0.48),
  },
  {
    name: 'The Volcano',
    ask: 'People say I have a temper. I want them warned.',
    reach: x => 0.06 + 0.66 * bump(x, 0, 0.42) - 0.5 * bump(x, 0, 0.13),
  },
  {
    name: 'The Stairs',
    ask: 'The lift is broken and I want to talk about it.',
    reach: x => 0.06 + 0.15 * Math.min(4, Math.floor((x + 1) * 2.5)),
  },
]

const DayMs = 86_400_000
const FirstDay = Date.UTC(2026, 11, 2)

export function dayNumber(now: number): number {
  return Math.floor((now - FirstDay) / DayMs) + 1
}

/** Midnight UTC at the start of a day. */
export function dayStart(day: number): number {
  return FirstDay + (day - 1) * DayMs
}

/** Players can set the next day's request, see `Request` in api.ts. */
export function dailyCustomer(day: number, request?: Request): Customer {
  const rng = makeRng(Math.imul(day, 0x9e3779b1) ^ 0x7a1c)
  const person = pickForDay(People, day, 11)
  const style = pickForDay(Styles, day, 23)
  const before = wildHair(rng)
  return {
    day,
    name: person.name,
    face: person.face,
    texture: person.texture,
    seed: Math.floor(rng() * 2 ** 31),
    style: request ? `the ${request.by}` : style.name,
    ask: request
      ? `I saw what ${request.by} did to ${request.on}. Give me that.`
      : style.ask,
    before,
    asked: before.map((grown, i) =>
      Math.min(
        grown,
        request
          ? (request.cut[i] ?? 0)
          : style.reach(((i + 0.5) / Bins) * 2 - 1),
      ),
    ),
    habit: person.habit,
    acts: [range(rng, 5, 11), range(rng, 17, 23), range(rng, 29, 34)],
  }
}

/** Walk a reshuffled deck, so nothing repeats until everything has been seen. */
function pickForDay<T>(items: readonly T[], day: number, salt: number): T {
  const index = Math.max(0, day - 1)
  const lap = Math.floor(index / items.length)
  const deal = (n: number) => shuffle(makeRng(salt + n * 101), items)
  const deck = deal(lap)
  // Do not open a new lap with the card that closed the last one. Only the
  // first two cards move, so the previous deck's last card is never affected.
  if (lap > 0 && deck[0] === deal(lap - 1).at(-1))
    deck.splice(0, 2, ...deck.slice(0, 2).reverse())
  const item = deck[index % items.length]
  if (!item) throw Error('empty deck')
  return item
}

function wildHair(rng: Rng): Haircut {
  const waves = [2, 3, 5, 8].map(freq => ({
    freq,
    amp: 0.07 / Math.sqrt(freq),
    phase: range(rng, 0, Math.PI * 2),
  }))
  return Array.from({length: Bins}, (_, i) => {
    const u = i / Bins
    let reach = 0.82
    for (const w of waves)
      reach += w.amp * Math.sin(u * w.freq * Math.PI * 2 + w.phase)
    return Math.min(MaxReach, reach)
  })
}
