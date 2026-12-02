import type {CutRsp, ShopRsp} from '../shared/api.ts'
import {
  type Customer,
  CutSeconds,
  dailyCustomer,
  dayNumber,
} from '../shared/customer.ts'
import {
  growHair,
  type Haircut,
  measure,
  type Point,
  type Strand,
  scoreHaircut,
  snip,
  stars,
  strandPoint,
} from '../shared/hair.ts'
import {review} from '../shared/review.ts'
import {
  drawScene,
  FloorY,
  type Fluff,
  fromHead,
  type Mood,
  type Pose,
  StillPose,
  toHead,
  View,
} from './draw.ts'
import {fetchShop, sendCut, sendShare} from './fetch.ts'
import {$, context, portrait, reaction, still} from './page.ts'
import {
  playInhale,
  playReview,
  playSneeze,
  setMotor,
  setMuted,
} from './sound.ts'
import {showWall} from './wall.ts'

const WindupSeconds = 1.3
const SneezeSeconds = 0.5
const OuchSeconds = 0.7
/** Strands lost in one frame before the customer notices. */
const OuchStrands = 45
const Blades = {wide: 0.14, fine: 0.06}
/** Fingers cover the blade, so on touch it floats above the fingertip. */
const TouchLift = 0.34
const MaxFluff = 420
const BeforeFuzz = 0.05

const chair = $<HTMLCanvasElement>('chair')
const chairCtx = context(chair)
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches

// The single-file preview has no server, so it plays any day with no wall.
const preview = location.protocol === 'file:'
let day =
  Number(new URLSearchParams(location.search).get('day')) ||
  dayNumber(Date.now())
let shop: ShopRsp | undefined
/** Only the first cut of the day counts. */
let practice = preview
/** The review on screen is for a cut that did not count. */
let practiced = false

let customer: Customer
let strands: Strand[]
let phase: 'waiting' | 'cutting' | 'done' = 'waiting'
let clock = 0
let pose: Pose = StillPose
let mood: Mood = 'calm'
let ouchUntil = 0
let sneezed = 0
let inhaled = 0
let exhaled = 0
let fluff: Fluff[] = []
let pointer: Point | undefined
let pressing = false
let lastLocal: Point | undefined
let blade: keyof typeof Blades = 'wide'
let lastFrame = 0

type Screen = 'door' | 'shop' | 'review' | 'wall'

function show(screen: Screen): void {
  for (const id of ['door', 'shop', 'review', 'wall'])
    $(id).hidden = id !== screen
  scrollTo(0, 0)
}

async function openShop(): Promise<void> {
  if (preview) {
    seat()
    return
  }
  show('door')
  $('door-note').textContent = 'Opening the shop…'
  $('knock').hidden = true
  const rsp = await fetchShop()
  if (!rsp.ok) {
    $('door-note').textContent = rsp.error
    $('knock').hidden = false
    return
  }
  shop = rsp.data
  day = shop.day
  practice = !!shop.mine || !shop.signedIn
  seat()
  if (shop.mine) {
    phase = 'done'
    showReview(shop.mine.score, shop.mine.cut)
  }
}

function seat(): void {
  customer = dailyCustomer(day, shop?.request ?? undefined)
  strands = growHair(customer.seed, customer.before, BeforeFuzz)
  phase = 'waiting'
  clock = 0
  pose = StillPose
  mood = 'calm'
  ouchUntil = 0
  sneezed = 0
  inhaled = 0
  exhaled = 0
  fluff = []
  pointer = undefined
  pressing = false
  lastLocal = undefined
  show('shop')
  $('day').textContent = `Day ${day}`
  $('name').textContent = customer.name
  $('ask').textContent = customer.ask
  $('style').textContent = customer.style
  showTime()
  resize()
  portrait($('photo'), customer, customer.asked)
}

function resize(): void {
  const size = Math.round(
    chair.clientWidth * Math.min(2.5, window.devicePixelRatio || 1),
  )
  if (!size || chair.width === size) return
  chair.width = size
  chair.height = size
}

function frame(now: number): void {
  const dt = Math.min(0.05, (now - lastFrame) / 1000)
  lastFrame = now
  if (phase === 'cutting') {
    clock += dt
    act()
    cut()
    showTime()
    if (clock >= CutSeconds) finish()
  }
  settleFluff(dt)
  if (!$('shop').hidden && customer) {
    const time = now / 1000
    drawScene(chairCtx, chair.width, {
      ...still(customer, strands),
      pose,
      mood,
      look: pointer ? toHead(pointer, pose) : {x: 0, y: 0},
      sway: calm ? 0 : Math.sin(time * 1.7) * 0.05 + pose.x * 0.9,
      fluff,
      tool:
        pointer && phase !== 'done'
          ? {at: pointer, radius: Blades[blade], on: pressing, time}
          : undefined,
    })
  }
  requestAnimationFrame(frame)
}

