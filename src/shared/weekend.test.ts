import assert from 'node:assert/strict'
import {test} from 'node:test'
import {CutSeconds, dayNumber} from './customer.ts'
import {cutSecondsFor, isBladeAllowed, themeFor, themeTag} from './weekend.ts'

/** Day 1 is Wednesday 2 December 2026, so 5 is Saturday and 6 is Sunday. */
const dayOf = (iso: string) => dayNumber(Date.parse(iso))

test('Saturday is the 20 second Speed Saturday', () => {
  const saturday = dayOf('2026-12-05T00:00:00Z')
  assert.equal(saturday, 4)
  assert.equal(themeFor(saturday)?.name, 'Speed Saturday')
  assert.equal(cutSecondsFor(saturday), 20)
  assert.ok(isBladeAllowed(saturday, 'wide'))
})

test('Sunday takes the wide blade away', () => {
  const sunday = dayOf('2026-12-06T23:59:59Z')
  assert.equal(themeFor(sunday)?.name, 'Fine-only Sunday')
  assert.equal(cutSecondsFor(sunday), CutSeconds)
  assert.ok(!isBladeAllowed(sunday, 'wide'))
  assert.ok(isBladeAllowed(sunday, 'fine'))
  assert.ok(isBladeAllowed(sunday, 'razor'))
})

test('weekdays have no theme and the usual rules', () => {
  for (const iso of [
    '2026-12-02',
    '2026-12-03',
    '2026-12-04',
    '2026-12-07',
    '2026-12-08',
  ]) {
    const day = dayOf(`${iso}T12:00:00Z`)
    assert.equal(themeFor(day), undefined, iso)
    assert.equal(cutSecondsFor(day), CutSeconds)
    assert.ok(isBladeAllowed(day, 'wide'))
    assert.equal(themeTag(day), '')
  }
})

test('the theme repeats every week and ends at midnight UTC', () => {
  const saturday = dayOf('2026-12-05T12:00:00Z')
  assert.equal(themeFor(saturday + 7)?.name, 'Speed Saturday')
  assert.equal(themeFor(saturday + 14)?.name, 'Speed Saturday')
  assert.equal(themeFor(saturday + 1)?.name, 'Fine-only Sunday')
  assert.equal(themeFor(saturday + 2), undefined)
  assert.equal(themeTag(saturday), ' (Speed Saturday)')
})
