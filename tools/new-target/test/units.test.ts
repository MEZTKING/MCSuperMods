/**
 * The parts of `new-target` one at a time: the derived facts against the repository's own
 * targets, the text edits of `target.ts`, the Fabric drafts, `--check` and the arguments.
 */
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { target as target263 } from '../../../packages/targets/mc-26.3/src/index.ts';
import { target as target264 } from '../../../packages/targets/mc-26.4/src/index.ts';
import {
  CLIENT_SEAMS,
  OVERLAY_FILE,
  overlayText,
  parseOverlay,
} from '../../sync-runtime-sources/index.ts';
import { main, parseArgs } from '../cli.ts';
import { compareFacts, DERIVERS, listDelta, onLine, plainFacts, readVendored } from '../derive.ts';
import {
  compareDotted,
  draftFabricApi,
  draftUpstream,
  FABRIC_API_METADATA,
  fabricApiModrinthUrl,
  mavenVersions,
  minecraftDependency,
  neoforgeKeysOf,
  newestFabricApi,
  newestLoader,
  newestLoom,
  newestModrinthFabricApi,
  propertiesDraft,
} from '../fabric-meta.ts';
import {
  isInside,
  ownOverlay,
  removeStepWiring,
  replaceOnce,
  retargetOverlay,
  rewriteTargetSource,
  touchesOf,
} from '../make.ts';
import {
  d9Rows,
  featureLine,
  leftOutFacts,
  OLDER_ADR,
  PLUGIN_API_TARGET,
  readsOnlyVendored,
  removeMember,
} from '../older.ts';
import {
  checkLines,
  checkTargets,
  type Manifest,
  parseManifest,
  readManifest,
} from '../upstream.ts';
import {
  changesRows,
  FACT_CLASSES,
  factPaths,
  hasWord,
  neoforgeLine,
  STOP_WORDS,
  subjectWords,
  verifyText,
} from '../verify.ts';
import { fixtureFetcher, REPO } from './fixture-upstream.ts';

const folder = (name: string) => join(REPO, 'packages/targets', name);

describe('derived facts', () => {
  it.each([
    ['mc-26.3', target263],
    ['mc-26.4', target264],
  ])(
    'recomputes every derived fact of %s from its own vendored data unchanged',
    async (name, t) => {
      const comparisons = compareFacts(plainFacts(t), await readVendored(folder(name)));
      expect(comparisons.map((c) => c.fact)).toEqual(DERIVERS.map((d) => d.fact));
      for (const c of comparisons) {
        // 26.3 has no `block_sound_set` registry: its sound types are read by hand there.
        const expected =
          name === 'mc-26.3' && c.fact === 'blocks.soundTypes' ? 'not-derived' : 'same';
        expect(c.state, c.fact).toBe(expected);
      }
    },
  );

  it('names every derived fact as derived in the table of fact kinds', () => {
    for (const d of DERIVERS) expect(FACT_CLASSES[d.fact], d.fact).toBe('D');
  });

  it('derives the block sound sets from the registry (F11)', async () => {
    const comparisons = compareFacts(plainFacts(target264), await readVendored(folder('mc-26.4')));
    const soundTypes = comparisons.find((c) => c.fact === 'blocks.soundTypes');
    expect(soundTypes?.state).toBe('same');
    expect(soundTypes?.after).toEqual(target264.blocks?.soundTypes);
    expect(FACT_CLASSES['blocks.soundTypes']).toBe('D');
  });

  it('says what a list gained and lost', () => {
    expect(listDelta(['a', 'b'], ['b', 'c'])).toBe('+`c`; -`a`');
    expect(listDelta(['a', 'b'], ['b', 'a'])).toBe('same members, new order');
  });
});

