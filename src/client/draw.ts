import type {Customer, Face} from '../shared/customer.ts'
import {
  Bins,
  type Haircut,
  type Point,
  Skull,
  type Strand,
  strandPoint,
  type Texture,
} from '../shared/hair.ts'

type Ctx = CanvasRenderingContext2D

/** The canvas shows this square of the world. */
export const View = {left: -1.5, top: -1.62, size: 3}
export const HeadCenter: Point = {x: 0, y: 0.32}
export const FloorY = 1.36

const Ink = '#1f1a33'
const InkWidth = 0.032
const StrandWidth = 0.03
const Tau = Math.PI * 2
const BackRows = 0.3

export type Mood =
  | 'calm'
  | 'windup'
  | 'sneeze'
  | 'asleep'
  | 'talk'
  | 'ouch'
  | 'thrilled'
  | 'horror'
/** `side` is -1 or 1, for the customer's left or right on screen. */
export type Prop =
  | {kind: 'zzz'; side: number; time: number}
  | {kind: 'phone'; side: number; near: number; ringing: boolean}
  | {kind: 'notes'; time: number}
  | {kind: 'fly'; at: Point; time: number}
  | {kind: 'drops'; side: number; time: number}
  | {kind: 'screen'; near: number}
  | {kind: 'yarn'; side: number; fall: number}
export type Pose = {x: number; y: number; tilt: number}
export type Fluff = {
  x: number
  y: number
  vx: number
  vy: number
  angle: number
  spin: number
  size: number
  color: string
}
export type Tool = {at: Point; radius: number; on: boolean; time: number}

export type Scene = {
  customer: Customer
  strands: readonly Strand[]
  pose: Pose
  mood: Mood
  /** Where the customer is looking, relative to the head. */
  look: Point
  sway: number
  fluff: readonly Fluff[]
  prop: Prop | undefined
  tool: Tool | undefined
  /** Outline of what was asked for, shown at the end. */
  answer: Haircut | undefined
  zoom: number
}

export const StillPose: Pose = {x: 0, y: 0, tilt: 0}

export function drawScene(ctx: Ctx, size: number, scene: Scene): void {
  const {customer, pose} = scene
  // Zooming in keeps the shoulders on the bottom edge.
  const k = (size / View.size) * scene.zoom
  ctx.setTransform(k, 0, 0, k, size / 2, size - (View.top + View.size) * k)
  ctx.clearRect(-9, -9, 18, 18)
  ctx.lineJoin = 'round'
  ctx.lineCap = 'round'

  drawCape(ctx, customer.face)

  ctx.save()
  ctx.translate(HeadCenter.x + pose.x, HeadCenter.y + pose.y)
  ctx.rotate(pose.tilt)
  const back = scene.strands.filter(s => s.row < BackRows)
  const front = scene.strands.filter(s => s.row >= BackRows)
  drawHair(ctx, back, customer, scene.sway)
  drawHead(ctx, customer.face)
  drawStubble(ctx, scene.strands, customer.face)
  drawFace(ctx, customer.face, scene.mood, scene.look)
  drawHair(ctx, front, customer, scene.sway)
  // Floppy ears hang over the hair, or the mop would hide them.
  if (customer.face.extra === 'dog') drawDogEars(ctx, customer.face, scene.mood)
  if (scene.answer) drawAnswer(ctx, scene.answer)
  ctx.restore()

  for (const f of scene.fluff) drawFluff(ctx, f)
  if (scene.prop) drawProp(ctx, scene.prop, pose)
  if (scene.tool) drawClippers(ctx, scene.tool)
}

/** Head-local position of a point on the canvas, undoing the current pose. */
export function toHead(p: Point, pose: Pose): Point {
  const x = p.x - HeadCenter.x - pose.x
  const y = p.y - HeadCenter.y - pose.y
  const cos = Math.cos(-pose.tilt)
  const sin = Math.sin(-pose.tilt)
  return {x: x * cos - y * sin, y: x * sin + y * cos}
}

