/**
 * The fluid kind's NeoForge note (ADR 0159 F13, answered in ADR 0163; FX14): on a target whose
 * NeoForge facts say a water- or lava-like project liquid is drawn with Minecraft's own pictures
 * (the older target), the kind gives a note; on the current targets, and for a liquid that behaves
 * like neither, none.
 */
import type { NeoForgeFacts } from '@msm/plugin-api';
import { builtInTargets } from '@msm/targets';
import { describe, expect, it } from 'vitest';
import { fluidKind } from '../src/index';
import { element } from './support';

const water = element('msm:fluid', 'ruby:goo', { format: 1, behaves_like: 'water' });
const lava = element('msm:fluid', 'ruby:magma', { format: 1, behaves_like: 'lava' });
const inert = element('msm:fluid', 'ruby:mist', { format: 1, behaves_like: 'none' });

async function notesOn(id: string | undefined): Promise<(string | undefined)[]> {
  const bundle = builtInTargets.find((one) => one.target.id === id);
  if (bundle === undefined) throw new Error(`no target ${String(id)}`);
  const neoforge: NeoForgeFacts | undefined = await bundle.target.loadNeoForgeFacts?.();
  if (neoforge === undefined) throw new Error(`no NeoForge facts on ${id}`);
  const note = fluidKind.neoforgeNote;
  if (typeof note !== 'function') throw new Error('the fluid kind gives no note');
  return [water, lava, inert].map((one) => note(one, bundle.target, neoforge));
}

describe('the fluid kind on NeoForge (FX14)', () => {
  it('says a water- or lava-like liquid looks like Minecraft’s on the older target', async () => {
    const [onWater, onLava, onInert] = await notesOn(
      builtInTargets.find((bundle) => bundle.target.support === 'older')?.target.id,
    );
    expect(onWater).toBe(
      "On NeoForge for this version your liquid looks like Minecraft's water in the game, not its own pictures and colour; it still flows and works as you made it.",
    );
    expect(onLava).toContain("looks like Minecraft's lava in the game");
    expect(onInert).toBeUndefined();
  });

  it('says nothing on the current targets', async () => {
    const current = builtInTargets.filter(
      (bundle) => bundle.target.support !== 'older' && bundle.target.neoforge !== undefined,
    );
    expect(current.length).toBeGreaterThan(0);
    for (const bundle of current) {
      expect(await notesOn(bundle.target.id)).toEqual([undefined, undefined, undefined]);
    }
  });
});
