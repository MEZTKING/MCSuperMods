/**
 * `VERIFY.md`: the checklist a new or re-pinned target carries until a person has worked
 * through it (ADR 0136 D11). It lists the derived facts as recomputed, the upstream drafts,
 * every hand-verified fact of the previous target with its last date and source (each row of
 * its `CHANGES.md`), the tests, goldens, GameTests and parity fixtures to rerun, and the work
 * that stays manual by design. Pure: the caller gathers the inputs.
 *
 * @packageDocumentation
 */

import type { TargetChange } from '../diff-targets/types.ts';
import { type FactComparison, listDelta, showValue } from './derive.ts';
import type { DraftValue, UpstreamDraft } from './fabric-meta.ts';

/**
 * The kind of each fact, from B810 V20 (`docs/reference/spikes/b810/results/v20-classes.json`):
 * `D` derived from vendored data, `D+H` derived and then cut or extended by a person, `U` from an
 * upstream service, `H` hand-verified (javap, a server or client run, a jar, a screen), `M` MSM's
 * own. A fact a target has and this table does not is listed as not classified.
 */
export const FACT_CLASSES: Readonly<Record<string, 'D' | 'D+H' | 'U' | 'H' | 'M'>> = {
  id: 'D',
  mcVersion: 'D',
  channel: 'D',
  dataVersion: 'D',
  'packFormats.data': 'D',
  'packFormats.resource': 'D',
  mcdocRef: 'D',
  mcmetaRef: 'D',
  previous: 'M',
  // The change set: its generated half is tied to the vendored data by its own `--check`, its
  // curated half is MSM's (B813).
  changes: 'M',
  java: 'U',
  'folders.data': 'D+H',
  'folders.resource': 'D+H',
  'folders.dataSince': 'D+H',
  'fabric.loader': 'U',
  'fabric.api': 'U',
  'fabric.apiModrinth': 'U',
  'fabric.loom': 'U',
  'fabric.gradle': 'U',
  'fabric.minecraftDependency': 'H',
  'geckolib.dependency': 'U',
  'geckolib.fileName': 'U',
  'geckolib.modId': 'M',
  'geckolib.modrinthVersionId': 'U',
  'geckolib.sha512': 'U',
  'geckolib.url': 'U',
  'geckolib.version': 'U',
  // NeoForge (ADR 0159 D1; plugin API 1.55.0, B1403): the pinned build's channel; the facts the
  // hook loads are read from NeoForge's Maven, the launchers' metadata and Modrinth.
  neoforge: 'U',
  'worldgen.biomeAttributes': 'D',
  'worldgen.featureSteps': 'D',
  'worldgen.environmentAttributes': 'D',
  'worldgen.dimensionHeight': 'D',
  'worldgen.noiseSettingsDefaultBlock': 'D',
  'worldgen.vanillaFeatureOrder': 'D',
  'worldgen.terrainPreview': 'H',
  'worldgen.designer': 'D+H',
  'blocks.bedRules': 'H',
  'blocks.cauldrons': 'D+H',
  'blocks.containerSounds': 'H',
  'blocks.defaultTorchParticle': 'H',
  'blocks.dyeColours': 'H',
  'blocks.fluidModel': 'H',
  'blocks.fluidTags': 'D',
  'blocks.machineRecipeTypes': 'D+H',
  'blocks.modelTemplates': 'H',
  'blocks.plantSoils': 'D+H',
  'blocks.portal': 'H',
  'blocks.setTypes': 'H',
  'blocks.woodTypes': 'H',
  'blocks.soundModel': 'H',
  'blocks.soundSetEvents': 'H',
  // Derived from the `block_sound_set` registry (`derive.ts`; the target test ties it, F11).
  'blocks.soundTypes': 'D',
  'blocks.stemTags': 'D+H',
  'blocks.vanillaPairs': 'H',
  // The client facts (B1002, from the B1000 spike): measured on the client where `H`; the most
  // display items, the display warning and the emitter cap are MSM's own limits from the
  // spike's costs.
  'client.displays': 'M',
  'client.emitters': 'M',
  'client.fluidFog': 'H',
  'client.heldItems': 'H',
  'client.portalOverlay': 'H',
  'client.screens': 'H',
  'commands.argumentTypes': 'D+H',
  'commands.forms': 'H',
  'commands.fragments': 'H',
  'commands.vanillaNames': 'D',
  'controls.keyNames': 'H',
  'controls.keyboardNamesByCode': 'H',
  'controls.mouseNamesByCode': 'H',
  'controls.runtimeKeys': 'M',
  'controls.unboundKey': 'H',
  'controls.vanillaCombinations': 'H',
  'controls.vanillaKeys': 'H',
  'dataForms.consume_item_with_data': 'H',
  // Batch 3's menu and vote dialogs (B881, from the B880 spike).
  'dataForms.dialog_choice_input': 'H',
  'dataForms.dialog_choice_option': 'H',
  'dataForms.dialog_command_button': 'H',
  'dataForms.dialog_template_button': 'H',
  'dataForms.entity_is_type': 'H',
  'dataForms.player_has_advancement': 'H',
  'dataForms.player_hurt_by_team': 'H',
  'dataForms.player_in_box': 'H',
  'dataForms.player_interacted_with_tagged': 'H',
  'dataForms.player_killed_by_projectile': 'H',
  'dataForms.player_head_of_this': 'H',
  'dataForms.player_killed_entity': 'H',
  'dev.gameRules': 'D+H',
  'dev.worldDataFolders': 'D',
  dyes: 'H',
  'entities.projectileItems': 'H',
  'entities.saddleTag': 'D',
  'entities.tradeSounds': 'H',
  'entities.vanillaJobSites': 'H',
  'entities.vanillaTradeSets': 'H',
  'entities.villagerTypes': 'D',
  'gameRules.categories': 'H',
  // Each rule's value on a new world, read on a fresh server (B901).
  'gameRules.defaults': 'H',
  'gameRules.forGames': 'H',
  'gameRules.kinds': 'H',
  'gameRules.vanillaNames': 'D',
  'items.armorMaterials': 'H',
  'items.compostProviders': 'H',
  'items.dataPackComponents': 'D+H',
  'items.dispenseBehaviours': 'D+H',
  'items.rangedPull': 'H',
  'items.vanillaTools': 'H',
  'particles.descriptionFolder': 'M',
  'particles.textureFolder': 'M',
  'particles.withOptions': 'D',
  // The B900 spike's redstone facts, measured on a server; the parts' blocks and properties are
  // tied to the vendored block list by `packages/targets/all/test/redstone.test.ts` (B901).
  redstone: 'H',
  // ADR 0145 A3: how `place template` behaves, measured on the game (the forceload, the turns).
  placeTemplate: 'H',
  'scoreboard.collisionRules': 'D',
  'scoreboard.criteria': 'H',
  'scoreboard.customStatCriteria': 'H',
  'scoreboard.deathMessageVisibility': 'D',
  'scoreboard.displaySlots': 'D',
  'scoreboard.nameTagVisibility': 'D',
  'scoreboard.numberFormats': 'D',
  'scoreboard.renderTypes': 'D',
  'scoreboard.statTypes': 'D',
  'scoreboard.teamColours': 'D',
  'scoreboard.teamCriteria': 'H',
  'stats.criterionPrefix': 'H',
  'stats.formats': 'H',
  'stats.vanillaCustomStats': 'D',
  'vehicles.maxSpeed': 'M',
  'vehicles.modes': 'M',
  'worlds.firstJoinCriterion': 'H',
  'worlds.fixedPlacementShape': 'H',
  'worlds.floatingIslandsSettings': 'H',
  'worlds.structurePlacements': 'H',
  'worlds.voidBiome': 'H',
};

