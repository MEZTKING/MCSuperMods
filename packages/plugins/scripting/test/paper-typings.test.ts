/**
 * The Paper typings (ADR 0144 A8, B1109): `api/msm-runtime-paper.d.ts` equals
 * `generatePaperTypings(SCRIPT_API, <the Rules profile>)` (set `UPDATE_GOLDENS=1` to rewrite it),
 * declares exactly the profile's events and members, is a part of `msm-runtime.d.ts` line for
 * line, and type-checks a script that keeps to what a Paper server has while naming what another
 * uses beyond it. The profile is read by its path: a plugin imports no other plugin.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import ts from 'typescript';
import { describe, expect, it } from 'vitest';
import { checkScriptApi, MSM_RUNTIME_TYPINGS, SCRIPT_API } from '../src/index';
import {
  generatePaperTypings,
  PAPER_HOST_FUNCTIONS,
  type PaperProfile,
  PaperProfileError,
  paperScriptApi,
} from '../src/paper-typings';

const UPDATE = process.env.UPDATE_GOLDENS === '1';
const GOLDEN = new URL('../api/msm-runtime-paper.d.ts', import.meta.url);
const PROFILE = JSON.parse(
  readFileSync(new URL('../../rules/api/rules-script-profile.json', import.meta.url), 'utf8'),
) as PaperProfile;
const PAPER_TYPINGS = generatePaperTypings(SCRIPT_API, PROFILE);

/** The diagnostics of `script` against `typings`, with `lib.es5` only (as `support.ts`). */
function typeCheck(typings: string, script: string): string[] {
  const libDir = dirname(createRequire(import.meta.url).resolve('typescript/lib/lib.es5.d.ts'));
  const files = new Map<string, string>([
    ['/msm-runtime.d.ts', typings],
    ['/script.ts', script],
  ]);
  const options: ts.CompilerOptions = {
    strict: true,
    noEmit: true,
    target: ts.ScriptTarget.ES2018,
    module: ts.ModuleKind.CommonJS,
    lib: ['lib.es5.d.ts'],
    types: [],
  };
  const host = ts.createCompilerHost(options);
  host.getDefaultLibLocation = () => libDir;
  host.getSourceFile = (fileName, languageVersion) => {
    const text =
      files.get(fileName) ?? readFileSync(join(libDir, fileName.split('/').pop() ?? ''), 'utf8');
    return ts.createSourceFile(fileName, text, languageVersion);
  };
  host.fileExists = (fileName) => files.has(fileName) || fileName.startsWith(libDir);
  host.readFile = (fileName) => files.get(fileName);
  const program = ts.createProgram(['/msm-runtime.d.ts', '/script.ts'], options, host);
  return ts
    .getPreEmitDiagnostics(program)
    .map((d) => ts.flattenDiagnosticMessageText(d.messageText, '\n'));
}

/** The member names of every interface `typings` declares, sorted. */
function declaredMembers(typings: string): Map<string, string[]> {
  const source = ts.createSourceFile('paper.d.ts', typings, ts.ScriptTarget.Latest, true);
  const out = new Map<string, string[]>();
  for (const statement of source.statements) {
    if (!ts.isInterfaceDeclaration(statement)) continue;
    const names = new Set<string>();
    for (const member of statement.members) {
      if (member.name !== undefined && ts.isIdentifier(member.name)) names.add(member.name.text);
    }
    out.set(statement.name.text, [...names].sort());
  }
  return out;
}

