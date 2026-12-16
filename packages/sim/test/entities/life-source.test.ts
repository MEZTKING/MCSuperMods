/**
 * B1167 through the real player path: `fixtures/sample-creatures` lowered for each built-in
 * target, its measured facts set, the archer hit with `act({ type: 'hit' })` until it dies, its
 * loot table rolled by the area's own loot and listed, and the mob removed 20 ticks later.
 */
import type { PreviewFacts, Target } from '@msm/plugin-api';
import { describe, expect, it } from 'vitest';
import { LocalWorldSource } from '../../src/index.js';
import { lowerFixture } from '../lower-fixture.js';
import { previewFactsOf, targetsWith } from '../targets-with.js';

const ARCHER = 'msm_sample_creatures:archer';

const targets = await Promise.all(
  (await targetsWith(previewFactsOf)).map(async (target) => ({
    target,
    facts: await (
      target as Target & { loadPreviewFacts: () => Promise<PreviewFacts> }
    ).loadPreviewFacts(),
    files: (await lowerFixture('sample-creatures', target)).files,
  })),
);

describe.each(targets.map((one) => ({ id: one.target.id, ...one })))(
  'a mob that lives in the area on $id',
  ({ target, facts, files }) => {
    function area(withFacts: boolean): { s: LocalWorldSource; id: number } {
      const s = new LocalWorldSource({ files, target, seed: 11, logLimit: 10_000 });
      if (withFacts) s.setStateFacts(facts);
      const made = s.entities.spawn(ARCHER, { pos: { x: 20, y: -1, z: 20 }, face: 'up' });
      if (!made.spawned) throw new Error(made.reason);
      for (let i = 0; i < 40; i += 1) s.tick();
      return { s, id: made.entity.id };
    }

    it('takes four iron sword hits, lists its drops and is removed 20 ticks after', () => {
      const { s, id } = area(true);
      for (let k = 0; k < 4; k += 1) {
        s.act({ type: 'hit', entity: id, item: 'minecraft:iron_sword' });
        if (k < 3) {
          expect(s.entities.entity(id)?.health).toBe(20 - 6 * (k + 1));
          for (let i = 0; i < 25; i += 1) s.tick();
        }
      }
      expect(s.entities.entity(id)?.health).toBe(0);
      const texts = s.lines.map((line) => line.text);
      expect(texts).toContain('Would drop 1 Arrow; nothing is given in the preview.');
      expect(texts.filter((text) => text.endsWith('it died.'))).toHaveLength(1);
      for (let i = 0; i < 19; i += 1) s.tick();
      expect(s.entities.entity(id)).toBeDefined();
      s.tick();
      expect(s.entities.entity(id)).toBeUndefined();
    });

    it('restarts the attack cooldown when the main hand changes a tick before the hit (B1179)', () => {
      // A full-strength sword hit, against one taken a tick before the swing.
      const rested = area(true);
      rested.s.act({ type: 'hit', entity: rested.id, item: 'minecraft:iron_sword' });
      const full = 20 - (rested.s.entities.entity(rested.id)?.health ?? 20);
      const { s, id } = area(true);
      s.held.select('minecraft:iron_sword');
      s.tick();
      s.act({ type: 'hit', entity: id, item: 'minecraft:iron_sword' });
      const weak = 20 - (s.entities.entity(id)?.health ?? 20);
      expect(full).toBe(6);
      expect(weak).toBeGreaterThan(0);
      expect(weak).toBeLessThan(full / 2);
    });

    it('still removes a mob at the first hit before the facts have loaded', () => {
      const { s, id } = area(false);
      s.act({ type: 'hit', entity: id, item: 'minecraft:iron_sword' });
      expect(s.entities.entity(id)).toBeUndefined();
    });
  },
);