describe('target.ts edits', () => {
  it('replaces a literal only where the pattern matches once', () => {
    expect(replaceOnce("const ID = 'mc-1';", /\bconst ID = '([^']*)'/, 'mc-2')).toBe(
      "const ID = 'mc-2';",
    );
    expect(replaceOnce("a: '1', a: '2'", /a: '([^']*)'/, 'x')).toBeUndefined();
    expect(replaceOnce('b', /a: '([^']*)'/, 'x')).toBeUndefined();
  });

  it('removes the step imports and the changes and migrateFrom members', () => {
    const text = [
      "import type { Target } from '@msm/plugin-api';",
      "import { changes } from './changes';",
      'import {',
      '  createMigrateFrom,',
      '  migrationTables,',
      "} from './migrate';",
      '',
      'export const target: Target = {',
      "  id: 'mc-1',",
      '  changes,',
      '  migrateFrom: createMigrateFrom(',
      "    migrationTables(ID, { a: [')'] }),",
      '  ),',
      '};',
      '',
    ].join('\n');
    const out = removeStepWiring(text);
    expect(out.text).toBe(
      [
        "import type { Target } from '@msm/plugin-api';",
        '',
        'export const target: Target = {',
        "  id: 'mc-1',",
        '};',
        '',
      ].join('\n'),
    );
    expect(out.removed).toHaveLength(4);
  });

  it("rewrites the repository's newest target.ts and says what it could not set", async () => {
    const text = await readFile(join(folder('mc-26.4'), 'src/target.ts'), 'utf8');
    const facts = compareFacts(plainFacts(target264), await readVendored(folder('mc-26.4')));
    const out = rewriteTargetSource(text, facts, {
      previous: 'mc-26.4',
      version: target264.mcVersion,
      base: 'mc-26.4',
      date: '2099-01-02',
    });
    expect(out.notApplied).toEqual([]);
    expect(out.text).toContain("previous: 'mc-26.4',");
    expect(out.text.startsWith('/**\n * Facts for Minecraft Java')).toBe(true);
    expect(out.text).not.toContain('migrateFrom');
  });

  it('knows when a folder is inside another', () => {
    expect(isInside('/a/b/c', '/a/b')).toBe(true);
    expect(isInside('/a/b', '/a/b')).toBe(true);
    expect(isInside('/a/bc', '/a/b')).toBe(false);
    expect(isInside('/tmp/x', '/a/b')).toBe(false);
  });
});

