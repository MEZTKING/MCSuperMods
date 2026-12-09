/**
 * Export as a Paper plugin in the session (B788, ADR 0134): `paperPluginPreview` is the
 * exporter's own check of the open mod (what the card and the pill read), and
 * `exportPaperPlugin` reaches the exporter by `import()`, saves `<mod id>-<version>-paper.jar`,
 * refuses a mod with a block of its own by its name, and turns a missing Paper runtime (`null`
 * from `exports.paperRuntimeJar`) into `export.paper.runtime-missing`.
 *
 * Rules on Paper (B1103, ADR 0144 D7): a mod with a rule the plugin runs as a script gets its
 * script transpiled by the session's scripting service and the staged script engine from
 * `exports.paperRhinoJar`; without the engine it is `export.paper.rhino-missing`, without a
 * scripting service `export.transpiler-missing`, and a mod without such a rule never reads it.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createMemoryFileSystem, type Json, utf8 } from '@msm/core';
import { createZipBytes } from '@msm/exporters';
import type { ResourceLocation } from '@msm/plugin-api';
import { builtInTargets } from '@msm/targets';
import { unzipSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import { createScriptingService } from '../src/main/platform/scripting';
import type { ScriptingChecker } from '../src/renderer/src/session/scripting-problems';
import { newSession } from './session-fixture';

const EXAMPLE = join(
  import.meta.dirname,
  '..',
  '..',
  'examples',
  'games',
  'lifesteal',
  'content',
  'msm_examples',
);

const read = (path: string): { id: ResourceLocation; kind: string; data: Json } => {
  const element = JSON.parse(readFileSync(join(EXAMPLE, path), 'utf8')) as {
    id: ResourceLocation;
    kind: string;
    data: Json;
  };
  return { id: element.id, kind: element.kind, data: element.data };
};

/** A stand-in Paper runtime jar (no Gradle in the app's tests). */
const runtimeJar = createZipBytes([
  {
    path: 'dev/mcsupermods/paper/MsmPaperPlugin.class',
    data: utf8.encode('plugin class bytes'),
  },
  { path: 'paper-plugin.yml', data: utf8.encode('name: scaffold\n') },
]);

/** A stand-in for the staged `rhino-<version>.jar` (ADR 0144 A7): classes and the licence. */
const rhinoJar = createZipBytes([
  { path: 'org/mozilla/javascript/Context.class', data: utf8.encode('rhino class bytes') },
  { path: 'META-INF/licenses/rhino-LICENSE.txt', data: utf8.encode('Mozilla Public License') },
]);

/** A rule book whose one rule the Paper plugin runs as a script (a chat trigger). */
const chatRules = {
  id: 'msm_examples:chat_rules' as ResourceLocation,
  kind: 'msm:rules',
  data: {
    counters: [],
    format: 1,
    rules: [
      {
        do: [{ step: 'show_message', text: ['Hello'] }],
        key: 'hello',
        when: { trigger: 'player_chatted' },
      },
    ],
  } as Json,
};

const paperTargetId = builtInTargets.find((bundle) => bundle.target.paper !== undefined)?.target.id;
const noPaperTargetId = builtInTargets.find((bundle) => bundle.target.paper === undefined)?.target
  .id;

async function paperSession(
  options: {
    runtime?: Uint8Array | null;
    rhino?: Uint8Array | null;
    scripting?: ScriptingChecker;
    targetId?: string;
    extra?: { id: ResourceLocation; kind: string; data?: Json }[];
  } = {},
) {
  const fixture = newSession(
    createMemoryFileSystem(),
    {},
    options.scripting === undefined ? {} : { scripting: options.scripting },
  );
  let reads = 0;
  let rhinoReads = 0;
  fixture.platform.exports = {
    ...fixture.platform.exports,
    paperRuntimeJar: async () => {
      reads += 1;
      return options.runtime === undefined ? runtimeJar : options.runtime;
    },
    paperRhinoJar: async () => {
      rhinoReads += 1;
      return options.rhino === undefined ? rhinoJar : options.rhino;
    },
  };
  const targetId = options.targetId ?? paperTargetId;
  const opened = await fixture.session.newProject(targetId === undefined ? {} : { targetId });
  if (!opened.ok) throw new Error('no project');
  const game = read('game/heart_thieves.json');
  const data = game.data as { [key: string]: Json };
  fixture.session.addElement({ ...game, data: { ...data, on_paper: { no_death_screen: true } } });
  fixture.session.addElement(read('world_setup/heart_thieves/world.json'));
  for (const element of options.extra ?? []) fixture.session.addElement(element);
  await fixture.session.flushValidation();
  return { ...fixture, reads: () => reads, rhinoReads: () => rhinoReads };
}

