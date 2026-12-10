import { describe, expect, it } from 'vitest';
import {
  BringBackClashError,
  bringBackPlan,
  type CommandEffect,
  CommandStack,
  createElement,
  type Element,
  NotInPointError,
  type Project,
  planCommand,
  projectFilesOf,
  projectOfPointFiles,
  type RestorePlan,
  type RestoreSide,
  restorePlan,
  utf8,
} from '../../src/index';
import { fixedNow, testRegistry } from '../helpers/kinds';
import { sampleProject } from '../helpers/sample';
import { type MadePoint, makePoint, sha256 } from './helpers';

const registry = testRegistry();
const RED = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 1]);
const BLUE = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 2]);
const HIT = utf8.encode('OggS hit');

interface WriteData {
  path: string;
  bytes: Uint8Array;
  old: Uint8Array | undefined;
}

/**
 * A made-up host: a command stack and the asset files on its disk, performing ADR 0045-style
 * effects on execute and redo and reverting them on undo, as the app's session does.
 */
class Host {
  readonly stack: CommandStack;
  readonly disk: Map<string, Uint8Array>;

  constructor(project: Project, assets: Record<string, Uint8Array>) {
    this.stack = new CommandStack(project);
    this.disk = new Map(Object.entries(assets));
    this.stack.subscribe((event) => {
      const effects = event.type === 'undo' ? [...event.effects].reverse() : event.effects;
      for (const effect of effects) {
        const data = effect.data as WriteData;
        const put = event.type === 'undo' ? data.old : data.bytes;
        if (put === undefined) this.disk.delete(data.path);
        else this.disk.set(data.path, put);
      }
    });
  }

  assets(): Record<string, Uint8Array> {
    return Object.fromEntries([...this.disk.entries()].sort(([a], [b]) => (a < b ? -1 : 1)));
  }

  /** The present as a point (ADR 0153 D6: the present is a point first). */
  present(): RestoreSide {
    return {
      project: this.stack.state,
      files: makePoint(this.stack.state, registry, this.assets()).point.files,
    };
  }

  /** Effects for a plan, the bytes read from the point's blobs and checked against its hashes. */
  effects(plan: RestorePlan, blobs: Map<string, Uint8Array>): CommandEffect[] {
    const effects: CommandEffect[] = [];
    for (const removal of plan.assetRemovals) {
      const data: WriteData = {
        path: removal.path,
        bytes: undefined as unknown as Uint8Array,
        old: this.disk.get(removal.path),
      };
      effects.push({ type: 'test.asset-remove', data });
    }
    for (const write of plan.assetWrites) {
      const bytes = blobs.get(write.path) as Uint8Array;
      expect(sha256(bytes)).toBe(write.sha256);
      effects.push({
        type: 'test.asset-write',
        data: { path: write.path, bytes, old: this.disk.get(write.path) } satisfies WriteData,
      });
    }
    return effects;
  }
}

async function pointSide(made: MadePoint): Promise<RestoreSide> {
  const { project } = await projectOfPointFiles(made.bytes, registry);
  return { project, files: made.point.files };
}

function assetsOf(made: MadePoint): Record<string, Uint8Array> {
  return Object.fromEntries([...made.bytes].filter(([path]) => path.startsWith('assets/')));
}

function alpha(project: Project): Element[] {
  return (project.namespaces.find((n) => n.name === 'alpha') as { elements: Element[] }).elements;
}

/** The point: the sample with a picture and a sound. */
function thenState(): { project: Project; assets: Record<string, Uint8Array> } {
  return {
    project: sampleProject(),
    assets: { 'assets/alpha/textures/thing.png': RED, 'assets/beta/sounds/hit.ogg': HIT },
  };
}

/** The present: almost everything changed since the point. */
function nowState(): { project: Project; assets: Record<string, Uint8Array> } {
  const project = sampleProject();
  project.name = 'Renamed';
  project.targets = ['mc-2.0'];
  project.plugins = ['test.things', 'other.plugin'];
  project.settings = { 'msm.history': { off: true } };
  const elements = alpha(project);
  elements.splice(1, 1); // sprocket removed
  (elements[0] as Element).data = { colour: 'blue' };
  (elements[0] as Element).meta.notes = 'Changed notes.';
  elements.push(createElement({ id: 'alpha:zircon', kind: 'test:thing', data: {}, now: fixedNow }));
  // beta removed; gamma added with an element and a picture.
  project.namespaces = project.namespaces.filter((n) => n.name !== 'beta');
  project.namespaces.push({
    name: 'gamma',
    elements: [
      createElement({ id: 'gamma:new', kind: 'test:nested', data: { n: 1 }, now: fixedNow }),
    ],
    assets: [{ path: 'textures/new.png', mediaType: 'image/png' }],
  });
  (project.namespaces[0] as { assets: unknown[] }).assets = [
    { path: 'textures/thing.png', mediaType: 'image/png' },
  ];
  return {
    project,
    assets: { 'assets/alpha/textures/thing.png': BLUE, 'assets/gamma/textures/new.png': RED },
  };
}