/** Work out what the customer is doing: idling, winding up, or sneezing. */
function act(): void {
  const next = customer.sneezes[sneezed]
  pose = {
    x: Math.sin(clock * 0.9) * 0.025,
    y: Math.sin(clock * 1.3) * 0.012,
    tilt: Math.sin(clock * 0.7) * 0.025,
  }
  mood = clock < ouchUntil ? 'ouch' : 'calm'
  if (next === undefined || clock < next - WindupSeconds) return
  if (clock < next) {
    if (inhaled <= sneezed) {
      inhaled = sneezed + 1
      playInhale()
    }
    const t = 1 - (next - clock) / WindupSeconds
    mood = 'windup'
    pose = {
      x: pose.x + Math.sin(clock * 40) * 0.008 * t,
      y: pose.y - 0.07 * t,
      tilt: pose.tilt - 0.06 * t,
    }
    return
  }
  const t = (clock - next) / SneezeSeconds
  if (t >= 1) {
    sneezed++
    return
  }
  if (exhaled <= sneezed) {
    exhaled = sneezed + 1
    playSneeze()
  }
  mood = 'sneeze'
  // Snap forward fast, recover slowly.
  const push = Math.sin(Math.PI * Math.sqrt(t))
  const dir = sneezed % 2 ? -1 : 1
  pose = {
    x: pose.x + push * 0.2 * dir,
    y: pose.y + push * 0.2,
    tilt: pose.tilt + push * 0.22 * dir,
  }
}

/** Runs every frame, so a moving head can drive itself into a still blade. */
function cut(): void {
  if (!pressing || !pointer) {
    lastLocal = undefined
    setMotor(false, false)
    return
  }
  const at = toHead(pointer, pose)
  const cuts = snip(
    strands,
    customer.texture,
    lastLocal ?? at,
    at,
    Blades[blade],
  )
  lastLocal = at
  setMotor(true, cuts.length > 0)
  if (cuts.length > OuchStrands) ouchUntil = clock + OuchSeconds
  for (const {strand, from, to} of cuts) {
    const size = to - from
    // Long offcuts break up, short ones are dust.
    if (size < 0.02 || Math.random() > 0.55) continue
    const p = fromHead(
      strandPoint(strand, customer.texture, (from + to) / 2, 0),
      pose,
    )
    fluff.push({
      x: p.x,
      y: p.y,
      vx: (Math.random() - 0.5) * 0.7,
      vy: -Math.random() * 0.6,
      angle: Math.atan2(strand.dir.y, strand.dir.x),
      spin: (Math.random() - 0.5) * 9,
      size: Math.min(0.26, size),
      color: customer.face.hair[strand.shade] ?? customer.face.hair[0],
    })
  }
  if (fluff.length > MaxFluff) fluff = fluff.slice(-MaxFluff)
}

function settleFluff(dt: number): void {
  for (const f of fluff) {
    const floor = FloorY - 0.12 * Math.abs(Math.sin(f.size * 97))
    if (f.y >= floor) continue
    f.vy += 3.2 * dt
    f.vx *= 1 - 1.5 * dt
    f.vy *= 1 - 1.1 * dt
    f.x += f.vx * dt
    f.y = Math.min(floor, f.y + f.vy * dt)
    f.angle += f.spin * dt
  }
}

function showTime(): void {
  const left = Math.max(0, CutSeconds - clock)
  $('time').textContent = `${Math.ceil(left)}`
  $('timer').style.setProperty('--left', `${(left / CutSeconds) * 100}%`)
  $('timer').classList.toggle('late', left <= 10)
}

function finish(): void {
  if (phase !== 'cutting') return
  phase = 'done'
  pressing = false
  setMotor(false, false)
  const cut = measure(strands)
  const score = scoreHaircut(cut, customer.asked, customer.before)
  playReview(stars(score))
  practiced = practice && !!shop?.mine
  // The real strands, so every nick survives into the photo.
  showReview(score, strands)
  if (!practice) void hangUp(cut)
}

function showReview(score: number, hair: Haircut | readonly Strand[]): void {
  show('review')
  portrait($('asked'), customer, customer.asked)
  portrait($('got'), customer, hair, {
    mood: reaction(score),
    answer: customer.asked,
  })
  const given = stars(score)
  $('score').textContent = `${score}%`
  $('stars').setAttribute('aria-label', `${given} out of 5 stars`)
  $('stars').replaceChildren(
    ...Array.from({length: 5}, (_, i) => {
      const star = document.createElement('i')
      star.textContent = '★'
      star.className = i < given ? 'on' : ''
      star.style.setProperty('--i', `${i}`)
      return star
    }),
  )
  $('quote').textContent = review(customer, score)
  $('by').textContent = `${customer.name}, asked for ${customer.style}`
  showStanding()
}

