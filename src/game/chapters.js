// The story in short chapters. Shift + 0 goes on to the beginning of the next one, Shift + 9 one back,
// and whoever goes down in his aeroplane starts the chapter he is in all over again.
import { G } from './game.js';
import { ui } from './ui.js';

// scene, the place in it (a scene reads that from G.from), and the name
const BOOK = [
  [1, null, 'Rise and shine'],
  [2, null, 'Coffee for the commander'],
  [2, 'deck', 'Fresh air'],
  [3, null, 'Eyes on radar'],
  [4, null, 'Inside our perimeter'],
  [5, null, 'Abandon ship'],
  [6, null, 'The last fighter'],
  [6, 'start', 'Contact!'],
  [7, null, 'Three out of the fog'],
  [7, 'tail', 'One behind us'],
  [7, 'torpedo', 'One torpedo'],
  [7, 'sinking', 'The Resolute'],
  [8, null, 'Nobody else in the sky'],
  [8, 'landing', 'Dry land'],
  [8, 'evening', 'Mail call'],
  [8, 'raid', 'Uninvited guests'],
];
// For the presentation (?present=1): there Shift + 0 and Shift + 9 stop only at the places that are shown, so one key is enough for the whole talk.
const TALK = new URLSearchParams(location.search).has('present') && [0, 1, 4, 10, 13, 14];
const find = (scene, from) => BOOK.findIndex(([s, f]) => s === scene && f === (from ?? null));
let at = 0;
export const chapters = {
  get at() {
    return at;
  },
  get count() {
    return BOOK.length;
  },
  name: (i = at) => BOOK[i][2],
  // The story tells where it is; the scenes call this at the places above.
  mark(scene, from) {
    const i = find(scene, from);
    if (i >= 0) at = i;
  },
  next(step) {
    const to = TALK && (step > 0 ? TALK.find((i) => i > at) : TALK.findLast((i) => i < at));
    chapters.go(TALK ? (to ?? at) - at : step);
  },
  go(step = 0, quiet = false) {
    at = Math.max(0, Math.min(BOOK.length - 1, at + step));
    const [scene, from, name] = BOOK[at];
    G.from = from;
    if (!quiet) ui.toast(`Chapter ${at + 1} of ${BOOK.length}: ${name}`, 3);
    G.story.jump(scene);
  },
};
G.chapters = chapters;
