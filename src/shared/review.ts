import type {Customer, Habit} from './customer.ts'
import {stars} from './hair.ts'

const Reviews: {[stars: number]: readonly string[]} = {
  5: [
    'I cried. Good crying. My barber is an artist.',
    'Showed my mum. She finally respects me.',
    'Exactly the photo. I did not know this was possible.',
    'I have cancelled my other barber. He took it badly.',
    'Strangers have asked to touch it. I said yes to all of them.',
  ],
  4: [
    'Very nice. One bit is weird but I can stand against a wall.',
    'Solid work. My dog still recognises me.',
    'Would return, with a slightly clearer photo.',
    'Nearly perfect. I only tilt my head in meetings.',
    'Four stars. The fifth is somewhere on your floor.',
  ],
  3: [
    'It is a haircut. That much I can confirm.',
    'From across the street, at night, perfect.',
    'My wife said “oh”. Just “oh”.',
    'It has the right number of sides.',
    'I get it. It is like the photo, but from memory.',
  ],
  2: [
    'I asked for a haircut and received an event.',
    'I have bought a hat. I have bought several hats.',
    'The photo was right there. It was right there.',
    'My phone asked for my password. It has never done that.',
    'My barber said “hm” four times.',
  ],
  1: [
    'I have been removed from the family photo. By post.',
    'My passport no longer works.',
    'Birds have moved in. They are also unhappy.',
    'A child pointed. Then the child apologised.',
  ],
}

/** Bad haircuts are always somebody's fault. */
const Excuses: {[habit in Habit]: string} = {
  sneeze: 'I sneezed and you kept going.',
  nap: 'I fell asleep looking normal. I woke up like this.',
  phone: 'I was on the phone. I told them everything.',
  dance: 'The song was good. That is all I can say.',
  fly: 'The fly has better hair than me now.',
  giggle: 'I was laughing. I am not laughing now.',
  shake: 'I am a dog. Dogs shake. Nobody asked me first.',
  scroll: 'Our wedding photos came in. I could not look up.',
  wriggle: 'He is three. Nobody told him the chair is for sitting.',
  knit: 'I dropped my yarn and went down after it. Twice.',
}

export function review(customer: Customer, score: number): string {
  const given = stars(score)
  const lines = [...(Reviews[given] ?? [])]
  if (given <= 2) lines.push(Excuses[customer.habit])
  return lines[(customer.seed + score) % lines.length] ?? ''
}

/** What a player posts in the comments. It gives nothing away. */
export function brag(customer: Customer, score: number): string {
  const given = stars(score)
  return [
    `${'★'.repeat(given)}${'☆'.repeat(5 - given)} ${score}%`,
    `“${review(customer, score)}”`,
    `${customer.name}, asked for ${customer.style}`,
  ].join('\n\n')
}