/** The line and buttons under the review depend on whether the cut counted. */
function showStanding(placed?: CutRsp): void {
  const mine = shop?.mine
  $('next').hidden = !preview
  $('to-wall').hidden = preview
  $('share').hidden = !mine || practiced
  $<HTMLButtonElement>('share').disabled = !!mine?.shared
  $('share').textContent = mine?.shared ? 'Posted' : 'Post to comments'
  $('again').textContent = preview ? 'Try again' : 'Practise'
  $('standing').textContent = placed ? standing(placed) : status()
}

function status(): string {
  if (preview) return ''
  if (practiced)
    return 'That was practice. Your first cut is the one on the wall.'
  if (shop?.mine) return 'Your cut is on the wall.'
  return shop?.signedIn ? '' : 'Log in to hang your cuts on the wall.'
}

function standing({rank, players, streak}: CutRsp): string {
  const place =
    players === 1
      ? 'First haircut of the day'
      : rank === players
        ? `Worst of ${players} so far. The wall awaits`
        : `Number ${rank} of ${players} so far`
  return streak > 1 ? `${place}. ${streak} days in a row.` : `${place}.`
}

/** Save the cut that counts. It can be retried until the server has it. */
async function hangUp(cut: Haircut): Promise<void> {
  practice = true
  $('standing').textContent = 'Hanging your photo…'
  $('retry').hidden = true
  $('again').hidden = $('to-wall').hidden = true
  const rsp = await sendCut({cut})
  if (!rsp.ok) {
    $('standing').textContent = rsp.error
    $('retry').hidden = false
    $('retry').onclick = () => void hangUp(cut)
    return
  }
  $('again').hidden = false
  if (shop) shop.mine = {cut, score: rsp.data.score, shared: false}
  $('score').textContent = `${rsp.data.score}%`
  showStanding(rsp.data)
}

function track(ev: PointerEvent): void {
  const box = chair.getBoundingClientRect()
  const lift = ev.pointerType === 'touch' ? TouchLift : 0
  pointer = {
    x: View.left + ((ev.clientX - box.left) / box.width) * View.size,
    y: View.top + ((ev.clientY - box.top) / box.height) * View.size - lift,
  }
}

chair.addEventListener('pointerdown', ev => {
  if (phase === 'done') return
  chair.setPointerCapture(ev.pointerId)
  track(ev)
  pressing = true
  lastLocal = undefined
  if (phase === 'waiting') phase = 'cutting'
})

chair.addEventListener('pointermove', track)

for (const type of ['pointerup', 'pointercancel'] as const)
  chair.addEventListener(type, ev => {
    pressing = false
    if (ev.pointerType === 'touch') pointer = undefined
  })

chair.addEventListener('pointerleave', () => {
  if (!pressing) pointer = undefined
})

for (const size of ['wide', 'fine'] as const)
  $(size).addEventListener('click', () => {
    blade = size
    $('wide').setAttribute('aria-pressed', `${size === 'wide'}`)
    $('fine').setAttribute('aria-pressed', `${size === 'fine'}`)
  })

$('finish').addEventListener('click', finish)
$('again').addEventListener('click', seat)
$('knock').addEventListener('click', () => void openShop())
$('to-wall').addEventListener('click', () => {
  if (!shop) return
  show('wall')
  void showWall(customer, shop)
})
$('back').addEventListener('click', () => {
  if (!shop?.mine) {
    seat()
    return
  }
  practiced = false
  showReview(shop.mine.score, shop.mine.cut)
})
$('share').addEventListener('click', () => void share())

async function share(): Promise<void> {
  const button = $<HTMLButtonElement>('share')
  button.disabled = true
  button.textContent = 'Posting…'
  const rsp = await sendShare()
  if (rsp.ok && shop?.mine) shop.mine.shared = true
  showStanding()
  if (!rsp.ok) $('standing').textContent = rsp.error
}
$('next').addEventListener('click', () => {
  day++
  seat()
})

$('mute').addEventListener('click', () => {
  const off = $('mute').getAttribute('aria-pressed') !== 'true'
  $('mute').setAttribute('aria-pressed', `${off}`)
  $('mute').textContent = off ? 'Sound off' : 'Sound on'
  setMuted(off)
})

new ResizeObserver(resize).observe(chair)
void openShop()
requestAnimationFrame(now => {
  lastFrame = now
  frame(now)
})
