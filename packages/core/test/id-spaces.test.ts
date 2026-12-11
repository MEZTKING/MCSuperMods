/**
 * Ids unique within an id space (ADR 0156 D1 to D4): the model's helpers, load, save, lowering
 * order and the upgrade's problem keys, over the clash fixture `fixtures/shared-ids/`.
 */
import { describe, expect, it } from 'vitest';
import {
  AmbiguousElementError,
  clashes,
  compareElements,
  createElement,
  createEmptyProject,
  createMemoryFileSystem,
  type Element,
  ElementKindRegistry,
  elementKey,
  findElement,
  idSpacesOf,
  loadProject,
  lowerProject,
  ProblemCodes,
  type Project,
  problemKey,
  saveProject,
  sharedIds,
  spacesMeet,
  utf8,
} from '../src/index';
import { fixturePath, readFixture } from './helpers/disk';
import { fixedNow } from './helpers/kinds';
import { carKind, mobKind, sharedIdKinds, sharedIdRegistry, wholeKind } from './helpers/shared-ids';
import { testTarget } from './helpers/target';

const fixture = readFixture(fixturePath('shared-ids'));

function elementFile(id: string, kind: string, data: unknown = {}): Uint8Array {
  return utf8.encode(
    `${JSON.stringify(
      { data, formatVersion: 1, id, kind, meta: { createdAt: '2026-12-10T12:00:00.000Z' } },
      null,
      2,
    )}\n`,
  );
}

const refsOf = (project: Project) =>
  project.namespaces.flatMap((namespace) =>
    namespace.elements.map((element) => `${element.id} ${element.kind}`),
  );

describe('the id space helpers', () => {
  const registry = sharedIdRegistry();
  const spaces = (kind: string) => idSpacesOf(registry, kind);

  it('reads a kind’s spaces, `*` when it declares none or is not registered', () => {
    expect(idSpacesOf(registry, 'minecraft:recipe')).toEqual(['recipe']);
    expect(idSpacesOf(registry, 'test:whole')).toEqual(['*']);
    expect(idSpacesOf(registry, 'other:unknown')).toEqual(['*']);
    expect(registry.idSpacesFor('minecraft:tag/item')).toEqual(['tag/item']);
  });

  it('meets on a shared space or on `*`', () => {
    expect(spacesMeet(['recipe'], ['loot_table'])).toBe(false);
    expect(spacesMeet(['entity_type'], ['entity_type', 'item'])).toBe(true);
    expect(spacesMeet(['*'], ['recipe'])).toBe(true);
    expect(spacesMeet(['recipe'], ['*'])).toBe(true);
  });

  it('keys an element by its kind and id', () => {
    expect(elementKey({ id: 'demo:ruby', kind: 'minecraft:recipe' })).toBe(
      'minecraft:recipe demo:ruby',
    );
  });

  it('finds clashes and shared ids', async () => {
    const { project } = await loadProject(createMemoryFileSystem(fixture), registry);
    expect(
      clashes(project, { id: 'demo:ruby', kind: 'minecraft:recipe' }, spaces).map(elementKey),
    ).toEqual([]);
    expect(
      clashes(project, { id: 'demo:ruby', kind: 'test:whole' }, spaces).map(elementKey),
    ).toEqual(['minecraft:block_definition demo:ruby', 'minecraft:item_definition demo:ruby']);
    expect(
      clashes(project, { id: 'demo:ruby', kind: 'minecraft:item_definition' }, spaces, {
        except: { id: 'demo:ruby', kind: 'minecraft:item_definition' },
      }),
    ).toEqual([]);
    expect(Object.fromEntries(sharedIds(project))).toEqual({
      'demo:ores': ['minecraft:tag/block', 'minecraft:tag/item'],
      'demo:ruby': ['minecraft:block_definition', 'minecraft:item_definition'],
      'demo:ruby_block': ['minecraft:loot_table', 'minecraft:recipe', 'msm:block'],
      'demo:spring': ['minecraft:worldgen/feature', 'minecraft:worldgen/placed_feature'],
    });
  });

  it('finds an element by id and kind, or the first by kind order', async () => {
    const { project } = await loadProject(createMemoryFileSystem(fixture), registry);
    expect(findElement(project, 'demo:ruby', 'minecraft:item_definition')?.kind).toBe(
      'minecraft:item_definition',
    );
    expect(findElement(project, 'demo:ruby')?.kind).toBe('minecraft:block_definition');
    expect(findElement(project, 'demo:ruby', 'minecraft:recipe')).toBeUndefined();
    expect(findElement(project, 'demo:ruby_tools')?.kind).toBe('minecraft:function');
  });

  it('names the kinds in AmbiguousElementError', () => {
    const error = new AmbiguousElementError('demo:ruby', [
      'minecraft:recipe',
      'minecraft:loot_table',
    ]);
    expect(error.kinds).toEqual(['minecraft:loot_table', 'minecraft:recipe']);
    expect(error.message).toContain('demo:ruby');
    expect(error.name).toBe('AmbiguousElementError');
  });
});

