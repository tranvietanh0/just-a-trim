import {redis} from '@devvit/web/server'
import type {Request, WallEntry} from '../shared/api.ts'
import type {Haircut} from '../shared/hair.ts'

/**
 * Everything here names players, so every key expires. Deleted accounts are
 * therefore gone from storage within 30 days without any bookkeeping.
 */
const KeepSeconds = 30 * 24 * 60 * 60

const WallMostVoted = 9
const WallWorst = 9
const WallBest = 6

/** A wall entry before the badges are awarded. */
type Bare = Omit<WallEntry, 'badges'>

type StoredCut = {name: string; cut: Haircut; score: number}

const keys = (day: number) => ({
  cuts: `day:${day}:cuts`,
  scores: `day:${day}:scores`,
  votes: `day:${day}:votes`,
  ballots: `day:${day}:ballots`,
  shared: `day:${day}:shared`,
  request: `day:${day}:request`,
  post: `day:${day}:post`,
})

export async function dbGetCut(
  day: number,
  userId: string,
): Promise<StoredCut | undefined> {
  const raw = await redis.hGet(keys(day).cuts, userId)
  return raw ? (JSON.parse(raw) as StoredCut) : undefined
}

/** False when this player already had their one go. */
export async function dbAddCut(
  day: number,
  userId: string,
  entry: StoredCut,
): Promise<boolean> {
  const k = keys(day)
  if (!(await redis.hSetNX(k.cuts, userId, JSON.stringify(entry)))) return false
  await redis.zAdd(k.scores, {member: userId, score: entry.score})
  await Promise.all([
    redis.expire(k.cuts, KeepSeconds),
    redis.expire(k.scores, KeepSeconds),
  ])
  return true
}

export async function dbCountPlayers(day: number): Promise<number> {
  return redis.zCard(keys(day).scores)
}

/** 1 is the best haircut of the day. */
export async function dbGetRank(day: number, userId: string): Promise<number> {
  const k = keys(day)
  const [fromWorst, players] = await Promise.all([
    redis.zRank(k.scores, userId),
    redis.zCard(k.scores),
  ])
  return fromWorst === undefined ? players : players - fromWorst
}

/** The infamous, the worst and the best, with the player's own cut first. */
export async function dbGetWall(
  day: number,
  userId: string | undefined,
): Promise<Bare[]> {
  const k = keys(day)
  const [voted, worst, best] = await Promise.all([
    redis.zRange(k.votes, 0, WallMostVoted - 1, {by: 'rank', reverse: true}),
    redis.zRange(k.scores, 0, WallWorst - 1, {by: 'rank'}),
    redis.zRange(k.scores, 0, WallBest - 1, {by: 'rank', reverse: true}),
  ])
  const ids = [
    ...new Set([
      ...(userId ? [userId] : []),
      ...voted.filter(v => v.score > 0).map(v => v.member),
      ...worst.map(v => v.member),
      ...best.map(v => v.member),
    ]),
  ]
  if (!ids.length) return []
  const raws = await redis.hMGet(k.cuts, ids)
  const votes = new Map(voted.map(v => [v.member, v.score]))
  return ids.flatMap((id, i) => {
    const raw = raws[i]
    if (!raw) return []
    const entry = JSON.parse(raw) as StoredCut
    return [{...entry, id, votes: votes.get(id) ?? 0, mine: id === userId}]
  })
}

export async function dbGetVote(
  day: number,
  userId: string,
): Promise<string | undefined> {
  return redis.hGet(keys(day).ballots, userId)
}

/** One vote each, and it can be moved until the day closes. */
export async function dbVote(
  day: number,
  userId: string,
  target: string,
): Promise<void> {
  const k = keys(day)
  const before = await redis.hGet(k.ballots, userId)
  if (before === target) return
  await redis.hSet(k.ballots, {[userId]: target})
  if (before) await redis.zIncrBy(k.votes, before, -1)
  await redis.zIncrBy(k.votes, target, 1)
  await Promise.all([
    redis.expire(k.ballots, KeepSeconds),
    redis.expire(k.votes, KeepSeconds),
  ])
}

