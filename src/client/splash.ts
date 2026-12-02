import {requestExpandedMode} from '@devvit/web/client'
import {dailyCustomer} from '../shared/customer.ts'
import {fetchShop} from './fetch.ts'
import {$, portrait} from './page.ts'

$('start').addEventListener('click', ev => requestExpandedMode(ev, 'game'))

async function init(): Promise<void> {
  const rsp = await fetchShop()
  if (!rsp.ok) {
    $('ask').textContent = rsp.error
    return
  }
  const {day, request, mine, players, open} = rsp.data
  const customer = dailyCustomer(day, request ?? undefined)
  $('day').textContent = `Day ${day}`
  $('name').textContent = customer.name
  $('ask').textContent = customer.ask
  $('style').textContent = customer.style
  $('start').textContent = mine
    ? open
      ? 'Vote for the worst'
      : 'See the wall'
    : `Cut ${customer.name}’s hair`
  $('players').textContent =
    players === 0
      ? 'Nobody has dared yet'
      : players === 1
        ? '1 haircut so far'
        : `${players} haircuts so far`
  portrait($('now'), customer, mine?.cut ?? customer.before, {zoom: 1})
  portrait($('photo'), customer, customer.asked)
}

void init()
