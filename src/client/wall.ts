import type {ShopRsp, WallEntry, WallRsp} from '../shared/api.ts'
import type {Customer} from '../shared/customer.ts'
import {fetchWall, sendVote} from './fetch.ts'
import {$, portrait, reaction} from './page.ts'

const DayMs = 86_400_000

export async function showWall(
  customer: Customer,
  shop: ShopRsp,
): Promise<void> {
  $('wall-title').textContent = shop.open
    ? 'Who ruined it best?'
    : `${customer.name}’s wall`
  $('wall-note').textContent = 'Hanging the photos…'
  $('photos').replaceChildren()
  const rsp = await fetchWall()
  if (!rsp.ok) {
    $('wall-note').textContent = rsp.error
    return
  }
  render(customer, shop, rsp.data)
}

function render(customer: Customer, shop: ShopRsp, wall: WallRsp): void {
  $('wall-note').textContent = note(shop, wall)
  const canVote = shop.open && !!shop.mine
  $('photos').replaceChildren(
    ...wall.entries.map(entry => {
      const li = document.createElement('li')
      li.className = 'photo'
      li.classList.toggle('mine', entry.mine)
      const canvas = document.createElement('canvas')
      const name = document.createElement('span')
      name.className = 'who'
      name.textContent = entry.mine ? 'You' : entry.name
      const score = document.createElement('b')
      score.textContent = `${entry.score}%`
      li.append(canvas, name, score)
      if (entry.badges.length) li.append(badges(entry))
      if (!entry.mine && canVote)
        li.append(voteButton(customer, shop, wall, entry))
      else if (entry.votes) li.append(tally(entry.votes))
      return li
    }),
  )
  // Canvases only know their size once they are on the page.
  for (const [i, li] of [...$('photos').children].entries()) {
    const entry = wall.entries[i]
    const canvas = li.querySelector('canvas')
    if (entry && canvas)
      portrait(canvas, customer, entry.cut, {mood: reaction(entry.score)})
  }
}

function badges(entry: WallEntry): HTMLElement {
  const list = document.createElement('ul')
  list.className = 'badges'
  list.replaceChildren(
    ...entry.badges.map(({kind, label}) => {
      const li = document.createElement('li')
      li.className = `badge ${kind}`
      li.textContent = label
      return li
    }),
  )
  return list
}

function note(shop: ShopRsp, wall: WallRsp): string {
  if (!shop.open) return 'Voting has closed. There is a new customer today.'
  const hours = Math.ceil((DayMs - (Date.now() % DayMs)) / 3_600_000)
  const left = hours === 1 ? '1 hour' : `${hours} hours`
  if (wall.entries.length <= 1)
    return `You are first in today. Come back when others have had a go. The next customer arrives in ${left}.`
  return `Vote for the worst one. In ${left}, the next customer walks in and asks for exactly that.`
}

function tally(votes: number): HTMLElement {
  const el = document.createElement('span')
  el.className = 'tally'
  el.textContent = votes === 1 ? '1 vote' : `${votes} votes`
  return el
}

function voteButton(
  customer: Customer,
  shop: ShopRsp,
  wall: WallRsp,
  entry: WallEntry,
): HTMLButtonElement {
  const chosen = wall.votedFor === entry.id
  const button = document.createElement('button')
  button.type = 'button'
  button.setAttribute('aria-pressed', `${chosen}`)
  button.textContent = entry.votes ? `Worst · ${entry.votes}` : 'Worst'
  button.setAttribute('aria-label', `Vote ${entry.name}’s haircut the worst`)
  button.addEventListener('click', () => {
    if (chosen) return
    void vote(customer, shop, wall, entry)
  })
  return button
}

async function vote(
  customer: Customer,
  shop: ShopRsp,
  wall: WallRsp,
  entry: WallEntry,
): Promise<void> {
  // Show the vote at once, and put things back if the server says no.
  render(customer, shop, {
    ...wall,
    votedFor: entry.id,
    entries: wall.entries.map(e => ({
      ...e,
      votes:
        e.votes +
        (e.id === entry.id ? 1 : 0) -
        (e.id === wall.votedFor ? 1 : 0),
    })),
  })
  const rsp = await sendVote({id: entry.id})
  if (rsp.ok) return
  render(customer, shop, wall)
  $('wall-note').textContent = rsp.error
}