/** Haircuts with votes, most infamous first. */
export async function dbGetInfamous(day: number): Promise<StoredCut[]> {
  const k = keys(day)
  const top = (
    await redis.zRange(k.votes, 0, 4, {by: 'rank', reverse: true})
  ).filter(v => v.score > 0)
  if (!top.length) return []
  const raws = await redis.hMGet(
    k.cuts,
    top.map(v => v.member),
  )
  return raws.flatMap(raw => (raw ? [JSON.parse(raw) as StoredCut] : []))
}

export async function dbGetRequest(day: number): Promise<Request | undefined> {
  const raw = await redis.get(keys(day).request)
  return raw ? (JSON.parse(raw) as Request) : undefined
}

export async function dbSetRequest(
  day: number,
  request: Request,
): Promise<void> {
  const {request: key} = keys(day)
  await redis.set(key, JSON.stringify(request))
  await redis.expire(key, KeepSeconds)
}

/** True for exactly one caller, who must then create the day's post. */
export async function dbClaimPost(day: number): Promise<boolean> {
  const {post} = keys(day)
  const won = await redis.hSetNX(post, 'id', 'pending')
  if (won) await redis.expire(post, KeepSeconds)
  return !!won
}

export async function dbReleasePost(day: number): Promise<void> {
  await redis.del(keys(day).post)
}

/** True the first time a player shares their result for the day. */
export async function dbClaimShare(
  day: number,
  userId: string,
): Promise<boolean> {
  const {shared} = keys(day)
  const won = await redis.hSetNX(shared, userId, '1')
  if (won) await redis.expire(shared, KeepSeconds)
  return !!won
}

export async function dbReleaseShare(
  day: number,
  userId: string,
): Promise<void> {
  await redis.hDel(keys(day).shared, [userId])
}

export async function dbHasShared(
  day: number,
  userId: string,
): Promise<boolean> {
  return !!(await redis.hGet(keys(day).shared, userId))
}

type Streak = {day: number; length: number}

async function readStreak(userId: string): Promise<Streak> {
  const raw = await redis.get(`streak:${userId}`)
  return raw ? (JSON.parse(raw) as Streak) : {day: 0, length: 0}
}

/** A streak survives until a whole day is missed. */
export async function dbGetStreak(
  today: number,
  userId: string,
): Promise<number> {
  const {day, length} = await readStreak(userId)
  return day >= today - 1 ? length : 0
}

export async function dbExtendStreak(
  today: number,
  userId: string,
): Promise<number> {
  const last = await readStreak(userId)
  if (last.day === today) return last.length
  const length = last.day === today - 1 ? last.length + 1 : 1
  const key = `streak:${userId}`
  await redis.set(key, JSON.stringify({day: today, length}))
  await redis.expire(key, KeepSeconds)
  return length
}

/**
 * Each player's streak as it stood on `day`. Only the latest run is stored,
 * so a run that has since ended is forgotten.
 */
export async function dbGetStreaksOn(
  day: number,
  userIds: readonly string[],
): Promise<Map<string, number>> {
  const runs = await Promise.all(userIds.map(readStreak))
  return new Map(
    userIds.map((id, i) => {
      const {day: last, length} = runs[i] ?? {day: 0, length: 0}
      const onThatDay = last >= day && day > last - length
      return [id, onThatDay ? length - (last - day) : 0]
    }),
  )
}

/**
 * The app's stickied comment under each post that shared results reply to.
 * Keyed by post, not day: a moderator can make a second post for the same day.
 * Names no player, so it is kept for as long as the post can be commented on.
 */
const Threads = 'threads'

export async function dbGetThread(
  postId: string,
): Promise<`t1_${string}` | undefined> {
  const id = await redis.hGet(Threads, postId)
  return id ? (id as `t1_${string}`) : undefined
}

/** False when another request already stored this post's thread. */
export async function dbClaimThread(
  postId: string,
  commentId: string,
): Promise<boolean> {
  return !!(await redis.hSetNX(Threads, postId, commentId))
}