/** Fact groups whose members are listed one by one (B810 V20 went two levels into these). */
const GROUPS = new Set([
  'worldgen',
  'blocks',
  'entities',
  'items',
  'commands',
  'fabric',
  'geckolib',
  'dev',
  'folders',
  'controls',
  'vehicles',
  'particles',
  'scoreboard',
  'gameRules',
  'worlds',
  'stats',
  'packFormats',
  'dataForms',
  'client',
]);

/** Every fact path of a target's plain facts, one level deep and two in the groups. */
export function factPaths(facts: Record<string, unknown>): string[] {
  const out: string[] = [];
  for (const [key, value] of Object.entries(facts)) {
    if (GROUPS.has(key) && value !== null && typeof value === 'object' && !Array.isArray(value)) {
      for (const inner of Object.keys(value)) out.push(`${key}.${inner}`);
    } else out.push(key);
  }
  return out.sort();
}

/** One row of a `CHANGES.md` table. */
export interface ChangesRow {
  /** The heading the table is under. */
  section: string;
  /** The first cell: what the row is about. */
  fact: string;
  /** The last cell: where it was read. */
  source: string;
  /** Every `YYYY-MM-DD` in the row, in order. */
  dates: string[];
  /** The first date in the text above the table under the same heading ("Checked on ..."). */
  sectionDate?: string;
  /** The whole line, for searching. */
  text: string;
}

const DATE = /\b20\d\d-\d\d-\d\d\b/g;

