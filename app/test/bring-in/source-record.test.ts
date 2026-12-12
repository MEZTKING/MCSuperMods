import type { Json, JsonObject } from '@msm/plugin-api';
import { describe, expect, it } from 'vitest';
import {
  ORIGINAL_DIR,
  originalCopyPath,
  readSourceRecord,
  removeSourceRecord,
  SOURCE_KINDS,
  SOURCE_SETTING,
  type SourceRecord,
  sourceRecordJson,
  writeSourceRecord,
} from '../../src/renderer/src/bring-in/source-record';

const SHA512 = 'ab'.repeat(64);
const SHA1 = 'cd'.repeat(20);

/** A made-up record: MSM's own names and links, nobody's real pack. */
function record(): SourceRecord {
  return {
    name: 'Made-up Pack',
    authors: ['Test Author', 'Second Author'],
    link: 'https://example.invalid/made-up-pack',
    version: '1.0.0',
    licence: { id: 'MIT', name: 'MIT License', url: 'https://example.invalid/licence' },
    sha512: SHA512,
    fileName: 'made-up-pack.zip',
    kind: 'datapack',
    broughtIn: '2026-12-10T12:00:00.000Z',
  };
}

function withField(field: string, value: Json | undefined): Record<string, Json> {
  const json = { ...sourceRecordJson(record()) } as Record<string, Json | undefined>;
  if (value === undefined) delete json[field];
  else json[field] = value;
  return { [SOURCE_SETTING]: json as JsonObject };
}

