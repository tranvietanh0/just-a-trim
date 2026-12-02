/** Deterministic PRNG (mulberry32) so every player gets the same daily orders. */
export type Rng = () => number

export function makeRng(seed: number): Rng {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export function range(rng: Rng, min: number, max: number): number {
  return min + rng() * (max - min)
}

export function shuffle<T>(rng: Rng, items: readonly T[]): T[] {
  return items
    .map(item => ({item, key: rng()}))
    .sort((a, b) => a.key - b.key)
    .map(({item}) => item)
}