export function fromHead(p: Point, pose: Pose): Point {
  const cos = Math.cos(pose.tilt)
  const sin = Math.sin(pose.tilt)
  return {
    x: HeadCenter.x + pose.x + p.x * cos - p.y * sin,
    y: HeadCenter.y + pose.y + p.x * sin + p.y * cos,
  }
}

function drawHair(
  ctx: Ctx,
  strands: readonly Strand[],
  customer: Customer,
  sway: number,
): void {
  // One fat ink pass under the colour gives the whole mop a single outline.
  strokeStrands(
    ctx,
    strands,
    customer.texture,
    sway,
    Ink,
    StrandWidth + InkWidth * 1.7,
  )
  customer.face.hair.forEach((color, shade) => {
    strokeStrands(
      ctx,
      strands.filter(s => s.shade === shade),
      customer.texture,
      sway,
      color,
      StrandWidth,
    )
  })
}

function strokeStrands(
  ctx: Ctx,
  strands: readonly Strand[],
  texture: Texture,
  sway: number,
  color: string,
  width: number,
): void {
  ctx.beginPath()
  for (const strand of strands) {
    if (strand.length <= 0) continue
    const steps = Math.max(1, Math.ceil(strand.length / 0.14))
    ctx.moveTo(strand.root.x, strand.root.y)
    for (let i = 1; i <= steps; i++) {
      const p = strandPoint(strand, texture, (strand.length * i) / steps, sway)
      ctx.lineTo(p.x, p.y)
    }
  }
  ctx.strokeStyle = color
  ctx.lineWidth = width
  ctx.stroke()
}

/** Dots where hair used to be. */
function drawStubble(ctx: Ctx, strands: readonly Strand[], face: Face): void {
  ctx.beginPath()
  for (const {length, root, row} of strands) {
    if (length > 0 || row < 0.12) continue
    ctx.moveTo(root.x, root.y)
    ctx.lineTo(root.x, root.y + 0.001)
  }
  ctx.strokeStyle = face.hair[2]
  ctx.globalAlpha = 0.45
  ctx.lineWidth = 0.014
  ctx.stroke()
  ctx.globalAlpha = 1
}

function drawCape(ctx: Ctx, face: Face): void {
  ctx.beginPath()
  ctx.rect(-0.2, 0.72, 0.4, 0.3)
  paint(ctx, face.skin)
  ctx.beginPath()
  ctx.moveTo(-1.22, 1.6)
  ctx.bezierCurveTo(-1.18, 1.1, -0.72, 1.02, -0.28, 0.95)
  ctx.quadraticCurveTo(0, 1.06, 0.28, 0.95)
  ctx.bezierCurveTo(0.72, 1.02, 1.18, 1.1, 1.22, 1.6)
  ctx.closePath()
  paint(ctx, face.cape)
  ctx.save()
  ctx.clip()
  ctx.strokeStyle = 'rgb(255 255 255 / 35%)'
  ctx.lineWidth = 0.07
  for (let x = -1.05; x < 1.2; x += 0.3) {
    ctx.beginPath()
    ctx.moveTo(x * 0.5, 0.9)
    ctx.lineTo(x * 1.15, 1.7)
    ctx.stroke()
  }
  ctx.restore()
  ctx.beginPath()
  ctx.moveTo(-0.29, 0.94)
  ctx.quadraticCurveTo(0, 1.07, 0.29, 0.94)
  ctx.strokeStyle = Ink
  ctx.lineWidth = 0.11
  ctx.stroke()
  ctx.strokeStyle = '#ffffff'
  ctx.lineWidth = 0.055
  ctx.stroke()
}

