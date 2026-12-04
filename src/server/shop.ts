import {RichTextBuilder} from '@devvit/shared-types/richtext/RichTextBuilder.js'
import {context, media, reddit} from '@devvit/web/server'
import type {
  CutReq,
  CutRsp,
  Request,
  ShareReq,
  ShareRsp,
  ShopRsp,
  VoteReq,
  VoteRsp,
  WallRsp,
} from '../shared/api.ts'
import {Card} from '../shared/api.ts'
import {awardBadges} from '../shared/badges.ts'
import {type Customer, dailyCustomer, dayNumber} from '../shared/customer.ts'
import {
  Bins,
  type Haircut,
  isWorthAskingFor,
  MaxReach,
  scoreHaircut,
} from '../shared/hair.ts'
import {brag} from '../shared/review.ts'
import {themeTag} from '../shared/weekend.ts'
import {
  dbAddCut,
  dbClaimPost,
  dbClaimShare,
  dbClaimThread,
  dbCountPlayers,
  dbExtendStreak,
  dbGetCut,
  dbGetInfamous,
  dbGetRank,
  dbGetRequest,
  dbGetStreak,
  dbGetStreaksOn,
  dbGetThread,
  dbGetVote,
  dbGetWall,
  dbHasShared,
  dbReleasePost,
  dbReleaseShare,
  dbSetRequest,
  dbVote,
} from './db.ts'

