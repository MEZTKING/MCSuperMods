import { describe, expect, it } from 'vitest';
import { createElement, diffPoints, type Element, labelOf, type Project } from '../../src/index';
import { fixedNow, testRegistry } from '../helpers/kinds';
import { sampleProject } from '../helpers/sample';
import { makePoint } from './helpers';

const registry = testRegistry();
const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47]);

function alpha(project: Project): Element[] {
  return (project.namespaces[0] as { elements: Element[] }).elements;
}

function pointsOf(
  before: Project,
  after: Project,
  assetsBefore: Record<string, string | Uint8Array> = {},
  assetsAfter: Record<string, string | Uint8Array> = assetsBefore,
) {
  return [
    makePoint(before, registry, assetsBefore).point,
    makePoint(after, registry, assetsAfter, { sequence: 2 }).point,
  ] as const;
}

describe('diffPoints', () => {
  it('finds nothing between a point and itself', () => {
    const [a] = pointsOf(sampleProject(), sampleProject());
    const diff = diffPoints(a, a, registry);
    expect(diff.empty).toBe(true);
    expect(labelOf(diff)).toBe('No changes');
  });

  it('finds an element added, removed and changed', () => {
    const before = sampleProject();
    const after = sampleProject();
    alpha(after).splice(1, 1); // sprocket removed
    (alpha(after)[0] as Element).data = { colour: 'blue' }; // widget changed
    alpha(after).push(
      createElement({
        id: 'alpha:ruby_sword',
        kind: 'test:thing',
        data: { edge: 1 },
        now: fixedNow,
      }),
    );
    const [a, b] = pointsOf(before, after);
    const diff = diffPoints(a, b, registry);
    expect(diff.elements.added.map((e) => e.id)).toEqual(['alpha:ruby_sword']);
    expect(diff.elements.removed.map((e) => e.id)).toEqual(['alpha:sprocket']);
    expect(diff.elements.changed.map((e) => e.id)).toEqual(['alpha:gadgets/widget']);
    expect(diff.elements.renamed).toEqual([]);
    expect(diff.elements.added[0]?.kind).toBe('test:thing');
    expect(diff.empty).toBe(false);
  });

  it('finds a rename by the same body under a new path', () => {
    const before = sampleProject();
    const after = sampleProject();
    (alpha(after)[1] as Element).id = 'alpha:cog';
    const [a, b] = pointsOf(before, after);
    const diff = diffPoints(a, b, registry);
    expect(diff.elements.renamed).toEqual([
      {
        from: expect.objectContaining({ id: 'alpha:sprocket', kind: 'test:thing' }),
        to: expect.objectContaining({ id: 'alpha:cog', kind: 'test:thing' }),
      },
    ]);
    expect(diff.elements.added).toEqual([]);
    expect(diff.elements.removed).toEqual([]);
    expect(labelOf(diff)).toBe('Sprocket renamed to Cog');
  });

  it('does not take a rename across kinds, nor one whose content changed too', () => {
    const before = sampleProject();
    const moved = sampleProject();
    const sprocket = alpha(moved)[1] as Element;
    sprocket.kind = 'test:nested';
    let [a, b] = pointsOf(before, moved);
    let diff = diffPoints(a, b, registry);
    expect(diff.elements.renamed).toEqual([]);
    expect(diff.elements.added.map((e) => [e.id, e.kind])).toEqual([
      ['alpha:sprocket', 'test:nested'],
    ]);
    expect(diff.elements.removed.map((e) => [e.id, e.kind])).toEqual([
      ['alpha:sprocket', 'test:thing'],
    ]);

    const edited = sampleProject();
    (alpha(edited)[1] as Element).id = 'alpha:cog';
    (alpha(edited)[1] as Element).data = { teeth: 13 };
    [a, b] = pointsOf(before, edited);
    diff = diffPoints(a, b, registry);
    expect(diff.elements.renamed).toEqual([]);
    expect(diff.elements.added.map((e) => e.id)).toEqual(['alpha:cog']);
  });

  it('keeps two elements of different kinds with one id apart (ADR 0156)', () => {
    const before = sampleProject();
    const after = sampleProject();
    alpha(after).push(
      createElement({
        id: 'alpha:sprocket',
        kind: 'test:nested',
        data: { other: true },
        now: fixedNow,
      }),
    );
    const [a, b] = pointsOf(before, after);
    const diff = diffPoints(a, b, registry);
    expect(diff.elements.added).toEqual([
      {
        path: 'content/alpha/test/nested/sprocket.json',
        id: 'alpha:sprocket',
        kind: 'test:nested',
        folder: 'test/nested',
      },
    ]);
    expect(diff.elements.changed).toEqual([]);
  });

  it('finds pictures and sounds added, removed and changed', () => {
    const [a, b] = pointsOf(
      sampleProject(),
      sampleProject(),
      { 'assets/alpha/textures/ruby.png': PNG, 'assets/alpha/sounds/old.ogg': 'a' },
      { 'assets/alpha/textures/ruby.png': new Uint8Array([1]), 'assets/beta/sounds/hit.ogg': 'b' },
    );
    const diff = diffPoints(a, b, registry);
    expect(diff.assets.changed.map((x) => x.path)).toEqual(['assets/alpha/textures/ruby.png']);
    expect(diff.assets.added).toEqual([
      { path: 'assets/beta/sounds/hit.ogg', namespace: 'beta', assetPath: 'sounds/hit.ogg' },
    ]);
    expect(diff.assets.removed.map((x) => x.assetPath)).toEqual(['sounds/old.ogg']);
    expect(labelOf(diff)).toBe('Ruby picture changed, Hit sound added, Old sound removed');
  });

  it('finds the name, targets, plugins, namespaces and settings changed', () => {
    const before = sampleProject();
    const after = sampleProject();
    after.name = 'Gems';
    after.targets = ['mc-2.0'];
    after.plugins = [];
    after.settings = { 'export.zip': false, 'msm.history': { off: true } };
    after.namespaces.push({ name: 'gamma', elements: [], assets: [] });
    const [a, b] = pointsOf(before, after);
    const diff = diffPoints(a, b, registry);
    expect(diff.name).toEqual({ from: 'Sample', to: 'Gems' });
    expect(diff.targets).toEqual({ from: ['mc-1.0'], to: ['mc-2.0'] });
    expect(diff.plugins).toEqual({ from: ['test.things'], to: [] });
    expect(diff.namespaces).toEqual({ added: ['gamma'], removed: [] });
    expect(diff.settings).toEqual({ added: ['msm.history'], removed: [], changed: ['export.zip'] });
    expect(labelOf(diff)).toBe(
      'Mod renamed to Gems, Minecraft version changed, Settings changed and 1 more',
    );
  });
});

