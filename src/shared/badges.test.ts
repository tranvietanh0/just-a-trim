import assert from 'node:assert/strict'
import {test} from 'node:test'
import {awardBadges} from './badges.ts'

const kinds = (badges: ReturnType<typeof awardBadges>, id: string) =>
  badges.get(id)?.map(b => b.kind)

test('the best score is the barber of the day, and ties share it', () => {
  const badges = awardBadges(
    [
      {id: 'a', score: 90, votes: 0},
      {id: 'b', score: 90, votes: 0},
      {id: 'c', score: 40, votes: 0},
    ],
    new Map(),
  )
  assert.deepEqual(kinds(badges, 'a'), ['best'])
  assert.deepEqual(kinds(badges, 'b'), ['best'])
  assert.deepEqual(kinds(badges, 'c'), [])
})

test('most wanted needs at least one vote', () => {
  const none = awardBadges([{id: 'a', score: 10, votes: 0}], new Map())
  assert.ok(!kinds(none, 'a')?.includes('wanted'))
  const some = awardBadges(
    [
      {id: 'a', score: 10, votes: 2},
      {id: 'b', score: 80, votes: 1},
    ],
    new Map(),
  )
  assert.deepEqual(kinds(some, 'a'), ['wanted'])
  assert.deepEqual(kinds(some, 'b'), ['best'])
})

test('a streak badge starts at three days and says how long', () => {
  const badges = awardBadges(
    [
      {id: 'a', score: 1, votes: 0},
      {id: 'b', score: 1, votes: 0},
      {id: 'c', score: 1, votes: 0},
    ],
    new Map([
      ['a', 2],
      ['b', 3],
      ['c', 12],
    ]),
  )
  assert.ok(!kinds(badges, 'a')?.includes('streak'))
  assert.equal(badges.get('b')?.at(-1)?.label, '3-day streak')
  assert.equal(badges.get('c')?.at(-1)?.label, '12-day streak')
})
