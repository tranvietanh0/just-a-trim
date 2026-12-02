import type {Customer} from './customer.ts'
import {stars} from './hair.ts'

const Reviews: {[stars: number]: readonly string[]} = {
  5: [
    'I cried. Good crying. My barber is an artist.',
    'Showed my mum. She finally respects me.',
    'Exactly the photo. I did not know this was possible.',
  ],
  4: [
    'Very nice. One bit is weird but I can stand against a wall.',
    'Solid work. My dog still recognises me.',
    'Would return, with a slightly clearer photo.',
  ],
  3: [
    'It is a haircut. That much I can confirm.',
    'From across the street, at night, perfect.',
    'My wife said “oh”. Just “oh”.',
  ],
  2: [
    'I asked for a haircut and received an event.',
    'I have bought a hat. I have bought several hats.',
    'The photo was right there. It was right there.',
  ],
  1: [
    'I sneezed and you kept going.',
    'My passport no longer works.',
    'Birds have moved in. They are also unhappy.',
  ],
}

export function review(customer: Customer, score: number): string {
  const lines = Reviews[stars(score)] ?? []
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
