/** A streak this long earns a badge on the wall. */
export const StreakBadgeFrom = 3

export type BadgeKind = 'best' | 'wanted' | 'streak'
export type Badge = {kind: BadgeKind; label: string}

type Candidate = {id: string; score: number; votes: number}

/**
 * Who earned what on one day's wall. Ties share a badge, nobody wins "Most
 * wanted" without a vote, and `streaks` holds each player's streak that day.
 */
export function awardBadges(
  entries: readonly Candidate[],
  streaks: ReadonlyMap<string, number>,
): Map<string, Badge[]> {
  const best = Math.max(...entries.map(e => e.score))
  const wanted = Math.max(...entries.map(e => e.votes))
  return new Map(
    entries.map(({id, score, votes}) => {
      const badges: Badge[] = []
      if (score === best)
        badges.push({kind: 'best', label: 'Barber of the day'})
      if (votes > 0 && votes === wanted)
        badges.push({kind: 'wanted', label: 'Most wanted'})
      const streak = streaks.get(id) ?? 0
      if (streak >= StreakBadgeFrom)
        badges.push({kind: 'streak', label: `${streak}-day streak`})
      return [id, badges]
    }),
  )
}
