import { describe, expect, it } from 'vitest';
import {
  createMemoryFileSystem,
  createPoint,
  elementBodyBytes,
  HistoryPointFormatError,
  isKeptPoint,
  parsePoint,
  projectFilesOf,
  saveProject,
  serialisePoint,
  summaryOf,
  summaryOfProjectFile,
  utf8,
} from '../../src/index';
import { testRegistry } from '../helpers/kinds';
import { sampleProject } from '../helpers/sample';
import { makePoint, sha256 } from './helpers';

const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 1, 2, 3]);

describe('point manifests', () => {
  it('reads back exactly what it writes, with sorted keys and a trailing newline', () => {
    const { point } = makePoint(
      sampleProject(),
      testRegistry(),
      {
        'assets/alpha/textures/thing.png': PNG,
      },
      { name: 'Before the new mob', kind: 'named' },
    );
    const text = serialisePoint(point);
    expect(text.endsWith('}\n')).toBe(true);
    expect(text.indexOf('"counts"')).toBeLessThan(text.indexOf('"createdAt"'));
    const read = parsePoint(text);
    expect(read).toEqual(point);
    expect(serialisePoint(read)).toBe(text);
  });

  it('counts elements by kind, pictures, sounds and other files', () => {
    const { point } = makePoint(sampleProject(), testRegistry(), {
      'assets/alpha/textures/thing.png': PNG,
      'assets/alpha/sounds/hit.ogg': 'ogg',
      'assets/beta/models/gear.bbmodel': '{}',
    });
    expect(point.counts).toEqual({
      elements: 3,
      kinds: { 'test:thing': 3 },
      pictures: 1,
      sounds: 1,
      otherAssets: 1,
    });
    expect(point.project).toEqual({
      name: 'Sample',
      namespaces: ['alpha', 'beta'],
      plugins: ['test.things'],
      settings: { 'export.zip': true },
      targets: ['mc-1.0'],
    });
  });

  it('writes the same bytes as saveProject for the project file and every element', async () => {
    const project = sampleProject();
    const registry = testRegistry();
    const fs = createMemoryFileSystem();
    await saveProject(fs, project, registry);
    const saved = fs.snapshot();
    const files = projectFilesOf(project, registry);
    expect([...files.keys()]).toEqual(
      Object.keys(saved).filter((path) => !path.startsWith('assets')),
    );
    for (const [path, bytes] of files)
      expect(utf8.decode(bytes)).toBe(utf8.decode(saved[path] as Uint8Array));
  });

  it('reads the project summary from msm.project.json the same as from memory', () => {
    const project = sampleProject();
    const files = projectFilesOf(project, testRegistry());
    expect(summaryOfProjectFile(files.get('msm.project.json') as Uint8Array)).toEqual(
      summaryOf(project),
    );
  });

  it('gives a renamed element the same body hash under its new id', () => {
    const registry = testRegistry();
    const before = sampleProject();
    const after = sampleProject();
    (after.namespaces[0]?.elements[1] as { id: string }).id = 'alpha:cog';
    const a = projectFilesOf(before, registry).get(
      'content/alpha/thing/sprocket.json',
    ) as Uint8Array;
    const b = projectFilesOf(after, registry).get('content/alpha/thing/cog.json') as Uint8Array;
    expect(sha256(a)).not.toBe(sha256(b));
    expect(sha256(elementBodyBytes(a) as Uint8Array)).toBe(
      sha256(elementBodyBytes(b) as Uint8Array),
    );
    expect(elementBodyBytes(utf8.encode('[1]'))).toBeUndefined();
    expect(elementBodyBytes(utf8.encode('not json'))).toBeUndefined();
  });

  it('keeps named and published points whatever their kind says', () => {
    expect(isKeptPoint({ kind: 'named' })).toBe(true);
    expect(isKeptPoint({ kind: 'published' })).toBe(true);
    expect(isKeptPoint({ kind: 'save', name: 'Good moment' })).toBe(true);
    expect(isKeptPoint({ kind: 'save' })).toBe(false);
    expect(isKeptPoint({ kind: 'before' })).toBe(false);
  });
});