/** The rows of every table in a `CHANGES.md` (header and separator lines left out). */
export function changesRows(markdown: string): ChangesRow[] {
  const lines = markdown.split(/\r?\n/);
  const rows: ChangesRow[] = [];
  let section = '';
  let sectionDate: string | undefined;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i] as string;
    const heading = /^#{1,6}\s+(.*)$/.exec(line);
    if (heading) {
      section = (heading[1] as string).trim();
      sectionDate = undefined;
      continue;
    }
    if (!line.startsWith('|')) {
      sectionDate ??= line.match(DATE)?.[0];
      continue;
    }
    if (/^\|[\s:|-]+\|?\s*$/.test(line)) continue;
    if (/^\|[\s:|-]+\|?\s*$/.test(lines[i + 1] ?? '')) continue;
    const cells = line
      .replace(/^\|/, '')
      .replace(/\|\s*$/, '')
      .split('|')
      .map((cell) => cell.trim());
    rows.push({
      section,
      fact: cells[0] ?? '',
      source: cells.length > 1 ? (cells.at(-1) as string) : '',
      dates: line.match(DATE) ?? [],
      ...(sectionDate === undefined ? {} : { sectionDate }),
      text: line,
    });
  }
  return rows;
}

/**
 * Words too common to flag a row by (ADR 0136 F11): they name every kind of thing, not a thing.
 * Terms shorter than four letters never flag.
 */
export const STOP_WORDS: ReadonlySet<string> = new Set([
  'data',
  'java',
  'minecraft',
  'resource',
  'stable',
  'test',
  'type',
  'types',
  'version',
  'worldgen',
]);

const bare = (id: string): string => id.replace(/^minecraft:/, '');

/**
 * The terms of a change's subject that may flag a `CHANGES.md` row (ADR 0136 F11): a registry
 * member's registry and id; a data format's own name (`::java::util::text::Keybind` gives
 * `Keybind`) or its dispatcher member (`worldgen/noise_settings`, not the dispatcher, which
 * names a whole family) and a field's last key; a command's root literal; a block or pack value
 * as it stands. Each four letters or more and none of the {@link STOP_WORDS}.
 */
export function subjectWords(
  change: Pick<TargetChange, 'area' | 'subject' | 'registry' | 'field'>,
): string[] {
  const terms: string[] = [];
  const { subject, registry } = change;
  const member =
    registry !== undefined && subject.startsWith(`${registry}/`)
      ? subject.slice(registry.length + 1)
      : undefined;
  if (change.area === 'commands') terms.push(subject.split(' ')[0] as string);
  else if (subject.includes('::')) terms.push(subject.split('::').at(-1) as string);
  else if (change.area === 'formats') terms.push(bare(member ?? subject));
  else if (change.area === 'ids' && registry !== undefined) {
    terms.push(bare(registry));
    if (member !== undefined) terms.push(bare(member));
  } else terms.push(bare(subject));
  if (change.field !== undefined) terms.push(change.field.split('/').at(-1) as string);
  return [
    ...new Set(
      terms.filter(
        (t) => t.length >= 4 && /[A-Za-z]{2}/.test(t) && !STOP_WORDS.has(t.toLowerCase()),
      ),
    ),
  ].sort();
}

/**
 * Whether `text` holds `term` as a whole word: not inside a longer identifier (letters, digits
 * and `_` around it), so `test` is not found in `latest` nor `sound` in `sound_event`.
 */
export function hasWord(text: string, term: string): boolean {
  const escaped = term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`(?<![A-Za-z0-9_])${escaped}(?![A-Za-z0-9_])`).test(text);
}

/** Fixtures under `fixtures/sample-*` that are plugin samples, not projects with parity checks. */
export const NOT_PARITY_FIXTURES: ReadonlySet<string> = new Set([
  'sample-app-plugin',
  'sample-plugin',
]);

/** A summary of the generated change set, for the header. */
export interface ChangeSetSummary {
  from: string;
  to: string;
  changes: number;
  manual: number;
  /** The terms of every change's subject ({@link subjectWords}), to flag rows whose data changed nearby. */
  subjects: string[];
  /** How many vanilla file paths the list beside the set names, by kind (B823). */
  vanillaFiles?: Record<string, number>;
  /**
   * Whether the vanilla noise settings (their format or files) or any block state changed, in
   * the step or since the old pin: `@msm/terrain` and `@msm/sim` are then listed (F11).
   */
  touches?: { noiseSettings: boolean; blockStates: boolean };
}

/**
 * A new target's record for `tools/sync-runtime-sources` (`src/java-project/runtime-overlay.json`,
 * ADR 0157 F3): the runtime overlay its eject's client seams come from, and whether it is the
 * target's own (`engine-mod/src/mc/<line>/`) or still the base's.
 */
export interface OverlayState {
  overlay: string;
  own: boolean;
}

/** What `--older` did beyond a new target (ADR 0158 A11). */
export interface OlderState {
  /** The oldest current target: the source, and where the change set from this target lives. */
  oldest: string;
  /** Each measured fact or hook left out, with its words and reserve (`featureLine`). */
  leftOut: readonly { path: string; kind: 'fact' | 'hook'; reason: string; line: string }[];
  /** Paths deleted with them (modules, tests, fixtures, dependencies). */
  deleted: readonly string[];
  /** The change set's files, relative to the repository (written into the oldest target). */
  changeSetFiles: readonly string[];
}

