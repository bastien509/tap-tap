// Small daily story: where the riders are going and who they are.
// Deterministic from the puzzle key, so everyone reads the same story.
import { hashString, rng, type Puzzle } from './engine';

export type Place = { sign: string; name: string };

/** Signs are painted in Haitian Creole; messages use the English name. */
export const PLACES: Place[] = [
  { sign: 'MACHE', name: 'the market' },
  { sign: 'LEKÒL', name: 'school' },
  { sign: 'PLAJ', name: 'the beach' },
  { sign: 'PÒ', name: 'the harbour' },
  { sign: 'ESTAD', name: 'the stadium' },
  { sign: 'KLINIK', name: 'the clinic' },
  { sign: 'BOULANJRI', name: 'the bakery' },
  { sign: 'RADYO', name: 'the radio station' },
  { sign: 'AYEWOPÒ', name: 'the airport' },
  { sign: 'PAK', name: 'the park' },
  { sign: 'BIBLIYOTÈK', name: 'the library' },
  { sign: 'KONSÈ', name: 'the concert' },
];

const NAMES = [
  'Ti Jan', 'Rose', 'Manno', 'Djenane', 'Wilfrid', 'Nadège', 'Fabiola', 'Jacques', 'Lovely', 'Bòs Pyè',
  'Mimi', 'Ti Sonson', 'Gina', 'Wood', 'Kettly', 'Ronald', 'Sabine', 'Frantz', 'Yvette', 'Ti Pòl',
];

const HOOKS = [
  (n: string, pl: string) => `${n} is late for ${pl}.`,
  (n: string, pl: string) => `${n} has a big day at ${pl}.`,
  (n: string, pl: string) => `${n} promised to be at ${pl} on time.`,
  (n: string, pl: string) => `${n} is carrying a cake to ${pl}.`,
  (n: string, pl: string) => `${n} is waiting for a ride to ${pl}.`,
];

export type Story = { places: Place[]; riderNames: string[]; dispatch: string };

export function storyFor(p: Puzzle): Story {
  const r = rng(hashString(`story:${p.key}`));
  const pool = PLACES.slice();
  const places: Place[] = [];
  for (let i = 0; i < p.stops.length; i++) places.push(pool.splice(Math.floor(r() * pool.length), 1)[0]!);
  const names = NAMES.slice();
  const riderNames: string[] = [];
  for (let i = 0; i < p.riders.length; i++) riderNames.push(names.splice(Math.floor(r() * names.length), 1)[0]!);
  const first = p.riders[0];
  const hook = HOOKS[Math.floor(r() * HOOKS.length)]!;
  const dispatch = first ? `${hook(riderNames[0]!, places[first.c]!.name)} ${p.riders.length} riders need a lift, and your tap-tap has ${p.cap} seats.` : '';
  return { places, riderNames, dispatch };
}
