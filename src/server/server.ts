import {once} from 'node:events'
import type {IncomingMessage, ServerResponse} from 'node:http'
import type {
  PartialJsonValue,
  TriggerResponse,
  UiResponse,
} from '@devvit/web/shared'
import {
  type CutReq,
  type CutRsp,
  Endpoint,
  EndpointMethod,
  type ErrorRsp,
  type ShareReq,
  type ShareRsp,
  type ShopRsp,
  type VoteReq,
  type VoteRsp,
  type WallRsp,
} from '../shared/api.ts'
import {
  castVote,
  getShop,
  getWall,
  openShop,
  Refusal,
  repostShop,
  shareCut,
  submitCut,
} from './shop.ts'

type AnyRsp =
  | ShopRsp
  | CutRsp
  | WallRsp
  | VoteRsp
  | ShareRsp
  | UiResponse
  | TriggerResponse
  | ErrorRsp

/** A haircut is under 1 KB; anything bigger is not from the game. */
const MaxBody = 16_384

export async function onReq(
  reqMsg: IncomingMessage,
  rspMsg: ServerResponse,
): Promise<void> {
  try {
    await route(reqMsg, rspMsg)
  } catch (err) {
    if (err instanceof Refusal) {
      const {message: error, status} = err
      writeJson<ErrorRsp>(status, {error, status}, rspMsg)
      return
    }
    console.error(`server error; ${err instanceof Error ? err.stack : err}`)
    const error = 'The shop had a problem. Try again.'
    writeJson<ErrorRsp>(500, {error, status: 500}, rspMsg)
  }
}

async function route(
  reqMsg: IncomingMessage,
  rspMsg: ServerResponse,
): Promise<void> {
  const endpoint = reqMsg.url?.slice(1).split('?')[0] as Endpoint
  if (EndpointMethod[endpoint] !== reqMsg.method)
    throw new Refusal(404, 'not found')

  let rsp: AnyRsp
  switch (endpoint) {
    case Endpoint.Shop:
      rsp = await getShop()
      break
    case Endpoint.Cut:
      rsp = await submitCut(await readJson<CutReq>(reqMsg))
      break
    case Endpoint.Wall:
      rsp = await getWall()
      break
    case Endpoint.Vote:
      rsp = await castVote(await readJson<VoteReq>(reqMsg))
      break
    case Endpoint.Share:
      rsp = await shareCut(await readJson<ShareReq>(reqMsg))
      break
    case Endpoint.OnMenuNewPost: {
      const {url} = await repostShop()
      rsp = {navigateTo: url}
      break
    }
    case Endpoint.OnAppInstall:
    case Endpoint.OnDaily:
      await openShop()
      rsp = {}
      break
    default:
      endpoint satisfies never
      throw new Refusal(404, 'not found')
  }
  writeJson<PartialJsonValue>(200, rsp, rspMsg)
}

async function readJson<T>(reqMsg: IncomingMessage): Promise<T> {
  const chunks: Uint8Array[] = []
  let size = 0
  reqMsg.on('data', (chunk: Uint8Array) => {
    size += chunk.length
    if (size <= MaxBody) chunks.push(chunk)
  })
  await once(reqMsg, 'end')
  if (size > MaxBody) throw new Refusal(413, 'Too much hair.')
  let json: unknown
  try {
    json = JSON.parse(`${Buffer.concat(chunks)}`)
  } catch {
    throw new Refusal(400, 'bad request')
  }
  if (!json || typeof json !== 'object') throw new Refusal(400, 'bad request')
  return json as T
}

function writeJson<T extends PartialJsonValue>(
  status: number,
  json: Readonly<T>,
  rsp: ServerResponse,
): void {
  const body = JSON.stringify(json)
  const len = Buffer.byteLength(body)
  rsp.writeHead(status, {
    'Content-Length': len,
    'Content-Type': 'application/json',
  })
  rsp.end(body)
}