describe('msm-runtime-paper.d.ts', () => {
  it('equals the generated typings and is stable over two runs', () => {
    expect(generatePaperTypings(SCRIPT_API, PROFILE)).toBe(PAPER_TYPINGS);
    if (UPDATE) writeFileSync(GOLDEN, PAPER_TYPINGS);
    expect(readFileSync(GOLDEN, 'utf8')).toBe(PAPER_TYPINGS);
    expect(PAPER_TYPINGS.endsWith('\n')).toBe(true);
    expect(PAPER_TYPINGS).not.toContain('\r');
    expect(PAPER_TYPINGS.split('\n').slice(0, 4)).toEqual([
      '// biome-ignore-all format: generated file',
      '// msm-runtime-paper.d.ts: the part of the MSM runtime script API, version 1, that a Paper server has.',
      '// Generated from script-api-v1.json and the Rules profile (rules-script-profile.json) by',
      '// @msm/plugin-scripting (generatePaperTypings); do not edit.',
    ]);
  });

  it('parses without diagnostics and describes a consistent Script API', () => {
    const source = ts.createSourceFile(
      'msm-runtime-paper.d.ts',
      PAPER_TYPINGS,
      ts.ScriptTarget.Latest,
      true,
    );
    expect((source as unknown as { parseDiagnostics: ts.Diagnostic[] }).parseDiagnostics).toEqual(
      [],
    );
    expect(checkScriptApi(paperScriptApi(SCRIPT_API, PROFILE))).toEqual([]);
    expect(typeCheck(PAPER_TYPINGS, 'export {};')).toEqual([]);
  });

  it('declares the events of the profile and no other', () => {
    const cut = paperScriptApi(SCRIPT_API, PROFILE);
    expect(Object.keys(cut.events).sort()).toEqual([...PROFILE.events].sort());
    const declared = [...PAPER_TYPINGS.matchAll(/^ {2}on\(name: "([^"]+)", handler: /gm)].map(
      (match) => match[1],
    );
    expect(declared.sort()).toEqual([...PROFILE.events].sort());
    expect(declared).toHaveLength(23);
    // Cancellable only where the profile lists `cancel` on the event's type.
    const narrowed: string[] = [];
    for (const [name, event] of Object.entries(cut.events)) {
      const whole = SCRIPT_API.events[name];
      expect({ ...event, cancellable: whole?.cancellable }).toEqual(whole);
      if (event.cancellable !== whole?.cancellable) narrowed.push(name);
      expect(event.cancellable, name).toBe(
        PROFILE.members[event.type]?.includes('cancel') === true,
      );
    }
    // None since B1106b: the profile took in `cancel()` on the two click events, so every
    // cancellable event is cancellable on Paper too (before it, `block.interact` and `item.use`).
    expect(narrowed).toEqual([]);
  });

  it('declares the members of the profile and no other', () => {
    const declared = declaredMembers(PAPER_TYPINGS);
    // The global's members are listed under its name, those of its namespaces dotted.
    const expected = new Map<string, string[]>();
    for (const [type, names] of Object.entries(PROFILE.members)) {
      if (SCRIPT_API.globals[type] === undefined) {
        expected.set(type, [...names].sort());
        continue;
      }
      const root = type.charAt(0).toUpperCase() + type.slice(1);
      for (const name of names) {
        const parts = name.split('.');
        const member = parts.pop() as string;
        const owner =
          root + parts.map((part) => part.charAt(0).toUpperCase() + part.slice(1)).join('');
        expected.set(owner, [...(expected.get(owner) ?? []), member].sort());
      }
    }
    for (const [type, names] of expected) expect(declared.get(type), type).toEqual(names);
    // Every other declared type is only named by a signature: it has no member of its own.
    const bare = [...declared].filter(([type]) => !expected.has(type));
    expect(bare.map(([type]) => type)).toEqual(['ServerStartedEvent']);
    for (const [type, names] of bare) expect(names, type).toEqual([]);
  });

  it('declares the globals of the profile and what every script scope of the host has', () => {
    expect(PROFILE.globals).toEqual(['msm']);
    expect(PAPER_HOST_FUNCTIONS).toEqual(['require']);
    expect(PAPER_TYPINGS).toContain('declare const msm: Msm;');
    expect(PAPER_TYPINGS).toContain('declare function require(id: string): any;');
    expect(PAPER_TYPINGS).toContain('declare module "msm:runtime" {');
    // The Paper host gives every script scope `require` (engine-paper, read by its path).
    const host = readFileSync(
      new URL(
        '../../../../engine-paper/src/main/java/dev/mcsupermods/paper/scripts/ScriptApi.java',
        import.meta.url,
      ),
      'utf8',
    );
    for (const name of PAPER_HOST_FUNCTIONS) {
      expect(host).toContain(`FUNCTIONS = Map.of("${name}", `);
    }
  });

  it('is a part of msm-runtime.d.ts, line for line', () => {
    const full = new Set(MSM_RUNTIME_TYPINGS.split('\n'));
    const own = PAPER_TYPINGS.split('\n').slice(4);
    expect(own.filter((line) => !full.has(line))).toEqual([]);
    expect(PAPER_TYPINGS.length).toBeLessThan(MSM_RUNTIME_TYPINGS.length);
    // What a hand-written script may want and a Paper server does not have.
    for (const absent of [
      'key.pressed',
      'vehicle.mounted',
      'interface Vehicle',
      ' kill(): void;',
    ]) {
      expect(MSM_RUNTIME_TYPINGS).toContain(absent);
      expect(PAPER_TYPINGS).not.toContain(absent);
    }
  });

  it('type-checks a script that keeps to what a Paper server has', () => {
    const script = [
      'import { msm, type Player } from "msm:runtime";',
      'const util = require("./util");',
      'const greet = (player: Player): void => player.sendMessage("Welcome, " + player.name);',
      'msm.events.on("player.join", (e) => {',
      '  greet(e.player);',
      '  const visits = e.player.data.get("visits");',
      '  e.player.data.set("visits", typeof visits === "number" ? visits + 1 : 1);',
      '  e.world.playSound("minecraft:block.note_block.pling", e.player.pos, { volume: 1 });',
      '});',
      'msm.events.on("player.tick", (e) => { if (e.player.isSneaking) e.player.heal(1); }, { interval: 40 });',
      'msm.events.on("entity.hurt", (e) => { if (e.entity.isPlayer) e.cancel(); });',
      'msm.actions.define("demo:gift", (e) => { e.player?.give("minecraft:diamond", 2); util.done(); });',
      'msm.schedule(20, () => msm.log.error(String(msm.players().length)));',
      'export {};',
    ].join('\n');
    expect(typeCheck(PAPER_TYPINGS, script)).toEqual([]);
    expect(typeCheck(MSM_RUNTIME_TYPINGS, script)).toEqual([]);
  });

  it('names what a script uses beyond it, where msm-runtime.d.ts is content', () => {
    const cases: [string, RegExp][] = [
      ['msm.events.on("entity.death", (e) => { e.entity.kill(); });', /'kill'.*'Entity'/],
      ['msm.log.info("hello");', /'info'.*'MsmLog'/],
      ['msm.events.on("key.pressed", (e) => { e.player.heal(1); });', /"key\.pressed"/],
      ['const v: Vehicle | undefined = undefined; export { v };', /'Vehicle'/],
      ['import type { Vehicle } from "msm:runtime"; export type V = Vehicle;', /'Vehicle'/],
      ['msm.events.on("player.join", (e) => { e.player.data.remove("x"); });', /'remove'/],
    ];
    for (const [script, message] of cases) {
      expect(typeCheck(MSM_RUNTIME_TYPINGS, script), script).toEqual([]);
      const problems = typeCheck(PAPER_TYPINGS, script);
      expect(problems.length, script).toBeGreaterThan(0);
      expect(problems[0], script).toMatch(message);
    }
  });
});

