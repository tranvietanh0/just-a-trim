import assert from 'node:assert/strict'
import {test} from 'node:test'
import {CutSeconds, dailyCustomer} from './customer.ts'
import {
  Bins,
  growHair,
  measure,
  Skull,
  scoreHaircut,
  snip,
  stars,
  strandPoint,
} from './hair.ts'

const flat = (reach: number) => Array.from({length: Bins}, () => reach)
const straight = {curl: 0, droop: 0}

test('a grown haircut measures back as itself', () => {
  const {before, asked, seed} = dailyCustomer(3)
  for (const cut of [before, asked]) {
    const got = measure(growHair(seed, cut, 0))
    const drift = got.reduce((s, r, i) => s + Math.abs(r - (cut[i] ?? 0)), 0)
    assert.ok(drift / Bins < 0.03, `${drift / Bins}`)
  }
})

test('the blade severs hair where it touches and nowhere else', () => {
  const strands = growHair(1, flat(0.8), 0)
  const x = 0
  const y = -(Skull.ry + 0.4)
  const cuts = snip(strands, straight, {x, y}, {x, y}, 0.1)
  const got = measure(strands)
  assert.ok(cuts.length > 0)
  // The crown lost everything past the near edge of the blade.
  assert.ok(Math.abs((got[Bins / 2] ?? 0) - 0.3) < 0.08, `${got[Bins / 2]}`)
  // The ears were not touched.
  assert.ok(Math.abs((got[2] ?? 0) - 0.8) < 0.02)
  // Cutting the same place again removes nothing.
  assert.equal(snip(strands, straight, {x, y}, {x, y}, 0.09).length, 0)
})

test('score: untouched is 0, perfect is 100, bald is bad', () => {
  for (let day = 1; day <= 60; day++) {
    const {before, asked} = dailyCustomer(day)
    assert.equal(scoreHaircut(before, asked, before), 0)
    assert.equal(scoreHaircut(asked, asked, before), 100)
    const bald = scoreHaircut(flat(0), asked, before)
    assert.ok(stars(bald) <= 4, `day ${day} bald scores ${bald}`)
  }
})

test('every request can be cut from the hair the customer walked in with', () => {
  for (let day = 1; day <= 60; day++) {
    const c = dailyCustomer(day)
    assert.ok(c.asked.every((want, i) => want <= (c.before[i] ?? 0)))
    assert.ok(c.acts.every(t => t > 0 && t < CutSeconds - 5))
  }
})

test('same day, same customer; back to back days differ', () => {
  assert.deepEqual(dailyCustomer(5), dailyCustomer(5))
  for (let day = 1; day < 120; day++) {
    const today = dailyCustomer(day)
    const tomorrow = dailyCustomer(day + 1)
    assert.notEqual(today.style, tomorrow.style, `style, day ${day}`)
    assert.notEqual(today.name, tomorrow.name, `name, day ${day}`)
  }
})

test('the razor takes a touched strand right down to the skin', () => {
  const texture = {curl: 0, droop: 0}
  const grow = () => growHair(7, Array<number>(Bins).fill(0.7), 0)
  const clipped = grow()
  const shaved = grow()
  const target = clipped[0]
  const other = shaved[0]
  if (!target || !other) throw Error('no hair')
  const at = strandPoint(target, texture, 0.5, 0)
  const [snipped] = snip([target], texture, at, at, 0.03)
  const [razored] = snip([other], texture, at, at, 0.03, true)
  assert.ok(target.length > 0 && target.length < 0.7, 'clippers cut midway')
  assert.ok((snipped?.from ?? 0) > 0)
  assert.equal(other.length, 0)
  assert.equal(razored?.from, 0)
})
