import assert from 'node:assert/strict'
import {createServer, type Server} from 'node:http'
import type {AddressInfo} from 'node:net'
import {after, before, beforeEach, mock, test} from 'node:test'
import {type Context, media, reddit, runWithContext} from '@devvit/web/server'
import {
  Card,
  type CutRsp,
  Endpoint,
  type ErrorRsp,
  type ShopRsp,
  type VoteRsp,
  type WallRsp,
} from '../shared/api.ts'
import {dailyCustomer} from '../shared/customer.ts'
import type {Haircut} from '../shared/hair.ts'
import {onReq} from './server.ts'
import {fakeRedis} from './test/fake.ts'

const DayMs = 86_400_000
const DayOne = Date.UTC(2026, 11, 2, 12)

const store = fakeRedis()
const posts: {title: string; day: number}[] = []
type FakeComment = {
  id: string
  parent: string
  text: string
  images: string[]
  asUser: boolean
  sticky: boolean
}
const comments: FakeComment[] = []
let server: Server
let url: string
let failPosts = false
let failUploads = false
const uploads: string[] = []

before(async () => {
  Object.assign(reddit, {
    submitCustomPost: async (opts: {
      title: string
      postData: {day: number}
    }) => {
      if (failPosts) throw Error('reddit is down')
      posts.push({title: opts.title, day: opts.postData.day})
      return {id: 't3_1', url: 'https://example.com/post'}
    },
    submitComment: async (opts: {
      id: string
      text?: string
      richtext?: {build: () => string}
      runAs?: string
    }) => {
      const doc = opts.richtext?.build() ?? ''
      const comment: FakeComment = {
        id: `t1_${comments.length + 1}`,
        parent: opts.id,
        text: opts.text ?? doc,
        images: [...doc.matchAll(/"(https:\/\/media\/[^"]+)"/g)].map(
          m => m[1] ?? '',
        ),
        asUser: opts.runAs === 'USER',
        sticky: false,
      }
      comments.push(comment)
      return {
        id: comment.id,
        distinguish: async (sticky?: boolean) => {
          comment.sticky = !!sticky
        },
        delete: async () => {
          comments.splice(comments.indexOf(comment), 1)
        },
      }
    },
  })
  Object.assign(media, {
    upload: async (opts: {url: string}) => {
      if (failUploads) throw Error('uploads are down')
      uploads.push(opts.url)
      return {mediaId: 'm1', mediaUrl: `https://media/${uploads.length}`}
    },
  })
  server = createServer((req, rsp) => {
    const user = req.headers['x-user']
    const day = req.headers['x-day']
    void runWithContext(
      {
        postId: 't3_1',
        ...(user ? {userId: `t2_${user}`, username: `${user}`} : {}),
        ...(day ? {postData: {day: Number(day)}} : {}),
      } as unknown as Context,
      () => onReq(req, rsp),
    )
  })
  await new Promise<void>(done => {
    server.listen(0, '127.0.0.1', done)
  })
  url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
})

after(() => {
  server.close()
  mock.timers.reset()
})

beforeEach(() => {
  store.clear()
  posts.length = comments.length = 0
  failPosts = false
  failUploads = false
  uploads.length = 0
  setDay(1)
})

function setDay(day: number): void {
  mock.timers.reset()
  mock.timers.enable({apis: ['Date'], now: DayOne + (day - 1) * DayMs})
}

async function call<T>(
  endpoint: Endpoint,
  user?: string,
  body?: unknown,
  day?: number,
): Promise<{status: number; json: T & ErrorRsp}> {
  const isGet = endpoint === Endpoint.Shop || endpoint === Endpoint.Wall
  const rsp = await fetch(`${url}/${endpoint}`, {
    method: isGet ? 'GET' : 'POST',
    headers: {
      ...(user ? {'x-user': user} : {}),
      ...(day ? {'x-day': `${day}`} : {}),
    },
    ...(isGet ? {} : {body: JSON.stringify(body ?? {})}),
  })
  return {status: rsp.status, json: (await rsp.json()) as T & ErrorRsp}
}