describe('the source record', () => {
  it('writes the record under msm.source with sorted keys and keeps the other settings', () => {
    const settings = writeSourceRecord({ 'export.zip': true }, record());
    expect(Object.keys(settings)).toEqual(['export.zip', SOURCE_SETTING]);
    const json = settings[SOURCE_SETTING] as JsonObject;
    expect(Object.keys(json)).toEqual([
      'authors',
      'broughtIn',
      'fileName',
      'kind',
      'licence',
      'link',
      'name',
      'sha512',
      'version',
    ]);
    expect(Object.keys(json.licence as JsonObject)).toEqual(['id', 'name', 'url']);
  });

  it('reads back what it wrote', () => {
    const settings = writeSourceRecord({}, record());
    expect(readSourceRecord(settings)).toEqual({ state: 'ok', record: record() });
  });

  it('reads none when the setting is missing', () => {
    expect(readSourceRecord({ 'export.zip': true })).toEqual({ state: 'none' });
  });

  it('reads a record with only the members it needs and an empty licence', () => {
    const bare: SourceRecord = {
      name: 'Bare',
      authors: [],
      licence: {},
      sha512: SHA512,
      fileName: 'bare.jar',
      kind: 'fabric-mod',
      broughtIn: '2026-12-10T00:00:00Z',
    };
    expect(readSourceRecord(writeSourceRecord({}, bare))).toEqual({ state: 'ok', record: bare });
  });

  it('ignores members it does not know', () => {
    const settings = withField('fromANewerMsm', 'yes');
    expect(readSourceRecord(settings)).toEqual({ state: 'ok', record: record() });
  });

  it('accepts every kind of pack or mod and no other', () => {
    for (const kind of SOURCE_KINDS) {
      expect(readSourceRecord(withField('kind', kind)).state, kind).toBe('ok');
    }
    // A Bedrock pack comes in since B1344 (ADR 0151 R4); a modpack and a world never do.
    expect(SOURCE_KINDS).toContain('bedrock-pack');
    for (const kind of ['modpack', 'world', 'unknown', 3]) {
      expect(readSourceRecord(withField('kind', kind)), String(kind)).toMatchObject({
        state: 'invalid',
        field: 'kind',
      });
    }
  });

  it('keeps a Bedrock pack’s manifest UUID and refuses anything else there (ADR 0151 R4)', () => {
    const uuid = '0d5e1a2b-3c4d-4e5f-8a6b-7c8d9e0f1a2b';
    const bedrock: SourceRecord = { ...record(), kind: 'bedrock-pack', uuid };
    const settings = writeSourceRecord({}, bedrock);
    expect(readSourceRecord(settings)).toEqual({ state: 'ok', record: bedrock });
    expect(readSourceRecord(withField('uuid', 'not a uuid'))).toMatchObject({
      state: 'invalid',
      field: 'uuid',
    });
  });

  it.each([
    ['name', undefined],
    ['name', ''],
    ['name', 'x'.repeat(257)],
    ['name', 'line\nbreak'],
    ['authors', 'One Author'],
    ['authors', Array.from({ length: 65 }, (_, index) => `Author ${index}`)],
    ['sha512', 'AB'.repeat(64)],
    ['sha512', 'ab'.repeat(20)],
    ['fileName', 'folder/pack.zip'],
    ['fileName', '..'],
    ['fileName', 'a\\b.zip'],
    ['link', 'javascript:alert(1)'],
    ['link', 'file:///home/pack.zip'],
    ['link', 'not a link'],
    ['version', 7],
    ['broughtIn', '10 December 2026'],
    ['broughtIn', '2026-13-40T99:00:00Z'],
    ['licence', 'MIT'],
    ['base', 'original/x.jar'],
  ] as [string, Json | undefined][])('reads a record whose %s is %j as invalid', (field, value) => {
    const read = readSourceRecord(withField(field, value));
    expect(read.state).toBe('invalid');
    if (read.state === 'invalid') expect(read.field.startsWith(field)).toBe(true);
  });

  it('names the field of a wrong author and a wrong licence link', () => {
    expect(readSourceRecord(withField('authors', ['Fine', '']))).toMatchObject({
      state: 'invalid',
      field: 'authors[1]',
    });
    expect(
      readSourceRecord(withField('licence', { id: 'MIT', url: 'ftp://example.invalid/x' })),
    ).toMatchObject({ state: 'invalid', field: 'licence.url' });
  });

  it('reads a record that is not an object as invalid', () => {
    expect(readSourceRecord({ [SOURCE_SETTING]: 'Made-up Pack' })).toMatchObject({
      state: 'invalid',
      field: SOURCE_SETTING,
    });
  });

  it('keeps an add-on base pinned on Modrinth', () => {
    const addOn: SourceRecord = {
      ...record(),
      kind: 'fabric-mod',
      base: {
        modrinth: {
          projectId: 'AbCd1234',
          versionId: 'EfGh5678',
          title: 'Made-up Mod',
          fileName: 'made-up-mod-1.0.0.jar',
          url: 'https://cdn.modrinth.com/data/AbCd1234/versions/EfGh5678/made-up-mod-1.0.0.jar',
          sha1: SHA1,
          sha512: SHA512,
          size: 1234,
        },
      },
    };
    expect(readSourceRecord(writeSourceRecord({}, addOn))).toEqual({
      state: 'ok',
      record: addOn,
    });
  });

  it('keeps an add-on base in original/ and refuses one outside it', () => {
    const addOn: SourceRecord = { ...record(), base: { original: 'original/made-up-mod.jar' } };
    expect(readSourceRecord(writeSourceRecord({}, addOn))).toEqual({
      state: 'ok',
      record: addOn,
    });
    for (const original of ['content/x.jar', 'original/../x.jar', 'original/', 'original']) {
      expect(readSourceRecord(withField('base', { original })), original).toMatchObject({
        state: 'invalid',
        field: 'base.original',
      });
    }
  });

  it('refuses a Modrinth base with a wrong hash, size or address', () => {
    const good = {
      projectId: 'AbCd1234',
      versionId: 'EfGh5678',
      title: 'Made-up Mod',
      fileName: 'made-up-mod.jar',
      url: 'https://cdn.modrinth.com/data/x/made-up-mod.jar',
      sha1: SHA1,
      sha512: SHA512,
      size: 1,
    };
    for (const [member, value] of [
      ['sha1', 'zz'],
      ['sha512', SHA1],
      ['size', -1],
      ['size', 1.5],
      ['url', 'http://cdn.modrinth.com/data/x/made-up-mod.jar'],
      ['fileName', 'a/b.jar'],
    ] as [string, Json][]) {
      expect(
        readSourceRecord(withField('base', { modrinth: { ...good, [member]: value } })),
        member,
      ).toMatchObject({ state: 'invalid', field: `base.modrinth.${member}` });
    }
    expect(
      readSourceRecord(withField('base', { modrinth: good, original: 'original/x.jar' })),
    ).toMatchObject({ state: 'invalid', field: 'base' });
  });

  it('refuses to write a wrong record', () => {
    expect(() => writeSourceRecord({}, { ...record(), sha512: 'nope' })).toThrow(
      "The source record's sha512 is not a SHA-512.",
    );
  });

  it('does not change the settings it is given', () => {
    const settings: Record<string, Json> = { 'export.zip': true };
    const written = writeSourceRecord(settings, record());
    expect(settings).toEqual({ 'export.zip': true });
    expect(removeSourceRecord(written)).toEqual({ 'export.zip': true });
    expect(written[SOURCE_SETTING]).toBeDefined();
  });

  it('names the copy of the original only for a single file name', () => {
    expect(ORIGINAL_DIR).toBe('original');
    expect(originalCopyPath('made-up-pack.zip')).toBe('original/made-up-pack.zip');
    for (const name of ['', '.', '..', 'a/b.zip', 'a\\b.zip', 'x'.repeat(256)]) {
      expect(originalCopyPath(name), name).toBeUndefined();
    }
  });
});
