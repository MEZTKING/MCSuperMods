// @vitest-environment happy-dom
/**
 * The plain-words sweep itself (B749, from the notes of B743 and B745): "api" is a leak only as a
 * word of its own, and a time to the hundredth reads as a clock time, not an id.
 */
import { describe, expect, it } from 'vitest';
import { leaksIn } from './plain-sweep';

function rootWith(...lines: string[]): HTMLElement {
  const root = document.createElement('div');
  for (const line of lines) {
    const p = document.createElement('p');
    p.textContent = line;
    root.append(p);
  }
  return root;
}

describe('the plain-words sweep', () => {
  it('reads "api" inside a word and clock times as plain', () => {
    expect(leaksIn(rootWith('A Lapis block', 'A rapid fall', '1:30', 'Best time 1:01.70'))).toEqual(
      [],
    );
  });

  it('still finds "api" as a word, ids and the other words', () => {
    expect(leaksIn(rootWith('Set your API key', 'Ruby (demo:ruby)', 'The json file'))).toEqual([
      '[?] api in "Set your API key"',
      '[?] demo:ruby in "Ruby (demo:ruby)"',
      '[?] json in "The json file"',
    ]);
  });
});
