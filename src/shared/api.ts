import type {Badge} from './badges.ts'
import type {Haircut} from './hair.ts'

/** Generic error detail for all responses. */
export type ErrorRsp = {error: string; status: number}

/** Yesterday's worst haircut, which today's customer has asked for. */
export type Request = {cut: Haircut; by: string; on: string}

export type MyCut = {cut: Haircut; score: number; shared: boolean}

export type ShopRsp = {
  day: number
  /** False once the next customer has arrived, which closes the voting. */
  open: boolean
  request: Request | null
  signedIn: boolean
  mine: MyCut | null
  players: number
  streak: number
}

export type CutReq = {cut: Haircut}
export type CutRsp = {
  score: number
  /** 1 is the best haircut of the day. */
  rank: number
  players: number
  streak: number
}

export type WallEntry = {
  id: string
  name: string
  cut: Haircut
  score: number
  votes: number
  mine: boolean
  badges: Badge[]
}
export type WallRsp = {
  entries: WallEntry[]
  players: number
  votedFor: string | null
}

export type VoteReq = {id: string}
export type VoteRsp = {votedFor: string}

/** The result card, a PNG data URL the client draws and the server uploads. */
export type ShareReq = {image?: string}
export type ShareRsp = {shared: true}

/** Size of the result card; the server refuses any other. */
export const Card = {width: 960, height: 480}

export type Endpoint = (typeof Endpoint)[keyof typeof Endpoint]
export const Endpoint = {
  Shop: 'api/shop',
  Cut: 'api/cut',
  Wall: 'api/wall',
  Vote: 'api/vote',
  Share: 'api/share',
  OnAppInstall: 'internal/on/app/install',
  OnDaily: 'internal/on/daily',
  OnMenuNewPost: 'internal/on/menu/new-post',
} as const

export const EndpointMethod = {
  [Endpoint.Shop]: 'GET',
  [Endpoint.Cut]: 'POST',
  [Endpoint.Wall]: 'GET',
  [Endpoint.Vote]: 'POST',
  [Endpoint.Share]: 'POST',
  [Endpoint.OnAppInstall]: 'POST',
  [Endpoint.OnDaily]: 'POST',
  [Endpoint.OnMenuNewPost]: 'POST',
} as const satisfies {[endpoint: string]: 'GET' | 'POST'}
