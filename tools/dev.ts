// The whole game on localhost, with Redis and Reddit faked and a few robot
// barbers already on the wall. `npm run dev:local`, then open /game.html.
import {readFile} from 'node:fs/promises'
import {createServer} from 'node:http'
import {extname, join, normalize} from 'node:path'
import {type Context, media, reddit, runWithContext} from '@devvit/web/server'
import {dbAddCut, dbExtendStreak, dbVote} from '../src/server/db.ts'
import {onReq} from '../src/server/server.ts'
import {fakeRedis} from '../src/server/test/fake.ts'
import {dailyCustomer, dayNumber} from '../src/shared/customer.ts'
import {scoreHaircut} from '../src/shared/hair.ts'
import {makeRng} from '../src/shared/rng.ts'

const Port = Number(process.env.PORT) || 4173
const Types: {[ext: string]: string} = {
  '.css': 'text/css',
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.mp3': 'audio/mpeg',
  '.png': 'image/png',
  '.woff2': 'font/woff2',
}

fakeRedis()
// The card is shown in the log by size only; nothing is uploaded locally.
Object.assign(media, {
  upload: async (opts: {url: string}) => {
    console.log(`card upload, ${opts.url.length} chars`)
    return {mediaId: 'dev', mediaUrl: 'https://example.com/card.png'}
  },
})
Object.assign(reddit, {
  submitComment: async (opts: {
    text?: string
    richtext?: {build(): string}
  }) => {
    console.log(opts.text ?? opts.richtext?.build())
    return {id: 't1_dev', distinguish: async () => {}, delete: async () => {}}
  },
  submitCustomPost: async () => ({url: `http://localhost:${Port}/splash.html`}),
})

const day = dayNumber(Date.now())
const {before, asked} = dailyCustomer(day)
const rng = makeRng(4)
for (let i = 1; i <= 14; i++) {
  // Robots range from careful to dangerous.
  const clumsy = i / 14
  const bite = rng() * 64
  const cut = asked.map((want, at) => {
    const grown = before[at] ?? 0
    const gouge = Math.abs(at - bite) < 7 * clumsy ? 0 : 1
    const lazy = at > 64 - 30 * clumsy * rng() ** 0.2 ? grown : want
    return Math.min(grown, (lazy + (rng() - 0.5) * 0.1 * clumsy) * gouge)
  })
  const safe = cut.map(reach => Math.max(0, reach))
  await dbAddCut(day, `t2_robot${i}`, {
    name: `robot_barber_${i}`,
    cut: safe,
    score: scoreHaircut(safe, asked, before),
  })
}
// A few regulars, so the wall has streak badges to show.
for (const [id, days] of [
  ['t2_robot3', 3],
  ['t2_robot7', 9],
] as const)
  for (let back = days - 1; back >= 0; back--)
    await dbExtendStreak(day - back, id)
await dbVote(day, 't2_robot1', 't2_robot13')
await dbVote(day, 't2_robot2', 't2_robot13')
await dbVote(day, 't2_robot3', 't2_robot11')

createServer((req, rsp) => {
  const path = (req.url ?? '/').split('?')[0] ?? '/'
  if (/^\/(api|internal)\//.test(path)) {
    void runWithContext(
      {postId: 't3_1', userId: 't2_you', username: 'you'} as unknown as Context,
      () => onReq(req, rsp),
    )
    return
  }
  const file = join('public', normalize(path))
  readFile(file).then(
    body => {
      rsp.writeHead(200, {'Content-Type': Types[extname(file)] ?? 'text/plain'})
      rsp.end(body)
    },
    () => {
      rsp.writeHead(404)
      rsp.end()
    },
  )
}).listen(Port, '127.0.0.1', () =>
  console.log(`http://localhost:${Port}/game.html`),
)
