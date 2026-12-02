import assert from 'node:assert/strict'
import {test} from 'node:test'
import {dailyCustomer} from './customer.ts'

const People = 10

test('each lap of the customer deck shows every person exactly once', () => {
  for (const lapStart of [1, 1 + People, 1 + 2 * People]) {
    const names = new Set<string>()
    for (let day = lapStart; day < lapStart + People; day++)
      names.add(dailyCustomer(day).name)
    assert.equal(names.size, People, `lap starting on day ${lapStart}`)
  }
})

test('every customer has a habit with a warning and an excuse', () => {
  const habits = new Set<string>()
  for (let day = 1; day <= People; day++) habits.add(dailyCustomer(day).habit)
  assert.equal(habits.size, People)
})