export interface VerifyInput {
  mode: 'new' | 'repin' | 'older';
  /** `--older` only. */
  older?: OlderState;
  /** The target this file belongs to (`mc-<line>`) and the version it is pinned to now. */
  id: string;
  version: string;
  /** The target whose facts and `CHANGES.md` were the starting point, and its version. */
  base: { id: string; version: string };
  /** The target the change set runs from, when one was found. */
  previous?: string;
  date: string;
  /** The base target's `CHANGES.md`. */
  changesMd: string;
  facts: readonly FactComparison[];
  /** The base target's fact paths (`factPaths`). */
  paths: readonly string[];
  upstream: UpstreamDraft;
  /** Facts `make.ts` set in `target.ts`, and the ones it could not. */
  applied: readonly string[];
  notApplied: readonly string[];
  changeSet?: ChangeSetSummary;
  /** A new target's runtime overlay record, when the base has a Java generator. */
  overlay?: OverlayState;
  /** Whether a new target's copy had the base's `neoforge` facts taken out (ADR 0159 D1). */
  neoforgeLeftOut?: boolean;
  /** The test files of the target folder (`test/*.test.ts`). */
  tests: readonly string[];
  /** The repository's sample projects (`fixtures/sample-*`) and parity fixtures (`*-parity`). */
  fixtures: readonly string[];
}

const code = (text: string): string => `\`${text.replaceAll('`', "'")}\``;
const cell = (text: string): string => text.replaceAll('|', '\\|').replaceAll('\n', ' ');

function draftRow(name: string, d: DraftValue): string {
  const value =
    d.value === undefined ? `not read (${cell(d.problem ?? 'no value')})` : code(d.value);
  return `| ${code(name)} | ${value} (verify at implementation) | ${cell(d.source)} |`;
}

/** What NeoForge's facts need (ADR 0159 D1), read on the same services every time. */
const NEOFORGE_READ =
  "read NeoForge's Maven metadata (`maven.neoforged.net`, `net.neoforged:neoforge`) for the newest build of this version (a `beta` one only when no stable one exists, so `channel: 'beta'` and the app says \"NeoForge's test build\"), ModDevGradle's newest version, the installer's SHA-256 and size against the `.sha256` published beside it, Prism's, MultiMC's and PolyMC's metadata for each uid and whether it offers the pin, and GeckoLib's NeoForge build on Modrinth (its file, hashes and `version_type`); set them in `src/neoforge-facts.ts` with the channel as `neoforge` in `src/target.ts` and the `loadNeoForgeFacts` hook in `src/index.ts` (as the base has them), write each value in `CHANGES.md` with its date and source, and the same version in `engine-mod/versions/<line>.properties` once the NeoForge build reads it (ADR 0159 D1)";

/** The `neoforge` line of section 2, for a new or re-pinned target. */
export function neoforgeLine(
  input: Pick<VerifyInput, 'mode' | 'base' | 'neoforgeLeftOut'>,
): string {
  if (input.mode === 'repin') {
    return `- [ ] \`neoforge\`: still the pin of ${input.base.version}, whose build names that version; ${NEOFORGE_READ}. A \`beta\` pin moves to NeoForge's first stable build when one exists.`;
  }
  return input.neoforgeLeftOut === true
    ? `- [ ] \`neoforge\`: left out of the copy (${input.base.id}'s pin names its own version); ${NEOFORGE_READ}. Without a build, leave it out: the app then says NeoForge has no build for this version.`
    : `- [ ] \`neoforge\`: ${input.base.id} has none; ${NEOFORGE_READ}. Without a build, leave it out: the app then says NeoForge has no build for this version.`;
}

