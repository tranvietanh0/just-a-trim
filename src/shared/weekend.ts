import {CutSeconds, dayStart} from './customer.ts'

/** The blades a theme can take away. */
export type BladeName = 'wide' | 'fine' | 'razor'

export type Theme = {
  name: string
  /** One line that tells the player what is different today. */
  rule: string
  seconds: number
  banned: readonly BladeName[]
}

const SpeedSaturday: Theme = {
  name: 'Speed Saturday',
  rule: 'Only 20 seconds on the clock.',
  seconds: 20,
  banned: [],
}

const FineOnlySunday: Theme = {
  name: 'Fine-only Sunday',
  rule: 'The wide blade is locked away.',
  seconds: CutSeconds,
  banned: ['wide'],
}

const Weekend: {readonly [weekday: number]: Theme} = {
  6: SpeedSaturday,
  0: FineOnlySunday,
}

/** Saturday and Sunday (UTC) have a rule of their own; weekdays do not. */
export function themeFor(day: number): Theme | undefined {
  return Weekend[new Date(dayStart(day)).getUTCDay()]
}

export function cutSecondsFor(day: number): number {
  return themeFor(day)?.seconds ?? CutSeconds
}

export function isBladeAllowed(day: number, blade: BladeName): boolean {
  return !themeFor(day)?.banned.includes(blade)
}

/** What to append to a post title, or nothing on a weekday. */
export function themeTag(day: number): string {
  const theme = themeFor(day)
  return theme ? ` (${theme.name})` : ''
}