function drawHead(ctx: Ctx, face: Face): void {
  // A dog's ears are drawn on top of the hair instead.
  for (const x of face.extra === 'dog' ? [] : [-1, 1]) {
    ctx.beginPath()
    ctx.ellipse(x * 0.5, 0.08, 0.1, 0.14, 0, 0, Tau)
    paint(ctx, face.skin)
    ctx.beginPath()
    ctx.arc(x * 0.51, 0.08, 0.05, 0, Tau)
    ctx.fillStyle = face.blush
    ctx.fill()
  }
  const {rx, ry} = Skull
  const chin = rx * 0.62 * face.jaw
  ctx.beginPath()
  ctx.moveTo(-rx, 0)
  ctx.bezierCurveTo(-rx, -ry * 0.74, -rx * 0.56, -ry, 0, -ry)
  ctx.bezierCurveTo(rx * 0.56, -ry, rx, -ry * 0.74, rx, 0)
  ctx.bezierCurveTo(rx, 0.36, chin, 0.62, 0, 0.62)
  ctx.bezierCurveTo(-chin, 0.62, -rx, 0.36, -rx, 0)
  paint(ctx, face.skin)
}

function drawFace(ctx: Ctx, face: Face, mood: Mood, look: Point): void {
  const dog = face.extra === 'dog'
  if (!dog)
    for (const x of [-1, 1]) {
      ctx.beginPath()
      ctx.ellipse(x * 0.29, 0.24, 0.085, 0.05, 0, 0, Tau)
      ctx.fillStyle = face.blush
      ctx.fill()
    }
  if (face.extra === 'freckles')
    for (const [x, y] of [
      [0.22, 0.2],
      [0.3, 0.25],
      [0.36, 0.19],
    ] as const)
      for (const dir of [-1, 1]) dot(ctx, x * dir, y, 0.014, '#b5614a')

  drawEyes(ctx, face, mood, look)
  if (dog) {
    drawMuzzle(ctx, mood)
  } else {
    drawNose(ctx, face, mood)
    drawMouth(ctx, mood)
  }
  if (face.extra === 'moustache') {
    ctx.beginPath()
    ctx.moveTo(0, 0.285)
    ctx.bezierCurveTo(0.1, 0.24, 0.24, 0.28, 0.27, 0.37)
    ctx.bezierCurveTo(0.16, 0.36, 0.06, 0.37, 0, 0.33)
    ctx.bezierCurveTo(-0.06, 0.37, -0.16, 0.36, -0.27, 0.37)
    ctx.bezierCurveTo(-0.24, 0.28, -0.1, 0.24, 0, 0.285)
    paint(ctx, face.hair[0])
  }
}

/** A big pale muzzle, a black nose and a mouth that pants or grins. */
function drawMuzzle(ctx: Ctx, mood: Mood): void {
  const panting = mood === 'windup' || mood === 'talk'
  const open = panting || mood === 'thrilled' || mood === 'horror'
  ctx.beginPath()
  ctx.ellipse(0, 0.31, 0.25, 0.2, 0, 0, Tau)
  paint(ctx, '#f6e3c4')
  if (open) {
    // The open mouth hangs below the nose, with the tongue out when panting.
    ctx.beginPath()
    ctx.moveTo(-0.15, 0.37)
    ctx.quadraticCurveTo(0, 0.4, 0.15, 0.37)
    ctx.quadraticCurveTo(0.12, 0.54, 0, 0.54)
    ctx.quadraticCurveTo(-0.12, 0.54, -0.15, 0.37)
    paint(ctx, '#a82a3a')
    if (panting) {
      ctx.beginPath()
      ctx.moveTo(-0.075, 0.43)
      ctx.lineTo(0.075, 0.43)
      ctx.lineTo(0.075, 0.6)
      ctx.quadraticCurveTo(0.075, 0.69, 0, 0.69)
      ctx.quadraticCurveTo(-0.075, 0.69, -0.075, 0.6)
      ctx.closePath()
      paint(ctx, '#ff7f9a')
      ctx.beginPath()
      ctx.moveTo(0, 0.45)
      ctx.lineTo(0, 0.58)
      line(ctx, '#d94a6c', 0.02)
    }
  } else {
    ctx.beginPath()
    ctx.moveTo(0, 0.25)
    ctx.lineTo(0, 0.34)
    ctx.moveTo(-0.13, 0.34)
    ctx.quadraticCurveTo(-0.06, 0.4, 0, 0.34)
    ctx.quadraticCurveTo(0.06, 0.4, 0.13, 0.34)
    line(ctx, Ink, 0.032)
  }
  ctx.beginPath()
  ctx.ellipse(0, 0.2, 0.1, 0.07, 0, 0, Tau)
  paint(ctx, '#1b1726')
  ctx.beginPath()
  ctx.ellipse(-0.035, 0.18, 0.03, 0.015, -0.3, 0, Tau)
  ctx.fillStyle = 'rgb(255 255 255 / 70%)'
  ctx.fill()
}

