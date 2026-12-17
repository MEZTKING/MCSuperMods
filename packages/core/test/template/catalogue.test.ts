import type { Json } from '@msm/plugin-api';
import { describe, expect, it } from 'vitest';
import {
  parseCatalogueJson,
  readTemplateCatalogueEntry,
  readTemplateIndex,
  readTemplateRecalled,
  TEMPLATE_CATALOGUE_KEYS,
  TemplateFormatError,
  templatePackageFile,
  templatePictureFile,
} from '../../src/template/index';

const SHA = 'a'.repeat(64);
const PICTURE = 'b'.repeat(64);

function version(over: Record<string, Json> = {}): Record<string, Json> {
  return {
    changelog: 'The first version.',
    date: '2026-12-17',
    editions: ['java'],
    elements: { 'msm:block': 1, 'msm:item': 1 },
    file: 'someone.ruby-ore/1.0.0.msmtemplate',
    hasScripts: false,
    licence: 'CC-BY-4.0',
    madeWith: '9.9.0',
    picture: PICTURE,
    plugins: {},
    sha256: SHA,
    size: 2413,
    targets: ['mc-99.0'],
    version: '1.0.0',
    ...over,
  };
}

function entry(over: Record<string, Json> = {}): Record<string, Json> {
  return {
    author: 'Someone',
    category: 'Blocks',
    description: 'An ore that drops rubies.',
    formatVersion: 1,
    id: 'someone.ruby-ore',
    owner: 'someone',
    talk: 'https://github.com/example/community/issues/7',
    title: 'Ruby ore',
    versions: [version()],
    ...over,
  };
}

function index(over: Record<string, Json> = {}): Record<string, Json> {
  const { formatVersion: _formatVersion, owner: _owner, ...head } = entry();
  return {
    indexVersion: 1,
    recalled: [],
    templates: [{ ...head, versions: [version({ checked: { msm: '9.9.0', works: false } })] }],
    updated: '2026-12-17',
    ...over,
  };
}

function fieldOf(read: () => unknown): string {
  try {
    read();
  } catch (error) {
    if (error instanceof TemplateFormatError) return error.field;
    throw error;
  }
  throw new Error('it was read');
}

describe('template-entry.json (ADR 0161 D5, D6)', () => {
  it('reads a valid entry', () => {
    const read = readTemplateCatalogueEntry(entry());
    expect(read.id).toBe('someone.ruby-ore');
    expect(read.versions[0]?.file).toBe(templatePackageFile('someone.ruby-ore', '1.0.0'));
    expect(read.versions[0]?.checked).toBeUndefined();
    expect(read.talk).toBe('https://github.com/example/community/issues/7');
  });

  it('names the package and picture files by id and version', () => {
    expect(templatePackageFile('someone.ruby-ore', '1.2.0')).toBe(
      'someone.ruby-ore/1.2.0.msmtemplate',
    );
    expect(templatePictureFile('someone.ruby-ore', '1.2.0')).toBe('someone.ruby-ore/1.2.0.png');
  });

  it('reads the optional checked mark of a version', () => {
    const read = readTemplateCatalogueEntry(
      entry({ versions: [version({ checked: { msm: '9.9.0', works: false } })] }),
    );
    expect(read.versions[0]?.checked).toEqual({ msm: '9.9.0', works: false });
  });

  it('refuses an unknown field at every level, naming it', () => {
    expect(fieldOf(() => readTemplateCatalogueEntry(entry({ downloads: 9 })))).toBe('downloads');
    expect(
      fieldOf(() => readTemplateCatalogueEntry(entry({ versions: [version({ stars: 5 })] }))),
    ).toBe('versions[0].stars');
    expect(
      fieldOf(() =>
        readTemplateCatalogueEntry(
          entry({ versions: [version({ checked: { msm: '9.9.0', works: true, by: 'x' } })] }),
        ),
      ),
    ).toBe('versions[0].checked.by');
  });

  it("refuses a version's fields that are not as the format says", () => {
    const cases: [Record<string, Json>, string][] = [
      [{ version: '1.0' }, 'versions[0].version'],
      [{ file: '../evil.msmtemplate' }, 'versions[0].file'],
      [{ file: 'someone.ruby-ore/2.0.0.msmtemplate' }, 'versions[0].file'],
      [{ sha256: 'A'.repeat(64) }, 'versions[0].sha256'],
      [{ size: 0 }, 'versions[0].size'],
      [{ size: 5 * 1024 * 1024 + 1 }, 'versions[0].size'],
      [{ date: '2026-02-30' }, 'versions[0].date'],
      [{ picture: 'png' }, 'versions[0].picture'],
      [{ licence: 'GPL-3.0-only' }, 'versions[0].licence'],
      [{ editions: [] }, 'versions[0].editions'],
      [{ hasScripts: 1 }, 'versions[0].hasScripts'],
      [{ changelog: ' ' }, 'versions[0].changelog'],
      [{ checked: { msm: 'next', works: true } }, 'versions[0].checked.msm'],
      [{ checked: { msm: '9.9.0' } }, 'versions[0].checked.works'],
    ];
    for (const [over, field] of cases) {
      expect(
        fieldOf(() => readTemplateCatalogueEntry(entry({ versions: [version(over)] }))),
        JSON.stringify(over),
      ).toBe(field);
    }
  });

  it("refuses the entry's fields that are not as the format says", () => {
    expect(fieldOf(() => readTemplateCatalogueEntry(entry({ formatVersion: 2 })))).toBe(
      'formatVersion',
    );
    expect(fieldOf(() => readTemplateCatalogueEntry(entry({ id: 'Ruby' })))).toBe('id');
    expect(fieldOf(() => readTemplateCatalogueEntry(entry({ owner: 'not a login' })))).toBe(
      'owner',
    );
    expect(fieldOf(() => readTemplateCatalogueEntry(entry({ talk: 'http://example.com/x' })))).toBe(
      'talk',
    );
    expect(fieldOf(() => readTemplateCatalogueEntry(entry({ versions: [] })))).toBe('versions');
    expect(
      fieldOf(() => readTemplateCatalogueEntry(entry({ versions: [version(), version()] }))),
    ).toBe('versions');
  });
});

