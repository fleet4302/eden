import { hash32 } from '../core/hash';
import { PropType } from '../world/props';

/**
 * Signs of people long before (forest pass, 2026-12-11; user: "some kind of sign of ancient
 * life to investigate and learn from like cave paintings"). A painted rock or a standing stone
 * can be studied: you are told what is on it, in the game's own voice, and what it shows you
 * how to make becomes known to you, as if you had already handled the makings.
 */
export interface Sign {
  /** What is on the stone, as the player sees it. Never explains itself. */
  text: string;
  /** Items this teaches you to recognise (so recipes that need them are shown). */
  learn: readonly string[];
}

export const PAINTINGS: readonly Sign[] = [
  {
    text: 'People ring a fire with their arms up. Off to one side stands something tall and thin, drawn in soot. Not one of them is looking at the fire.',
    learn: ['stick', 'fibre'],
  },
  {
    text: 'A line of beasts, and a hooked stick driven in behind a shoulder. Below it the same beast again, in pieces: meat, hide, bone.',
    learn: ['hide', 'meat', 'flint'],
  },
  {
    text: 'Fish hang from a cord between two poles over a low fire. Beside them: a bent pole, a line, a hook cut from shell.',
    learn: ['cord', 'shell'],
  },
  {
    text: 'Small figures press seeds into the ground under a sun. Under a second sun the plants stand as high as their waists.',
    learn: ['berries', 'root'],
  },
  {
    text: 'Wolves in a ring. Inside the ring, a hand held out with something in it. One wolf is lying down.',
    learn: ['meat'],
  },
  {
    text: 'A boat of logs lashed together, a figure standing in it. Under the boat, far down, one long shape with a single eye.',
    learn: ['log', 'cord'],
  },
];

export const STONES: readonly Sign[] = [
  {
    text: 'The spiral is cut deep and worn smooth where hands have followed it. At its centre is a hollow just big enough to shelter a flame.',
    learn: ['bar-copper', 'shell', 'cord'],
  },
  {
    text: 'Notches run up one edge: seven, then a deeper cut. Seven, a deeper cut. After four deep cuts the count begins again.',
    learn: [],
  },
  {
    text: 'Ochre hands, dozens of them, low on the stone. All left hands. None bigger than a child’s.',
    learn: [],
  },
  {
    text: 'A cut line climbs the stone, dips, and climbs again. In the dip someone scratched rain; at the peak, a sun. A seed is drawn at the second peak.',
    learn: ['berries'],
  },
  {
    text: 'Two stones like this one are scratched on its face, with a line between them and a figure walking the line.',
    learn: [],
  },
];

/** Is this prop something to study rather than gather? */
export function isSign(type: number): boolean {
  return type === PropType.PaintedRock || type === PropType.StandingStone;
}

/** The sign a given stone carries: always the same for the same stone. */
export function signAt(type: number, x: number, z: number): Sign {
  const list = type === PropType.PaintedRock ? PAINTINGS : STONES;
  return list[hash32(Math.round(x), Math.round(z), 0x516) % list.length]!;
}

/** How long a line of this length stays on the screen (ms): long enough to read twice. */
export function readingTime(text: string): number {
  return 2500 + 60 * text.length;
}