/** Long floppy ears at the sides of the head; they flare when it shakes. */
function drawDogEars(ctx: Ctx, face: Face, mood: Mood): void {
  const flare = mood === 'ouch' ? 0.35 : 0
  for (const dir of [-1, 1]) {
    ctx.save()
    ctx.translate(dir * 0.42, -0.2)
    ctx.rotate(dir * (-0.12 - flare))
    ctx.beginPath()
    ctx.moveTo(-dir * 0.04, 0)
    ctx.bezierCurveTo(dir * 0.16, -0.08, dir * 0.4, 0.1, dir * 0.38, 0.42)
    ctx.bezierCurveTo(dir * 0.36, 0.78, dir * 0.2, 0.9, dir * 0.08, 0.84)
    ctx.bezierCurveTo(-dir * 0.04, 0.78, -dir * 0.1, 0.4, -dir * 0.04, 0)
    paint(ctx, face.hair[2])
    ctx.beginPath()
    ctx.moveTo(dir * 0.06, 0.12)
    ctx.bezierCurveTo(dir * 0.2, 0.1, dir * 0.28, 0.3, dir * 0.26, 0.5)
    ctx.bezierCurveTo(dir * 0.24, 0.66, dir * 0.16, 0.72, dir * 0.1, 0.68)
    ctx.bezierCurveTo(dir * 0.02, 0.5, dir * 0.02, 0.26, dir * 0.06, 0.12)
    ctx.fillStyle = face.hair[0]
    ctx.fill()
    ctx.restore()
  }
}

function drawEyes(ctx: Ctx, face: Face, mood: Mood, look: Point): void {
  const shut = mood === 'sneeze' || mood === 'thrilled' || mood === 'asleep'
  const wide = mood === 'horror' || mood === 'ouch'
  const r = face.eyes * (wide ? 1.3 : 1)
  const far = Math.hypot(look.x, look.y) || 1
  for (const dir of [-1, 1]) {
    const x = dir * 0.185
    const y = 0.04
    if (shut) {
      const bend = mood === 'thrilled' ? -0.1 : mood === 'asleep' ? 0.12 : 0
      ctx.beginPath()
      if (bend) {
        ctx.moveTo(x - r, y + 0.03)
        ctx.quadraticCurveTo(x, y + bend, x + r, y + 0.03)
      } else {
        ctx.moveTo(x - r * dir, y - 0.06)
        ctx.lineTo(x + r * dir * -0.9 + 0.12 * dir, y)
        ctx.lineTo(x - r * dir, y + 0.06)
      }
      line(ctx, Ink, 0.04)
    } else {
      ctx.beginPath()
      ctx.arc(x, y, r, 0, Tau)
      paint(ctx, '#ffffff')
      const travel = Math.min(1, far) * r * 0.5
      dot(
        ctx,
        x + (look.x / far) * travel,
        y + (look.y / far) * travel,
        r * (wide ? 0.3 : 0.48),
        Ink,
      )
      if (mood === 'windup') {
        // Heavy lids on the way to a sneeze.
        ctx.beginPath()
        ctx.arc(x, y, r, Math.PI, Tau)
        paint(ctx, face.skin)
      }
    }
    // Brows do most of the acting.
    const lift = wide ? -0.09 : mood === 'windup' ? -0.05 : 0
    const slant = wide ? 0.045 : mood === 'sneeze' ? -0.05 : 0
    ctx.beginPath()
    ctx.moveTo(x - 0.1 * dir, y - 0.15 + lift - slant)
    ctx.lineTo(x + 0.1 * dir, y - 0.15 + lift + slant)
    line(ctx, Ink, 0.045)
  }
  if (face.extra === 'glasses') {
    for (const dir of [-1, 1]) {
      ctx.beginPath()
      ctx.arc(dir * 0.185, 0.045, 0.15, 0, Tau)
      line(ctx, Ink, 0.032)
    }
    ctx.beginPath()
    ctx.moveTo(-0.04, 0.03)
    ctx.lineTo(0.04, 0.03)
    line(ctx, Ink, 0.032)
  }
}

