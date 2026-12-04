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
  type BladeName,
  cutSecondsFor,
  isBladeAllowed,
  themeFor,
} from '../shared/weekend.ts'
import {BladeNames, Blades} from './blades.ts'
import {card} from './card.ts'
import {
  drawScene,
  FloorY,
  type Fluff,
  fromHead,
  type Mood,
  type Pose,
  type Prop,
  StillPose,
  toHead,
  View,
} from './draw.ts'
import {fetchShop, sendCut, sendShare} from './fetch.ts'
import {Routines} from './habits.ts'
import {startMusic, steerMusic, stopMusic} from './music.ts'
import {$, context, portrait, reaction, still} from './page.ts'
import {playReview, setMotor, setMuted} from './sound.ts'
import {showWall} from './wall.ts'

const OuchSeconds = 0.7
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
/** How many of today's routines are over, and the next sound in this one. */
let acted = 0
let cue = 0
let prop: Prop | undefined
let watching: Point | undefined
let fluff: Fluff[] = []
let pointer: Point | undefined
let pressing = false
let lastLocal: Point | undefined
let blade: BladeName = 'wide'
let cutSeconds = cutSecondsFor(day)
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
  cutSeconds = cutSecondsFor(day)
  const daily = dailyCustomer(day, shop?.request ?? undefined)
  // The routines are timed for the usual cut, so a short day squeezes them.
  const squeeze = cutSeconds / CutSeconds
  customer = {...daily, acts: daily.acts.map(at => at * squeeze)}
  strands = growHair(customer.seed, customer.before, BeforeFuzz)
  phase = 'waiting'
  clock = 0
  pose = StillPose
  mood = 'calm'
  ouchUntil = 0
  acted = 0
  cue = 0
  prop = undefined
  watching = undefined
  fluff = []
  pointer = undefined
  pressing = false
  lastLocal = undefined
  show('shop')
  showTheme()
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
    if (clock >= cutSeconds) finish()
  }
  steerMusic(
    phase === 'cutting' && pressing,
    phase === 'cutting' ? Math.max(0, (clock - cutSeconds + 10) / 10) : 0,
  )
  settleFluff(dt)
  if (!$('shop').hidden && customer) {
    const time = now / 1000
    const focus = watching ?? pointer
    drawScene(chairCtx, chair.width, {
      ...still(customer, strands),
      pose,
      mood,
      look: focus ? toHead(focus, pose) : {x: 0, y: 0},
      sway: calm ? 0 : Math.sin(time * 1.7) * 0.05 + pose.x * 0.9,
      fluff,
      prop,
      tool:
        pointer && phase !== 'done'
          ? {at: pointer, radius: Blades[blade].radius, on: pressing, time}
          : undefined,
    })
  }
  requestAnimationFrame(frame)
}

/** Work out what the customer is doing: idling, or halfway through a habit. */
function act(): void {
  pose = {
    x: Math.sin(clock * 0.9) * 0.025,
    y: Math.sin(clock * 1.3) * 0.012,
    tilt: Math.sin(clock * 0.7) * 0.025,
  }
  mood = clock < ouchUntil ? 'ouch' : 'calm'
  prop = watching = undefined
  const start = customer.acts[acted]
  if (start === undefined || clock < start) return
  const routine = Routines[customer.habit]
  const t = clock - start
  if (t >= routine.seconds) {
    acted++
    cue = 0
    return
  }
  for (
    let next = routine.cues[cue];
    next && t >= next.at;
    next = routine.cues[cue]
  ) {
    next.play()
    cue++
  }
  const move = routine.move(t, acted % 2 ? -1 : 1)
  pose = {
    x: pose.x + move.pose.x,
    y: pose.y + move.pose.y,
    tilt: pose.tilt + move.pose.tilt,
  }
  // A nick still hurts in the middle of a phone call.
  if (mood === 'calm') mood = move.mood ?? 'calm'
  prop = move.prop
  watching = move.watch
}

/** Runs every frame, so a moving head can drive itself into a still blade. */
function cut(): void {
  if (!pressing || !pointer) {
    lastLocal = undefined
    setMotor(false, false)
    return
  }
  const tool = Blades[blade]
  const at = toHead(pointer, pose)
  const cuts = snip(
    strands,
    customer.texture,
    lastLocal ?? at,
    at,
    tool.radius,
    tool.toSkin,
  )
  lastLocal = at
  setMotor(true, cuts.length > 0, blade === 'razor')
  if (cuts.length > tool.ouch) ouchUntil = clock + OuchSeconds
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
  const left = Math.max(0, cutSeconds - clock)
  $('time').textContent = `${Math.ceil(left)}`
  $('timer').style.setProperty('--left', `${(left / cutSeconds) * 100}%`)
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

function pickBlade(next: BladeName): void {
  blade = next
  for (const name of BladeNames)
    $(name).setAttribute('aria-pressed', `${name === next}`)
}

for (const name of BladeNames)
  $(name).addEventListener('click', () => pickBlade(name))

/** Announce the weekend rule, and lock away any blade it bans. */
function showTheme(): void {
  const theme = themeFor(day)
  $('theme').hidden = !theme
  $('theme').textContent = theme ? `${theme.name}: ${theme.rule}` : ''
  for (const name of BladeNames)
    $<HTMLButtonElement>(name).disabled = !isBladeAllowed(day, name)
  pickBlade(isBladeAllowed(day, blade) ? blade : 'fine')
}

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
  const image = shop?.mine
    ? card(customer, shop.mine.cut, shop.mine.score)
    : undefined
  const rsp = await sendShare({image})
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
  if (off) stopMusic()
  else startMusic()
})

// The first tap anywhere starts the band; later taps do nothing.
document.addEventListener('pointerdown', startMusic)
new ResizeObserver(resize).observe(chair)
void openShop()
requestAnimationFrame(now => {
  lastFrame = now
  frame(now)
})
