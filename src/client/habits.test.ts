import assert from 'node:assert/strict'
import {test} from 'node:test'
import {Routines} from './habits.ts'

test('every routine plays its cues inside its length and never produces a bad pose', () => {
  for (const [habit, routine] of Object.entries(Routines)) {
    for (const cue of routine.cues)
      assert.ok(
        cue.at >= 0 && cue.at <= routine.seconds,
        `${habit} cue at ${cue.at}`,
      )
    for (let t = 0; t <= routine.seconds; t += 0.05)
      for (const dir of [-1, 1]) {
        const {pose} = routine.move(t, dir)
        for (const value of [pose.x, pose.y, pose.tilt])
          assert.ok(Number.isFinite(value), `${habit} at ${t}`)
      }
  }
})

test('the new habits warn before they move', () => {
  for (const habit of ['shake', 'scroll', 'wriggle', 'knit'] as const) {
    const routine = Routines[habit]
    const warning = Math.min(...routine.cues.map(cue => cue.at))
    assert.ok(warning < routine.seconds / 2, `${habit} warns at ${warning}`)
    assert.ok(routine.cues.length >= 2, `${habit} has cues`)
  }
})
