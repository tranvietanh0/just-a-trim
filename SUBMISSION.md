# Devpost submission draft: Just a Trim

Paste each section into the matching Devpost field. Links marked TODO get filled in on submission day.

## Tagline (max 200 characters)

A daily barber game where the worst haircut on Reddit becomes tomorrow's order. One customer, one photo, 40 seconds, and they will not sit still.

## Links

- App listing: https://developers.reddit.com/apps/just-a-trim
- Demo post: TODO (latest daily post in r/JustATrimGame)
- Source: TODO (public repo, if we publish one)

## Inspiration

Everyone has a bad haircut story, and everyone wants to see somebody else's. Haircuts are also a natural daily puzzle. You get a reference photo, a clear target and a clock, and you mess it up in your own way. We wanted the community to write the puzzles, so the subreddit's taste decides what the next customer asks for.

## What it does

Every day at 00:00 UTC the app posts a new customer to the subreddit. They sit down and hold up a photo. You get clippers, a fine blade, a razor and 40 seconds.

Nobody sits still. Gary sneezes. Mabel nods off. Big Dean takes a phone call mid-cut. Biscuit is a dog, and dogs shake. Each habit gives you a warning beat (an inhale, a ringtone, a pant), and if your clippers are on when the head moves, that is on you.

When you finish you get a score, a star rating and a one-line review from the customer ("I asked for a haircut and received an event."). Then the Reddit part starts:

- **The wall.** Every player's haircut hangs in one gallery for the day. You vote for the worst one.
- **Tomorrow's order.** The most-voted disaster becomes the next customer's reference photo: "I saw what u/someone did to Gary. Give me that." The community writes the daily puzzle, and the game never runs out of content.
- **Badges.** Barber of the day, Most wanted (most votes), and streaks of 3 days or more.
- **Weekends.** Speed Saturday gives you 20 seconds. Fine-only Sunday locks away the wide blade.
- **Bragging, opt-in only.** One tap posts your stars and the customer's review as a comment. Nothing is posted unless you tap it.

Only your first cut each day counts, so scores are fair to compare. After that you can practise as much as you like.

## How we built it

Devvit Web with plain TypeScript and a 2D canvas. There is no game engine, and the game's script is about 34 KB (14 KB gzipped). All art and sound are generated in code: each head is drawn from strands that the clippers actually sever, and the clipper hum, sneezes and ringtones come from the Web Audio API.

A haircut is stored as 64 numbers, the length of hair along the head from ear to ear. That one representation does all the work. It is what the server scores, what the wall redraws as a portrait, and what tomorrow's customer asks for. The server rescores every submitted cut and never trusts the browser's score. Every Redis key expires after 30 days.

A scheduler job opens the shop at midnight UTC. It picks yesterday's most-voted cut that is still a real challenge to copy, and falls back to one of 15 named styles (The Shark, The Divorce, The Stairs) when nobody voted.

## Challenges we ran into

Making cutting feel physical on a phone. Your finger hides the blade, so on touch the clippers float above your fingertip. The head moves on its own, so the cut has to be computed every frame and not only when the pointer moves. Otherwise a sneeze could carry a still blade through the hair without cutting anything.

Fitting everything into a post that cannot scroll took several layout passes at 390 px wide.

## Accomplishments that we're proud of

The community loop. The worst haircut of the day really does walk back in the next morning, and that turned out to be the funniest part of playing.

## What we learned

A daily game lives or dies on what brings you back tomorrow. Votes, badges and a customer built from yesterday's wall gave us more of that than new levels would have.

## What's next

More customers and habits, seasonal weeks, and a monthly "hall of shame" post that collects the most-voted cuts.
