/**
 * `commands.collapseIntoWorldDesign` (ADR 0139 D8 and D9; B925 part 2, **Open in the World
 * designer**): the elements an old Make a world flow wrote are replaced by one design, as one
 * undo step, the reverse of `expandWorldDesign`. Core knows no kinds, so the kinds here are
 * stand-ins: a "design" that lowers to its World Type, a noise and a shared tag entry, and the
 * 1:1 kinds those files belong to. The real kinds are checked in the app's
 * `app/test/world-designer/flow-world.test.ts`.
 */
import type { Element, ElementKind, Json, OutputFile } from '@msm/plugin-api';
import { describe, expect, it } from 'vitest';
import {
  CommandStack,
  commands,
  createElement,
  createEmptyProject,
  createMemoryFileSystem,
  DuplicateElementError,
  ElementKindRegistry,
  ElementNotFoundError,
  lowerProject,
  type Project,
  saveProject,
} from '../src/index';
import { fixedNow } from './helpers/kinds';
import { testTarget } from './helpers/target';

function oneToOne(id: string, folder: string, merge?: OutputFile['merge']): ElementKind {
  return {
    id,
    schema: `::test::${folder}`,
    folder,
    lower: (element) => {
      const colon = element.id.indexOf(':');
      return [
        {
          path: `data/${element.id.slice(0, colon)}/${folder}/${element.id.slice(colon + 1)}.json`,
          contents: structuredClone(element.data),
          layer: 'datapack',
          schema: `::test::${folder}`,
          ...(merge === undefined ? {} : { merge }),
        },
      ];
    },
  };
}

const PRESET = oneToOne('test:preset', 'preset');
const NOISE = oneToOne('test:noise', 'noise');
const TAG = oneToOne('test:tag', 'tags', 'tag');

const make = (id: string, kind: string, data: Json) =>
  createElement({ id: id as Element['id'], kind, data, now: fixedNow });

function designElements(design: Element): Element[] {
  const size = (design.data as { size: number }).size;
  return [
    make(design.id, PRESET.id, { land: `${design.id}/noise/land` }),
    make(`${design.id}/noise/land`, NOISE.id, { octaves: size }),
    make('minecraft:normal', TAG.id, { values: [design.id] }),
  ];
}

const DESIGN: ElementKind = {
  id: 'test:design',
  schema: '::test::Design',
  folder: 'design',
  lower: (element, target) =>
    designElements(element).flatMap((entry) => {
      const kind = [PRESET, NOISE, TAG].find((candidate) => candidate.id === entry.kind);
      return (kind?.lower(entry, target) ?? []) as OutputFile[];
    }),
};

function registry(): ElementKindRegistry {
  const kinds = new ElementKindRegistry();
  for (const kind of [DESIGN, PRESET, NOISE, TAG]) kinds.register(kind);
  return kinds;
}

/** A project as an old flow wrote it: the loose elements, a shared tag with another entry. */
function looseProject(): Project {
  const project = createEmptyProject('Sunny');
  project.namespaces.push(
    {
      name: 'isles',
      elements: [
        make('isles:a_rock', NOISE.id, { octaves: 1 }),
        make('isles:sunny', PRESET.id, { land: 'isles:sunny/noise/land' }),
        make('isles:sunny/noise/land', NOISE.id, { octaves: 3 }),
      ],
      assets: [],
    },
    {
      name: 'minecraft',
      elements: [make('minecraft:normal', TAG.id, { values: ['isles:sunny', 'isles:other'] })],
      assets: [],
    },
  );
  return project;
}

const design = () => make('isles:sunny', DESIGN.id, { size: 3 });

async function savedBytes(project: Project): Promise<Record<string, string>> {
  const fs = createMemoryFileSystem();
  await saveProject(fs, project, registry());
  const out: Record<string, string> = {};
  for (const [path, bytes] of Object.entries(fs.snapshot())) {
    out[path] = new TextDecoder().decode(bytes);
  }
  return out;
}

const REMOVES = [
  { id: 'isles:sunny', kind: PRESET.id },
  { id: 'isles:sunny/noise/land', kind: NOISE.id },
] as const;