describe('upstream drafts', () => {
  it('picks the newest builds', () => {
    expect(compareDotted('0.165.10', '0.165.4')).toBeGreaterThan(0);
    expect(newestFabricApi(['0.1.0+9.1', '0.2.0+9.1', '0.3.0+9.10', '0.4.0-beta+9.1'], '9.1')).toBe(
      '0.2.0+9.1',
    );
    expect(newestLoom(['1.2.3', '1.10.0', '1.11.0-alpha.1', '1.10.1-SNAPSHOT'])).toBe('1.10.0');
    expect(
      newestLoader([
        { loader: { version: '2', stable: false } },
        { loader: { version: '1', stable: true } },
      ]),
    ).toBe('1');
    expect(newestLoader([])).toBeUndefined();
    expect(mavenVersions('<version>1</version><version> 2 </version>')).toEqual(['1', '2']);
  });

  it('drafts Fabric API from the build whose own game versions name the version (F7)', () => {
    const builds = [
      {
        id: 'n',
        version_number: '0.9.0+9.1',
        game_versions: ['9.1-pre-2'],
        date_published: '2099-03-01',
      },
      {
        id: 'r',
        version_number: '0.8.1+9.1',
        game_versions: ['9.1'],
        date_published: '2099-02-02',
      },
      {
        id: 'o',
        version_number: '0.8.0+9.1',
        game_versions: ['9.1'],
        date_published: '2099-02-01',
      },
      { id: 'x', version_number: 7, game_versions: ['9.1'], date_published: '2099-04-01' },
    ];
    expect(newestModrinthFabricApi(builds, '9.1')).toEqual({ number: '0.8.1+9.1', id: 'r' });
    expect(newestModrinthFabricApi(builds, '9.1-pre-2')).toEqual({ number: '0.9.0+9.1', id: 'n' });
    expect(newestModrinthFabricApi(builds, '9.2')).toBeUndefined();
    expect(() => newestModrinthFabricApi({}, '9.1')).toThrow(/list/);
    expect(fabricApiModrinthUrl('26.4')).toBe(
      'https://api.modrinth.com/v2/project/fabric-api/version?game_versions=%5B%2226.4%22%5D&loaders=%5B%22fabric%22%5D',
    );
  });

  it("falls back to Maven's newest build of the line, marked, only when Modrinth cannot be read", async () => {
    const maven = '<version>0.8.1+9.1</version><version>0.9.0+9.1</version>';
    const offline = await draftFabricApi('9.1', async (url) => {
      if (url === FABRIC_API_METADATA) return maven;
      throw new Error('refused');
    });
    expect(offline.value).toBe('0.9.0+9.1');
    expect(offline.note).toMatch(
      /Modrinth could not be read \(refused\).*verify at implementation/,
    );
    expect(
      propertiesDraft(
        { ...(await draftUpstream('9.1', async () => '[]', undefined)), api: offline },
        '2099-01-02',
      ),
    ).toContain('# Modrinth could not be read (refused)');
    const none = await draftFabricApi('9.1', async (url) =>
      url === FABRIC_API_METADATA ? maven : '[]',
    );
    expect(none).toMatchObject({ problem: 'not listed' });
    expect(none.value).toBeUndefined();
    expect(none.note).toBeUndefined();
  });

  it("drafts the NeoForge keys from a re-pinned line's NeoForge facts (ADR 0159 F11)", async () => {
    const facts = await readFile(
      join(import.meta.dirname, '../../../packages/targets/mc-26.4/src/neoforge-facts.ts'),
      'utf8',
    );
    const properties = await readFile(
      join(import.meta.dirname, '../../../engine-mod/versions/26.4.properties'),
      'utf8',
    );
    const draft = await draftUpstream('26.4', async () => '[]', undefined);
    const text = propertiesDraft(draft, '2099-01-02', '26.4', { neoforge: neoforgeKeysOf(facts) });
    // Each key as the runtime's own file has it, so the copied draft passes check 6.
    for (const key of [
      'neoforge_version',
      'moddev_version',
      'neoforge_minecraft_dependency',
      'neoforge_geckolib_modrinth_version_id',
    ]) {
      const line = new RegExp(`^${key}=.+$`, 'm').exec(properties)?.[0];
      expect(line, key).toBeDefined();
      expect(text).toContain(`\n${line}\n`);
    }
    expect(text).toContain("from this line's src/neoforge-facts.ts");
  });

  it('leaves the NeoForge keys blank for a line without NeoForge facts', async () => {
    const draft = await draftUpstream('99.0', async () => '[]', undefined);
    const text = propertiesDraft(draft, '2099-01-02');
    expect(text).toContain('this line has no NeoForge facts');
    expect(text).toMatch(
      /\nneoforge_version=\nmoddev_version=\nneoforge_minecraft_dependency=\nneoforge_geckolib_modrinth_version_id=\n$/,
    );
  });

  it('drafts the fabric.mod.json range by the targets rule', () => {
    expect(minecraftDependency('9.1')).toBe('~9.1');
    expect(minecraftDependency('9.2-snapshot-3')).toBe('>=9.2- <9.3-');
    expect(minecraftDependency('9.2-pre-1')).toBe('>=9.2- <9.3-');
  });

  it('records what could not be read and goes on', async () => {
    const draft = await draftUpstream('97.0', fixtureFetcher, undefined);
    expect(draft.loader.problem).toMatch(/offline/);
    expect(draft.api.problem).toBe('not listed');
    expect(draft.loom.value).toBe('1.31.0');
    expect(draft.java.problem).toMatch(/manifest/);
    const text = propertiesDraft(draft, '2099-01-02');
    expect(text).toContain('# Not read: https://meta.fabricmc.net/v2/versions/loader/97.0');
    expect(text).toContain('loader_version=\n');
  });
});