describe('the clash fixture', () => {
  it('loads every element, saves back to identical bytes and loads again to equal files', async () => {
    const registry = sharedIdRegistry();
    const fs = createMemoryFileSystem(fixture);
    const { problems, project, manifest } = await loadProject(fs, registry);
    expect(problems).toEqual([]);
    expect(refsOf(project)).toEqual([
      'demo:ores minecraft:tag/block',
      'demo:ores minecraft:tag/item',
      'demo:ruby minecraft:block_definition',
      'demo:ruby minecraft:item_definition',
      'demo:ruby_block minecraft:loot_table',
      'demo:ruby_block minecraft:recipe',
      'demo:ruby_block msm:block',
      'demo:ruby_tools minecraft:function',
      'demo:spring minecraft:worldgen/feature',
      'demo:spring minecraft:worldgen/placed_feature',
    ]);
    expect(manifest.elementFiles).toHaveLength(10);

    const result = await saveProject(fs, project, registry, { manifest });
    expect(result.removed).toEqual([]);
    expect(fs.snapshot()).toEqual(fixture);

    const fresh = createMemoryFileSystem();
    await saveProject(fresh, project, registry);
    const again = await loadProject(fresh, registry);
    expect(again.problems).toEqual([]);
    expect(again.project).toEqual(project);
    expect(
      Object.fromEntries(
        Object.entries(fresh.snapshot()).filter(([path]) => path.endsWith('.json')),
      ),
    ).toEqual(fixture);
  });

  it('lowers every element of a pair, by id and then by kind, with no conflict', async () => {
    const registry = sharedIdRegistry();
    const { project } = await loadProject(createMemoryFileSystem(fixture), registry);
    const lowered = lowerProject(project, registry, testTarget);
    expect(lowered.problems).toEqual([]);
    expect(lowered.files.map((file) => file.path)).toEqual([
      'data/demo/function/ruby_tools.json',
      'data/demo/loot_table/ruby_block.json',
      'data/demo/recipe/ruby_block.json',
      'data/demo/tags/block/ores.json',
      'data/demo/tags/item/ores.json',
      'data/demo/worldgen/feature/spring.json',
      'data/demo/worldgen/placed_feature/spring.json',
      'msm/demo/block/ruby_block.json',
      'assets/demo/blockstate/ruby.json',
      'assets/demo/item_definition/ruby.json',
    ]);
    const order: string[] = [];
    lowerProject(project, registry, testTarget, {
      onLowered: (element) => order.push(elementKey(element)),
    });
    expect(order).toEqual(refsOf(project).map((ref) => ref.split(' ').reverse().join(' ')));
  });
});

