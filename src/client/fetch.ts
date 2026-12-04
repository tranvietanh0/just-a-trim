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

/** Either the answer or a sentence to show the player. */
export type Result<T> = {ok: true; data: T} | {ok: false; error: string}

async function call<T>(endpoint: Endpoint, body?: unknown): Promise<Result<T>> {
  try {
    const rsp = await fetch(`/${endpoint}`, {
      method: EndpointMethod[endpoint],
      headers: {
        Accept: 'application/json',
        ...(body ? {'Content-Type': 'application/json'} : {}),
      },
      ...(body ? {body: JSON.stringify(body)} : {}),
    })
    const json = (await rsp.json()) as T & Partial<ErrorRsp>
    if (rsp.ok) return {ok: true, data: json}
    return {ok: false, error: json.error ?? 'The shop had a problem.'}
  } catch (err) {
    console.error(err)
    return {ok: false, error: 'No connection to the shop. Try again.'}
  }
}

export const fetchShop = () => call<ShopRsp>(Endpoint.Shop)
export const fetchWall = () => call<WallRsp>(Endpoint.Wall)
export const sendCut = (req: CutReq) => call<CutRsp>(Endpoint.Cut, req)
export const sendVote = (req: VoteReq) => call<VoteRsp>(Endpoint.Vote, req)
export const sendShare = (req: ShareReq) => call<ShareRsp>(Endpoint.Share, req)