/** A problem to explain to the player, not a bug. */
export class Refusal extends Error {
  readonly status: number
  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

/** Strand noise lets hair measure slightly longer than it was grown. */
const GrowthSlack = 0.06

const today = () => dayNumber(Date.now())

/** Each post belongs to one day, so old posts keep their own customer. */
function postDay(): number {
  const day = context.postData?.day
  return typeof day === 'number' ? day : today()
}

function player(): {id: string; name: string} {
  const {userId, username} = context
  if (!userId || !username) throw new Refusal(401, 'Log in to play for real.')
  return {id: userId, name: username}
}

async function customerOf(day: number): Promise<Customer> {
  return dailyCustomer(day, (await dbGetRequest(day)) ?? undefined)
}

export async function getShop(): Promise<ShopRsp> {
  const day = postDay()
  const {userId} = context
  const [request, players, cut, shared, streak] = await Promise.all([
    dbGetRequest(day),
    dbCountPlayers(day),
    userId ? dbGetCut(day, userId) : undefined,
    userId ? dbHasShared(day, userId) : false,
    userId ? dbGetStreak(today(), userId) : 0,
  ])
  return {
    day,
    open: day === today(),
    request: request ?? null,
    signedIn: !!userId,
    mine: cut ? {cut: cut.cut, score: cut.score, shared} : null,
    players,
    streak,
  }
}

export async function submitCut(req: CutReq): Promise<CutRsp> {
  const day = postDay()
  const {id, name} = player()
  const customer = await customerOf(day)
  const cut = checkCut(req.cut, customer.before)
  const score = scoreHaircut(cut, customer.asked, customer.before)
  if (!(await dbAddCut(day, id, {name, cut, score})))
    throw new Refusal(409, 'You already cut this customer’s hair.')
  const streak =
    day === today()
      ? await dbExtendStreak(day, id)
      : await dbGetStreak(today(), id)
  const [rank, players] = await Promise.all([
    dbGetRank(day, id),
    dbCountPlayers(day),
  ])
  return {score, rank, players, streak}
}

function checkCut(cut: unknown, before: Readonly<Haircut>): Haircut {
  if (!Array.isArray(cut) || cut.length !== Bins)
    throw new Refusal(400, 'That is not a haircut.')
  return cut.map((reach: unknown, i) => {
    const most = Math.min(MaxReach, before[i] ?? 0) + GrowthSlack
    if (typeof reach !== 'number' || !(reach >= 0 && reach <= most))
      throw new Refusal(400, 'Hair does not grow back.')
    return Math.round(reach * 1000) / 1000
  })
}

export async function getWall(): Promise<WallRsp> {
  const day = postDay()
  const {userId} = context
  const [entries, players, votedFor] = await Promise.all([
    dbGetWall(day, userId),
    dbCountPlayers(day),
    userId ? dbGetVote(day, userId) : undefined,
  ])
  const streaks = await dbGetStreaksOn(
    day,
    entries.map(e => e.id),
  )
  const badges = awardBadges(entries, streaks)
  return {
    entries: entries.map(e => ({...e, badges: badges.get(e.id) ?? []})),
    players,
    votedFor: votedFor ?? null,
  }
}

export async function castVote(req: VoteReq): Promise<VoteRsp> {
  const day = postDay()
  const {id} = player()
  if (day !== today()) throw new Refusal(409, 'Voting closed at midnight UTC.')
  if (req.id === id) throw new Refusal(400, 'You cannot vote for yourself.')
  const [mine, target] = await Promise.all([
    dbGetCut(day, id),
    dbGetCut(day, `${req.id}`),
  ])
  if (!mine) throw new Refusal(403, 'Cut some hair first.')
  if (!target) throw new Refusal(404, 'That haircut is gone.')
  await dbVote(day, id, req.id)
  return {votedFor: req.id}
}

/** Comments as the player, only ever from their own tap on Share. */
export async function shareCut(req: ShareReq): Promise<ShareRsp> {
  const day = postDay()
  const {id} = player()
  const {postId} = context
  if (!postId) throw Error('no post to comment on')
  const image = req.image === undefined ? undefined : checkCard(req.image)
  const mine = await dbGetCut(day, id)
  if (!mine) throw new Refusal(403, 'Cut some hair first.')
  if (!(await dbClaimShare(day, id))) return {shared: true}
  try {
    await reddit.submitComment({
      id: await shareThread(postId),
      richtext: await result(brag(await customerOf(day), mine.score), image),
      runAs: 'USER',
    })
  } catch (err) {
    await dbReleaseShare(day, id)
    throw err
  }
  return {shared: true}
}

/** Open the shop for the day. Safe to call twice; only one post is made. */
export async function openShop(): Promise<{url: string} | undefined> {
  const day = today()
  if (!(await dbClaimPost(day))) return
  try {
    const request = await chooseRequest(day)
    if (request) await dbSetRequest(day, request)
    return await postShop(day)
  } catch (err) {
    await dbReleasePost(day)
    throw err
  }
}

/** Another post for the same day, for moderators who want one. */
export async function repostShop(): Promise<{url: string}> {
  return (await openShop()) ?? postShop(today())
}

async function postShop(day: number): Promise<{url: string}> {
  const customer = await customerOf(day)
  const post = await reddit.submitCustomPost({
    title: `Day ${day}: ${customer.name} wants ${customer.style}${themeTag(day)}`,
    postData: {day},
    styles: {backgroundColor: '#5B74D6FF', backgroundColorDark: '#5B74D6FF'},
    textFallback: {
      text: `${customer.name} has sat down and asked for ${customer.style}. Open this post in the Reddit app or on reddit.com to pick up the clippers.`,
    },
  })
  try {
    await shareThread(post.id)
  } catch (err) {
    // The post is up either way; the first Share makes the thread instead.
    console.error(`share thread for ${post.id} failed; ${err}`)
  }
  return {url: post.url}
}

const PngSignature = '89504e470d0a1a0a'
const PngPrefix = 'data:image/png;base64,'
/** Far above a real card, which is a few hundred KB at most. */
const MaxCardBytes = 2_000_000

/**
 * The card must be a PNG of exactly the size the game draws. The player can
 * still send any picture of that size; it is posted as them, like any image
 * they could attach to a comment themselves.
 */
export function checkCard(image: string): string {
  if (!image.startsWith(PngPrefix) || image.length > MaxCardBytes * 1.4)
    throw new Refusal(400, 'That picture is not a result card.')
  const png = Buffer.from(image.slice(PngPrefix.length), 'base64')
  if (
    png.length > MaxCardBytes ||
    png.length < 24 ||
    png.subarray(0, 8).toString('hex') !== PngSignature ||
    png.readUInt32BE(16) !== Card.width ||
    png.readUInt32BE(20) !== Card.height
  )
    throw new Refusal(400, 'That picture is not a result card.')
  return image
}

/** The shared result: the review, then the card when it uploads. */
async function result(
  text: string,
  image: string | undefined,
): Promise<RichTextBuilder> {
  const doc = new RichTextBuilder()
  for (const line of text.split('\n\n'))
    doc.paragraph(p => {
      p.text({text: line})
    })
  if (!image) return doc
  try {
    const {mediaUrl} = await media.upload({url: image, type: 'image'})
    doc.image({mediaUrl})
  } catch (err) {
    // The review alone still beats failing the player's tap.
    console.error(`card upload failed; ${err}`)
  }
  return doc
}

const ThreadText =
  'Results from the chair. Tap "Post to comments" after your cut to add yours here.'

/**
 * The one stickied app comment per post that every shared result replies to,
 * so results never pile up as top-level comments. Made once per post.
 */
async function shareThread(postId: `t3_${string}`): Promise<`t1_${string}`> {
  const known = await dbGetThread(postId)
  if (known) return known
  const comment = await reddit.submitComment({id: postId, text: ThreadText})
  await comment.distinguish(true)
  if (await dbClaimThread(postId, comment.id)) return comment.id
  // Another request made the thread first: keep theirs, drop ours.
  await comment.delete()
  const winner = await dbGetThread(postId)
  if (!winner) throw Error(`share thread for ${postId} vanished`)
  return winner
}

/** Yesterday's most voted disaster that is still a challenge to copy. */
async function chooseRequest(day: number): Promise<Request | undefined> {
  const before = dailyCustomer(day).before
  const worst = (await dbGetInfamous(day - 1)).find(entry =>
    isWorthAskingFor(entry.cut, before),
  )
  if (!worst) return
  return {cut: worst.cut, by: worst.name, on: dailyCustomer(day - 1).name}
}