function drawNose(ctx: Ctx, face: Face, mood: Mood): void {
  const puff = mood === 'windup' ? 1.2 : 1
  ctx.beginPath()
  if (face.nose === 'long') ctx.ellipse(0, 0.18, 0.06 * puff, 0.12, 0, 0, Tau)
  else if (face.nose === 'wide')
    ctx.ellipse(0, 0.2, 0.12 * puff, 0.07, 0, 0, Tau)
  else ctx.arc(0, 0.19, 0.08 * puff, 0, Tau)
  paint(ctx, mood === 'windup' || mood === 'sneeze' ? '#ef6a5a' : face.blush)
}

function drawMouth(ctx: Ctx, mood: Mood): void {
  ctx.beginPath()
  if (mood === 'calm') {
    ctx.moveTo(-0.09, 0.42)
    ctx.quadraticCurveTo(0, 0.46, 0.09, 0.42)
    line(ctx, Ink, 0.035)
  } else if (mood === 'thrilled') {
    ctx.moveTo(-0.17, 0.39)
    ctx.quadraticCurveTo(0, 0.42, 0.17, 0.39)
    ctx.quadraticCurveTo(0.13, 0.56, 0, 0.56)
    ctx.quadraticCurveTo(-0.13, 0.56, -0.17, 0.39)
    paint(ctx, '#a82a3a')
  } else if (mood === 'windup' || mood === 'talk' || mood === 'asleep') {
    ctx.ellipse(0, 0.44, 0.07, 0.05, 0, 0, Tau)
    paint(ctx, '#a82a3a')
  } else if (mood === 'ouch') {
    ctx.moveTo(-0.12, 0.44)
    for (let i = 1; i <= 6; i++)
      ctx.lineTo(-0.12 + i * 0.04, 0.44 + (i % 2 ? -0.03 : 0.01))
    line(ctx, Ink, 0.035)
  } else {
    ctx.ellipse(0, 0.45, 0.1, 0.11, 0, 0, Tau)
    paint(ctx, '#a82a3a')
  }
}

function drawAnswer(ctx: Ctx, cut: Haircut): void {
  ctx.beginPath()
  for (let i = 0; i < Bins; i++) {
    const angle = ((200 - ((i + 0.5) / Bins) * 220) * Math.PI) / 180
    const x = Skull.rx * Math.cos(angle)
    const y = -Skull.ry * Math.sin(angle)
    const lean = Math.atan2(y - 0.1, x)
    const reach = (cut[i] ?? 0) + 0.02
    ctx.lineTo(x + Math.cos(lean) * reach, y + Math.sin(lean) * reach)
  }
  line(ctx, Ink, 0.06)
  ctx.save()
  ctx.setLineDash([0.07, 0.07])
  line(ctx, '#ffffff', 0.032)
  ctx.restore()
}

function drawFluff(ctx: Ctx, f: Fluff): void {
  const dx = (Math.cos(f.angle) * f.size) / 2
  const dy = (Math.sin(f.angle) * f.size) / 2
  ctx.beginPath()
  ctx.moveTo(f.x - dx, f.y - dy)
  ctx.quadraticCurveTo(f.x + dy * 0.5, f.y - dx * 0.5, f.x + dx, f.y + dy)
  line(ctx, f.color, 0.024)
}