const perfect = (day: number) => dailyCustomer(day).asked
const bald = (): Haircut => perfect(1).map(() => 0)

test('a perfect cut scores 100 on the server and only counts once', async () => {
  const first = await call<CutRsp>(Endpoint.Cut, 'ann', {cut: perfect(1)})
  assert.equal(first.status, 200)
  assert.ok(first.json.score >= 99)
  assert.equal(first.json.streak, 1)
  const second = await call(Endpoint.Cut, 'ann', {cut: bald()})
  assert.equal(second.status, 409)
  const shop = await call<ShopRsp>(Endpoint.Shop, 'ann')
  assert.ok((shop.json.mine?.score ?? 0) >= 99)
  assert.equal(shop.json.players, 1)
})

test('impossible haircuts and strangers are refused', async () => {
  const long = perfect(1).map(() => 2)
  for (const cut of [long, [1, 2], 'x', null, perfect(1).map(() => -1)])
    assert.equal((await call(Endpoint.Cut, 'ann', {cut})).status, 400)
  assert.equal((await call(Endpoint.Cut, undefined, {cut: bald()})).status, 401)
  assert.equal((await call(Endpoint.Cut, 'ann', null)).status, 400)
  const shop = await call<ShopRsp>(Endpoint.Shop)
  assert.equal(shop.json.signedIn, false)
  assert.equal(shop.json.players, 0)
})

test('ranks: best is 1', async () => {
  await call(Endpoint.Cut, 'bad', {cut: bald()})
  const good = await call<CutRsp>(Endpoint.Cut, 'good', {cut: perfect(1)})
  assert.deepEqual([good.json.rank, good.json.players], [1, 2])
})

test('votes: play first, not yourself, and one vote that can move', async () => {
  await call(Endpoint.Cut, 'ann', {cut: bald()})
  await call(Endpoint.Cut, 'bob', {cut: perfect(1)})
  const vote = (user: string, id: string) =>
    call<VoteRsp>(Endpoint.Vote, user, {id})
  assert.equal((await vote('cat', 't2_ann')).status, 403)
  assert.equal((await vote('ann', 't2_ann')).status, 400)
  assert.equal((await vote('ann', 't2_nobody')).status, 404)
  await call(Endpoint.Cut, 'cat', {cut: perfect(1)})
  await vote('cat', 't2_ann')
  await vote('cat', 't2_ann')
  await vote('cat', 't2_bob')
  const wall = await call<WallRsp>(Endpoint.Wall, 'cat')
  const votes = Object.fromEntries(
    wall.json.entries.map(e => [e.name, e.votes]),
  )
  assert.deepEqual(votes, {cat: 0, bob: 1, ann: 0})
  assert.equal(wall.json.votedFor, 't2_bob')
  assert.equal(wall.json.entries[0]?.mine, true)
})

test('today’s most voted disaster is tomorrow’s request', async () => {
  await call(Endpoint.OnDaily)
  await call(Endpoint.Cut, 'ann', {cut: bald()})
  await call(Endpoint.Cut, 'bob', {cut: perfect(1)})
  await call(Endpoint.Vote, 'bob', {id: 't2_ann'})
  setDay(2)
  await call(Endpoint.OnDaily)
  const {json} = await call<ShopRsp>(Endpoint.Shop, 'bob', undefined, 2)
  assert.equal(json.request?.by, 'ann')
  assert.equal(json.request?.on, dailyCustomer(1).name)
  assert.deepEqual(json.request?.cut, bald())
  assert.match(posts[1]?.title ?? '', /ann/)
  // Copying it is scored against that request, not the built-in style.
  const copy = await call<CutRsp>(Endpoint.Cut, 'bob', {cut: bald()}, 2)
  assert.equal(copy.json.score, 100)
  assert.equal(copy.json.streak, 2)
  // Yesterday's post still shows yesterday, with the voting closed.
  const old = await call<ShopRsp>(Endpoint.Shop, 'bob', undefined, 1)
  assert.deepEqual([old.json.day, old.json.open], [1, false])
  const late = await call(Endpoint.Vote, 'bob', {id: 't2_ann'}, 1)
  assert.equal(late.status, 409)
})

