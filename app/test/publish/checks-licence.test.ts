/**
 * The brought-in licences before a publish (ADR 0152 D12, ADR 0151 D13; B1267): each licence
 * family, the tick box that lets Publish on, and nothing for open licences.
 */

import type { Json } from '@msm/core';
import { describe, expect, it } from 'vitest';
import {
  SOURCE_SETTING,
  type SourceRecord,
  sourceRecordJson,
} from '../../src/renderer/src/bring-in/source-record';
import { publishBlocked } from '../../src/renderer/src/publish/checks';
import {
  CREDIT_IN_DESCRIPTION,
  licenceChecks,
} from '../../src/renderer/src/publish/checks-licence';

/** A made-up record: MSM's own names, nobody's real pack. */
function record(id: string | undefined, overrides: Partial<SourceRecord> = {}): SourceRecord {
  return {
    name: 'Made-up Pack',
    authors: ['Test Author'],
    licence: id === undefined ? {} : { id },
    sha512: 'ab'.repeat(64),
    fileName: 'made-up-pack.zip',
    kind: 'datapack',
    broughtIn: '2026-12-11T12:00:00.000Z',
    ...overrides,
  };
}

const modWith = (...records: SourceRecord[]): { settings: Record<string, Json> } => ({
  settings: {
    [SOURCE_SETTING]:
      records.length === 1
        ? sourceRecordJson(records[0] as SourceRecord)
        : records.map((each) => sourceRecordJson(each)),
  },
});

describe('the licence checks of a publish', () => {
  it.each([
    ['all rights reserved', 'LicenseRef-All-Rights-Reserved', 'All rights reserved'],
    ['no licence', undefined, 'No licence found'],
    ['the author’s own terms', 'LicenseRef-Custom', 'The author’s own terms'],
    ['no derivatives', 'CC-BY-ND-4.0', 'CC BY-ND 4.0'],
  ])('blocks %s until the permission box is ticked', (_family, id, name) => {
    const checks = licenceChecks(modWith(record(id)));
    expect(checks).toHaveLength(1);
    const [check] = checks;
    expect(check?.level).toBe('blocks');
    expect(check?.sentence).toBe(
      `This mod holds files from Made-up Pack by Test Author (${name}). Modrinth’s rules say you must have the right to share everything you upload.`,
    );
    expect(check?.confirm).toBe('I have Test Author’s permission to share this');
    expect(publishBlocked(checks)).toBe(true);
    expect(publishBlocked(checks, new Set([check?.id ?? '']))).toBe(false);
  });

  it.each([
    ['credit', 'CC-BY-4.0'],
    ['the same licence', 'GPL-3.0-only'],
    ['no money', 'CC-BY-NC-4.0'],
  ])('says a licence that asks for %s, with the credit line in the description', (_, id) => {
    const checks = licenceChecks(modWith(record(id)));
    expect(checks).toHaveLength(1);
    expect(checks[0]?.level).toBe('says');
    expect(checks[0]?.sentence).toMatch(/^This mod holds files from Made-up Pack by Test Author/);
    expect(checks[0]?.sentence.endsWith(CREDIT_IN_DESCRIPTION)).toBe(true);
    expect(publishBlocked(checks)).toBe(false);
  });

  it.each([
    ['an open licence', 'MIT'],
    ['the public domain', 'CC0-1.0'],
  ])('says nothing for %s', (_, id) => {
    expect(licenceChecks(modWith(record(id)))).toEqual([]);
  });

  it('checks each source once, and nothing for a mod without brought-in files', () => {
    const one = record('LicenseRef-All-Rights-Reserved');
    const other = record(undefined, { name: 'Other Pack', authors: [], sha512: 'cd'.repeat(64) });
    const checks = licenceChecks(modWith(one, one, other));
    expect(checks.map((check) => check.level)).toEqual(['blocks', 'blocks']);
    expect(checks[1]?.sentence).toMatch(/^This mod holds files from Other Pack \(No licence/);
    expect(checks[1]?.confirm).toBe('I have its author’s permission to share this');
    expect(new Set(checks.map((check) => check.id)).size).toBe(2);
    // Both ticks are needed.
    expect(publishBlocked(checks, new Set([checks[0]?.id ?? '']))).toBe(true);
    expect(licenceChecks({ settings: {} })).toEqual([]);
    expect(licenceChecks(null)).toEqual([]);
  });
});
