# Just a Trim

A daily barber game for your subreddit. One customer a day, one photo of the
haircut they want, one pair of clippers and 40 seconds.

The twist is the wall. Everyone's haircut hangs there, and people vote for the
worst one. The next day, a new customer walks in holding a photo of that exact
disaster and asks for the same.

## How to play

1. Open today's post and tap the button to pick up the clippers.
2. Look at the photo in the corner. That is what the customer wants.
3. Press and drag through the hair to cut it. **Wide** takes off a lot,
   **Fine** is for the edges. Hair does not grow back.
4. Watch the customer. Nobody sits still. Gary sneezes, Mabel nods off, Big Dean
   takes a phone call, Kofi hears a song he likes, Priya gets the giggles and Lars
   cannot ignore a fly. Biscuit the dog pants, then shakes her head. Chloe
   cannot put her phone down. Ollie wriggles and bounces, and Granny Ruth dives
   after her dropped wool. If the clippers are on when the head moves, that counts.
5. Tap **Show them** when you are done, or wait for the clock.

You get a score out of 100%, a star rating and a review from the customer. A
dashed line on your photo shows where the hair should have ended.

Then it is over to everyone else:

- **See the wall** shows today's haircuts. Vote for the worst one. You can
  change your vote until midnight UTC.
- **Post to comments** leaves your score and the customer's review as a comment
  from your account. Nothing is ever posted unless you tap it.
- **Practise** lets you try the same customer again. Only your first cut of the
  day counts.

Come back every day to build a streak.

## What happens each day

A new post appears at 00:00 UTC. The customer, their hair and the moments they move are
the same for everyone in the subreddit, so scores are fair to compare.

The haircut they ask for is the one voted worst the day before. If nobody voted,
or the winner had hardly been touched, the customer picks a style of their own,
such as The Horns or The Divorce. The game never runs out of days and needs
nobody to write puzzles.

Older posts stay playable. Their walls stay up for 30 days, but voting on them
is closed.

## For moderators

Install the app and it makes its first post straight away. After that it posts
once a day by itself, and there is nothing to set up.

To make another post for today's customer, open the subreddit menu and choose
**[Just a Trim] Post today's customer**. All posts for the same day share one
wall.

Players can only send a haircut, a vote or a ready-made comment. There is no free
text and no image upload, so there is nothing extra to moderate. A haircut is a
list of hair lengths, which the game draws itself.

## Privacy

The app stores each player's username, haircut, score, vote and streak so that it
can show the wall. It deletes all of them after 30 days, including the haircut
that became the next day's photo. No data leaves Reddit.

## For developers

You need Node 24.

```sh
npm install
npm run dev:local   # the whole game on localhost:4173 with robot barbers
npm test            # types, lint, unit tests and a build
npm run playtest    # run it in a real test subreddit
```

| Folder       | What is in it                                             |
| ------------ | --------------------------------------------------------- |
| `src/shared` | Hair, scoring, customers and reviews, used by both sides  |
| `src/server` | Posts, the wall, votes and storage                        |
| `src/client` | Drawing, clippers, sound and screens, with no game engine |
| `tools`      | The local server and a single-file preview                |

The server works out the score again from the haircut it receives and does not
trust a score sent by the browser.

All drawing and sound effects are made in code. The background music is
[Catchy Swing](https://opengameart.org/content/catchy-swing) by Doge (CC0). The app starts from Reddit's official
Devvit template.