test('an untouched head is never the next request', async () => {
  await call(Endpoint.Cut, 'lazy', {cut: dailyCustomer(1).before})
  await call(Endpoint.Cut, 'bob', {cut: perfect(1)})
  await call(Endpoint.Vote, 'bob', {id: 't2_lazy'})
  setDay(2)
  await call(Endpoint.OnDaily)
  const {json} = await call<ShopRsp>(Endpoint.Shop, 'bob', undefined, 2)
  assert.equal(json.request, null)
})

test('one post a day, and a failed post can be retried', async () => {
  failPosts = true
  assert.equal((await call(Endpoint.OnDaily)).status, 500)
  failPosts = false
  await call(Endpoint.OnDaily)
  await call(Endpoint.OnDaily)
  await call(Endpoint.OnAppInstall)
  assert.equal(posts.length, 1)
  await call(Endpoint.OnMenuNewPost)
  assert.equal(posts.length, 2)
})

test('streaks break after a missed day', async () => {
  await call(Endpoint.Cut, 'ann', {cut: perfect(1)})
  setDay(3)
  assert.equal((await call<ShopRsp>(Endpoint.Shop, 'ann')).json.streak, 0)
  const back = await call<CutRsp>(Endpoint.Cut, 'ann', {cut: perfect(3)})
  assert.equal(back.json.streak, 1)
})

test('sharing comments once', async () => {
  assert.equal((await call(Endpoint.Share, 'ann', {})).status, 403)
  await call(Endpoint.Cut, 'ann', {cut: perfect(1)})
  await call(Endpoint.Share, 'ann', {})
  await call(Endpoint.Share, 'ann', {})
  const replies = comments.filter(c => c.asUser)
  assert.equal(replies.length, 1)
  assert.match(replies[0]?.text ?? '', /★★★★★/)
})

test('shared results reply under one stickied app comment', async () => {
  await call(Endpoint.Cut, 'ann', {cut: perfect(1)})
  await call(Endpoint.Cut, 'bob', {cut: bald()})
  await call(Endpoint.Share, 'ann', {})
  await call(Endpoint.Share, 'bob', {})
  const [thread, ...replies] = comments
  assert.deepEqual(
    {parent: thread?.parent, asUser: thread?.asUser, sticky: thread?.sticky},
    {parent: 't3_1', asUser: false, sticky: true},
  )
  assert.equal(replies.length, 2)
  for (const reply of replies) {
    assert.equal(reply.parent, thread?.id)
    assert.equal(reply.asUser, true)
  }
})

test('the wall crowns the best barber and the most wanted cut', async () => {
  await call(Endpoint.Cut, 'ann', {cut: bald()})
  await call(Endpoint.Cut, 'bob', {cut: perfect(1)})
  await call(Endpoint.Cut, 'cat', {cut: perfect(1).map(r => r / 2)})
  const badgesOf = async (user: string) => {
    const {json} = await call<WallRsp>(Endpoint.Wall, user)
    return Object.fromEntries(
      json.entries.map(e => [e.name, e.badges.map(b => b.label)]),
    )
  }
  // With no votes there is a barber of the day, and nobody is wanted.
  assert.deepEqual(await badgesOf('cat'), {
    cat: [],
    ann: [],
    bob: ['Barber of the day'],
  })
  await call(Endpoint.Vote, 'bob', {id: 't2_ann'})
  await call(Endpoint.Vote, 'cat', {id: 't2_ann'})
  assert.deepEqual(await badgesOf('cat'), {
    cat: [],
    ann: ['Most wanted'],
    bob: ['Barber of the day'],
  })
})