describe('commands.collapseIntoWorldDesign', () => {
  it('replaces the loose elements with the design, which lowers to the same files', () => {
    const project = looseProject();
    const before = lowerProject(project, registry(), testTarget);
    const stack = new CommandStack(project);
    stack.execute(
      commands.collapseIntoWorldDesign(design(), REMOVES, [
        { id: 'minecraft:normal', kind: TAG.id, data: { values: ['isles:other'] } },
      ]),
    );
    expect(
      stack.state.namespaces.map((namespace) => [
        namespace.name,
        namespace.elements.map((element) => `${element.id} ${element.kind}`),
      ]),
    ).toEqual([
      ['isles', ['isles:a_rock test:noise', 'isles:sunny test:design']],
      ['minecraft', ['minecraft:normal test:tag']],
    ]);
    const after = lowerProject(stack.state, registry(), testTarget);
    expect(before.problems).toEqual([]);
    expect(after.problems).toEqual([]);
    // The tag's order differs (the design lowers before minecraft:normal), so compare as sets.
    const sorted = (files: readonly OutputFile[]) =>
      files.map((file) => ({
        ...file,
        contents:
          file.path.includes('/tags/') && typeof file.contents === 'object'
            ? { values: [...((file.contents as { values: string[] }).values ?? [])].sort() }
            : file.contents,
      }));
    expect(sorted(after.files)).toEqual(sorted(before.files));
  });

  it('is one undo step that puts every element back byte for byte', async () => {
    const project = looseProject();
    const saved = await savedBytes(project);
    const stack = new CommandStack(project, { now: () => 0 });
    stack.execute(
      commands.collapseIntoWorldDesign(
        design(),
        [...REMOVES, { id: 'minecraft:normal', kind: TAG.id }],
        [],
      ),
    );
    expect(stack.state.namespaces.find((entry) => entry.name === 'minecraft')?.elements).toEqual(
      [],
    );
    expect(stack.undo()).toBe(true);
    expect(stack.state).toEqual(project);
    expect(await savedBytes(stack.state)).toEqual(saved);
    expect(stack.undo()).toBe(false);
  });

  it('creates the namespace of the design when the project lacks it', () => {
    const project = looseProject();
    const stack = new CommandStack(project);
    stack.execute(
      commands.collapseIntoWorldDesign(make('arid:sunny', DESIGN.id, { size: 3 }), REMOVES, []),
    );
    expect(stack.state.namespaces.map((namespace) => namespace.name)).toEqual([
      'arid',
      'isles',
      'minecraft',
    ]);
  });

  it('changes nothing when an element is missing, has another kind, or the id is still used', () => {
    const project = looseProject();
    const stack = new CommandStack(project);
    expect(() =>
      stack.execute(
        commands.collapseIntoWorldDesign(design(), [{ id: 'isles:gone', kind: NOISE.id }], []),
      ),
    ).toThrow(ElementNotFoundError);
    expect(() =>
      stack.execute(
        commands.collapseIntoWorldDesign(design(), [{ id: 'isles:sunny', kind: NOISE.id }], []),
      ),
    ).toThrow(/not a test:noise/);
    expect(() =>
      stack.execute(
        commands.collapseIntoWorldDesign(
          design(),
          [{ id: 'isles:sunny/noise/land', kind: NOISE.id }],
          [],
        ),
      ),
    ).toThrow(DuplicateElementError);
    expect(stack.state).toBe(project);
    expect(stack.canUndo).toBe(false);
  });

  it('checks its input at once', () => {
    expect(() => commands.collapseIntoWorldDesign(design(), [], [])).toThrow(/replace nothing/);
    expect(() =>
      commands.collapseIntoWorldDesign(
        design(),
        [...REMOVES],
        [{ id: 'isles:sunny', kind: PRESET.id, data: {} }],
      ),
    ).toThrow(/twice/);
    expect(() =>
      commands.collapseIntoWorldDesign(
        design(),
        [{ id: 'Bad Id' as Element['id'], kind: 'x' }],
        [],
      ),
    ).toThrow();
  });

  it('opens a world at the nearest preset (B1038): other files, one undo step, its own label', async () => {
    // A hand-made World Type: its land noise is not what the design writes (octaves 7, not 3).
    const project = looseProject();
    const land = project.namespaces[0]?.elements.find(
      (element) => element.id === 'isles:sunny/noise/land',
    );
    if (land === undefined) throw new Error('no land');
    land.data = { octaves: 7 };
    const before = lowerProject(project, registry(), testTarget);
    const saved = await savedBytes(project);
    const stack = new CommandStack(project, { now: () => 0 });
    const command = commands.collapseIntoWorldDesign(
      design(),
      REMOVES,
      [{ id: 'minecraft:normal', kind: TAG.id, data: { values: ['isles:other'] } }],
      { nearest: true },
    );
    expect(command.label).toBe('Open isles:sunny in the World designer at the nearest preset');
    expect(command.id).toBe('core.collapse-into-world-design');
    stack.execute(command);
    const after = lowerProject(stack.state, registry(), testTarget);
    expect(after.problems).toEqual([]);
    // The design writes its own files: the land noise changes, as the card said it would.
    const landOf = (files: readonly OutputFile[]) =>
      files.find((file) => file.path.endsWith('/noise/sunny/noise/land.json'))?.contents;
    expect(landOf(before.files)).toEqual({ octaves: 7 });
    expect(landOf(after.files)).toEqual({ octaves: 3 });
    expect(stack.undo()).toBe(true);
    expect(stack.state).toEqual(project);
    expect(await savedBytes(stack.state)).toEqual(saved);
    expect(stack.undo()).toBe(false);
  });

  it('keeps the old label without the nearest option', () => {
    expect(commands.collapseIntoWorldDesign(design(), REMOVES, []).label).toBe(
      'Open isles:sunny in the World designer',
    );
    expect(commands.collapseIntoWorldDesign(design(), REMOVES, [], { nearest: false }).label).toBe(
      'Open isles:sunny in the World designer',
    );
  });
});
