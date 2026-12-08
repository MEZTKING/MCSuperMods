/**
 * A search result's preview names that result (ADR 0143 D27, B1060): every line of the templates
 * and flows sources over the real built-in registry previews its own template, flow or starter,
 * never another thing (the preview's picture is drawn from that id).
 */

import { describe, expect, it } from 'vitest';
import { gatherSearchData } from '../../src/renderer/src/search/plugin-data';
import { collectStatic, entryIds } from '../../src/renderer/src/search/sources';
import { appLists, builtInPlugins, factsOf, TARGET_IDS } from './fixtures';

describe('every template and flow line previews its own id', () => {
  it.each(TARGET_IDS)('on %s', async (targetId) => {
    const data = await gatherSearchData(builtInPlugins);
    const lists = await appLists();
    const spec = collectStatic({ plugins: builtInPlugins, target: factsOf(targetId), data, lists });
    let templates = 0;
    let flows = 0;
    for (const entry of spec.entries) {
      const preview = entry.preview as unknown as Record<string, unknown>;
      // The templates and flows sources' own lines (a plugin's contributed line may preview a
      // template under its own entry id).
      if (entry.source === 'template' && entry.id.startsWith('template:')) {
        templates += 1;
        expect(preview.type).toBe('template');
        expect(entryIds.template(String(preview.template))).toBe(entry.id);
      }
      if (
        (entry.source === 'flow' || entry.source === 'starter') &&
        /^(flow|starter):/.test(entry.id)
      ) {
        flows += 1;
        expect(preview.type).toBe(entry.source);
        expect(entryIds[entry.source](String(preview.starter))).toBe(entry.id);
      }
    }
    expect(templates).toBeGreaterThan(100);
    expect(flows).toBeGreaterThan(50);
  });
});
