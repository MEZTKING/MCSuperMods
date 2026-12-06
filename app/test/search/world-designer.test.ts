/**
 * The app's own search, built as the golden test builds it, answers the World designer's
 * questions with a door that opens it (ADR 0139 D10; B927): the worldgen plugin's doors to the
 * kind `msm:world_design` or the palette's Open the World designer.
 */

import { beforeAll, describe, expect, it } from 'vitest';
import { actionOf } from '../../src/renderer/src/search/sources/shared';
import { TARGET_IDS } from './fixtures';
import { buildSearch, type GoldenSearch, loadShared, ranked } from './golden-runner';

// Building the search once takes about 2 s on a quiet machine (the golden test builds it four
// times in about 8 s); a generous timeout for a busy shared runner.
const HEAVY = 120_000;

describe.each(TARGET_IDS)('the search finds the World designer on %s (B927)', (target) => {
  let search: GoldenSearch;

  beforeAll(async () => {
    const shared = await loadShared();
    search = buildSearch(shared, {
      target,
      names: false,
      project: 'empty',
    });
  }, HEAVY);

  /** Whether the entry's action opens the designer (the kind's door, or the palette command). */
  const opensDesigner = (id: string): boolean => {
    const entry = search.entries.get(id);
    if (entry === undefined) return false;
    const action = actionOf(entry) as {
      type: string;
      kind?: string;
      command?: string;
      flowId?: string;
    };
    // B924's Creator flow **World designer** opens the designer too.
    if (id === 'flow:world_designer') return true;
    return (
      (action.type === 'kind' && action.kind === 'msm:world_design') ||
      (action.type === 'command' && action.command === 'openWorldDesigner')
    );
  };

  it.each(['design a world', 'world designer', 'bigger continents', 'more caves', 'no structures'])(
    'answers "%s" with the designer first',
    (query) => {
      const hits = ranked(search.ask(query, 'easy'));
      const top = hits
        .slice(0, 3)
        .map((hit) => hit.id)
        .join(', ');
      expect(opensDesigner(hits[0]?.id ?? ''), top).toBe(true);
    },
  );
});
