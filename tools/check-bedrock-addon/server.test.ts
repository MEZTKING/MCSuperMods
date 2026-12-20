/**
 * The server check's own parts (B1445), with made-up log lines and a made-up world: no Bedrock
 * Dedicated Server runs in tests, and none is ever downloaded.
 */
import { mkdtemp, readFile, rm, stat } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { parseArgs } from './cli.ts';
import {
  attribute,
  checkServerFolder,
  lineKey,
  packFolders,
  parseServerLog,
  putInWorld,
  type ServerAddon,
  uuidsFor,
  withProperties,
} from './server.ts';

const encoder = new TextEncoder();

function manifest(uuid: string): Uint8Array {
  return encoder.encode(JSON.stringify({ header: { uuid, version: [1, 0, 0] } }));
}

function addon(key: string, namespace: string): ServerAddon {
  const uuids = uuidsFor(key);
  return {
    key,
    namespace,
    uuids,
    version: [1, 0, 0],
    packs: {
      behaviour: new Map([
        ['manifest.json', manifest(uuids.behaviour)],
        [`items/${namespace}/ruby.json`, encoder.encode('{}')],
      ]),
      resources: new Map([['manifest.json', manifest(uuids.resources)]]),
    },
  };
}

const LOG = [
  'NO LOG FILE! - setting up server logging...',
  '[2026-12-20 22:14:57:690 INFO] Starting Server',
  '[2026-12-20 22:14:58:022 INFO] Pack Stack - [00] One (behaviour) (id: UUID_ONE, version: 1.0.0) @ worlds/msm-check/behavior_packs/msm_l1_bp',
  '[2026-12-20 22:14:58:588 ERROR] [Recipes] recipes/msm_l1/a.json | msm_l1:a | Recipe: msm_l1:a has an invalid unlock ingredient',
  '',
  "[2026-12-20 22:14:58:590 ERROR] [Item]  Error Parsing Item 'msm_l12:jade_axe':",
  "[2026-12-20 22:14:58:591 ERROR] [Item]  Failed to parse field ' -> components -> minecraft:damage: invalid numeric value'",
  '[2026-12-20 22:14:58:592 WARN] Configured pack (id: UUID_TWO_RP, version: 1.0.0) was not found and was ignored',
  '[2026-12-20 22:14:59:119 WARN] ================ ALLOW LIST WARNING ===================',
  '[2026-12-20 22:14:59:119 WARN] ',
  'Alternatively, the allow list can be turned off',
  'by typing allowlist off.',
  '[2026-12-20 22:14:59:119 INFO] Server started.',
].join('\n');

describe('the server log', () => {
  it('reads each dated line as a message with the lines after it', () => {
    const entries = parseServerLog(LOG);
    expect(entries.map((entry) => entry.level)).toEqual([
      'INFO',
      'INFO',
      'ERROR',
      'ERROR',
      'ERROR',
      'WARN',
      'WARN',
      'WARN',
      'INFO',
    ]);
    expect(entries[7]?.text).toBe(
      'Alternatively, the allow list can be turned off by typing allowlist off.',
    );
    expect(lineKey({ level: 'WARN', text: '  a   b ' })).toBe('WARN a b');
  });

  it('gives each warning and error to the add-on it names, by namespace, folder or UUID', () => {
    const one = addon('one', 'msm_l1');
    const two = addon('two', 'msm_l12');
    const text = LOG.replace('UUID_ONE', one.uuids.behaviour).replace(
      'UUID_TWO_RP',
      two.uuids.resources.toUpperCase(),
    );
    const baseline = new Set(['WARN ================ ALLOW LIST WARNING ===================']);
    const result = attribute(parseServerLog(text), [one, two], baseline);
    // `msm_l1` is not taken for `msm_l12`.
    expect(result.byAddon.get('one')?.map((entry) => entry.text)).toEqual([
      '[Recipes] recipes/msm_l1/a.json | msm_l1:a | Recipe: msm_l1:a has an invalid unlock ingredient',
    ]);
    expect(result.byAddon.get('two')?.map((entry) => entry.level)).toEqual(['ERROR', 'WARN']);
    // The field line names no add-on; the allow list's second message is not in the baseline.
    expect(result.unattributed.map((entry) => entry.text)).toEqual([
      "[Item]  Failed to parse field ' -> components -> minecraft:damage: invalid numeric value'",
      'Alternatively, the allow list can be turned off by typing allowlist off.',
    ]);
    expect(result.stack).toEqual(new Set([one.uuids.behaviour.toLowerCase()]));
  });

  it('makes four different UUIDs a name, the same each time, in version 4 form', () => {
    const uuids = uuidsFor('mc-26.4 example:x');
    expect(uuidsFor('mc-26.4 example:x')).toEqual(uuids);
    expect(new Set(Object.values(uuids)).size).toBe(4);
    for (const uuid of Object.values(uuids)) {
      expect(uuid).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
    }
    expect(uuidsFor('mc-26.3 example:x').behaviour).not.toBe(uuids.behaviour);
  });
});