describe('ProjectSession: Export as a Paper plugin (B788)', () => {
  it('previews what the plugin carries, as the exporter checks it', async () => {
    const { session, reads } = await paperSession();
    const preview = await session.paperPluginPreview();
    expect(preview.check.ok).toBe(true);
    expect(preview.check.games.map((file) => file.path)).toEqual([
      'msm/msm_examples/paper/heart_thieves.json',
    ]);
    expect(preview.fileName).toMatch(/-paper\.jar$/);
    // The preview never reads the runtime or writes anything.
    expect(reads()).toBe(0);
  });

  it('saves one plugin jar with the runtime, the pack and the game’s Paper settings', async () => {
    const { session, calls, reads, rhinoReads } = await paperSession();
    const result = await session.exportPaperPlugin();
    expect(result.problems.filter((problem) => problem.severity === 'error')).toEqual([]);
    expect(result.ok).toBe(true);
    expect(reads()).toBe(1);
    // No rule script to carry: the script engine is never read, and the jar has none.
    expect(rhinoReads()).toBe(0);
    expect(calls.saved).toHaveLength(1);
    const saved = calls.saved[0];
    if (saved === undefined) throw new Error('unreachable');
    expect(saved.defaultName).toBe((await session.paperPluginPreview()).fileName);
    expect(result.location).toBe(`/exports/${saved.defaultName}`);
    const entries = Object.keys(unzipSync(saved.data));
    expect(entries).toContain('paper-plugin.yml');
    expect(entries).toContain('msm/paper/index.json');
    expect(entries).toContain('msm/msm_examples/paper/heart_thieves.json');
    expect(entries).toContain('dev/mcsupermods/paper/MsmPaperPlugin.class');
    expect(entries.some((path) => path.startsWith('msm_pack/data/msm_examples/'))).toBe(true);
  });

  it('builds the jar for Play with friends without asking where to save it (B789)', async () => {
    const { session, calls } = await paperSession();
    const built = await session.buildPaperPlugin();
    expect(built.report.ok).toBe(true);
    expect(built.fileName).toBe((await session.paperPluginPreview()).fileName);
    expect(built.data).toBeDefined();
    expect(Object.keys(unzipSync(built.data ?? new Uint8Array()))).toContain(
      'msm/paper/index.json',
    );
    expect(calls.saved).toEqual([]);
  });

  it('turns a missing Paper runtime into export.paper.runtime-missing and writes nothing', async () => {
    const { session, calls } = await paperSession({ runtime: null });
    const result = await session.exportPaperPlugin();
    expect(result.ok).toBe(false);
    expect(result.problems.map((problem) => problem.code)).toContain(
      'export.paper.runtime-missing',
    );
    expect(calls.saved).toEqual([]);
  });

  it('refuses a mod with a block of its own, naming it, and writes nothing', async () => {
    const { session, calls } = await paperSession({
      extra: [{ id: 'msm_examples:ruby_block' as ResourceLocation, kind: 'msm:block' }],
    });
    const preview = await session.paperPluginPreview();
    expect(preview.check.ok).toBe(false);
    const refusals = preview.check.problems.filter(
      (problem) => problem.code === 'export.paper.fabric-only',
    );
    expect(refusals.map((problem) => problem.elementId)).toContain('msm_examples:ruby_block');
    const result = await session.exportPaperPlugin();
    expect(result.ok).toBe(false);
    expect(calls.saved).toEqual([]);
  });

  it('refuses a Minecraft without Paper with export.no-paper-target', async () => {
    if (noPaperTargetId === undefined) return;
    const { session, calls } = await paperSession({ targetId: noPaperTargetId });
    const preview = await session.paperPluginPreview();
    expect(preview.check.problems.map((problem) => problem.code)).toEqual([
      'export.no-paper-target',
    ]);
    const result = await session.exportPaperPlugin();
    expect(result.ok).toBe(false);
    expect(calls.saved).toEqual([]);
  });

  it('carries a rule script, transpiled, and the script engine (B1103)', async () => {
    const { session, calls, rhinoReads } = await paperSession({
      scripting: createScriptingService(),
      extra: [chatRules],
    });
    const result = await session.exportPaperPlugin();
    expect(result.problems.filter((problem) => problem.severity === 'error')).toEqual([]);
    expect(result.ok).toBe(true);
    expect(rhinoReads()).toBe(1);
    const saved = calls.saved[0];
    if (saved === undefined) throw new Error('nothing saved');
    const jar = unzipSync(saved.data);
    const script = jar['msm/msm_examples/script/rules/chat_rules.js'];
    if (script === undefined) throw new Error(`no rule script in ${Object.keys(jar).join(', ')}`);
    // JavaScript for the runtime's Rhino, not the TypeScript the compiler wrote.
    const js = utf8.decode(script);
    expect(js).toContain('player.chat');
    expect(js).not.toMatch(/:\s*(string|number|boolean)\b/);
    expect(Object.keys(jar).some((path) => path.endsWith('.ts'))).toBe(false);
    expect(utf8.decode(jar['org/mozilla/javascript/Context.class'] ?? new Uint8Array())).toBe(
      'rhino class bytes',
    );
    expect(Object.keys(jar)).toContain('META-INF/licenses/rhino-LICENSE.txt');
  });

  it('turns a missing script engine into export.paper.rhino-missing and writes nothing (B1103)', async () => {
    const { session, calls } = await paperSession({
      scripting: createScriptingService(),
      rhino: null,
      extra: [chatRules],
    });
    const result = await session.exportPaperPlugin();
    expect(result.ok).toBe(false);
    expect(result.problems.map((problem) => problem.code)).toContain('export.paper.rhino-missing');
    expect(calls.saved).toEqual([]);
  });

  it('says export.transpiler-missing only without a scripting service (B1103)', async () => {
    const { session, calls } = await paperSession({ extra: [chatRules] });
    const result = await session.exportPaperPlugin();
    expect(result.ok).toBe(false);
    expect(result.problems.map((problem) => problem.code)).toContain('export.transpiler-missing');
    expect(calls.saved).toEqual([]);
  });
});