describe("a version's Bedrock count (ADR 0163 D9; B1503)", () => {
  it('reads it from an entry and an index, and leaves it out where it is not', () => {
    const counted = version({ bedrock: { leftOut: 1, total: 2 } });
    expect(readTemplateCatalogueEntry(entry({ versions: [counted] })).versions[0]?.bedrock).toEqual(
      { leftOut: 1, total: 2 },
    );
    const { formatVersion: _formatVersion, owner: _owner, ...head } = entry();
    const read = readTemplateIndex(index({ templates: [{ ...head, versions: [counted] }] }));
    expect(read.indexVersion).toBe(1);
    expect(read.templates[0]?.versions[0]?.bedrock).toEqual({ leftOut: 1, total: 2 });
    const both = version({ editions: ['java', 'bedrock'], bedrock: { leftOut: 0, total: 2 } });
    expect(readTemplateCatalogueEntry(entry({ versions: [both] })).versions[0]?.bedrock).toEqual({
      leftOut: 0,
      total: 2,
    });
  });

  it('reads an index made before it, without the field, unchanged', () => {
    const old = index();
    const read = readTemplateIndex(structuredClone(old));
    expect(read.templates[0]?.versions[0]?.bedrock).toBeUndefined();
    expect('bedrock' in (read.templates[0]?.versions[0] ?? {})).toBe(false);
    const { checked: _checked, ...fields } = read.templates[0]?.versions[0] ?? {};
    const oldTemplate = (old.templates as Record<string, Json>[])[0] ?? {};
    const { checked: _was, ...wasFields } =
      (oldTemplate.versions as Record<string, Json>[])[0] ?? {};
    expect(fields).toEqual(wasFields);
  });

  it('refuses a malformed count, naming the field', () => {
    const cases: [Json, string][] = [
      ['1 of 2', 'versions[0].bedrock'],
      [{ leftOut: 1 }, 'versions[0].bedrock.total'],
      [{ total: 2 }, 'versions[0].bedrock.leftOut'],
      [{ leftOut: 1, total: 2, why: 'x' }, 'versions[0].bedrock.why'],
      [{ leftOut: -1, total: 2 }, 'versions[0].bedrock.leftOut'],
      [{ leftOut: 1.5, total: 2 }, 'versions[0].bedrock.leftOut'],
      [{ leftOut: 3, total: 2 }, 'versions[0].bedrock.leftOut'],
      [{ leftOut: 0, total: 3 }, 'versions[0].bedrock.total'],
      [{ leftOut: 0, total: 0 }, 'versions[0].bedrock.total'],
    ];
    for (const [bedrock, field] of cases) {
      expect(
        fieldOf(() => readTemplateCatalogueEntry(entry({ versions: [version({ bedrock })] }))),
        JSON.stringify(bedrock),
      ).toBe(field);
    }
    const both = version({ editions: ['java', 'bedrock'], bedrock: { leftOut: 1, total: 2 } });
    expect(fieldOf(() => readTemplateCatalogueEntry(entry({ versions: [both] })))).toBe(
      'versions[0].bedrock.leftOut',
    );
  });
});

