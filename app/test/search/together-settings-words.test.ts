/**
 * Settings > **Working together** is found by the words people type (B1478, ADR 0162 D2): its
 * three lines in the top three for their own words on every target. B1484 takes these into the
 * fixed query set (`golden-queries.json`).
 */
import { beforeAll, describe, expect, it } from 'vitest';
import { TARGET_IDS } from './fixtures';
import { buildSearch, loadShared, ranked, type Shared } from './golden-runner';

let shared: Shared;
beforeAll(async () => {
  shared = await loadShared();
}, 120_000);

const QUERIES: readonly (readonly [string, string])[] = [
  ['your name for others', 'setting:together-name'],
  ['stun server', 'setting:together-finding'],
  ['finding each other', 'setting:together-finding'],
  ['turn server', 'setting:together-relay'],
  ['relay password', 'setting:together-relay'],
  ['only through my relay', 'setting:together-relay'],
];

describe('Settings > Working together by its words', () => {
  it.each(TARGET_IDS)(
    'finds its lines on %s',
    (target) => {
      const search = buildSearch(shared, { target, names: false, project: 'empty' });
      for (const [text, id] of QUERIES) {
        const ids = ranked(search.ask(text, 'easy')).map((hit) => hit.id);
        expect(ids.slice(0, 3), `${text}: ${ids.slice(0, 3).join(', ')}`).toContain(id);
      }
    },
    120_000,
  );
});