describe('restorePlan', () => {
  it('makes a made-up project equal the point, settings and assets included, as one undo step', async () => {
    const then = thenState();
    const made = makePoint(then.project, registry, then.assets);
    const side = await pointSide(made);
    const now = nowState();
    const host = new Host(now.project, now.assets);
    const presentBefore = structuredClone(host.stack.state);
    const assetsBefore = host.assets();

    const plan = restorePlan(host.present(), side);
    expect(plan.empty).toBe(false);
    expect(plan.targets).toEqual({ from: ['mc-2.0'], to: ['mc-1.0'] });
    expect(plan.elements.added).toEqual([
      { id: 'alpha:sprocket', kind: 'test:thing' },
      { id: 'beta:gear', kind: 'test:thing' },
    ]);
    expect(plan.elements.removed).toEqual([
      { id: 'alpha:zircon', kind: 'test:thing' },
      { id: 'gamma:new', kind: 'test:nested' },
    ]);
    expect(plan.elements.changed).toEqual([{ id: 'alpha:gadgets/widget', kind: 'test:thing' }]);
    expect(plan.assetWrites.map((w) => [w.path, w.replaces === undefined])).toEqual([
      ['assets/alpha/textures/thing.png', false],
      ['assets/beta/sounds/hit.ogg', true],
    ]);
    expect(plan.assetRemovals.map((r) => r.path)).toEqual(['assets/gamma/textures/new.png']);

    host.stack.execute(planCommand(plan, 'Go back to Saved', host.effects(plan, made.bytes)));
    expect(host.stack.canUndo).toBe(true);
    expect(host.stack.state).toEqual(side.project);
    expect(projectFilesOf(host.stack.state, registry)).toEqual(
      new Map([...made.bytes].filter(([path]) => !path.startsWith('assets/'))),
    );
    expect(host.assets()).toEqual(assetsOf(made));
    // Restoring again changes nothing.
    expect(restorePlan(host.present(), side).empty).toBe(true);

    // One undo returns the present exactly: data, settings, targets, name, namespaces, bytes.
    expect(host.stack.undo()).toBe(true);
    expect(host.stack.state).toEqual(presentBefore);
    expect(host.assets()).toEqual(assetsBefore);
    expect(host.stack.canUndo).toBe(false);

    // Redo goes back again.
    host.stack.redo();
    expect(host.stack.state).toEqual(side.project);
    expect(host.assets()).toEqual(assetsOf(made));
  });

  it('is empty when the present already is the point', async () => {
    const then = thenState();
    const made = makePoint(then.project, registry, then.assets);
    const side = await pointSide(made);
    const host = new Host(side.project, then.assets);
    expect(restorePlan(host.present(), side)).toMatchObject({
      empty: true,
      commands: [],
      assetWrites: [],
      assetRemovals: [],
    });
  });

  it('keeps two elements of one id and different kinds apart (ADR 0156)', () => {
    const point = sampleProject();
    alpha(point).push(
      createElement({ id: 'alpha:sprocket', kind: 'test:nested', data: { v: 1 }, now: fixedNow }),
    );
    const present = structuredClone(point);
    // The nested one changed; the thing one kept as it was.
    (alpha(present).find((e) => e.kind === 'test:nested') as Element).data = { v: 2 };
    const pictures = { 'assets/alpha/textures/thing.png': RED };
    const pointFiles = makePoint(point, registry, pictures).point.files;
    const presentFiles = makePoint(present, registry, pictures).point.files;
    const plan = restorePlan(
      { project: present, files: presentFiles },
      { project: point, files: pointFiles },
    );
    expect(plan.elements.changed).toEqual([{ id: 'alpha:sprocket', kind: 'test:nested' }]);
    const stack = new CommandStack(present);
    stack.execute(planCommand(plan, 'Go back'));
    expect(stack.state).toEqual(point);
    expect(
      alpha(stack.state)
        .filter((e) => e.id === 'alpha:sprocket')
        .map((e) => e.kind),
    ).toEqual(['test:thing', 'test:nested']);
  });

  it('refuses a path a point never holds', () => {
    const project = sampleProject();
    const files = { ...makePoint(project, registry).point.files };
    files['.msm/undo/x.png'] = { sha256: 'a'.repeat(64), size: 1 };
    expect(() => restorePlan({ project, files }, { project, files: {} })).toThrow(/\.msm\/undo/);
  });
});

