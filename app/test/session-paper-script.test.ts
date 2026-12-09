/**
 * Hand-written scripts in the Paper export (B1109, ADR 0144 A8): the session gives the exporter
 * `checkPaperScript`, the real TypeScript service's answer under the Paper typings, so a script
 * of the project's own that names only what the Paper host has goes into the jar (transpiled,
 * listed in the index, with the script engine), one that names more is refused by its first
 * name, and the card's preview says the same as the export. Without a scripting service every
 * hand-written script is refused as before.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createMemoryFileSystem, type Json, utf8 } from '@msm/core';
import { createZipBytes } from '@msm/exporters';
import type { ResourceLocation } from '@msm/plugin-api';
import { SCRIPT_KIND } from '@msm/plugin-scripting';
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

/** A stand-in for the staged script engine jar. */
const rhinoJar = createZipBytes([
  { path: 'org/mozilla/javascript/Context.class', data: utf8.encode('rhino class bytes') },
]);

const paperTargetId = builtInTargets.find((bundle) => bundle.target.paper !== undefined)?.target.id;

const script = (path: string, lines: string[]) => ({
  id: `msm_examples:${path}` as ResourceLocation,
  kind: SCRIPT_KIND,
  data: { lines } as Json,
});

const HEAD = 'import { msm } from "msm:runtime";';

/** Names only what the Paper host has. */
const greet = script('greet', [
  HEAD,
  'msm.events.on("player.join", (e) => {',
  '  const name: string = e.player.name;',
  '  e.player.sendMessage("Welcome, " + name);',
  '});',
]);

/** `Entity.kill` first, `msm.log.info` second: both beyond the Paper host. */
const reaper = script('reaper', [
  HEAD,
  'msm.events.on("entity.death", (e) => {',
  '  e.entity.kill();',
  '  msm.log.info("gone");',
  '});',
]);

async function paperSession(
  extra: { id: ResourceLocation; kind: string; data?: Json }[],
  scripting: ScriptingChecker | null = createScriptingService(),
) {
  const fixture = newSession(createMemoryFileSystem(), {}, scripting === null ? {} : { scripting });
  fixture.platform.exports = {
    ...fixture.platform.exports,
    paperRuntimeJar: async () => runtimeJar,
    paperRhinoJar: async () => rhinoJar,
  };
  const opened = await fixture.session.newProject(
    paperTargetId === undefined ? {} : { targetId: paperTargetId },
  );
  if (!opened.ok) throw new Error('no project');
  fixture.session.addElement(read('game/heart_thieves.json'));
  fixture.session.addElement(read('world_setup/heart_thieves/world.json'));
  for (const element of extra) fixture.session.addElement(element);
  await fixture.session.flushValidation();
  return fixture;
}

const refusals = (problems: readonly { code: string; elementId?: string; message: string }[]) =>
  problems.filter((problem) => problem.code === 'export.paper.fabric-only');

describe('ProjectSession: hand-written scripts in the Paper export (B1109)', () => {
  it('carries a script of what the Paper host has, transpiled and listed in the index', async () => {
    const { session, calls } = await paperSession([greet]);
    const preview = await session.paperPluginPreview();
    expect(preview.check.problems.filter((problem) => problem.severity === 'error')).toEqual([]);
    expect(preview.check.ok).toBe(true);

    const result = await session.exportPaperPlugin();
    expect(result.problems.filter((problem) => problem.severity === 'error')).toEqual([]);
    expect(result.ok).toBe(true);
    const saved = calls.saved[0];
    if (saved === undefined) throw new Error('nothing saved');
    const jar = unzipSync(saved.data);
    const js = utf8.decode(jar['msm/msm_examples/script/greet.js'] ?? new Uint8Array());
    expect(js).toContain('sendMessage');
    // JavaScript for the runtime's Rhino, not the TypeScript the Studio holds.
    expect(js).not.toContain('const name: string');
    expect(Object.keys(jar).some((path) => path.endsWith('.ts'))).toBe(false);
    const index = JSON.parse(utf8.decode(jar['msm/paper/index.json'] ?? new Uint8Array())) as {
      scripts?: string[];
    };
    expect(index.scripts).toEqual(['msm/msm_examples/script/greet.js']);
    expect(Object.keys(jar)).toContain('org/mozilla/javascript/Context.class');
  });

  it('refuses a script by the first name it uses beyond the Paper host, as the card says it', async () => {
    const { session, calls } = await paperSession([greet, reaper]);
    const preview = await session.paperPluginPreview();
    expect(preview.check.ok).toBe(false);
    const said = refusals(preview.check.problems);
    expect(said.map((problem) => problem.elementId)).toEqual(['msm_examples:reaper']);
    expect(said[0]?.message).toMatch(
      /^The script msm_examples:reaper uses Entity\.kill, which needs MSM's Fabric mod\./,
    );

    const result = await session.exportPaperPlugin();
    expect(result.ok).toBe(false);
    expect(refusals(result.problems).map((problem) => problem.message)).toEqual(
      said.map((problem) => problem.message),
    );
    expect(calls.saved).toEqual([]);
  });

  it('refuses every hand-written script as before without a scripting service', async () => {
    const { session, calls } = await paperSession([greet], null);
    const preview = await session.paperPluginPreview();
    expect(preview.check.ok).toBe(false);
    const said = refusals(preview.check.problems);
    expect(said.map((problem) => problem.elementId)).toEqual(['msm_examples:greet']);
    // The refusal of B788, with no name of what it uses: nothing checked it.
    expect(said[0]?.message).toMatch(
      /^The script msm_examples:greet needs MSM's Fabric mod, so it cannot go into a Paper plugin\./,
    );
    const result = await session.exportPaperPlugin();
    expect(result.ok).toBe(false);
    expect(calls.saved).toEqual([]);
  });

  it('builds the same jar twice', async () => {
    const { session } = await paperSession([greet]);
    const first = await session.buildPaperPlugin();
    const second = await session.buildPaperPlugin();
    expect(first.report.ok).toBe(true);
    expect(first.data).toBeDefined();
    expect(second.data).toEqual(first.data);
  });
});
