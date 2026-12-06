/**
 * The World designer's words in the search (ADR 0139 D10; B927). The worldgen plugin keeps a copy
 * of the designer's control and preset words (it cannot import the app): this test fails when the
 * copy and `studios/world-designer/words.ts` differ. The app's own search answering the
 * designer's questions is `test/search/world-designer.test.ts`.
 */

import worldgen from '@msm/plugin-worldgen';
import { describe, expect, it } from 'vitest';
import { CONTROLS, GROUPS } from '../../src/renderer/src/studios/world-designer/design-model';
import { PRESETS } from '../../src/renderer/src/studios/world-designer/presets';
import { CONTROL_WORDS, PRESET_WORDS } from '../../src/renderer/src/studios/world-designer/words';

const once = (words: readonly string[]): string[] => [...new Set(words)];

describe('the worldgen plugin’s copy of the designer’s words (B927)', () => {
  it('has one entry per group with exactly its controls’ words', async () => {
    const data = await worldgen.contributes.searchData?.();
    for (const group of GROUPS) {
      const entry = data?.entries?.find((line) => line.id === `world-designer-${group.id}`);
      expect(entry?.title, group.id).toBe(`World designer: ${group.title}`);
      expect(entry?.opens).toEqual({ type: 'kind', id: 'msm:world_design' });
      const words = once(
        CONTROLS.filter((control) => control.group === group.id).flatMap(
          (control) => CONTROL_WORDS[control.id] ?? [],
        ),
      );
      expect(entry?.words, group.id).toEqual(words);
    }
    for (const control of CONTROLS) expect(CONTROL_WORDS[control.id], control.id).toBeDefined();
  });

  it('has one entry per preset with its label and words', async () => {
    const data = await worldgen.contributes.searchData?.();
    for (const preset of PRESETS) {
      const entry = data?.entries?.find((line) => line.id === `world-designer-preset-${preset.id}`);
      expect(entry?.title, preset.id).toBe(`World designer: ${preset.label}`);
      expect(entry?.words, preset.id).toEqual(once(PRESET_WORDS[preset.id] ?? []));
      expect(entry?.opens).toEqual({ type: 'kind', id: 'msm:world_design' });
    }
  });
});