test('one cut can win both badges', async () => {
  await call(Endpoint.Cut, 'ann', {cut: perfect(1)})
  await call(Endpoint.Cut, 'bob', {cut: bald()})
  await call(Endpoint.Vote, 'bob', {id: 't2_ann'})
  const {json} = await call<WallRsp>(Endpoint.Wall, 'bob')
  const ann = json.entries.find(e => e.name === 'ann')
  assert.deepEqual(
    ann?.badges.map(b => b.kind),
    ['best', 'wanted'],
  )
})

test('a streak badge appears from three days in a row', async () => {
  const streakOf = async (wallDay: number) => {
    const {json} = await call<WallRsp>(Endpoint.Wall, 'ann', undefined, wallDay)
    return json.entries.flatMap(e => e.badges).find(b => b.kind === 'streak')
      ?.label
  }
  for (const day of [1, 2, 3, 4]) {
    setDay(day)
    await call(Endpoint.Cut, 'ann', {cut: perfect(day)})
  }
  // Old walls show the streak as it was on their day.
  assert.equal(await streakOf(2), undefined)
  assert.equal(await streakOf(3), '3-day streak')
  assert.equal(await streakOf(4), '4-day streak')
  // A missed day ends it, and the next cut starts again.
  setDay(6)
  await call(Endpoint.Cut, 'ann', {cut: perfect(6)})
  assert.equal(await streakOf(6), undefined)
})

test('weekend posts carry the theme in the title', async () => {
  // Day 1 is a Wednesday, so day 4 is Saturday and day 5 is Sunday.
  for (const day of [1, 4, 5]) {
    setDay(day)
    await call(Endpoint.OnDaily)
  }
  const titles = posts.map(p => p.title)
  assert.doesNotMatch(titles[0] ?? '', /Saturday|Sunday/)
  assert.match(titles[1] ?? '', /^Day 4: .* \(Speed Saturday\)$/)
  assert.match(titles[2] ?? '', /^Day 5: .* \(Fine-only Sunday\)$/)
})

test('404', async () => {
  assert.equal((await fetch(url)).status, 404)
  assert.equal((await fetch(`${url}/${Endpoint.Cut}`)).status, 404)
})

/** Just the header the server checks, which is all a card needs here. */
function fakePng(width: number, height: number): string {
  const png = Buffer.alloc(33)
  Buffer.from('89504e470d0a1a0a0000000d49484452', 'hex').copy(png)
  png.writeUInt32BE(width, 16)
  png.writeUInt32BE(height, 20)
  return `data:image/png;base64,${png.toString('base64')}`
}

test('the result card is uploaded and shown in the reply', async () => {
  await call(Endpoint.Cut, 'ann', {cut: perfect(1)})
  const image = fakePng(Card.width, Card.height)
  assert.equal((await call(Endpoint.Share, 'ann', {image})).status, 200)
  assert.deepEqual(uploads, [image])
  const reply = comments.find(c => c.asUser)
  assert.deepEqual(reply?.images, ['https://media/1'])
  assert.match(reply?.text ?? '', /★★★★★/)
})

test('a picture that is not a card is refused', async () => {
  await call(Endpoint.Cut, 'ann', {cut: perfect(1)})
  for (const image of [
    fakePng(Card.width + 1, Card.height),
    'data:image/jpeg;base64,AAAA',
    'https://example.com/cat.png',
  ])
    assert.equal((await call(Endpoint.Share, 'ann', {image})).status, 400)
  assert.equal(uploads.length, 0)
  assert.equal(comments.filter(c => c.asUser).length, 0)
})

test('a failed upload still posts the review', async () => {
  failUploads = true
  await call(Endpoint.Cut, 'ann', {cut: perfect(1)})
  const image = fakePng(Card.width, Card.height)
  assert.equal((await call(Endpoint.Share, 'ann', {image})).status, 200)
  const reply = comments.find(c => c.asUser)
  assert.deepEqual(reply?.images, [])
  assert.match(reply?.text ?? '', /★★★★★/)
})
