import type {Customer} from '../shared/customer.ts'
import {growHair, type Haircut, type Strand, stars} from '../shared/hair.ts'
import {drawScene, type Mood, type Scene, StillPose} from './draw.ts'

export const PhotoFuzz = 0.015
export const PhotoZoom = 1.22

export const $ = <T extends HTMLElement>(id: string): T => {
  const el = document.getElementById(id)
  if (!el) throw Error(`missing #${id}`)
  return el as T
}

export function context(canvas: HTMLCanvasElement): CanvasRenderingContext2D {
  const ctx = canvas.getContext('2d')
  if (!ctx) throw Error('no 2d context')
  return ctx
}

export function still(customer: Customer, strands: readonly Strand[]): Scene {
  return {
    customer,
    strands,
    pose: StillPose,
    mood: 'calm',
    look: {x: 0, y: 0},
    sway: 0,
    fluff: [],
    prop: undefined,
    tool: undefined,
    answer: undefined,
    zoom: 1,
  }
}

export function reaction(score: number): Mood {
  const given = stars(score)
  return given >= 4 ? 'thrilled' : given === 3 ? 'calm' : 'horror'
}

/** Draw a still of the customer, wearing any haircut or their own strands. */
export function portrait(
  canvas: HTMLCanvasElement,
  customer: Customer,
  hair: Haircut | readonly Strand[],
  extra: Partial<Scene> = {},
): void {
  const size = Math.round(
    (canvas.clientWidth || 120) * Math.min(3, window.devicePixelRatio || 1),
  )
  canvas.width = canvas.height = size
  const strands =
    typeof hair[0] === 'object'
      ? (hair as readonly Strand[])
      : growHair(customer.seed, hair as Haircut, PhotoFuzz)
  drawScene(context(canvas), size, {
    ...still(customer, strands),
    zoom: PhotoZoom,
    ...extra,
  })
}
