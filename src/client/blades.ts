import type {BladeName} from '../shared/weekend.ts'

export type Blade = {
  radius: number
  /** Strands lost in one frame before the customer notices. */
  ouch: number
  /** Cuts at the skin instead of where the blade touched the strand. */
  toSkin: boolean
}

export const Blades: {readonly [name in BladeName]: Blade} = {
  wide: {radius: 0.14, ouch: 45, toSkin: false},
  fine: {radius: 0.06, ouch: 45, toSkin: false},
  // Takes everything it touches, and the customer feels every strand of it.
  razor: {radius: 0.04, ouch: 8, toSkin: true},
}

export const BladeNames = Object.keys(Blades) as BladeName[]