describe('the world and the settings', () => {
  let dir: string | undefined;
  afterEach(async () => {
    if (dir !== undefined) await rm(dir, { recursive: true, force: true });
    dir = undefined;
  });

  it('puts each add-on in its pack folders and both pack lists, as Put it in a Bedrock world does', async () => {
    dir = await mkdtemp(join(tmpdir(), 'msm-b1445-'));
    const world = join(dir, 'worlds', 'msm-check');
    const one = addon('one', 'msm_l1');
    const two = addon('two', 'msm_l2');
    await putInWorld(world, [one, two]);
    const folders = packFolders(one);
    expect(
      await readFile(
        join(world, 'behavior_packs', folders.behaviour, 'items', 'msm_l1', 'ruby.json'),
        'utf8',
      ),
    ).toBe('{}');
    expect((await stat(join(world, 'resource_packs', folders.resources))).isDirectory()).toBe(true);
    const behaviour = JSON.parse(await readFile(join(world, 'world_behavior_packs.json'), 'utf8'));
    const resources = JSON.parse(await readFile(join(world, 'world_resource_packs.json'), 'utf8'));
    expect(behaviour).toEqual([
      { pack_id: one.uuids.behaviour, version: [1, 0, 0] },
      { pack_id: two.uuids.behaviour, version: [1, 0, 0] },
    ]);
    expect(resources).toEqual([
      { pack_id: one.uuids.resources, version: [1, 0, 0] },
      { pack_id: two.uuids.resources, version: [1, 0, 0] },
    ]);
    // A second start begins from a fresh world, with no backup left beside it.
    await putInWorld(world, [two]);
    expect(JSON.parse(await readFile(join(world, 'world_behavior_packs.json'), 'utf8'))).toEqual([
      { pack_id: two.uuids.behaviour, version: [1, 0, 0] },
    ]);
    await expect(stat(join(dir, 'worlds', 'msm-check-lists-backup'))).rejects.toThrow();
  });

  it('sets the settings it needs in server.properties and keeps every other line', () => {
    const text = '# a comment\nlevel-name=Bedrock level\nserver-port=19132\r\n';
    expect(withProperties(text, { 'level-name': 'msm-check', 'content-log-level': 'info' })).toBe(
      '# a comment\nlevel-name=msm-check\nserver-port=19132\ncontent-log-level=info\n',
    );
  });

  it('refuses a folder without a server in it', async () => {
    dir = await mkdtemp(join(tmpdir(), 'msm-b1445-'));
    await expect(checkServerFolder(dir)).rejects.toThrow(/downloaded yourself/);
  });
});

describe('--server', () => {
  it('needs a folder and takes only the sample and the library', () => {
    expect(parseArgs(['--server', '/srv/bds', '--sample'])).toMatchObject({
      server: '/srv/bds',
      sample: true,
    });
    expect(() => parseArgs(['--server'])).toThrow(/needs the folder/);
    expect(() => parseArgs(['--server', '--sample'])).toThrow(/needs the folder/);
    expect(() => parseArgs(['--server', '/srv/bds', 'some.mcaddon'])).toThrow(/takes --sample/);
    expect(() => parseArgs(['--server', '/srv/bds', '--library', '--write-floor'])).toThrow(
      /does not write/,
    );
    expect(() => parseArgs(['--server', '/srv/bds'])).toThrow(/give --sample or --library/);
  });

  it('never downloads anything: no network module or address in its code', async () => {
    for (const file of ['server.ts', 'server-addons.ts']) {
      const code = await readFile(new URL(`./${file}`, import.meta.url), 'utf8');
      expect(code).not.toMatch(/\bfetch\(|node:https?|node:net|node:dgram|https?:\/\//);
    }
  });
});