describe('--check', () => {
  const manifest = () => readManifest(fixtureFetcher);

  it('finds a newer version on a target line and a line no target covers', async () => {
    const targets = [
      { id: 'mc-98.0', version: '98.0' },
      { id: 'mc-99.0', version: '99.0-pre-1' },
    ];
    const findings = checkTargets(await manifest(), targets);
    expect(findings.map((f) => [f.kind, f.target, f.newer.id])).toEqual([
      ['repin', 'mc-99.0', '99.0'],
      ['new', 'mc-99.1', '99.1-pre-1'],
    ]);
    expect(findings[1]?.command).toBe(
      'node tools/new-target/index.ts --from mc-99.0 --version 99.1-pre-1',
    );
    const lines = checkLines(targets, findings);
    expect(lines[0]).toBe('mc-98.0 (98.0): nothing newer on its line.');
    expect(lines[1]).toContain('99.0 (release, 2099-02-01) is newer');
  });

  it('finds nothing when every target is the newest', async () => {
    const targets = [
      { id: 'mc-99.0', version: '99.0' },
      { id: 'mc-99.1', version: '99.1-pre-1' },
    ];
    expect(checkTargets(await manifest(), targets)).toEqual([]);
  });

  it('suggests a re-pin for a patch release on a target line, never a new target (F16)', () => {
    const at = (id: string, type: string, day: string) => ({
      id,
      type,
      url: `https://piston-meta.mojang.com/v1/packages/fixture/${id}.json`,
      releaseTime: `2099-${day}T10:00:00+00:00`,
    });
    const manifest: Manifest = {
      latest: { release: '98.0.1', snapshot: '98.0.1' },
      versions: [
        at('98.0.1', 'release', '02-10'),
        at('98.0.1-rc-1', 'snapshot', '02-08'),
        at('98.0', 'release', '01-01'),
        at('99.0-pre-1', 'snapshot', '01-20'),
      ],
    };
    const targets = [
      { id: 'mc-98.0', version: '98.0' },
      { id: 'mc-99.0', version: '99.0-pre-1' },
    ];
    const findings = checkTargets(manifest, targets);
    expect(findings.map((f) => [f.kind, f.target, f.newer.id, f.command])).toEqual([
      [
        'repin',
        'mc-98.0',
        '98.0.1',
        'node tools/new-target/index.ts --repin mc-98.0 --version 98.0.1',
      ],
    ]);
    expect(checkLines(targets, findings)[0]).toBe(
      'mc-98.0 (98.0): 98.0.1 (release, 2099-02-10) is newer. Re-pin: node tools/new-target/index.ts --repin mc-98.0 --version 98.0.1',
    );
    expect(onLine('98.0.1', '98.0')).toBe(true);
    expect(onLine('98.0.1-rc-1', '98.0')).toBe(true);
    expect(onLine('98.01', '98.0')).toBe(false);
    expect(onLine('98.1', '98.0')).toBe(false);
  });

  it('refuses a manifest without versions', () => {
    expect(() => parseManifest('{}')).toThrow(/versions/);
  });

  it('runs from the command line with an injected root and fetcher, and exits 1 when something is newer', async () => {
    const lines: string[] = [];
    const code = await main(['--check'], (l) => lines.push(l), {
      root: REPO,
      fetcher: fixtureFetcher,
      syncers: undefined as never,
    });
    // The fixture manifest does not list the repository's own versions: nothing to report.
    expect(code).toBe(0);
    expect(lines.some((l) => l.startsWith('mc-26.4 ('))).toBe(true);
  });
});

describe('--check on an older line (ADR 0158 D13)', () => {
  const at = (id: string, type: string, day: string) => ({
    id,
    type,
    url: `https://piston-meta.mojang.com/v1/packages/fixture/${id}.json`,
    releaseTime: `2099-${day}T10:00:00+00:00`,
  });
  const targets = [
    { id: 'mc-1.90.1', version: '1.90.1', older: true },
    { id: 'mc-98.0', version: '98.0' },
  ];

  it("lists a newer patch release of the older target's line, never as a re-pin or a new line", () => {
    const manifest: Manifest = {
      latest: { release: '98.0', snapshot: '98.0' },
      versions: [
        at('98.0', 'release', '03-01'),
        at('1.90.2', 'release', '02-01'),
        at('1.90.2-rc-1', 'snapshot', '01-20'),
        at('1.90.1', 'release', '01-01'),
      ],
    };
    const findings = checkTargets(manifest, targets);
    expect(findings.map((f) => [f.kind, f.target, f.newer.id])).toEqual([
      ['older', 'mc-1.90.1', '1.90.2'],
    ]);
    expect(findings[0]?.command).toBe(
      'node tools/new-target/index.ts --older --from mc-98.0 --version 1.90.2',
    );
    const lines = checkLines(targets, findings);
    expect(lines[0]).toContain(
      'mc-1.90.1 (1.90.1, older version): newer patch releases of 1.90: 1.90.2',
    );
    expect(lines[0]).toContain('An older line is final');
  });

  it('says so when the older line has nothing newer (none expected for 1.21)', () => {
    const manifest: Manifest = {
      latest: { release: '98.0', snapshot: '98.0' },
      versions: [at('98.0', 'release', '03-01'), at('1.90.1', 'release', '01-01')],
    };
    expect(checkTargets(manifest, targets)).toEqual([]);
    expect(checkLines(targets, [])[0]).toBe(
      'mc-1.90.1 (1.90.1, older version): no newer patch release of 1.90.',
    );
  });
});

