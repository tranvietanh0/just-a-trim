import {Card} from '../shared/api.ts'
import type {Customer} from '../shared/customer.ts'
import {growHair, type Haircut} from '../shared/hair.ts'
import {drawScene, type Scene} from './draw.ts'
import {context, PhotoFuzz, PhotoZoom, reaction, still} from './page.ts'

const Panel = 400
const Gap = (Card.width - 2 * Panel) / 3
const Top = Card.height - Panel - Gap / 2
const Blue = '#5B74D6'
const Paper = '#EEF2FF'

/**
 * What was asked for next to what the player cut, as a PNG data URL for the
 * shared comment. Undefined when the browser cannot export the canvas.
 */
export function card(
  customer: Customer,
  cut: Haircut,
  score: number,
): string | undefined {
  try {
    const canvas = document.createElement('canvas')
    canvas.width = Card.width
    canvas.height = Card.height
    const ctx = context(canvas)
    ctx.fillStyle = Blue
    ctx.fillRect(0, 0, Card.width, Card.height)
    panel(ctx, Gap, 'Asked for', customer, customer.asked, {})
    panel(ctx, 2 * Gap + Panel, `Got · ${score}%`, customer, cut, {
      mood: reaction(score),
    })
    return canvas.toDataURL('image/png')
  } catch (err) {
    console.error(err)
    return undefined
  }
}

function panel(
  ctx: CanvasRenderingContext2D,
  x: number,
  label: string,
  customer: Customer,
  cut: Haircut,
  extra: Partial<Scene>,
): void {
  const photo = document.createElement('canvas')
  photo.width = photo.height = Panel
  drawScene(context(photo), Panel, {
    ...still(customer, growHair(customer.seed, cut, PhotoFuzz)),
    zoom: PhotoZoom,
    ...extra,
  })
  ctx.fillStyle = Paper
  ctx.fillRect(x, Top, Panel, Panel)
  ctx.drawImage(photo, x, Top)
  ctx.fillStyle = 'white'
  ctx.font = 'bold 30px Grandstander, sans-serif'
  ctx.textAlign = 'center'
  ctx.fillText(label, x + Panel / 2, Top - 14)
}
