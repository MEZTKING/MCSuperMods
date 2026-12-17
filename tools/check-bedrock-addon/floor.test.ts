/**
 * The library floor (ADR 0155 D14 and A11, B1314): every starter and example the target offers,
 * exported by the real exporter and checked, passes the checks, and the entries that export with
 * nothing left out are at least the count `floor.json` pins (a drop fails; a rise is written by
 * `node tools/check-bedrock-addon/index.ts --library --write-floor`).
 *
 * B1300's classifier counted 86 entries with nothing left out and 33 with nothing changed,
 * under ADR 0155 D6 as first written; the real exporter's counts are lower (73 and 5 on both
 * targets at B1314): blocks always go with a named change (Bedrock's sound groups wait for
 * B1330), a mob's animations other than idle and walk are named, Minecraft's own models and
 * pictures are not checked (EL16), and 51 of the library's 91 functions are left out by the
 * translator (B1300 counted roots only).
 *
 * It lives with the tool, not in `@msm/plugin-library`'s tests as the plan's owner row named:
 * the library's package may depend only on the plugin API, the schemas and the targets
 * (`tools/check-deps/layers.json`), and the floor needs the exporter and every plugin's kinds.
 *
 * The same run checks the **Works on Bedrock** marks (ADR 0160 D2, B1435): the library reads
 * `packages/plugins/library/src/bedrock-marks.json` as data, and a mark that no longer matches the
 * measured set fails here (written by `--library --write-marks`).
 */

import {
  bedrockMarkOf,
  bedrockMarks,
  nothingLeftOutCount,
} from '@msm/plugin-library/bedrock-marks';
import { describe, expect, it, vi } from 'vitest';
import { ALL_TARGETS, parseArgs } from './cli.ts';
import { checkLibrary, marksOf, readFloor, readMarks } from './run.ts';

vi.setConfig({ testTimeout: 300_000 });

// The targets that export for Bedrock, by their facts' presence: an older target leaves Export
// for Bedrock out (ADR 0158 D9; the sample's test checks that it has no facts, B1383c).
describe.each(ALL_TARGETS)('the library on %s', (id) => {
  it('exports every entry with no finding, at or above its floor', async () => {
    const floor = (await readFloor())[id];
    expect(floor).toBeDefined();
    const library = await checkLibrary(id);
    console.info(
      `${id}: ${library.entries.length} entries, ${library.nothingLeftOut} with nothing left out, ${library.whole} whole`,
    );
    expect(library.entries.filter((entry) => entry.findings.length > 0)).toEqual([]);
    expect(library.nothingLeftOut).toBeGreaterThanOrEqual(
      floor?.nothingLeftOut ?? Number.POSITIVE_INFINITY,
    );
    expect(library.whole).toBeGreaterThanOrEqual(floor?.whole ?? Number.POSITIVE_INFINITY);
    // The marks the library reads are the measured set.
    const measured = marksOf(library);
    expect(measured).toEqual((await readMarks())[id]);
    expect(bedrockMarks[id]).toEqual(measured);
    expect(nothingLeftOutCount(id)).toBe(library.nothingLeftOut);
    for (const key of measured.withChanges) expect(measured.works).not.toContain(key);
    // An entry whose only change is a name works on Bedrock without a mark of changes.
    for (const entry of library.entries) {
      const mark = bedrockMarkOf(entry.key, id);
      if (entry.fit === 'whole' || (entry.fit === 'changes' && entry.namesOnly))
        expect(mark).toBe('works');
      else if (entry.fit === 'changes') expect(mark).toBe('changes');
      else expect(mark).toBe('none');
    }
  });
});

describe('the marks (B1435)', () => {
  it('hold at least the floor a target (73, 40 of them with changes beyond a name, at B1435)', async () => {
    const floor = await readFloor();
    for (const id of ALL_TARGETS) {
      expect(nothingLeftOutCount(id)).toBeGreaterThanOrEqual(
        floor[id]?.nothingLeftOut ?? Number.POSITIVE_INFINITY,
      );
      expect(bedrockMarks[id]?.withChanges.length).toBeGreaterThanOrEqual(40);
    }
  });

  it('are written only with --library', () => {
    expect(parseArgs(['--library', '--write-marks']).writeMarks).toBe(true);
    expect(parseArgs(['--library']).writeMarks).toBe(false);
    expect(() => parseArgs(['--write-marks', '--sample'])).toThrow(/needs --library/);
  });
});