describe('arguments', () => {
  it('takes --older with --from only', () => {
    expect(parseArgs(['--older', '--from', 'mc-26.3', '--version', '1.90.1'])).toEqual({
      kind: 'older',
      base: 'mc-26.3',
      version: '1.90.1',
      dryRun: false,
    });
    expect(() => parseArgs(['--older', '--repin', 'mc-26.3', '--version', '1.90.1'])).toThrow(
      /--older goes with --from/,
    );
    expect(() => parseArgs(['--check', '--older'])).toThrow();
  });

  it('parses the three forms', () => {
    expect(parseArgs(['--check'])).toEqual({ kind: 'check' });
    expect(parseArgs(['--from', 'mc-9.1', '--version', '9.2'])).toEqual({
      kind: 'new',
      base: 'mc-9.1',
      version: '9.2',
      dryRun: false,
    });
    expect(
      parseArgs(['--repin=mc-9.2', '--version=9.2-pre-1', '--dry-run', '--out', '/x']),
    ).toEqual({ kind: 'repin', base: 'mc-9.2', version: '9.2-pre-1', dryRun: true, out: '/x' });
  });

  it('refuses what does not fit', () => {
    expect(() => parseArgs([])).toThrow(/--from and --repin/);
    expect(() => parseArgs(['--from', 'mc-1', '--repin', 'mc-1', '--version', '1'])).toThrow();
    expect(() => parseArgs(['--from', 'mc-1'])).toThrow(/--version/);
    expect(() => parseArgs(['--from', 'mc-1', '--version', '1', '--out', '/x'])).toThrow(/dry-run/);
    expect(() => parseArgs(['--from', 'mc-1', '--version', '1', '--mcdoc-ref', 'abc'])).toThrow(
      /sha/,
    );
    expect(() => parseArgs(['--check', '--dry-run'])).toThrow();
    expect(() => parseArgs(['--nope'])).toThrow(/Unknown/);
  });
});

