/**
 * The Try it follow-ups path (ADR 0147; plan `docs/PLAN-try-it-follow-ups.md`). B1160 made this
 * file with one skipped test so the batch's briefs have one place for their end-to-end checks;
 * B1177 fills it (real shapes underfoot, light and night, sounds, a working furnace, a mob that
 * is hurt and dies, a portal travelled through, From my world in the Nether) and unskips it.
 */
import { expect, test } from 'playwright/test';

test.skip('Try it follow-ups: the batch end to end (B1177 fills this test)', async () => {
  expect(true).toBe(true);
});