describe('templates/index.json', () => {
  it('reads a valid index, with the optional checked mark', () => {
    const read = readTemplateIndex(index());
    expect(read.indexVersion).toBe(1);
    expect(read.templates[0]?.versions[0]?.checked).toEqual({ msm: '9.9.0', works: false });
    expect(readTemplateIndex(index({ templates: [], updated: null })).updated).toBeNull();
  });

  it('stays strict: an unknown field is refused at every level', () => {
    expect(fieldOf(() => readTemplateIndex(index({ signature: 'x' })))).toBe('signature');
    const withOwner = index();
    (withOwner.templates as Record<string, Json>[])[0] = {
      ...((withOwner.templates as Record<string, Json>[])[0] as Record<string, Json>),
      owner: 'someone',
    };
    expect(fieldOf(() => readTemplateIndex(withOwner))).toBe('templates[0].owner');
    expect(Object.isFrozen(TEMPLATE_CATALOGUE_KEYS)).toBe(true);
  });

  it('refuses another index version, a template twice and a bad date', () => {
    expect(fieldOf(() => readTemplateIndex(index({ indexVersion: 2 })))).toBe('indexVersion');
    const one = (index().templates as Json[])[0] as Json;
    expect(fieldOf(() => readTemplateIndex(index({ templates: [one, one] })))).toBe('templates');
    expect(fieldOf(() => readTemplateIndex(index({ updated: 'today' })))).toBe('updated');
    expect(fieldOf(() => readTemplateIndex(index({ updated: undefined as unknown as Json })))).toBe(
      'updated',
    );
  });

  it('reads recalled versions and refuses a bad one', () => {
    const first: Record<string, Json> = {
      date: '2026-12-17',
      id: 'someone.ruby-ore',
      reason: 'It breaks worlds.',
      version: '1.0.0',
    };
    const recalled: Record<string, Json>[] = [
      first,
      {
        date: '2026-12-17',
        id: 'someone.ruby-ore',
        note: 'https://github.com/example/community/issues/8',
        reason: 'Every version.',
        version: '*',
      },
    ];
    expect(readTemplateIndex(index({ recalled })).recalled).toHaveLength(2);
    expect(fieldOf(() => readTemplateIndex(index({ recalled: [first, first] })))).toBe('recalled');
    expect(
      fieldOf(() => readTemplateIndex(index({ recalled: [{ ...first, version: 'latest' }] }))),
    ).toBe('recalled[0].version');
  });
});

describe('templates/recalled.json', () => {
  it('reads the file and refuses another format version', () => {
    expect(readTemplateRecalled({ formatVersion: 1, recalled: [] })).toEqual({
      formatVersion: 1,
      recalled: [],
    });
    expect(fieldOf(() => readTemplateRecalled({ formatVersion: 2, recalled: [] }))).toBe(
      'formatVersion',
    );
  });
});

describe('parseCatalogueJson', () => {
  it('names a file that is not JSON or too large', () => {
    expect(() => parseCatalogueJson('templates/index.json', '{')).toThrow(
      /templates\/index.json is not JSON/,
    );
    expect(() => parseCatalogueJson('x.json', '{"a":1}', 3)).toThrow(/larger than 3 bytes/);
    expect(parseCatalogueJson('x.json', '{"a":1}')).toEqual({ a: 1 });
  });
});
