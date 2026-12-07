import { describe, expect, it } from 'vitest';
import type { WorkerInbound, WorkerOutbound } from '../../../src/renderer/src/terrain/client';
import { VANILLA_KEPT as CLIENT_VANILLA_KEPT } from '../../../src/renderer/src/terrain/client';
import { createTerrainHost, VANILLA_KEPT } from '../../../src/renderer/src/terrain/worker';
import { fakeEngine } from './fake-engine';

const FACTS = { dataFolders: [], approximate: [] } as const;
const REGION = { x0: 0, z0: 0, width: 64, depth: 64, step: 4 };

function world(
  token: number,
  hash: string,
  vanillaKey: string | null = null,
  owner?: number,
): WorkerInbound {
  return {
    type: 'world',
    token,
    filesHash: hash,
    spec: { project: {}, source: { dimension: 'demo:land' }, seed: '5', facts: FACTS },
    vanillaKey,
    ...(owner === undefined ? {} : { owner }),
  };
}

function biomes(token: number, hash: string, pass: 'coarse' | 'fine'): WorkerInbound {
  return { type: 'biomes', token, filesHash: hash, pass, region: REGION };
}

function setUp() {
  const { engine, calls } = fakeEngine();
  const out: WorkerOutbound[] = [];
  const runs: (() => void)[] = [];
  const host = createTerrainHost(
    engine,
    (message) => out.push(message),
    (run) => runs.push(run),
  );
  const drain = (): void => {
    while (runs.length > 0) runs.shift()?.();
  };
  return { host, out, calls, drain };
}

describe('the terrain worker', () => {
  it('runs worlds first, then coarse passes, then fine ones', () => {
    const { host, out, drain } = setUp();
    host.receive(world(1, 'w1'));
    host.receive(biomes(2, 'w1', 'fine'));
    host.receive(biomes(3, 'w1', 'coarse'));
    drain();
    expect(
      out.map((m) => (m.type === 'answer' ? `${m.answer.token} ${m.answer.pass}` : m.type)),
    ).toEqual(['world', '3 coarse', '2 fine']);
  });

  it('a cancel drops the token’s queued passes', () => {
    const { host, out, drain, calls } = setUp();
    host.receive(world(1, 'w1'));
    host.receive(biomes(2, 'w1', 'coarse'));
    host.receive(biomes(2, 'w1', 'fine'));
    host.receive({ type: 'cancel', token: 2 });
    expect(host.queued).toBe(1);
    drain();
    expect(out.map((m) => m.type)).toEqual(['world']);
    expect(calls.filter((c) => c.fn === 'biomes')).toHaveLength(0);
  });

  it('a new world replaces the old one and what was queued for it', () => {
    const { host, out, drain, calls } = setUp();
    host.receive(world(1, 'w1'));
    host.receive(biomes(2, 'w1', 'coarse'));
    host.receive(world(3, 'w2'));
    drain();
    expect(calls.filter((c) => c.fn === 'world')).toHaveLength(1);
    expect(out).toEqual([expect.objectContaining({ type: 'world', token: 3, filesHash: 'w2' })]);
    // A request for a world that is gone is answered with an error, not a wrong picture.
    host.receive(biomes(4, 'w1', 'fine'));
    drain();
    expect(out[1]).toEqual(
      expect.objectContaining({ type: 'error', token: 4, request: 'biomes', pass: 'fine' }),
    );
  });

  it('keeps vanilla files by key and refuses a world whose files were not sent', () => {
    const { host, out, drain, calls } = setUp();
    host.receive(world(1, 'w1', 'mc-26.3:26.3'));
    drain();
    expect(out[0]).toEqual(expect.objectContaining({ type: 'error', request: 'world' }));
    const files = { 'worldgen/noise': { 'minecraft:a': {} } };
    host.receive({ type: 'vanilla', key: 'mc-26.3:26.3', files });
    host.receive(world(2, 'w2', 'mc-26.3:26.3'));
    drain();
    expect(out[1]).toEqual(expect.objectContaining({ type: 'world', token: 2 }));
    const input = calls.find((c) => c.fn === 'world')?.arg as { files: { vanilla: unknown } };
    expect(input.files.vanilla).toBe(files);
  });

  it('turns the typed seed into the number the engine uses', () => {
    const { host, out, drain } = setUp();
    host.receive(world(1, 'w1'));
    drain();
    const message = out[0] as Extract<WorkerOutbound, { type: 'world' }>;
    expect(message.summary.seed).toBe('5');
    expect(message.summary.unsupported).toHaveLength(1);
  });

  it('keeps one world a client: another client’s world and its work stay (B1039)', () => {
    const { host, out, drain, calls } = setUp();
    host.receive(world(1, 'designer-1', null, 0));
    host.receive(world(2, 'panel-1', null, 1));
    host.receive(biomes(3, 'designer-1', 'coarse'));
    host.receive(biomes(4, 'panel-1', 'coarse'));
    // The designer's next world replaces only its own; the panel's queued request stays.
    host.receive(world(5, 'designer-2', null, 0));
    host.receive(biomes(6, 'designer-2', 'fine'));
    drain();
    expect(calls.filter((c) => c.fn === 'world')).toHaveLength(2);
    const answered = out.map((m) =>
      m.type === 'answer' ? `answer ${m.answer.token}` : `${m.type} ${m.token}`,
    );
    expect(answered).toEqual(['world 2', 'world 5', 'answer 4', 'answer 6']);
    // Both worlds are kept: each answers by its hash.
    host.receive(biomes(7, 'panel-1', 'fine'));
    host.receive(biomes(8, 'designer-2', 'fine'));
    drain();
    expect(out.slice(-2).map((m) => m.type)).toEqual(['answer', 'answer']);
    // A client that leaves drops its world.
    host.receive({ type: 'release', owner: 1 });
    host.receive(biomes(9, 'panel-1', 'fine'));
    drain();
    expect(out.at(-1)).toEqual(expect.objectContaining({ type: 'error', token: 9 }));
  });

  it('a release drops what was queued for that client’s world', () => {
    const { host, out, drain } = setUp();
    host.receive(world(1, 'designer', null, 0));
    host.receive(world(2, 'panel', null, 1));
    host.receive(biomes(3, 'panel', 'coarse'));
    host.receive({ type: 'release', owner: 1 });
    drain();
    expect(out.map((m) => `${m.type} ${m.type === 'answer' ? m.answer.token : m.token}`)).toEqual([
      'world 1',
    ]);
  });

  it(`keeps the last ${VANILLA_KEPT} vanilla file sets, as the client counts them`, () => {
    expect(CLIENT_VANILLA_KEPT).toBe(VANILLA_KEPT);
    const { host, out, drain } = setUp();
    for (const key of ['a', 'b', 'c']) host.receive({ type: 'vanilla', key, files: {} });
    host.receive(world(1, 'w1', 'b', 0));
    host.receive(world(2, 'w2', 'c', 1));
    host.receive(world(3, 'w3', 'a', 2));
    drain();
    expect(out.map((m) => m.type)).toEqual(['world', 'world', 'error']);
  });
});