describe('VERIFY.md', () => {
  it("lists every dated row of mc-26.4's CHANGES.md, and the facts no row names", async () => {
    const changesMd = await readFile(join(folder('mc-26.4'), 'CHANGES.md'), 'utf8');
    const facts = plainFacts(target264);
    const text = verifyText({
      mode: 'repin',
      id: 'mc-26.4',
      version: target264.mcVersion,
      base: { id: 'mc-26.4', version: target264.mcVersion },
      previous: 'mc-26.3',
      date: '2099-01-02',
      changesMd,
      facts: compareFacts(facts, await readVendored(folder('mc-26.4'))),
      paths: factPaths(facts),
      upstream: await draftUpstream('98.0', fixtureFetcher, undefined),
      applied: [],
      notApplied: [],
      tests: ['target.test.ts'],
      fixtures: ['sample-mod'],
    });
    const rows = changesRows(changesMd);
    const dated = rows.filter((r) => r.dates.length > 0);
    expect(dated.length).toBeGreaterThan(40);
    for (const row of dated) {
      expect(text, row.fact).toContain(`- [ ] ${row.fact}: last read ${row.dates.at(-1)}.`);
    }
    // Undated rows under "Checked on <date>" carry the section's date.
    expect(rows.some((r) => r.dates.length === 0 && r.sectionDate !== undefined)).toBe(true);
    expect(text).toContain('no date of its own (the section says');
    expect(text).not.toContain('### Facts not classified');
    expect(text).not.toContain('### Wiring a new target');
  });

  it('says how to set the NeoForge facts of a new or re-pinned target (ADR 0159 D1)', () => {
    const base = { id: 'mc-26.4', version: '26.4' };
    const left = neoforgeLine({ mode: 'new', base, neoforgeLeftOut: true });
    expect(left).toMatch(/^- \[ \] `neoforge`: left out of the copy \(mc-26\.4's pin/);
    expect(left).toContain('the newest build of this version');
    expect(left).toContain('NeoForge has no build for this version');
    expect(neoforgeLine({ mode: 'new', base })).toMatch(/^- \[ \] `neoforge`: mc-26\.4 has none;/);
    const repin = neoforgeLine({ mode: 'repin', base });
    expect(repin).toMatch(/^- \[ \] `neoforge`: still the pin of 26\.4,/);
    expect(repin).toContain("NeoForge's first stable build");
    // Every NeoForge fact path is classified, so none shows as not classified.
    for (const path of factPaths(plainFacts(target264)).filter((p) => p.startsWith('neoforge'))) {
      expect(FACT_CLASSES[path], path).toBeDefined();
    }
  });

  it('takes the terms of a change subject that may flag a row, four letters or more and no stop words (F11)', () => {
    expect(
      subjectWords({
        area: 'ids',
        registry: 'command_argument_type',
        subject: 'command_argument_type/brigadier:bool',
      }),
    ).toEqual(['brigadier:bool', 'command_argument_type']);
    expect(
      subjectWords({ area: 'ids', registry: 'tag/entity_type', subject: 'tag/entity_type/x' }),
    ).toEqual(['tag/entity_type']);
    expect(subjectWords({ area: 'formats', subject: '::java::util::text::Keybind' })).toEqual([
      'Keybind',
    ]);
    expect(
      subjectWords({
        area: 'formats',
        registry: 'minecraft:resource',
        subject: 'minecraft:resource/worldgen/noise_settings',
        field: '/default_block',
      }),
    ).toEqual(['default_block', 'worldgen/noise_settings']);
    expect(subjectWords({ area: 'commands', subject: 'test run <tests>' })).toEqual([]);
    expect(subjectWords({ area: 'packs', subject: 'stable' })).toEqual([]);
    expect(subjectWords({ area: 'packs', subject: 'version' })).toEqual([]);
    for (const word of ['type', 'version', 'stable', 'worldgen'])
      expect(STOP_WORDS.has(word)).toBe(true);
    expect(hasWord('read from `block_sound_set` here', 'block_sound_set')).toBe(true);
    expect(hasWord('see `test/target.test.ts`', 'target')).toBe(true);
    expect(hasWord('the sound_event registry', 'sound')).toBe(false);
    expect(hasWord('latest', 'test')).toBe(false);
  });

  it('flags a row only by whole terms of a change subject, lists plugin samples nowhere and @msm/terrain and @msm/sim when noise settings or block states change (F11)', async () => {
    const changesMd = [
      '# T',
      '',
      '## Facts',
      '',
      '| Fact | Value | Source |',
      '|---|---|---|',
      '| `commands.argumentTypes` | 44 | registry `command_argument_type`, 2099-01-01 |',
      '| A tag of every type, stable version | 1 | worldgen notes, 2099-01-01 |',
      '| Sounds | 2 | the sound_event registry, 2099-01-01 |',
      '',
    ].join('\n');
    const change = (subject: string, registry?: string) => ({
      area: 'ids' as const,
      subject,
      ...(registry === undefined ? {} : { registry }),
    });
    const subjects = [
      change('command_argument_type/brigadier:bool', 'command_argument_type'),
      change('tag/entity_type/x', 'tag/entity_type'),
      change('sound/x', 'sound'),
      { area: 'packs' as const, subject: 'stable' },
      { area: 'packs' as const, subject: 'version' },
    ].flatMap(subjectWords);
    const base = {
      mode: 'repin' as const,
      id: 'mc-9.1',
      version: '9.1',
      base: { id: 'mc-9.1', version: '9.1-pre-1' },
      date: '2099-01-02',
      changesMd,
      facts: [],
      paths: [],
      upstream: await draftUpstream('9.1', fixtureFetcher, undefined),
      applied: [],
      notApplied: [],
      tests: [],
      fixtures: ['sample-app-plugin', 'sample-mod', 'sample-plugin', 'worldgen-parity'],
    };
    const quiet = verifyText({
      ...base,
      changeSet: { from: 'mc-9.0', to: 'mc-9.1', changes: 5, manual: 1, subjects },
    });
    const flagged = quiet.split('\n').filter((l) => l.includes('Data near it changed'));
    expect(flagged).toEqual([
      expect.stringContaining('- [ ] `commands.argumentTypes`: last read 2099-01-01.'),
    ]);
    expect(flagged[0]).toContain('**Data near it changed:** `command_argument_type`.');
    expect(quiet).not.toContain('sample-plugin');
    expect(quiet).not.toContain('sample-app-plugin');
    expect(quiet).toContain('`fixtures/sample-mod`');
    expect(quiet).not.toContain('@msm/terrain');
    expect(quiet).not.toContain('@msm/sim');
    const noise = verifyText({
      ...base,
      changeSet: {
        from: 'mc-9.0',
        to: 'mc-9.1',
        changes: 5,
        manual: 1,
        subjects,
        touches: { noiseSettings: true, blockStates: false },
      },
    });
    expect(noise).toContain(
      '- [ ] `pnpm --filter @msm/terrain test` and its rates in `fixtures/worldgen-parity` and `fixtures/world-designer-parity`: the vanilla noise settings changed.',
    );
    expect(noise).toContain('`pnpm --filter @msm/sim test`');
    expect(noise).toContain('`engine-mod/versions/9.1.properties`');
  });

  it('sees the noise settings in a format change or a vanilla file, and any block state', () => {
    const change = (area: 'formats' | 'block-states' | 'ids', subject: string) => ({
      id: `${area}:${subject}`,
      area,
      what: 'type-changed' as const,
      subject,
      handling: 'none' as const,
      source: 'mcdoc' as const,
    });
    expect(touchesOf([], [])).toEqual({ noiseSettings: false, blockStates: false });
    expect(touchesOf([], ['data/minecraft/worldgen/noise_settings/overworld.json'])).toEqual({
      noiseSettings: true,
      blockStates: false,
    });
    expect(
      touchesOf([change('formats', 'minecraft:resource/worldgen/noise_settings')], [])
        .noiseSettings,
    ).toBe(true);
    expect(touchesOf([change('block-states', 'jukebox')], []).blockStates).toBe(true);
    expect(touchesOf([change('ids', 'block/x')], ['data/minecraft/loot_table/x.json'])).toEqual({
      noiseSettings: false,
      blockStates: false,
    });
  });

  it('reads table rows but not their headers or separators', () => {
    const rows = changesRows(
      '# T\n\n## A\n\nChecked 2099-01-01.\n\n| Fact | Value | Source |\n|---|---|---|\n| `x` | 1 | jar, 2099-02-03 |\n| `y` | 2 | dump |\n',
    );
    expect(rows.map((r) => [r.section, r.fact, r.source, r.dates, r.sectionDate])).toEqual([
      ['A', '`x`', 'jar, 2099-02-03', ['2099-02-03'], '2099-01-01'],
      ['A', '`y`', 'dump', [], '2099-01-01'],
    ]);
  });
});

describe("a new target's record for sync-runtime-sources (ADR 0157 F3)", () => {
  const put = async (base: string, rel: string, text: string): Promise<void> => {
    await mkdir(dirname(join(base, rel)), { recursive: true });
    await writeFile(join(base, rel), text);
  };

  it("points the record at the target's own overlay when it has every seam, and writes the seams from it", async () => {
    const scratch = await mkdtemp(join(tmpdir(), 'msm-new-target-overlay-'));
    try {
      const root = join(scratch, 'repo');
      const work = join(scratch, 'work', 'mc-99.0');
      const own = ownOverlay('mc-99.0');
      expect(own).toBe('engine-mod/src/mc/99.0/java/dev/mcsupermods/runtime');
      await put(
        work,
        OVERLAY_FILE,
        overlayText({
          overlay: 'engine-mod/src/mc/26.4/java/dev/mcsupermods/runtime',
          versionMixins: ['mixin/EntityFluidMixin.java'],
        }),
      );
      // Without the Mixin the overlay is not complete: the record stays the base's.
      for (const name of CLIENT_SEAMS)
        await put(root, `${own}/${name}`, 'package o;\nclass O {}\n');
      const written: string[] = [];
      expect(await retargetOverlay(root, work, 'mc-99.0', written)).toEqual({
        overlay: 'engine-mod/src/mc/26.4/java/dev/mcsupermods/runtime',
        own: false,
      });
      expect(written).toEqual([]);
      await put(root, `${own}/mixin/EntityFluidMixin.java`, 'package m;\nclass M {}\n');
      expect(await retargetOverlay(root, work, 'mc-99.0', written)).toEqual({
        overlay: own,
        own: true,
      });
      expect(written).toEqual([OVERLAY_FILE, 'src/java-project/runtime-client-seams.generated.ts']);
      expect(parseOverlay(OVERLAY_FILE, await readFile(join(work, OVERLAY_FILE), 'utf8'))).toEqual({
        overlay: own,
        versionMixins: ['mixin/EntityFluidMixin.java'],
      });
      const seams = await readFile(
        join(work, 'src/java-project/runtime-client-seams.generated.ts'),
        'utf8',
      );
      expect(seams).toContain('(`engine-mod/src/mc/99.0/`)');
      expect(seams).toContain("'mixin/EntityFluidMixin.java': `package m;");
    } finally {
      await rm(scratch, { recursive: true, force: true });
    }
  });

  it("finds the client seams in the line's Fabric seams too (ADR 0159 D2, B1408)", async () => {
    const scratch = await mkdtemp(join(tmpdir(), 'msm-new-target-overlay-'));
    try {
      const root = join(scratch, 'repo');
      const work = join(scratch, 'work', 'mc-99.0');
      const own = ownOverlay('mc-99.0');
      const fabric = 'engine-mod/src/loader/fabric/mc/99.0/java/dev/mcsupermods/runtime';
      await put(
        work,
        OVERLAY_FILE,
        overlayText({
          overlay: 'engine-mod/src/mc/26.4/java/dev/mcsupermods/runtime',
          versionMixins: ['mixin/EntityFluidMixin.java'],
        }),
      );
      await put(root, `${own}/mixin/EntityFluidMixin.java`, 'package m;\nclass M {}\n');
      const [first, ...rest] = CLIENT_SEAMS;
      if (first === undefined) throw new Error('no client seams');
      await put(root, `${own}/${first}`, 'package o;\nclass O {}\n');
      for (const name of rest) await put(root, `${fabric}/${name}`, 'package f;\nclass F {}\n');
      const written: string[] = [];
      expect(await retargetOverlay(root, work, 'mc-99.0', written)).toEqual({
        overlay: own,
        own: true,
      });
      const seams = await readFile(
        join(work, 'src/java-project/runtime-client-seams.generated.ts'),
        'utf8',
      );
      expect(seams).toContain('`package f;');
      expect(seams).toContain('`package o;');
    } finally {
      await rm(scratch, { recursive: true, force: true });
    }
  });

  it('leaves a base without a Java generator alone', async () => {
    const scratch = await mkdtemp(join(tmpdir(), 'msm-new-target-overlay-'));
    try {
      expect(await retargetOverlay(scratch, scratch, 'mc-99.0', [])).toBeUndefined();
    } finally {
      await rm(scratch, { recursive: true, force: true });
    }
  });
});

describe('--older: what the source measured (ADR 0158 A1, A11)', () => {
  it('finds the measured facts of mc-26.3 from the plugin API, not from a list', async () => {
    const api = await readFile(join(REPO, PLUGIN_API_TARGET), 'utf8');
    const paths = leftOutFacts(plainFacts(target263), api).map((l) => l.path);
    expect(paths).toEqual(
      expect.arrayContaining(['redstone', 'worldgen.designer', 'paper', 'geckolib', 'fabric']),
    );
    // Facts the API does not tag as measured come along, to be read again.
    for (const kept of ['controls', 'dyes', 'commands', 'worldgen', 'items']) {
      expect(paths).not.toContain(kept);
    }
  });

  it('keeps a hook that reads only vendored data and leaves out one that reads more', () => {
    expect(
      readsOnlyVendored(
        "import type { PackHistory } from '@msm/plugin-api';\nimport versions from '../vendor/mcmeta/versions.json' with { type: 'json' };\n",
      ),
    ).toBe(true);
    expect(readsOnlyVendored("import { MEASURED } from './measured.generated';\n")).toBe(false);
    expect(readsOnlyVendored("export const x = () => import('./tables');\n")).toBe(false);
  });

  it('reads the words and reserve of each thing from ADR 0158 D9', async () => {
    const rows = d9Rows(await readFile(join(REPO, OLDER_ADR), 'utf8'));
    expect(rows.find((r) => r.facts.includes('paper'))?.onOlder).toContain('B1387');
    const line = featureLine(
      { path: 'loadJavaProject', kind: 'hook', reason: '', summary: '' },
      rows,
    );
    expect(line).toBe('Export as a Java project; on this older version: left out (reserve B1388)');
    expect(
      featureLine({ path: 'nope', kind: 'fact', reason: '', summary: 'Words' }, rows),
    ).toContain('no reserve named');
  });

  it('removes a nested member with the comments above it, and nothing else', () => {
    const text = [
      'export const target: Target = {',
      '  worldgen: {',
      '    steps: 1,',
      '    // designer: the World designer',
      '    designer,',
      '  },',
      '  // redstone (measured)',
      '  redstone: {',
      "    a: { b: '}' },",
      '  },',
      '  dyes: {},',
      '};',
    ].join('\n');
    const once = removeMember(text, 'worldgen.designer') as string;
    const twice = removeMember(once, 'redstone') as string;
    expect(twice).toBe(
      [
        'export const target: Target = {',
        '  worldgen: {',
        '    steps: 1,',
        '  },',
        '  dyes: {},',
        '};',
      ].join('\n'),
    );
    expect(removeMember(text, 'nothing')).toBeUndefined();
  });
});