describe('paperScriptApi', () => {
  it('keeps the order of the Script API and its documentation', () => {
    const cut = paperScriptApi(SCRIPT_API, PROFILE);
    const order = (wanted: string[], all: string[]): string[] =>
      all.filter((name) => wanted.includes(name));
    expect(Object.keys(cut.types)).toEqual(
      order(Object.keys(cut.types), Object.keys(SCRIPT_API.types)),
    );
    expect(Object.keys(cut.events)).toEqual(
      order(Object.keys(cut.events), Object.keys(SCRIPT_API.events)),
    );
    expect(cut.types.Entity?.doc).toBe(SCRIPT_API.types.Entity?.doc);
    expect(cut.types.Entity?.members.heal).toEqual(SCRIPT_API.types.Entity?.members.heal);
    expect(cut.types.Player?.extends).toBe('Entity');
    // Aliases a kept signature names come whole; the others stay out.
    expect(Object.keys(cut.aliases ?? {})).toEqual([
      'ItemSpec',
      'EquipmentSlot',
      'GameMode',
      'BossBarColor',
      'BossBarStyle',
      'RaycastOptions',
      'ParticleOptions',
    ]);
    expect(cut.aliases?.ItemSpec).toEqual(SCRIPT_API.aliases?.ItemSpec);
    // The description it was cut from is left as it was.
    expect(Object.keys(SCRIPT_API.events)).toHaveLength(30);
  });

  it('refuses a profile that names what the Script API does not have', () => {
    const cut =
      (change: Partial<PaperProfile>): (() => unknown) =>
      () =>
        paperScriptApi(SCRIPT_API, { ...PROFILE, ...change });
    expect(cut({ format: 2 })).toThrow(PaperProfileError);
    expect(cut({ format: 2 })).toThrow('format 2');
    expect(cut({ events: ['block.fly'] })).toThrow('unknown event block.fly');
    expect(cut({ globals: ['msm', 'window'] })).toThrow('unknown global window');
    expect(cut({ members: { Nowhere: ['x'] } })).toThrow('unknown type Nowhere');
    expect(cut({ members: { Entity: ['fly'] } })).toThrow('unknown member Entity.fly');
    expect(cut({ members: { msm: ['log.shout'] } })).toThrow('unknown member msm.log.shout');
  });

  it('keeps a type a signature names although the profile lists none of its members', () => {
    const cut = paperScriptApi(SCRIPT_API, {
      format: 1,
      events: ['player.join'],
      globals: ['msm'],
      members: { msm: ['events', 'events.on'], PlayerJoinEvent: ['player'] },
    });
    expect(Object.keys(cut.types)).toEqual(['Entity', 'Player', 'GameEvent', 'PlayerJoinEvent']);
    expect(cut.types.Player).toEqual({ ...SCRIPT_API.types.Player, members: {} });
    expect(cut.aliases).toBeUndefined();
    expect(Object.keys(cut.functions ?? {})).toEqual(['require']);
    const on = cut.globals.msm?.members.events;
    expect(
      on?.kind === 'namespace' && on.members.on?.kind === 'method' && on.members.on.overloads,
    ).toHaveLength(1);
  });
});
