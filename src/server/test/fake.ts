import {redis} from '@devvit/web/server'

/** Swap the Redis calls the game makes for an in-memory copy. */
export function fakeRedis(): {clear: () => void} {
  const strings = new Map<string, string>()
  const hashes = new Map<string, Map<string, string>>()
  const sorted = new Map<string, Map<string, number>>()

  const open = <V>(store: Map<string, Map<string, V>>, key: string) => {
    const found = store.get(key) ?? new Map<string, V>()
    store.set(key, found)
    return found
  }
  const ranked = (key: string) =>
    [...open(sorted, key)]
      .map(([member, score]) => ({member, score}))
      .sort((a, b) => a.score - b.score || (a.member < b.member ? -1 : 1))

  Object.assign(redis, {
    get: async (key: string) => strings.get(key),
    set: async (key: string, value: string) => {
      strings.set(key, value)
      return 'OK'
    },
    del: async (...keys: string[]) => {
      for (const key of keys)
        for (const store of [strings, hashes, sorted]) store.delete(key)
    },
    expire: async () => {},
    hGet: async (key: string, field: string) => open(hashes, key).get(field),
    hMGet: async (key: string, fields: string[]) =>
      fields.map(field => open(hashes, key).get(field) ?? null),
    hSet: async (key: string, values: {[field: string]: string}) => {
      for (const [field, value] of Object.entries(values))
        open(hashes, key).set(field, value)
      return 1
    },
    hSetNX: async (key: string, field: string, value: string) => {
      if (open(hashes, key).has(field)) return 0
      open(hashes, key).set(field, value)
      return 1
    },
    hDel: async (key: string, fields: string[]) => {
      for (const field of fields) open(hashes, key).delete(field)
      return fields.length
    },
    zAdd: async (
      key: string,
      ...members: {member: string; score: number}[]
    ) => {
      for (const {member, score} of members)
        open(sorted, key).set(member, score)
      return members.length
    },
    zCard: async (key: string) => open(sorted, key).size,
    zRank: async (key: string, member: string) => {
      const at = ranked(key).findIndex(entry => entry.member === member)
      return at < 0 ? undefined : at
    },
    zIncrBy: async (key: string, member: string, by: number) => {
      const score = (open(sorted, key).get(member) ?? 0) + by
      open(sorted, key).set(member, score)
      return score
    },
    zRange: async (
      key: string,
      start: number,
      stop: number,
      options?: {reverse?: boolean},
    ) => {
      const all = ranked(key)
      if (options?.reverse) all.reverse()
      return all.slice(start, stop + 1)
    },
  })

  return {
    clear() {
      for (const store of [strings, hashes, sorted]) store.clear()
    },
  }
}
