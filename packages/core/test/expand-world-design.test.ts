/**
 * `commands.expandWorldDesign` (ADR 0139 D9 **Make them my own files**; B925): a design is
 * replaced by the ordinary elements its lowering's files map to, as one undo step. Core knows no
 * kinds, so the kinds here are stand-ins: a "design" that lowers to three files (its World Type
 * under its own id, a noise and a shared tag entry) and the 1:1 kinds those files belong to. The
 * real kinds are checked in the app's `app/test/world-designer/hand-off.test.ts`.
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
  stableStringify,
} from '../src/index';
import { fixedNow } from './helpers/kinds';
import { testTarget } from './helpers/target';

/** A 1:1 kind writing `data/<ns>/<folder>/<path>.json`. */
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

/** The stand-in design: its files are what the 1:1 kinds write for the elements below. */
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

/** What the stand-in design's files map to (the app's mapper does this for the real kinds). */
function designElements(design: Element): Element[] {
  const size = (design.data as { size: number }).size;
  const make = (id: string, kind: string, data: Json) =>
    createElement({ id: id as Element['id'], kind, data, now: fixedNow });
  return [
    make(design.id, PRESET.id, { land: `${design.id}/noise/land` }),
    make(`${design.id}/noise/land`, NOISE.id, { octaves: size }),
    make('minecraft:normal', TAG.id, { values: [design.id] }),
  ];
}

function registry(): ElementKindRegistry {
  const kinds = new ElementKindRegistry();
  for (const kind of [DESIGN, PRESET, NOISE, TAG]) kinds.register(kind);
  return kinds;
}

/** A project with the design `isles:sunny` and one other element beside it. */
function designProject(): Project {
  const project = createEmptyProject('Sunny');
  project.namespaces.push({
    name: 'isles',
    elements: [
      createElement({ id: 'isles:a_rock', kind: NOISE.id, data: { octaves: 1 }, now: fixedNow }),
      createElement({ id: 'isles:sunny', kind: DESIGN.id, data: { size: 3 }, now: fixedNow }),
    ],
    assets: [],
  });
  return project;
}

const designOf = (project: Project): Element =>
  project.namespaces[0]?.elements.find((element) => element.id === 'isles:sunny') as Element;

async function savedBytes(project: Project): Promise<Record<string, string>> {
  const fs = createMemoryFileSystem();
  await saveProject(fs, project, registry());
  const out: Record<string, string> = {};
  for (const [path, bytes] of Object.entries(fs.snapshot())) {
    out[path] = new TextDecoder().decode(bytes);
  }
  return out;
}

describe('commands.expandWorldDesign', () => {
  it('replaces the design with its elements, which lower to the same files', () => {
    const project = designProject();
    const before = lowerProject(project, registry(), testTarget);
    const stack = new CommandStack(project);
    stack.execute(commands.expandWorldDesign('isles:sunny', designElements(designOf(project))));

    const ids = stack.state.namespaces.map((namespace) => [
      namespace.name,
      namespace.elements.map((element) => `${element.id} ${element.kind}`),
    ]);
    expect(ids).toEqual([
      [
        'isles',
        ['isles:a_rock test:noise', 'isles:sunny test:preset', 'isles:sunny/noise/land test:noise'],
      ],
      ['minecraft', ['minecraft:normal test:tag']],
    ]);
    const after = lowerProject(stack.state, registry(), testTarget);
    expect(before.problems).toEqual([]);
    expect(after.problems).toEqual([]);
    expect(after.files).toEqual(before.files);
  });

  it('is one undo step that puts the design back byte for byte', async () => {
    const project = designProject();
    const saved = await savedBytes(project);
    const stack = new CommandStack(project, { now: () => 0 });
    // An edit of the design just before, with the designer's coalescing key: a separate step.
    stack.execute(
      commands.setElementValue('isles:sunny', '/size', 3, { coalesce: 'world-designer' }),
    );
    const edited = stableStringify(stack.state as unknown as Json);
    stack.execute(commands.expandWorldDesign('isles:sunny', designElements(designOf(stack.state))));
    expect(stack.undoLabel()).toBe('Make isles:sunny my own files');
    expect(stack.undo()).toBe(true);
    expect(stableStringify(stack.state as unknown as Json)).toBe(edited);
    expect(await savedBytes(stack.state)).toEqual(saved);
    expect(stack.redo()).toBe(true);
    expect(designOf(stack.state)?.kind).toBe(PRESET.id);
  });

  it('merges into an element of the same kind and keeps its meta', () => {
    const project = designProject();
    const tag = createElement({
      id: 'minecraft:normal',
      kind: TAG.id,
      data: { values: ['other:world'] },
      now: fixedNow,
      notes: 'Mine',
    });
    project.namespaces.push({ name: 'minecraft', elements: [tag], assets: [] });
    const elements = designElements(designOf(project)).map((element) =>
      element.id === 'minecraft:normal'
        ? { ...element, data: { values: ['isles:sunny', 'other:world'] } }
        : element,
    );
    const before = lowerProject(project, registry(), testTarget);
    const stack = new CommandStack(project);
    stack.execute(commands.expandWorldDesign('isles:sunny', elements));
    const merged = stack.state.namespaces[1]?.elements[0] as Element;
    expect(merged.data).toEqual({ values: ['isles:sunny', 'other:world'] });
    expect(merged.meta.notes).toBe('Mine');
    // The caller merged in lowering order (the design's id sorts first), so the files match.
    const after = lowerProject(stack.state, registry(), testTarget);
    expect(after.files).toEqual(before.files);
  });

  it('refuses an id another kind already uses, changing nothing', () => {
    const project = designProject();
    // The World Type would take the id of the noise `isles:a_rock`, a different kind.
    const [preset, , tag] = designElements(designOf(project)) as [Element, Element, Element];
    const clash = [{ ...preset, id: 'isles:a_rock' as const }, tag];
    const stack = new CommandStack(project);
    expect(() => stack.execute(commands.expandWorldDesign('isles:sunny', clash))).toThrow(
      DuplicateElementError,
    );
    expect(stack.state).toBe(project);
    expect(stack.canUndo).toBe(false);
  });

  it('checks its input', () => {
    const project = designProject();
    const elements = designElements(designOf(project));
    expect(() => commands.expandWorldDesign('isles:sunny', [])).toThrow(/replaced by nothing/);
    expect(() =>
      commands.expandWorldDesign('isles:sunny', [elements[0] as Element, elements[0] as Element]),
    ).toThrow(/twice/);
    const stack = new CommandStack(project);
    expect(() => stack.execute(commands.expandWorldDesign('isles:gone', elements))).toThrow(
      ElementNotFoundError,
    );
  });
});