describe('labelOf', () => {
  it('names at most three things, then says how many more', () => {
    const before = sampleProject();
    const after = sampleProject();
    for (const name of ['amber', 'beryl', 'coral', 'diamond', 'emerald']) {
      alpha(after).push(
        createElement({ id: `alpha:${name}`, kind: 'test:thing', data: {}, now: fixedNow }),
      );
    }
    (alpha(after)[0] as Element).data = { colour: 'green' };
    const [a, b] = pointsOf(before, after);
    expect(labelOf(diffPoints(a, b, registry))).toBe(
      'Widget changed, Amber added, Beryl added and 3 more',
    );
  });

  it("writes the brief's example and takes the host's names", () => {
    const before = sampleProject();
    alpha(before).push(
      createElement({
        id: 'alpha:ruby_block',
        kind: 'test:thing',
        data: { hard: 1 },
        now: fixedNow,
      }),
    );
    const after = structuredClone(before);
    (alpha(after).find((e) => e.id === 'alpha:ruby_block') as Element).data = { hard: 2 };
    alpha(after).push(
      createElement({ id: 'alpha:ruby_sword', kind: 'test:thing', data: {}, now: fixedNow }),
    );
    const [a, b] = pointsOf(before, after);
    const diff = diffPoints(a, b, registry);
    expect(labelOf(diff)).toBe('Ruby block changed, Ruby sword added');
    expect(labelOf(diff, { elementName: (e) => `The ${e.id.split(':')[1]}`, max: 1 })).toBe(
      'The ruby_block changed and 1 more',
    );
  });

  it('says namespaces changed when nothing else did', () => {
    const before = sampleProject();
    const after = sampleProject();
    after.namespaces.push({ name: 'gamma', elements: [], assets: [] });
    const [a, b] = pointsOf(before, after);
    expect(labelOf(diffPoints(a, b, registry))).toBe('Namespaces changed');
  });
});