function drawProp(ctx: Ctx, prop: Prop, pose: Pose): void {
  ctx.save()
  switch (prop.kind) {
    case 'phone':
      drawPhone(ctx, prop, pose)
      break
    case 'fly':
      drawFly(ctx, prop)
      break
    case 'drops':
      drawDrops(ctx, prop)
      break
    case 'screen':
      drawScreen(ctx, prop, pose)
      break
    case 'yarn':
      drawYarn(ctx, prop)
      break
    default:
      drawSymbols(ctx, prop)
  }
  ctx.restore()
}

function drawSymbols(
  ctx: Ctx,
  prop: Extract<Prop, {kind: 'zzz' | 'notes'}>,
): void {
  for (let i = 0; i < 3; i++) {
    // Three symbols on a loop, each one drifting up and fading out.
    const t = (prop.time / 1.8 + i / 3) % 1
    const side = prop.kind === 'zzz' ? prop.side : i % 2 ? -1 : 1
    if (prop.time / 1.8 < (3 - i) / 3 - 0.34) continue
    ctx.globalAlpha = Math.min(1, t * 6, (1 - t) * 3)
    symbol(
      ctx,
      prop.kind === 'zzz' ? 'Z' : '♪',
      side * (0.95 + 0.2 * Math.sin(t * 5 + i)),
      0.35 - t * 1.1,
      0.2 + t * 0.14,
    )
  }
}

/** Water flicked off the ears, arcing out and down. */
function drawDrops(
  ctx: Ctx,
  {side, time}: Extract<Prop, {kind: 'drops'}>,
): void {
  for (let i = 0; i < 3; i++) {
    const t = (time / 0.9 + i / 3) % 1
    ctx.globalAlpha = Math.min(1, (1 - t) * 3)
    dot(ctx, side * (0.45 + 0.5 * t), -0.1 + 0.7 * t * t, 0.035, '#7fd3ff')
  }
}

/** A phone held low in the lap, slid up in front of the customer. */
function drawScreen(
  ctx: Ctx,
  {near}: Extract<Prop, {kind: 'screen'}>,
  pose: Pose,
): void {
  const away = {x: 0, y: 1.5}
  const low = fromHead({x: 0, y: 0.7}, pose)
  ctx.translate(
    away.x + (low.x - away.x) * near,
    away.y + (low.y - away.y) * near,
  )
  ctx.rotate(pose.tilt)
  ctx.beginPath()
  ctx.roundRect(-0.17, -0.28, 0.34, 0.56, 0.05)
  paint(ctx, '#3b3557')
  ctx.beginPath()
  ctx.roundRect(-0.14, -0.24, 0.28, 0.48, 0.03)
  ctx.fillStyle = '#bfe8f5'
  ctx.fill()
}

/** A ball of wool in the lap, which falls to the floor and rolls. */
function drawYarn(ctx: Ctx, {side, fall}: Extract<Prop, {kind: 'yarn'}>): void {
  const x = side * (0.6 + 0.5 * fall)
  const y = 0.6 + (FloorY - 0.6) * fall
  ctx.beginPath()
  ctx.arc(x, y, 0.09, 0, Tau)
  paint(ctx, '#ff6fa0')
  ctx.beginPath()
  ctx.moveTo(x - 0.06, y - 0.03)
  ctx.quadraticCurveTo(x, y + 0.06, x + 0.07, y - 0.02)
  line(ctx, Ink, 0.02)
}

function symbol(
  ctx: Ctx,
  text: string,
  x: number,
  y: number,
  size: number,
): void {
  // Canvas text needs whole pixels, so write it big and shrink the canvas.
  ctx.save()
  ctx.translate(x, y)
  ctx.scale(size / 100, size / 100)
  ctx.font = '900 100px Grandstander, sans-serif'
  ctx.textAlign = 'center'
  ctx.strokeStyle = Ink
  ctx.lineWidth = 26
  ctx.strokeText(text, 0, 0)
  ctx.fillStyle = '#ffffff'
  ctx.fillText(text, 0, 0)
  ctx.restore()
}