/** The text of `VERIFY.md`. */
export function verifyText(input: VerifyInput): string {
  // The target's line: a patch release is on its line's files (`engine-mod/versions/<line>`).
  const line = input.id.replace(/^mc-/, '');
  const pkg = `@msm/target-${input.id}`;
  const folder = `packages/targets/${input.id}`;
  const rows = changesRows(input.changesMd);
  const out: string[] = [];
  const push = (...lines: string[]) => out.push(...lines);

  push(
    `# Verify ${input.id} (${input.version})`,
    '',
    input.mode === 'older'
      ? `Made by \`tools/new-target --older\` on ${input.date} from ${code(input.base.id)} (${input.base.version}), the oldest current target: an older target (\`support: 'older'\`, no \`previous\`, ADR 0158). Its identity facts are in \`src/identity.ts\`, which \`src/target.ts\` spreads; the facts and hooks ${input.base.id} measured on its own version are left out (section 0); every other fact in \`src/target.ts\` is still ${input.base.id}'s value: nothing here is verified for ${input.version} until a person has worked through this list.`
      : input.mode === 'new'
        ? `Made by \`tools/new-target\` on ${input.date} from ${code(input.base.id)} (${input.base.version}). Every fact in \`src/target.ts\` but the identity facts below is still ${input.base.id}'s value: nothing here is verified for ${input.version} until a person has worked through this list.`
        : `Re-pinned by \`tools/new-target\` on ${input.date} from ${input.base.version} to ${input.version}. Only the vendored data, the generated change set and the drafts changed; \`src/target.ts\` still holds the facts of ${input.base.version}.`,
    '',
    'Work through each list. Record every value read again in `CHANGES.md` with its date and source, mark it "(verify at implementation)" where it could not be read, and delete this file when nothing is left (ADR 0136 D11).',
    '',
  );

  if (input.changeSet !== undefined && input.older !== undefined) {
    push(
      `The generated change set runs from this older target to the oldest current one, ${code(input.changeSet.from)} to ${code(input.changeSet.to)}: ${input.changeSet.changes} changes, ${input.changeSet.manual} of them needing a person. It is written as ${input.older.oldest}'s vendored data (ADR 0158 A6): ${input.older.changeSetFiles.map(code).join(', ')}. Never edit the generated files; section 6 lists the hand steps.`,
      '',
    );
    const files = input.changeSet.vanillaFiles;
    push(
      files === undefined
        ? 'No vanilla files list was written: one of the two targets has no file index for its version (`vendor/mcmeta/files.json`).'
        : `The vanilla files list beside it (paths only) names ${files.added ?? 0} added, ${files.removed ?? 0} removed, ${files.moved ?? 0} moved and ${files.changed ?? 0} changed files.`,
      '',
    );
  } else if (input.changeSet !== undefined) {
    push(
      `The generated change set (\`src/changes/generated.json\`, words in \`CHANGES-draft.md\`) runs from ${code(input.changeSet.from)} to ${code(input.changeSet.to)}: ${input.changeSet.changes} changes, ${input.changeSet.manual} of them needing a person. Confirm renames, and write sentences, hints and in-game checks, in the curated change file; never edit the generated one.`,
      '',
    );
    const files = input.changeSet.vanillaFiles;
    push(
      files === undefined
        ? 'No vanilla files list was written: one of the two targets has no file index for its version (`vendor/mcmeta/files.json`).'
        : `The vanilla files list beside it (\`src/changes/generated.vanilla-files.json\`, paths only) names ${files.added ?? 0} added, ${files.removed ?? 0} removed, ${files.moved ?? 0} moved and ${files.changed ?? 0} changed files.`,
      '',
    );
  } else {
    push(
      'No change set was generated: the target names no `previous` target whose folder exists.',
      '',
    );
  }

  if (input.older !== undefined) {
    push(
      `## 0. Left out: measured on ${input.base.id}`,
      '',
      `Each fact or hook below was measured on ${input.base.version} (found from ${input.base.id}'s \`src/target.ts\`, \`src/index.ts\` and the plugin API's tags, never from a list in the tool) and is not in this target. Put one back only once it is measured on ${input.version}, with its date and source in \`CHANGES.md\`; until then the app says the thing is not on this older version (ADR 0158 D9).`,
      '',
      ...(input.older.leftOut.length === 0
        ? ['None.']
        : input.older.leftOut.map(
            (l) => `- [ ] ${code(l.path)} (${l.kind}; ${l.reason}): ${l.line}.`,
          )),
      '',
    );
    if (input.older.deleted.length > 0) {
      push(
        "Deleted with them (only they used each; a deleted test asserted the source version's values, so write this target's own):",
        '',
        ...input.older.deleted.map((d) => `- ${code(d)}`),
        '',
      );
    }
  }

  push(
    '## 1. Derived facts, recomputed from the vendored data',
    '',
    input.mode !== 'repin'
      ? `Set in \`src/target.ts\` by the tool: ${input.applied.length === 0 ? 'none' : input.applied.map(code).join(', ')}. Carry every other "changed" row across by hand${input.notApplied.length === 0 ? '' : `, and these, which the tool could not find in the file: ${input.notApplied.map(code).join(', ')}`}.`
      : 'Carry every "changed" row into `src/target.ts` by hand (a re-pin does not touch it); the target tests tie most of them to the vendored data.',
    '',
    `| Fact | ${input.base.id} today | From the new data | State |`,
    '|---|---|---|---|',
  );
  for (const f of input.facts) {
    const delta = f.state === 'changed' ? listDelta(f.before, f.after) : undefined;
    const state =
      f.state === 'not-derived'
        ? 'could not be derived: check by its test'
        : f.state === 'changed'
          ? `**changed**${delta ? `: ${delta}` : ''}`
          : 'same';
    push(`| ${code(f.fact)} | ${showValue(f.before)} | ${showValue(f.after)} | ${cell(state)} |`);
  }
  const derivedHere = new Set(input.facts.map((f) => f.fact));
  const otherDerived = input.paths.filter((p) => FACT_CLASSES[p] === 'D' && !derivedHere.has(p));
  if (otherDerived.length > 0) {
    push(
      '',
      `Derived from data but not recomputed here; their target tests derive them again: ${otherDerived.map(code).join(', ')}.`,
    );
  }

  push(
    '',
    '## 2. Facts from upstream services (drafts)',
    '',
    input.older !== undefined
      ? `\`fabric\` is left out of this target (section 0) until B1382: these drafts are for B1382 and B1374 only. Loom is drafted from the \`net.fabricmc.fabric-loom-remap\` marker (ADR 0158 A7), and \`java\` is set in \`src/identity.ts\` from the version JSON. Drafted values are also in \`drafts/engine-mod.properties\` (with \`loom_plugin\` and \`java_release\`); \`engine-mod/versions/${line}.properties\` is made from it by hand.`
      : `Drafted values are also in \`drafts/engine-mod.properties\`; copy that file to \`engine-mod/versions/${line}.properties\` once each value is checked.`,
    '',
    '| Fact | Draft | Source |',
    '|---|---|---|',
    draftRow('fabric.loader', input.upstream.loader),
    draftRow('fabric.api', input.upstream.api),
    draftRow('fabric.loom', input.upstream.loom),
    draftRow('java', input.upstream.java),
    draftRow('fabric.minecraftDependency', input.upstream.minecraftDependency),
    '',
    `- [ ] \`fabric.apiModrinth\`: the Modrinth version of that Fabric API build (version id, file name, URL, SHA-1, SHA-512 equal to the Fabric Maven \`.sha512\`, size).`,
    '- [ ] `fabric.gradle`: equal to `engine-mod/gradle/wrapper/gradle-wrapper.properties`.',
    input.older !== undefined
      ? '- [ ] `geckolib`: left out (section 0); a build for this version and the bridge behind a seam are a reserve, never part of making the target.'
      : '- [ ] `geckolib`: whether Modrinth lists a GeckoLib build for this version (never for a test version); set the fact, or leave it out so `renderer: geckolib` mobs report `export.no-geckolib-target`.',
    ...(input.older !== undefined ? [] : [neoforgeLine(input)]),
    '',
  );

  push(
    `## 3. Hand-verified facts to read again (every row of ${input.base.id}'s \`CHANGES.md\`)`,
    '',
    'Each row as it was last recorded: what it is about, when it was read and from where. Read each again on this version (javap over the Loom-cached jar, a server or client run, the dumps) and record the new date and source.',
    '',
  );
  const subjects = input.changeSet?.subjects ?? [];
  let section: string | undefined;
  for (const row of rows) {
    if (row.section !== section) {
      section = row.section;
      push('', `### ${section === '' ? 'Rows' : section}`, '');
    }
    const near = subjects.filter((s) => hasWord(row.text, s));
    const when =
      row.dates.length > 0
        ? `last read ${row.dates.at(-1)}`
        : row.sectionDate !== undefined
          ? `no date of its own (the section says ${row.sectionDate})`
          : 'no date recorded';
    push(
      `- [ ] ${row.fact}: ${when}. Source: ${row.source === '' ? '(none)' : row.source}${near.length === 0 ? '' : ` **Data near it changed:** ${near.map(code).join(', ')}.`}`,
    );
  }
  const handPaths = input.paths.filter((p) => {
    const kind = FACT_CLASSES[p];
    return kind === 'H' || kind === 'D+H';
  });
  const unnamed = handPaths.filter((p) => {
    const name = p.split('.').at(-1) as string;
    return !rows.some((r) => r.text.includes(`\`${p}\``) || r.text.includes(`\`${name}\``));
  });
  if (unnamed.length > 0) {
    push(
      '',
      '### Hand-verified facts no row names',
      '',
      ...unnamed.map(
        (p) => `- [ ] ${code(p)} (${FACT_CLASSES[p]}): find where it was read and add a row.`,
      ),
    );
  }
  const unclassified = input.paths.filter((p) => FACT_CLASSES[p] === undefined);
  if (unclassified.length > 0) {
    push(
      '',
      '### Facts not classified',
      '',
      "Not in the tool's table of fact kinds (`FACT_CLASSES` in `tools/new-target/verify.ts`): decide whether each is derived, from upstream, read by hand or MSM's own, add it there, and check it.",
      '',
      ...unclassified.map((p) => `- [ ] ${code(p)}`),
    );
  }

  push(
    '',
    '## 4. Tests, goldens, GameTests and parity fixtures to rerun',
    '',
    `- [ ] \`pnpm --filter ${pkg} test\`: ${input.tests.length === 0 ? 'no test files' : input.tests.map(code).join(', ')}. They still assert ${input.base.version}'s values where those were typed into them: update each with the fact.`,
    '- [ ] `pnpm --filter @msm/targets test` (the chain of `previous`, the client jar tests with the Loom-cached jar of this version).',
    input.older !== undefined
      ? `- [ ] \`node tools/diff-targets/index.ts --from ${folder} --to packages/targets/${input.older.oldest} --out packages/targets/${input.older.oldest}/vendor/changes/generated.json --draft packages/targets/${input.older.oldest}/CHANGES-draft.md --check\` (from this older target to the oldest current one).`
      : input.previous === undefined
        ? '- [ ] `tools/diff-targets` once `previous` is set.'
        : `- [ ] \`node tools/diff-targets/index.ts --from packages/targets/${input.previous} --to ${folder} --out ${folder}/src/changes/generated.json --draft ${folder}/CHANGES-draft.md --check\``,
    '- [ ] `UPDATE_GOLDENS=1` for the plugin and exporter goldens of this target, each difference read: `pnpm --filter "@msm/plugin-*" test`, `pnpm --filter @msm/exporters test` (its library test exports every mirror project on every target).',
    '- [ ] The `examples/` mirror (`UPDATE_GOLDENS=1` in `@msm/plugin-library`) and `node tools/check-project/index.ts examples/... --target ' +
      `${input.id}\`.`,
    `- [ ] \`cd engine-mod && ./gradlew build -Pmc=${line}\` (the runtime's GameTests) and \`./gradlew -p parity build\`.`,
    `- [ ] \`node tools/run-fabric-server/index.ts\` with the runtime jar of ${line}: the server checks and the parity GameTests on the samples' content and ejected jars.`,
    ...(input.changeSet?.touches?.noiseSettings || input.changeSet?.touches?.blockStates
      ? [
          `- [ ] \`pnpm --filter @msm/terrain test\` and its rates in \`fixtures/worldgen-parity\` and \`fixtures/world-designer-parity\`: the ${[input.changeSet.touches.noiseSettings ? 'vanilla noise settings' : '', input.changeSet.touches.blockStates ? 'block states' : ''].filter(Boolean).join(' and ')} changed.`,
          `- [ ] \`pnpm --filter @msm/sim test\` (Try it's world, redstone and mobs) and \`fixtures/sim-parity\`, \`fixtures/redstone-parity\`: the ${[input.changeSet.touches.noiseSettings ? 'vanilla noise settings' : '', input.changeSet.touches.blockStates ? 'block states' : ''].filter(Boolean).join(' and ')} changed.`,
        ]
      : []),
    ...input.fixtures
      .filter((f) => !NOT_PARITY_FIXTURES.has(f))
      .map((f) =>
        f.endsWith('-parity')
          ? `- [ ] ${code(`fixtures/${f}`)}: measured on the real game again.`
          : `- [ ] ${code(`fixtures/${f}`)}: its parity GameTests and in-game checks.`,
      ),
    '- [ ] `pnpm lint`, `pnpm typecheck`, `node tools/check-deps/index.ts`.',
    '',
  );

  push(
    '## 5. Manual work, by design (ADR 0136 D11)',
    '',
    "- [ ] Behaviour that changed in the game's code and not in its data: read the release notes; every change that touches a kind gets a curated sentence and an in-game check.",
    `- [ ] The runtime port: \`engine-mod/src/mc/${line}/\` seams, Mixins and Fabric API changes; its GameTests and the parity fixtures.`,
    "- [ ] The Java project generator (`javaProject`, `loadJavaProject`): whether the previous generator's Java compiles here.",
    "- [ ] Try it's and the terrain preview's agreement with the real game (`worldgen.terrainPreview.approximate`).",
    '- [ ] GeckoLib and Fabric Loader availability for this version.',
    '- [ ] Every fact read with `javap` or measured on a server or client (section 3).',
    '- [ ] The curated change file: confirm each rename candidate (and prove its shape), write the sentences, hints and in-game checks.',
    "- [ ] Re-read the Bedrock add-on facts (`src/bedrock-addon-facts/`, ADR 0155 D5): whether this target pairs with the same Bedrock version as the one before it (`ConversionFacts.bedrock.version`, moved only with Chunker's pin); if it moved, set the workspace catalog's `@minecraft/vanilla-data` and `@minecraft/bedrock-schemas` to it and read each format version, component, rule and name again by the spike B1300's method (`docs/reference/spikes/b1300/README.md`), recording each in `CHANGES.md` with its date and source.",
    "- [ ] Re-read the Bedrock add-on facts' `notInPairedVersion`: this target's blocks and items that the paired Bedrock version has by no name (`@minecraft/vanilla-data`), and measure the block and item tables again (`tools/measure-bedrock-blocks`).",
    "- [ ] Re-read the Bedrock command table (`src/bedrock-addon-facts/commands.ts`): a row for each of this version's command roots; then `node tools/bedrock-names/index.ts --check` and `pnpm --filter @msm/targets test`.",
    "- [ ] Re-read the Bedrock project facts (ADR 0160 D4): if the paired version moved, the components in `src/bedrock-addon-facts/components.ts` from `@minecraft/bedrock-schemas`' forms in the shape of the spike B1426 (BPQ3, `docs/reference/spikes/b1426/`), and the behaviour pack's folders in `shared.ts`' `BEHAVIOUR_FILES` (BPQ4).",
  );
  if (input.older !== undefined) {
    const oldest = input.older.oldest;
    push(
      '',
      '### Wiring an older target (ADR 0158 A2)',
      '',
      `- [ ] \`pnpm i\`, then the root \`tsconfig.json\` and \`tools/tsconfig.json\` references.`,
      `- [ ] \`packages/targets/all\`: the dependency on \`${pkg}\`; the complete build imports it statically, the renderer build imports its \`./identity\` only and the rest with \`loadTarget\` (B1373, B1375).`,
      '- [ ] `src/identity.ts`: `id`, `mcVersion`, `channel`, `support`, `dataVersion`, `java`, `packFormats` and `folders` as verified; `folders.dataSince` and `folders.dataRenamed` for the folders this version names differently or lacks (ADR 0158 A4).',
      `- [ ] \`engine-mod/versions/${line}.properties\` from \`drafts/engine-mod.properties\` (B1374); \`tools/check-deps\` (version pattern, Gradle facts) and the CI matrix.`,
      '- [ ] The header comment and every "Verified" comment in `src/target.ts`, `CHANGES.md` row by row.',
      '- [ ] `bedrock-schemas/` came with the copy; only Export for Bedrock reads it, which is left out here: keep it or delete it with that decision.',
      '',
      `## 6. The change set in ${oldest} (ADR 0158 A6; B1381)`,
      '',
      `The generated half is written into \`packages/targets/${oldest}/\` as vendored data. The hand steps, none taken by the tool:`,
      '',
      `- [ ] \`packages/targets/${oldest}/src/changes/curated.ts\`: the curated half (renames proved by shape, sentences, hints, in-game checks), as mc-26.4's.`,
      `- [ ] \`src/changes/index.ts\` and \`src/vendored.ts\` in ${oldest}: the vendored keys for the generated files, read through \`readVendored\` in the app and from disk in Node.`,
      `- [ ] \`src/migrate.ts\` and \`src/removed-ids.ts\` in ${oldest}: the change set's renames only (nothing of this version's formats).`,
      `- [ ] \`previous: '${input.id}'\` in ${oldest}'s \`src/target.ts\`, and \`loadChanges\` answering the merged set (never \`changes\` beside it).`,
    );
  }
  if (input.mode === 'new') {
    push(
      '',
      '### Wiring a new target',
      '',
      `- [ ] \`pnpm i\` (the workspace already takes \`packages/targets/*\`), then the root \`tsconfig.json\` and \`tools/tsconfig.json\` references.`,
      `- [ ] \`packages/targets/all\`: the dependency on \`${pkg}\` and the entry in \`builtInTargets\`; its tests.`,
      "- [ ] `previous`, `changes` and `migrateFrom`: the tool set `previous` and removed the previous step's migration; wire the shared migration engine over `src/changes/` (generated and curated) as the previous target does.",
      `- [ ] \`engine-mod/versions/${line}.properties\` from \`drafts/engine-mod.properties\`; \`tools/check-deps\` (version pattern, Gradle facts) and the CI matrix.`,
      '- [ ] The header comment and every "Verified" comment in `src/target.ts`, `CHANGES.md` row by row.',
    );
    if (input.overlay !== undefined) {
      const at = code(
        `${input.overlay.overlay.slice(0, input.overlay.overlay.indexOf('/java/'))}/`,
      );
      push(
        input.overlay.own
          ? `- [ ] The Java project's client seams: \`src/java-project/runtime-overlay.json\` names this target's runtime overlay (${at}) and \`runtime-client-seams.generated.ts\` was written from it; check \`versionMixins\` against the overlay's version-only Mixins, then \`node tools/sync-runtime-sources/index.ts --check\`.`
          : `- [ ] The Java project's client seams: \`src/java-project/runtime-overlay.json\` still names ${input.base.id}'s runtime overlay (${at}), so an eject copies ${input.base.id}'s client seams and version-only Mixins; once \`engine-mod/src/mc/${line}/\` has them, point \`overlay\` at it, set \`versionMixins\`, and run \`node tools/sync-runtime-sources/index.ts\`.`,
      );
    }
  }
  push('');
  return out.join('\n');
}
