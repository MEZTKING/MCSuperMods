import { describe, expect, it } from 'vitest';
import { TextHolds } from '../../src/together/index';

const element = { ns: 'ns', id: 'ns:tick', kind: 'minecraft:function' };
const lines = { element, path: ['data', 'lines'] };
const other = { element: { ...element, id: 'ns:load' }, path: ['data', 'lines'] };

describe('text holds (ADR 0162 D5)', () => {
  it('gives a text to the first to type in it while they type and 10 s after', () => {
    let time = 0;
    const holds = new TextHolds({ now: () => time });
    expect(holds.type(lines, 'g1')).toEqual({ held: true });
    expect(holds.type(lines, 'host')).toEqual({ held: false, by: 'g1' });
    expect([holds.holder(lines), holds.mayType(lines, 'host'), holds.mayType(lines, 'g1')]).toEqual(
      ['g1', false, true],
    );
    // Typing keeps it.
    time = 9_000;
    expect(holds.type(lines, 'g1')).toEqual({ held: true });
    time = 18_999;
    expect(holds.type(lines, 'host')).toEqual({ held: false, by: 'g1' });
    // Ten seconds after the last typing it goes.
    time = 19_000;
    expect(holds.holder(lines)).toBeUndefined();
    expect(holds.type(lines, 'host')).toEqual({ held: true });
    // Another text is held apart.
    expect(holds.type(other, 'g1')).toEqual({ held: true });
    expect(holds.list().map((hold) => [hold.element.id, hold.who])).toEqual([
      ['ns:tick', 'host'],
      ['ns:load', 'g1'],
    ]);
  });

  it('lets a text go when its holder releases it, and only then', () => {
    const holds = new TextHolds({ now: () => 0 });
    holds.type(lines, 'g1');
    expect(holds.release(lines, 'host')).toBe(false);
    expect(holds.holder(lines)).toBe('g1');
    expect(holds.release(lines, 'g1')).toBe(true);
    expect(holds.holder(lines)).toBeUndefined();
  });

  it('lets every text of a person go when they leave', () => {
    const holds = new TextHolds({ now: () => 0 });
    holds.type(lines, 'g1');
    holds.type(other, 'g1');
    holds.type({ element, path: ['data', 'notes'] }, 'g2');
    expect(holds.releaseAll('g1').map((hold) => hold.element.id)).toEqual(['ns:tick', 'ns:load']);
    expect(holds.list().map((hold) => hold.who)).toEqual(['g2']);
    expect(holds.inElement(element).map((hold) => hold.path)).toEqual([['data', 'notes']]);
  });

  it('hands back the holds that ran out, once', () => {
    let time = 0;
    const holds = new TextHolds({ now: () => time, afterMs: 100 });
    holds.type(lines, 'g1');
    time = 50;
    holds.type(other, 'g2');
    time = 120;
    expect(holds.expire().map((hold) => hold.who)).toEqual(['g1']);
    expect(holds.expire()).toEqual([]);
    time = 200;
    expect(holds.expire().map((hold) => hold.who)).toEqual(['g2']);
  });
});