describe('parsePoint checks every field', () => {
  const good = (): Record<string, unknown> =>
    JSON.parse(serialisePoint(makePoint(sampleProject(), testRegistry()).point)) as Record<
      string,
      unknown
    >;
  const broken: [string, (raw: Record<string, unknown>) => void, RegExp][] = [
    ['formatVersion', (raw) => (raw.formatVersion = 2), /formatVersion/],
    ['id', (raw) => (raw.id = 'a b'), /id/],
    ['sequence', (raw) => (raw.sequence = -1), /sequence/],
    ['createdAt', (raw) => (raw.createdAt = 'yesterday'), /createdAt/],
    ['kind', (raw) => (raw.kind = 'autosave'), /kind/],
    ['label', (raw) => (raw.label = 3), /label/],
    ['name', (raw) => (raw.name = ' '), /name/],
    ['reason', (raw) => (raw.reason = false), /reason/],
    ['project', (raw) => (raw.project = []), /project/],
    [
      'project.targets',
      (raw) => ((raw.project as Record<string, unknown>).targets = 'mc'),
      /project\.targets/,
    ],
    [
      'project.settings',
      (raw) => ((raw.project as Record<string, unknown>).settings = 1),
      /project\.settings/,
    ],
    [
      'files outside a point',
      (raw) =>
        ((raw.files as Record<string, unknown>)['.msm/undo/x'] = {
          sha256: 'a'.repeat(64),
          size: 1,
        }),
      /files/,
    ],
    [
      'files escaping the project',
      (raw) =>
        ((raw.files as Record<string, unknown>)['content/../x.json'] = {
          sha256: 'a'.repeat(64),
          size: 1,
        }),
      /files/,
    ],
    [
      'a sha256',
      (raw) =>
        ((
          (raw.files as Record<string, Record<string, unknown>>)['msm.project.json'] as Record<
            string,
            unknown
          >
        ).sha256 = 'ABC'),
      /sha256/,
    ],
    [
      'a size',
      (raw) =>
        ((
          (raw.files as Record<string, Record<string, unknown>>)['msm.project.json'] as Record<
            string,
            unknown
          >
        ).size = 1.5),
      /size/,
    ],
    [
      'the project file',
      (raw) => delete (raw.files as Record<string, unknown>)['msm.project.json'],
      /msm\.project\.json/,
    ],
    [
      'counts',
      (raw) => ((raw.counts as Record<string, unknown>).pictures = -2),
      /counts\.pictures/,
    ],
    [
      'counts.kinds',
      (raw) => ((raw.counts as Record<string, unknown>).kinds = { x: 'one' }),
      /counts\.kinds/,
    ],
  ];
  for (const [what, breakIt, message] of broken) {
    it(`refuses a wrong ${what}`, () => {
      const raw = good();
      breakIt(raw);
      expect(() => parsePoint(JSON.stringify(raw))).toThrow(HistoryPointFormatError);
      expect(() => parsePoint(JSON.stringify(raw))).toThrow(message);
    });
  }

  it('refuses text that is not JSON and drops unknown fields', () => {
    expect(() => parsePoint('{')).toThrow(HistoryPointFormatError);
    const raw = good();
    raw.extra = 1;
    expect(parsePoint(JSON.stringify(raw))).not.toHaveProperty('extra');
  });

  it('checks a point it creates the same way', () => {
    const registry = testRegistry();
    expect(() =>
      createPoint(
        {
          id: 'p1',
          sequence: 1,
          createdAt: '2026-12-10T12:00:00Z',
          kind: 'save',
          label: '',
          project: summaryOf(sampleProject()),
          files: { 'original/mod.jar': { sha256: 'a'.repeat(64), size: 1 } },
        },
        registry,
      ),
    ).toThrow(HistoryPointFormatError);
  });
});