describe('load checks clashes by id space (ADR 0156 D4)', () => {
  it('still skips the second file of a clash in one space, naming both kinds', async () => {
    const fs = createMemoryFileSystem({
      ...fixture,
      'content/demo/test/car/zoom.json': elementFile('demo:zoom', 'test:car'),
      'content/demo/test/mob/zoom.json': elementFile('demo:zoom', 'test:mob'),
    });
    const { problems, project, manifest } = await loadProject(fs, sharedIdRegistry());
    expect(problems).toEqual([
      {
        severity: 'error',
        code: ProblemCodes.elementDuplicateId,
        elementId: 'demo:zoom',
        elementKind: 'test:mob',
        file: 'content/demo/test/mob/zoom.json',
        message:
          'content/demo/test/mob/zoom.json: another file already declares id "demo:zoom" as test:car, which test:mob may not share; this file was skipped.',
      },
    ]);
    expect(refsOf(project)).toContain('demo:zoom test:car');
    expect(refsOf(project)).not.toContain('demo:zoom test:mob');
    expect(manifest.elementFiles).not.toContain('content/demo/test/mob/zoom.json');
  });

  it('lets a kind holding `*` clash with everything', async () => {
    const fs = createMemoryFileSystem({
      ...fixture,
      'content/demo/test/whole/ruby.json': elementFile('demo:ruby', 'test:whole'),
    });
    const { problems, project } = await loadProject(fs, sharedIdRegistry());
    expect(problems.map((problem) => [problem.code, problem.file, problem.elementKind])).toEqual([
      [ProblemCodes.elementDuplicateId, 'content/demo/test/whole/ruby.json', 'test:whole'],
    ]);
    expect(refsOf(project).filter((ref) => ref.startsWith('demo:ruby '))).toHaveLength(2);
  });

  it('skips a `*` kind’s second element of one id as before', async () => {
    const registry = new ElementKindRegistry();
    registry.register(wholeKind);
    const { idSpaces: _spaces, ...mobWithoutSpaces } = mobKind;
    registry.register(mobWithoutSpaces);
    const project = {
      'msm.project.json': fixture['msm.project.json'] as Uint8Array,
      'content/demo/test/mob/x.json': elementFile('demo:x', 'test:mob'),
      'content/demo/test/whole/x.json': elementFile('demo:x', 'test:whole'),
    };
    const { problems } = await loadProject(createMemoryFileSystem(project), registry);
    expect(problems.map((problem) => problem.code)).toEqual([ProblemCodes.elementDuplicateId]);
  });

  it('always loads an element of an unregistered kind, which takes no id', async () => {
    const fs = createMemoryFileSystem({
      ...fixture,
      'content/demo/_unknown/other/thing/ruby.json': elementFile('demo:ruby', 'other:thing'),
    });
    const { problems, project, manifest } = await loadProject(fs, sharedIdRegistry());
    expect(problems.map((problem) => [problem.code, problem.elementKind])).toEqual([
      [ProblemCodes.elementUnknownKind, 'other:thing'],
    ]);
    expect(refsOf(project).filter((ref) => ref.startsWith('demo:ruby '))).toEqual([
      'demo:ruby minecraft:block_definition',
      'demo:ruby minecraft:item_definition',
      'demo:ruby other:thing',
    ]);
    expect(manifest.elementFiles).toContain('content/demo/_unknown/other/thing/ruby.json');
  });

  it('keeps the order by id for a project whose ids are unique', async () => {
    const registry = sharedIdRegistry();
    const fs = createMemoryFileSystem({
      'msm.project.json': fixture['msm.project.json'] as Uint8Array,
      'content/demo/recipe/b.json': elementFile('demo:b', 'minecraft:recipe'),
      'content/demo/loot_table/c.json': elementFile('demo:c', 'minecraft:loot_table'),
      'content/demo/function/a.json': elementFile('demo:a', 'minecraft:function'),
      'content/demo/test/whole/d.json': elementFile('demo:d', 'test:whole'),
    });
    const { project } = await loadProject(fs, registry);
    const elements = project.namespaces[0]?.elements ?? [];
    expect(elements.map((element) => element.id)).toEqual(['demo:a', 'demo:b', 'demo:c', 'demo:d']);
    expect([...elements].sort(compareElements)).toEqual(elements);
  });
});

describe('save refuses two elements at one path (ADR 0156 D3)', () => {
  it('throws before writing anything, naming both elements', async () => {
    const registry = new ElementKindRegistry();
    registry.register({ ...carKind, folder: 'a' });
    registry.register({ ...mobKind, folder: 'a/b', idSpaces: ['other'] });
    const project = createEmptyProject('P');
    const elements: Element[] = [
      createElement({ id: 'demo:b/x', kind: 'test:car', data: {}, now: fixedNow }),
      createElement({ id: 'demo:x', kind: 'test:mob', data: {}, now: fixedNow }),
    ];
    project.namespaces.push({ name: 'demo', elements, assets: [] });
    const fs = createMemoryFileSystem({ 'keep.txt': utf8.encode('x') });
    await expect(saveProject(fs, project, registry)).rejects.toThrow(
      /content\/demo\/a\/b\/x\.json.*demo:b\/x \(test:car\) and demo:x \(test:mob\); nothing was saved/,
    );
    expect(Object.keys(fs.snapshot())).toEqual(['keep.txt']);
  });
});

describe('the upgrade’s problem keys (ADR 0156 D4)', () => {
  it('keeps the key of a problem without a kind and adds the kind when named', () => {
    const base = { severity: 'error', code: 'x.y', message: 'm', elementId: 'demo:a' } as const;
    expect(problemKey(base)).toBe('x.y\u0000demo:a\u0000\u0000');
    expect(problemKey({ ...base, elementKind: 'minecraft:recipe' })).toBe(
      'x.y\u0000demo:a\u0000\u0000\u0000minecraft:recipe',
    );
    expect(problemKey({ ...base, elementKind: 'minecraft:recipe' }, { kind: false })).toBe(
      problemKey(base),
    );
  });
});

it('registers every stand-in kind once', () => {
  expect(sharedIdRegistry().all()).toHaveLength(sharedIdKinds.length);
});

describe('the problems core makes name the element’s kind (ADR 0156 D6)', () => {
  it('fills elementKind on lowering problems', () => {
    const registry = sharedIdRegistry();
    const project = createEmptyProject('P');
    project.namespaces.push({
      name: 'demo',
      elements: [createElement({ id: 'demo:x', kind: 'other:unknown', data: {}, now: fixedNow })],
      assets: [],
    });
    expect(lowerProject(project, registry, testTarget).problems).toEqual([
      expect.objectContaining({
        code: ProblemCodes.loweringUnknownKind,
        elementId: 'demo:x',
        elementKind: 'other:unknown',
      }),
    ]);
  });
});