function drawPhone(
  ctx: Ctx,
  {side, near, ringing}: Extract<Prop, {kind: 'phone'}>,
  pose: Pose,
): void {
  const ear = fromHead({x: 0.6 * side, y: 0.16}, pose)
  const away = {x: 1.1 * side, y: 1.5}
  ctx.translate(
    away.x + (ear.x - away.x) * near,
    away.y + (ear.y - away.y) * near,
  )
  ctx.rotate(pose.tilt - 0.12 * side)
  if (ringing) ctx.rotate(Math.sin(near * 60) * 0.08)
  ctx.beginPath()
  ctx.roundRect(-0.09, -0.26, 0.18, 0.5, 0.04)
  paint(ctx, '#3b3557')
  ctx.beginPath()
  ctx.roundRect(-0.055, -0.21, 0.11, 0.36, 0.02)
  ctx.fillStyle = ringing ? '#7dffb2' : '#bfe8f5'
  ctx.fill()
}

function drawFly(ctx: Ctx, {at, time}: Extract<Prop, {kind: 'fly'}>): void {
  ctx.translate(at.x, at.y)
  ctx.scale(1.6, 1.6)
  const flap = 0.35 + 0.35 * Math.abs(Math.sin(time * 55))
  for (const dir of [-1, 1]) {
    ctx.beginPath()
    ctx.ellipse(dir * 0.06, -0.06, 0.075, 0.04, -dir * flap, 0, Tau)
    ctx.fillStyle = 'rgb(255 255 255 / 85%)'
    ctx.fill()
    line(ctx, Ink, 0.014)
  }
  dot(ctx, 0, 0, 0.055, Ink)
  for (const dir of [-1, 1]) dot(ctx, dir * 0.028, -0.02, 0.02, '#ef5a4a')
}

function drawClippers(ctx: Ctx, {at, radius, on, time}: Tool): void {
  const buzz = on ? Math.sin(time * 90) * 0.008 : 0
  ctx.save()
  ctx.translate(at.x + buzz, at.y)
  ctx.beginPath()
  ctx.arc(0, 0, radius, 0, Tau)
  ctx.fillStyle = on ? 'rgb(255 255 255 / 55%)' : 'rgb(255 255 255 / 30%)'
  ctx.fill()
  line(ctx, Ink, 0.018)

  const w = Math.max(0.075, radius * 0.8)
  ctx.beginPath()
  ctx.roundRect(-w * 0.85, radius * 0.55, w * 1.7, 0.62, 0.07)
  paint(ctx, '#e8433f')
  ctx.beginPath()
  ctx.roundRect(-w, radius * 0.1, w * 2, 0.13, 0.03)
  paint(ctx, '#dfe4f2')
  ctx.beginPath()
  for (let i = -2; i <= 2; i++) {
    ctx.moveTo((i * w) / 2.6, radius * 0.1)
    ctx.lineTo((i * w) / 2.6, radius * 0.1 - 0.05)
  }
  line(ctx, Ink, 0.026)
  dot(ctx, 0, radius * 0.55 + 0.26, 0.03, on ? '#7dffb2' : '#ffffff')
  ctx.restore()
}

function dot(ctx: Ctx, x: number, y: number, r: number, color: string): void {
  ctx.beginPath()
  ctx.arc(x, y, r, 0, Tau)
  ctx.fillStyle = color
  ctx.fill()
}

function paint(ctx: Ctx, fill: string): void {
  ctx.fillStyle = fill
  ctx.fill()
  line(ctx, Ink, InkWidth)
}

function line(ctx: Ctx, color: string, width: number): void {
  ctx.strokeStyle = color
  ctx.lineWidth = width
  ctx.stroke()
}
