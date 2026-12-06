/**
 * Export as a Paper plugin is found by the words server owners use (B788, ADR 0134): "paper",
 * "paper plugin", "server plugin" and "spigot" put **Export as a Paper plugin…** in the top three
 * on every target. The fixed query set (`golden-queries.json`) takes these words in B791.
 */
import { beforeAll, describe, expect, it } from 'vitest';
import { TARGET_IDS } from './fixtures';
import { buildSearch, loadShared, ranked, type Shared } from './golden-runner';

let shared: Shared;
beforeAll(async () => {
  shared = await loadShared();
}, 120_000);

describe('Export as a Paper plugin by its words', () => {
  it.each(TARGET_IDS)(
    'finds the export on %s',
    (target) => {
      const search = buildSearch(shared, { target, names: false, project: 'empty' });
      for (const text of ['paper', 'paper plugin', 'server plugin', 'spigot']) {
        const ids = ranked(search.ask(text, 'easy')).map((hit) => hit.id);
        expect(ids.slice(0, 3), `${text}: ${ids.slice(0, 3).join(', ')}`).toContain(
          'command:exportPaperPlugin',
        );
      }
    },
    120_000,
  );
});
