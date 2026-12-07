import { describe, expect, it } from 'vitest';
import { parseArgs } from './run.ts';

describe('card-sheet', () => {
  it('needs --out and takes a title', () => {
    expect(parseArgs(['--out', 'a.png'])).toEqual({ out: 'a.png', title: 'Card pictures' });
    expect(parseArgs(['--out', 'a.png', '--title', 'After'])).toEqual({
      out: 'a.png',
      title: 'After',
    });
    expect(typeof parseArgs([])).toBe('string');
    expect(typeof parseArgs(['--wide'])).toBe('string');
  });
});
