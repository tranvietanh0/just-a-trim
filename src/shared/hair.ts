import {makeRng, range} from './rng.ts'

export type Point = {x: number; y: number}

/**
 * A haircut is how far the hair reaches past the skull, sampled ear to ear over
 * the top of the head. It is small enough to store for every player, and any
 * haircut can be used as the reference photo for somebody else.
 */
export type Haircut = number[]

export const Bins = 64
export const Skull = {rx: 0.5, ry: 0.58}
/** Longest hair that still fits on screen. */
export const MaxReach = 0.95
/** Anything shorter than this is drawn as bare scalp. */
export const BaldReach = 0.02

const StrandCount = 1000
const EarAngle = (200 * Math.PI) / 180
const ScalpSweep = (220 * Math.PI) / 180
/** How far down the forehead the front row of roots sits. */
const HairlineDepth = 0.42
/** Distance between the points tested along a strand when cutting. */
const CutStep = 0.025

export type Strand = {
  bin: number
  /** 0 is the back row on the skull's edge, 1 is the front hairline. */
  row: number
  root: Point
  dir: Point
  /** Hair needed to get from the root to the skull's edge. */
  inset: number
  length: number
  phase: number
  shade: number
}

export type Texture = {curl: number; droop: number}

export function growHair(
  seed: number,
  cut: Readonly<Haircut>,
  fuzz: number,
): Strand[] {
  const rng = makeRng(seed)
  return Array.from({length: StrandCount}, (_, i) => {
    const u = (i + rng()) / StrandCount
    const row = rng()
    const angle = EarAngle - u * ScalpSweep
    const edge = {
      x: Skull.rx * Math.cos(angle),
      y: -Skull.ry * Math.sin(angle),
    }
    const inward = 1 - HairlineDepth * row * Math.max(0, Math.sin(angle))
    const root = {x: edge.x * inward, y: edge.y * inward}
    const inset = Math.hypot(edge.x, edge.y) * (1 - inward)
    const lean = Math.atan2(root.y - 0.1, root.x) + range(rng, -0.12, 0.12)
    const reach = reachAt(cut, u)
    return {
      bin: Math.min(Bins - 1, Math.floor(u * Bins)),
      row,
      root,
      dir: {x: Math.cos(lean), y: Math.sin(lean)},
      inset,
      length:
        reach < BaldReach
          ? 0
          : Math.max(0, reach + inset + range(rng, -fuzz, fuzz)),
      phase: range(rng, 0, Math.PI * 2),
      shade: Math.floor(rng() * 3),
    }
  }).sort((a, b) => a.row - b.row)
}

function reachAt(cut: Readonly<Haircut>, u: number): number {
  const at = Math.max(0, Math.min(Bins - 1, u * Bins - 0.5))
  const i = Math.floor(at)
  const a = cut[i] ?? 0
  const b = cut[i + 1] ?? a
  return a + (b - a) * (at - i)
}

/** Where a strand is, `s` along its length from the root. */
export function strandPoint(
  strand: Strand,
  texture: Texture,
  s: number,
  sway: number,
): Point {
  const {root, dir, phase} = strand
  const side =
    texture.curl * Math.sin(s * 16 + phase) * Math.min(1, s * 4) + sway * s * s
  return {
    x: root.x + dir.x * s - dir.y * side,
    y: root.y + dir.y * s + dir.x * side + texture.droop * s * s,
  }
}

export type Snip = {strand: Strand; from: number; to: number}

/**
 * Sweep a round blade from `a` to `b`. A strand is severed at the first place,
 * counting from its root, that the blade touches. With `toSkin` the whole
 * strand goes, as if shaved at the root.
 */
export function snip(
  strands: readonly Strand[],
  texture: Texture,
  a: Point,
  b: Point,
  radius: number,
  toSkin = false,
): Snip[] {
  const out: Snip[] = []
  for (const strand of strands) {
    for (let s = 0; s < strand.length; s += CutStep) {
      const p = strandPoint(strand, texture, s, 0)
      if (distanceToSegment(p, a, b) > radius) continue
      const from = toSkin ? 0 : s
      out.push({strand, from, to: strand.length})
      strand.length = from
      break
    }
  }
  return out
}

function distanceToSegment(p: Point, a: Point, b: Point): number {
  const dx = b.x - a.x
  const dy = b.y - a.y
  const len2 = dx * dx + dy * dy
  const t = len2
    ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / len2))
    : 0
  return Math.hypot(p.x - a.x - dx * t, p.y - a.y - dy * t)
}

export function measure(strands: readonly Strand[]): Haircut {
  const sum = Array.from({length: Bins}, () => 0)
  const count = Array.from({length: Bins}, () => 0)
  for (const {bin, length, inset} of strands) {
    sum[bin] = (sum[bin] ?? 0) + Math.max(0, length - inset)
    count[bin] = (count[bin] ?? 0) + 1
  }
  return sum.map((total, i) => total / (count[i] || 1))
}

/** Above 1, a rough trim to about the right size is not worth much. */
const Pickiness = 1.7

/** 0 for leaving the customer as they came in, 100 for a perfect match. */
export function scoreHaircut(
  got: Readonly<Haircut>,
  asked: Readonly<Haircut>,
  before: Readonly<Haircut>,
): number {
  const miss = (cut: Readonly<Haircut>) =>
    asked.reduce((sum, want, i) => sum + Math.abs((cut[i] ?? 0) - want), 0)
  const worst = miss(before) || 1
  return Math.round(100 * Math.max(0, 1 - miss(got) / worst) ** Pickiness)
}

/** Least average trim that makes a haircut a fair challenge to copy. */
const MinTrim = 0.15

export function isWorthAskingFor(
  cut: Readonly<Haircut>,
  before: Readonly<Haircut>,
): boolean {
  const trimmed = before.reduce(
    (sum, grown, i) => sum + Math.max(0, grown - (cut[i] ?? 0)),
    0,
  )
  return trimmed / before.length >= MinTrim
}

export function stars(score: number): number {
  if (score >= 88) return 5
  if (score >= 76) return 4
  if (score >= 60) return 3
  if (score >= 38) return 2
  return 1
}