describe('bringBackPlan', () => {
  it('brings back one element that is gone, touching nothing else', async () => {
    const then = thenState();
    const made = makePoint(then.project, registry, then.assets);
    const side = await pointSide(made);
    const now = nowState();
    const host = new Host(now.project, now.assets);
    const before = structuredClone(host.stack.state);

    const plan = bringBackPlan(host.present(), side, {
      type: 'element',
      id: 'alpha:sprocket',
      kind: 'test:thing',
    });
    expect(plan.elements.added).toEqual([{ id: 'alpha:sprocket', kind: 'test:thing' }]);
    expect(plan.assetWrites).toEqual([]);
    host.stack.execute(planCommand(plan, 'Bring back Sprocket'));
    const back = alpha(host.stack.state).find((e) => e.id === 'alpha:sprocket');
    expect(back).toEqual(alpha(side.project).find((e) => e.id === 'alpha:sprocket'));
    expect(alpha(host.stack.state).map((e) => e.id)).toEqual([
      'alpha:gadgets/widget',
      'alpha:sprocket',
      'alpha:zircon',
    ]);
    expect(host.stack.state.name).toBe('Renamed');
    host.stack.undo();
    expect(host.stack.state).toEqual(before);
  });

  it('sets a changed element to the point and adds a missing namespace', async () => {
    const then = thenState();
    const made = makePoint(then.project, registry, then.assets);
    const side = await pointSide(made);
    const now = nowState();
    const host = new Host(now.project, now.assets);
    const changed = bringBackPlan(host.present(), side, {
      type: 'element',
      id: 'alpha:gadgets/widget',
      kind: 'test:thing',
    });
    expect(changed.elements.changed).toHaveLength(1);
    host.stack.execute(planCommand(changed, 'Bring back Widget'));
    expect(alpha(host.stack.state)[0]).toEqual(alpha(side.project)[0]);

    const gear = bringBackPlan(host.present(), side, {
      type: 'element',
      id: 'beta:gear',
      kind: 'test:thing',
    });
    host.stack.execute(planCommand(gear, 'Bring back Gear'));
    expect(host.stack.state.namespaces.map((n) => n.name)).toEqual(['alpha', 'beta', 'gamma']);
    expect(
      bringBackPlan(host.present(), side, { type: 'element', id: 'beta:gear', kind: 'test:thing' })
        .empty,
    ).toBe(true);
  });

  it('brings back one picture changed and one sound gone, as one undo step each', async () => {
    const then = thenState();
    const made = makePoint(then.project, registry, then.assets);
    const side = await pointSide(made);
    const now = nowState();
    const host = new Host(now.project, now.assets);

    const picture = bringBackPlan(host.present(), side, {
      type: 'asset',
      path: 'assets/alpha/textures/thing.png',
    });
    expect(picture.commands).toEqual([]);
    expect(picture.assetWrites).toMatchObject([
      { assetPath: 'textures/thing.png', replaces: { sha256: sha256(BLUE) } },
    ]);
    host.stack.execute(
      planCommand(picture, 'Bring back Thing picture', host.effects(picture, made.bytes)),
    );
    expect(host.disk.get('assets/alpha/textures/thing.png')).toEqual(RED);
    host.stack.undo();
    expect(host.disk.get('assets/alpha/textures/thing.png')).toEqual(BLUE);
    host.stack.redo();

    const sound = bringBackPlan(host.present(), side, {
      type: 'asset',
      path: 'assets/beta/sounds/hit.ogg',
    });
    host.stack.execute(planCommand(sound, 'Bring back Hit sound', host.effects(sound, made.bytes)));
    expect(host.disk.get('assets/beta/sounds/hit.ogg')).toEqual(HIT);
    const beta = host.stack.state.namespaces.find((n) => n.name === 'beta');
    expect(beta?.assets).toEqual([{ path: 'sounds/hit.ogg', mediaType: 'audio/ogg' }]);
  });

  it('says when the point does not hold the thing', async () => {
    const then = thenState();
    const side = await pointSide(makePoint(then.project, registry, then.assets));
    const host = new Host(nowState().project, nowState().assets);
    expect(() =>
      bringBackPlan(host.present(), side, {
        type: 'element',
        id: 'alpha:zircon',
        kind: 'test:thing',
      }),
    ).toThrow(NotInPointError);
    expect(() =>
      bringBackPlan(host.present(), side, {
        type: 'element',
        id: 'alpha:sprocket',
        kind: 'test:nested',
      }),
    ).toThrow(NotInPointError);
    expect(() =>
      bringBackPlan(host.present(), side, { type: 'asset', path: 'assets/alpha/none.png' }),
    ).toThrow(NotInPointError);
  });

  it('refuses a clash with another kind of one id unless the host says the kinds do not meet', async () => {
    const then = thenState();
    const side = await pointSide(makePoint(then.project, registry, then.assets));
    const present = nowState().project;
    alpha(present).push(
      createElement({ id: 'alpha:sprocket', kind: 'test:nested', data: {}, now: fixedNow }),
    );
    alpha(present).sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
    const files = makePoint(present, registry).point.files;
    const thing = { type: 'element', id: 'alpha:sprocket', kind: 'test:thing' } as const;
    expect(() => bringBackPlan({ project: present, files }, side, thing)).toThrow(
      BringBackClashError,
    );
    const plan = bringBackPlan({ project: present, files }, side, thing, { clashes: () => false });
    const stack = new CommandStack(present);
    stack.execute(planCommand(plan, 'Bring back'));
    expect(
      alpha(stack.state)
        .filter((e) => e.id === 'alpha:sprocket')
        .map((e) => e.kind),
    ).toEqual(['test:nested', 'test:thing'].sort());
  });
});
