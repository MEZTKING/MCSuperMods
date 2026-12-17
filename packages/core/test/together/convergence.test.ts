import { describe, expect, it } from 'vitest';
import { projectFilesOf } from '../../src/index';
import { testRegistry } from '../helpers/kinds';
import { random, randomEdit, Session, startProject } from './sim';

const registry = testRegistry();
const decoder = new TextDecoder();

/** The files save would write, as text, by path. */
const saved = (session: Session, copyIndex: number) => {
  const copy = copyIndex === 0 ? session.host : session.guests[copyIndex - 1]?.copy;
  return Object.fromEntries(
    [...projectFilesOf(copy?.stack.state ?? startProject(0), registry)].map(([path, bytes]) => [
      path,
      decoder.decode(bytes),
    ]),
  );
};

/** One seeded run: two to four copies, random edits and deliveries in any order, then quiet. */
function run(seed: number): { messages: number; refusals: number } {
  const rng = random(seed);
  const guests = 1 + Math.floor(rng() * 3);
  const lookers = guests > 1 && rng() < 0.3 ? 1 : 0;
  const bytes = new Map([
    ['assets/ns/textures/a.png', 'a'.repeat(64)],
    ['assets/ns/textures/b.png', 'b'.repeat(64)],
  ]);
  const session = new Session(startProject(8), bytes, guests, lookers);
  const steps = 20 + Math.floor(rng() * 20);
  for (let step = 0; step < steps; step++) {
    const roll = rng();
    const copyIndex = Math.floor(rng() * (guests + 1));
    if (roll < 0.5) {
      if (session.mayChange(copyIndex)) randomEdit(session, copyIndex, rng);
    } else if (roll < 0.95) {
      session.deliver(Math.floor(rng() * guests), rng() < 0.5 ? 'in' : 'out');
    } else if (copyIndex > 0) {
      session.putBack(copyIndex - 1);
    }
  }
  session.drain();
  const host = saved(session, 0);
  session.guests.forEach((guest, index) => {
    expect(guest.pending.changes).toEqual([]);
    expect(guest.pending.version).toBe(session.order.version);
    expect(saved(session, index + 1)).toEqual(host);
    expect(Object.fromEntries(guest.copy.bytes)).toEqual(Object.fromEntries(session.host.bytes));
  });
  return { messages: session.messages, refusals: session.refusals };
}

describe('working together converges (ADR 0162 E2)', () => {
  it('ends with the files save would write equal on every copy, over 2,000 seeded runs', () => {
    let messages = 0;
    let refusals = 0;
    for (let seed = 1; seed <= 2000; seed++) {
      try {
        const counts = run(seed);
        messages += counts.messages;
        refusals += counts.refusals;
      } catch (error) {
        throw new Error(`Seed ${seed}: ${(error as Error).message}`, { cause: error });
      }
    }
    // The runs exercise clashes and refusals, not only quiet edits (about 64,600 and 3,500).
    expect(messages).toBeGreaterThan(20_000);
    expect(refusals).toBeGreaterThan(500);
  }, 120_000);
});
