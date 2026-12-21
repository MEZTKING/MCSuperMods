/**
 * The assembler (ADR 0155 D6's "Pack" row, D8, D9, D10): one pure function from the elements'
 * Bedrock lowerings, the assets and the record to the add-on's files and the report.
 *
 * The steps, the same for `plan` and `build`:
 *
 * 1. Each element: its Bedrock identifier (D10, A8: `/`, `-` and `.` to `_`, each change named),
 *    its lowering's own left-out lines, a reserved namespace left out (`minecraft`, `minecon`),
 *    a kind without a lowering left out with its sentence.
 * 2. Collisions after the identifier rule: two elements of one kind with one Bedrock identifier,
 *    or two elements writing one file, are both left out; nothing is renamed silently.
 * 3. References (`resolve.ts`) until nothing more changes: a reference with no answer removes
 *    the file holding it (the element is left out when that file defines it, or when no file is
 *    left), and an element left out takes the references to it with it.
 * 4. The parts (`parts/`): structures, pictures, words and sounds, each given only what goes.
 * 5. `tick.json`'s list, then Bedrock's own things (ADR 0160 D4, B1433): each Bedrock extras
 *    element merged into its element's file (`extras.ts`), and each shared list given as a file
 *    of your own merged with the add-on's (`lists.ts`; `tick.json` too, FX11). The things a
 *    file of your own declares answer references and keep their words, and the pictures its
 *    lists and mob looks name are copied (FX11). A Bedrock file of your own is checked in
 *    step 1 (`own-files.ts`) and written as written; a kept structure (`kept/bedrock/`) is
 *    written byte for byte.
 * 6. `blocks.json`, the manifests (D9, A7), the icons, the report and the layout (A7).
 *
 * Owner: B1303; Bedrock's own things B1433; the round trip FX11.
 */

import type {
  BedrockFile,
  BedrockLeftOut,
  BedrockLowering,
  BedrockPack,
  BedrockRef,
  BedrockSharedEntry,
  Json,
  Problem,
  ResourceLocation,
} from '@msm/plugin-api';
import { ExportProblemCodes } from '../problem-codes';
import { comparePaths, createZipBytes } from '../zip';
import {
  appendLines,
  BEDROCK_EXTRAS_KIND,
  EXTRAS_FILE_KINDS,
  EXTRAS_FILE_WORDS,
  EXTRAS_THING_WORDS,
  extrasFolder,
  mergeExtras,
  readExtras,
} from './extras';
import { packIcon } from './icon';
import { bedrockIdentifier } from './identifiers';
import type {
  BedrockAddonInput,
  BedrockAddonParts,
  BedrockAddonPlan,
  BedrockAddonPlanElement,
  BedrockAddonRecord,
  BedrockAddonResult,
  BedrockAssembleOptions,
  BedrockElementEntry,
  BedrockElementRef,
  BedrockFileFrom,
  BedrockPartContext,
  BedrockPartResult,
  BedrockStructureFile,
} from './index';
import {
  blocksJson,
  entriesByPart,
  jsonBytes,
  langText,
  languagesJson,
  mergeSharedList,
  textBytes,
} from './lists';
import { packManifest } from './manifest';
import {
  BEDROCK_FILE_KIND,
  checkOwnFile,
  type KeptBedrockFile,
  keptBedrockFiles,
  type OwnFileCheck,
  parseBedrockJson,
} from './own-files';
import { translateFunction } from './parts/commands/index';
import { buildPictures } from './parts/pictures';
import { buildSounds } from './parts/sounds';
import { buildStructures } from './parts/structures';
import { buildWords } from './parts/words';
import { nextRecord } from './record';
import {
  type BedrockReportPart,
  partOfKind,
  REPORT_FILE,
  REPORT_PARTS,
  reportText,
} from './report';
import {
  type BedrockRefAnswer,
  bedrockVersionName,
  createResolver,
  type ProvidedNames,
  resolveJson,
} from './resolve';

/** The part modules of their briefs (B1304, B1309, B1310); each answers nothing until written. */
const BUILT_IN_PARTS: BedrockAddonParts = {
  pictures: buildPictures,
  words: buildWords,
  sounds: buildSounds,
  structures: buildStructures,
  translate: translateFunction,
};

/**
 * The well-known section of a part that is the element's name (ADR 0160 D6): its identifier
 * changed or refused by Bedrock's rule, or met by another's; shown at the Name field.
 */
const NAME_SECTION = 'name';

/** The kind whose `values` list `tick.json` comes from. */
const FUNCTION_TAG_KIND = 'minecraft:tag/function';

/** A reference's place, as a line takes it: nothing when the answer has none. */
const placeOf = (failure: { at?: string }): { at?: string } =>
  failure.at === undefined ? {} : { at: failure.at };

/** The sentence of a kind with no Bedrock lowering and no sentence of its own. */
const NO_LOWERING = 'This kind stays in the Java edition: Bedrock add-ons have nothing like it.';

type Failure = Extract<BedrockRefAnswer, { ok: false }>;

/** A file after its references are answered. */
interface ReadyFile {
  pack: BedrockPack;
  path: string;
  json?: Json;
  bytes?: Uint8Array;
  text?: string;
}

/** One element as the steps see it. */
interface Working {
  ref: BedrockElementRef;
  key: string;
  name: string;
  bedrockId: string;
  part: BedrockReportPart;
  lowering?: BedrockLowering;
  status: 'candidate' | 'left-out' | 'carried';
  /** Lines that stay whatever the references answer (the lowering's own, the name's change). */
  base: BedrockLeftOut[];
  /** Lines of the last round of references and parts. */
  round: BedrockLeftOut[];
  files: ReadyFile[];
  entries: BedrockSharedEntry[];
  structures: BedrockStructureFile[];
}

const keyOf = (ref: BedrockElementRef): string => `${ref.kind}|${ref.id}`;

/** Bedrock's own kinds (ADR 0160 D4): they write nothing at their own id, so no name rules. */
const isOwnKind = (kind: string): boolean =>
  kind === BEDROCK_FILE_KIND || kind === BEDROCK_EXTRAS_KIND;

const isObject = (value: Json | undefined): value is { [key: string]: Json } =>
  value !== null && typeof value === 'object' && !Array.isArray(value);

/** The identifiers a block, item or mob file declares (`minecraft:<kind>.description.identifier`). */
function declaredIn(json: Json | undefined): string[] {
  if (!isObject(json)) return [];
  const ids: string[] = [];
  for (const [key, value] of Object.entries(json)) {
    if (key === 'format_version') continue;
    const id = (value as { description?: { identifier?: unknown } } | null)?.description
      ?.identifier;
    if (typeof id === 'string') ids.push(id);
  }
  return ids;
}

function compare(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

/** A path inside a pack that is plain: relative, POSIX, no empty, `.` or `..` part. */
function safePath(path: string): boolean {
  if (path === '' || path.startsWith('/') || path.includes('\\')) return false;
  return path.split('/').every((part) => part !== '' && part !== '.' && part !== '..');
}

/** `-, . and /` from a list of characters. */
function listWords(items: readonly string[]): string {
  if (items.length <= 1) return items.join('');
  return `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`;
}

/** A name a file system takes on every platform: the project's name without what Windows refuses. */
function fileName(projectName: string): string {
  const name = projectName
    .replace(/[<>:"/\\|?*]/g, '')
    .split('')
    .filter((char) => char.charCodeAt(0) >= 32)
    .join('')
    .trim()
    .replace(/[. ]+$/, '');
  return name === '' ? 'Add-on' : name;
}

/** The working state of the run. */
class Run {
  readonly input: BedrockAddonInput;
  readonly mode: 'plan' | 'build';
  readonly parts: BedrockAddonParts;
  readonly working: Working[] = [];
  readonly problems: Problem[] = [];
  /** Lines a part gave for no element of the project. */
  stray: BedrockLeftOut[] = [];
  partFiles: { pack: BedrockPack; path: string; bytes?: Uint8Array; from: BedrockFileFrom }[] = [];
  provided?: ProvidedNames;
  resolve: (ref: BedrockRef) => BedrockRefAnswer = () => ({
    ok: false,
    reason: 'not-yet',
    words: '',
  });
  wordsWritten = false;
  /** The shared lists given as files of your own, `<element key>|<pack>|<path>` (B1433). */
  readonly ownLists = new Set<string>();
  /** The structures kept as project assets (`kept/bedrock/`), and those that do not go. */
  kept: { files: KeptBedrockFile[]; notes: string[] } = { files: [], notes: [] };

  constructor(input: BedrockAddonInput, mode: 'plan' | 'build', options: BedrockAssembleOptions) {
    this.input = input;
    this.mode = mode;
    this.parts = { ...BUILT_IN_PARTS, ...options.parts };
  }

  get facts() {
    return this.input.facts;
  }

  /** The folder of a pack path, as the facts name it, for words and the report's part. */
  folderOf(file: { pack: BedrockPack; path: string }): string | undefined {
    const folders =
      file.pack === 'behaviour'
        ? Object.entries(this.facts.paths.behaviour)
        : Object.entries(this.facts.paths.resources);
    let best: string | undefined;
    let length = -1;
    for (const [name, folder] of folders) {
      if ((file.path === folder || file.path.startsWith(`${folder}/`)) && folder.length > length) {
        best = name;
        length = folder.length;
      }
    }
    return best;
  }

  /** Whether a file defines its element (a block, item or mob file of the behaviour pack). */
  defines(file: { pack: BedrockPack; path: string }): boolean {
    const folder = this.folderOf(file);
    return (
      file.pack === 'behaviour' &&
      (folder === 'blocks' || folder === 'items' || folder === 'entities')
    );
  }

  /** A removed file in words. */
  fileWords(file: { pack: BedrockPack; path: string }): string {
    const words: Readonly<Record<string, string>> = {
      blocks: 'its block file',
      items: 'its item file',
      entities: 'its mob file',
      spawnRules: 'its spawn rules',
      recipes: 'its recipe',
      lootTables: 'its loot table',
      functions: 'its function',
      tickList: 'its place among the functions run every tick',
      structures: 'its structure',
      blockModels: 'its block model',
      entityModels: 'its model',
      animations: 'its animations',
      animationControllers: 'its animation controllers',
      clientEntities: 'its look on Bedrock',
      blockTextures: 'its picture',
      itemTextures: 'its picture',
      entityTextures: 'its picture',
      sounds: 'its sound',
    };
    return words[this.folderOf(file) ?? ''] ?? 'one of its files';
  }

  /** The paths the assembler and the parts keep for the add-on's own lists. */
  reserved(file: { pack: BedrockPack; path: string }): boolean {
    const paths = this.facts.paths;
    if (file.path === paths.manifest || file.path === paths.icon) return true;
    if (file.path === paths.texts || file.path.startsWith(`${paths.texts}/`)) return true;
    if (file.pack === 'behaviour') return false;
    const r = paths.resources;
    return [
      r.terrainTextureList,
      r.itemTextureList,
      r.flipbookList,
      r.blocksList,
      r.soundDefinitions,
      r.soundsList,
    ].includes(file.path);
  }

  leave(element: Working, line: Omit<BedrockLeftOut, 'element'>): void {
    element.status = 'left-out';
    element.round.push({ element: element.ref, ...line });
  }

  /** Step 1: every element as it comes. */
  start(): void {
    const seen = new Set<string>();
    const elements = [...this.input.elements].sort(
      (a, b) => compare(a.element.kind, b.element.kind) || compare(a.element.id, b.element.id),
    );
    const rules = this.facts.identifiers;
    for (const item of elements) {
      const ref = { id: item.element.id, kind: item.element.kind };
      const key = keyOf(ref);
      if (seen.has(key)) continue;
      seen.add(key);
      const identifier = bedrockIdentifier(ref.id, rules);
      const lowering = item.lowering;
      const element: Working = {
        ref,
        key,
        name: item.name ?? ref.id,
        bedrockId: identifier.id,
        part: partOfKind(ref.kind),
        status: 'candidate',
        base: [],
        round: [],
        files: [],
        entries: [],
        structures: [],
      };
      if (lowering !== undefined) element.lowering = lowering;
      this.working.push(element);
      if (lowering === undefined) {
        element.status = 'left-out';
        element.base.push({
          element: ref,
          reason: 'java-only',
          words: item.leftOut ?? NO_LOWERING,
        });
        continue;
      }
      for (const line of lowering.leftOut) element.base.push({ ...line, element: ref });
      if (isOwnKind(ref.kind)) {
        this.startOwn(element, lowering);
        continue;
      }
      if (element.part === 'other') {
        const own = lowering.files.find((file) => this.defines(file)) ?? lowering.files[0];
        const folder = own === undefined ? undefined : this.folderOf(own);
        const byFolder: Readonly<Record<string, BedrockReportPart>> = {
          blocks: 'blocks',
          items: 'items',
          entities: 'mobs',
          spawnRules: 'mobs',
          recipes: 'recipes',
          lootTables: 'loot',
          functions: 'functions',
          structures: 'structures',
        };
        element.part = byFolder[folder ?? ''] ?? 'other';
      }
      if (lowering.leftOut.some((line) => line.part === undefined)) {
        element.status = 'left-out';
        continue;
      }
      if (lowering.files.length === 0 && lowering.entries.length === 0) {
        if (lowering.leftOut.length === 0) element.status = 'carried';
        else {
          element.status = 'left-out';
          element.base.push({
            element: ref,
            reason: 'not-yet',
            words: 'Nothing of it goes to Bedrock.',
          });
        }
        continue;
      }
      if (identifier.reserved) {
        const segments = lowering.files.flatMap((file) => file.path.split('/').slice(1));
        if (lowering.entries.length > 0 || segments.some((s) => rules.reserved.includes(s))) {
          element.status = 'left-out';
          element.base.push({
            element: ref,
            reason: 'minecraft-content',
            words: "Changes to Minecraft's own content stay in the Java edition.",
          });
          continue;
        }
      }
      if (!identifier.valid) {
        element.status = 'left-out';
        element.base.push({
          element: ref,
          reason: 'identifier-changed',
          words: 'Its name has characters Bedrock does not take.',
          section: NAME_SECTION,
        });
        continue;
      }
      const unsafe = lowering.files.find((file) => !safePath(file.path));
      if (unsafe !== undefined) {
        element.status = 'left-out';
        element.base.push({
          element: ref,
          reason: 'not-yet',
          words: 'Its Bedrock files could not be placed in the add-on.',
        });
        this.problems.push({
          severity: 'error',
          code: ExportProblemCodes.bedrockUnsafePath,
          message: `A Bedrock file of ${element.name} has a path the add-on cannot hold.`,
          elementId: ref.id as ResourceLocation,
          elementKind: ref.kind,
          file: unsafe.path,
        });
        continue;
      }
      if (identifier.replaced.length > 0) {
        element.base.push({
          element: ref,
          part: 'its name on Bedrock',
          reason: 'identifier-changed',
          words: `Bedrock names take no ${listWords(identifier.replaced)}, so each becomes ${rules.replacement}.`,
          section: NAME_SECTION,
        });
      }
    }
  }

  /**
   * Step 1 for Bedrock's own kinds (B1433): Bedrock extras wait for step 5; each file of your own
   * is checked against the facts, and a shared list is marked to be merged.
   */
  startOwn(element: Working, lowering: BedrockLowering): void {
    if (lowering.leftOut.some((line) => line.part === undefined)) {
      element.status = 'left-out';
      return;
    }
    if (lowering.files.length === 0) {
      element.status = 'left-out';
      element.base.push({
        element: element.ref,
        reason: 'not-yet',
        words: 'Nothing of it goes to Bedrock.',
      });
      return;
    }
    if (element.ref.kind === BEDROCK_EXTRAS_KIND) return;
    for (const file of lowering.files) {
      const check: OwnFileCheck =
        'text' in file.contents
          ? checkOwnFile({ pack: file.pack, path: file.path, text: file.contents.text }, this.facts)
          : { ok: false, line: { reason: 'not-checked', words: 'It holds no text.' } };
      if (!check.ok) {
        element.status = 'left-out';
        element.base.push({ element: element.ref, ...check.line });
        return;
      }
      if (check.list) this.ownLists.add(`${element.key}|${file.pack}|${file.path}`);
    }
  }

  candidates(): Working[] {
    return this.working.filter((element) => element.status === 'candidate');
  }

  /** Step 2: one Bedrock identifier or one file for two elements; both are left out. */
  clashes(): void {
    const byId = new Map<string, Working[]>();
    for (const element of this.candidates()) {
      if (isOwnKind(element.ref.kind)) continue;
      const key = `${element.ref.kind}|${element.bedrockId}`;
      byId.set(key, [...(byId.get(key) ?? []), element]);
    }
    for (const group of byId.values()) {
      if (group.length < 2) continue;
      for (const element of group) {
        const others = group.filter((other) => other !== element).map((other) => other.name);
        element.status = 'left-out';
        element.base.push({
          element: element.ref,
          reason: 'identifier-clash',
          words: `On Bedrock it would have the same name as ${listWords(others)}.`,
          section: NAME_SECTION,
        });
      }
    }
    const byPath = new Map<string, Working[]>();
    for (const element of this.candidates()) {
      // Extras write no file of their own; a file of your own was checked in step 1.
      if (element.ref.kind === BEDROCK_EXTRAS_KIND) continue;
      // A shared list of your own is merged with the add-on's, so it meets only another of yours.
      const paths = new Set(
        element.lowering?.files.map((file) =>
          this.ownLists.has(`${element.key}|${file.pack}|${file.path}`)
            ? `own|${file.pack}|${file.path}`
            : `${file.pack}|${file.path}`,
        ),
      );
      for (const path of paths) byPath.set(path, [...(byPath.get(path) ?? []), element]);
      if (element.ref.kind === BEDROCK_FILE_KIND) continue;
      const own = element.lowering?.files.find((file) => this.reserved(file));
      if (own !== undefined) {
        element.status = 'left-out';
        element.base.push({
          element: element.ref,
          reason: 'identifier-clash',
          words: 'It writes a file the add-on keeps for its own lists.',
        });
      }
    }
    for (const group of byPath.values()) {
      if (group.length < 2) continue;
      for (const element of group) {
        if (element.status !== 'candidate') continue;
        const others = group.filter((other) => other !== element).map((other) => other.name);
        element.status = 'left-out';
        element.base.push({
          element: element.ref,
          reason: 'identifier-clash',
          words: `It writes the same Bedrock file as ${listWords(others)}.`,
          section: NAME_SECTION,
        });
      }
    }
  }

  /** The project's names that go, from the elements still in. */
  names(): ProvidedNames {
    const blocks = new Set<string>();
    const items = new Set<string>();
    const entities = new Set<string>();
    const itemTags = new Set<string>();
    const sounds = new Set<string>();
    const leftOut = new Set<string>();
    for (const element of this.working) {
      if (element.status === 'left-out') leftOut.add(element.ref.id);
      if (element.status !== 'candidate' || element.lowering === undefined) continue;
      if (element.ref.kind === 'minecraft:tag/item') itemTags.add(element.bedrockId);
      for (const entry of element.lowering.entries) {
        if (entry.kind === 'sound') sounds.add(entry.event);
      }
      for (const file of element.lowering.files) {
        if (
          element.ref.kind === BEDROCK_FILE_KIND &&
          file.pack === 'resources' &&
          file.path === this.facts.paths.resources.soundDefinitions &&
          'text' in file.contents
        ) {
          // The sound events a list of your own defines (FX11).
          const list = parseBedrockJson(file.contents.text);
          const events =
            isObject(list) && isObject(list.sound_definitions) ? list.sound_definitions : list;
          if (isObject(events)) {
            for (const event of Object.keys(events))
              if (event !== 'format_version') sounds.add(event);
          }
        }
        if (!this.defines(file)) continue;
        // A file of your own declares its thing as an element's file does (G1, FX11).
        const json =
          'json' in file.contents
            ? file.contents.json
            : 'text' in file.contents && element.ref.kind === BEDROCK_FILE_KIND
              ? parseBedrockJson(file.contents.text)
              : undefined;
        const folder = this.folderOf(file);
        for (const id of declaredIn(json)) {
          if (folder === 'blocks') {
            blocks.add(id);
            items.add(id);
          } else if (folder === 'items') items.add(id);
          else entities.add(id);
        }
      }
    }
    const pictures = new Set(this.input.assets.map((asset) => asset.path));
    return { blocks, items, entities, itemTags, sounds, pictures, leftOut };
  }

  /** Step 3, one round: answers every reference of every element still in. */
  references(): boolean {
    this.provided = this.names();
    const resolve = createResolver({
      facts: this.facts,
      blockTables: this.input.blockTables,
      itemTables: this.input.itemTables,
      provided: this.provided,
      translate: (lines, path) => this.parts.translate(lines, this.input, { path, resolve }),
    });
    this.resolve = resolve;
    let changed = false;
    for (const element of this.candidates()) {
      element.round = [];
      element.files = [];
      element.entries = [];
      element.structures = [];
      const lowering = element.lowering as BedrockLowering;
      const removed: { file: BedrockFile; failure: Failure }[] = [];
      const files = [...lowering.files].sort(
        (a, b) => compare(a.pack, b.pack) || comparePaths(a.path, b.path),
      );
      for (const file of files) {
        const contents = file.contents;
        if ('structure' in contents) {
          element.structures.push({
            element: element.ref,
            pack: file.pack,
            path: file.path,
            job: contents.structure,
          });
        } else if ('json' in contents) {
          const answer = resolveJson(contents.json, resolve);
          if (answer.failed !== undefined) removed.push({ file, failure: answer.failed });
          else element.files.push({ pack: file.pack, path: file.path, json: answer.value });
        } else if ('lines' in contents) {
          const answer = resolve(contents.lines);
          if (!answer.ok) removed.push({ file, failure: answer });
          else {
            const lines = Array.isArray(answer.value) ? answer.value : [];
            element.files.push({
              pack: file.pack,
              path: file.path,
              text: lines.map((line) => `${String(line)}\n`).join(''),
            });
          }
        } else if ('text' in contents) {
          element.files.push({ pack: file.pack, path: file.path, text: contents.text });
        } else {
          element.files.push({ pack: file.pack, path: file.path, bytes: contents.bytes });
        }
      }
      for (const entry of lowering.entries) {
        if (entry.kind === 'sound') {
          const answer = resolveJson(entry.definition, resolve);
          if (answer.failed !== undefined) {
            element.round.push({
              element: element.ref,
              part: `its sound ${entry.event}`,
              reason: answer.failed.reason,
              words: answer.failed.words,
              ...placeOf(answer.failed),
            });
            continue;
          }
          element.entries.push({ ...entry, definition: answer.value });
        } else element.entries.push(entry);
      }
      const defining = removed.find((item) => this.defines(item.file));
      const nothingLeft =
        removed.length > 0 && element.files.length === 0 && element.structures.length === 0;
      const whole = defining ?? (nothingLeft ? removed[0] : undefined);
      for (const item of removed) {
        if (item !== whole) {
          element.round.push({
            element: element.ref,
            part: this.fileWords(item.file),
            reason: item.failure.reason,
            words: item.failure.words,
            ...placeOf(item.failure),
          });
        }
        // A line's place: the lines' list and the line's index (the translator counts from 1).
        const lines = item.failure.at;
        for (const line of item.failure.lines ?? []) {
          element.round.push({
            element: element.ref,
            part: `line ${line.line}`,
            reason: line.reason,
            words: line.words,
            ...(lines === undefined ? {} : { at: `${lines}/${line.line - 1}` }),
          });
        }
      }
      if (whole !== undefined) {
        this.leave(element, {
          reason: whole.failure.reason,
          words: whole.failure.words,
          ...placeOf(whole.failure),
        });
        changed = true;
      }
    }
    return changed;
  }

  context(
    entries: readonly BedrockElementEntry[],
    mode: 'plan' | 'build' = this.mode,
  ): BedrockPartContext {
    const going = this.candidates();
    const declared = {
      blocks: new Set<string>(),
      items: new Set<string>(),
      entities: new Set<string>(),
    };
    for (const element of going) {
      if (element.ref.kind !== BEDROCK_FILE_KIND) continue;
      for (const file of element.files) {
        if (!this.defines(file)) continue;
        const folder = this.folderOf(file);
        const into =
          folder === 'blocks'
            ? declared.blocks
            : folder === 'items'
              ? declared.items
              : declared.entities;
        for (const id of declaredIn(parseBedrockJson(file.text ?? ''))) into.add(id);
      }
    }
    const some = declared.blocks.size + declared.items.size + declared.entities.size > 0;
    return {
      mode,
      elements: going.map((element) => ({ element: element.ref, bedrockId: element.bedrockId })),
      entries,
      structures: going.flatMap((element) => element.structures),
      packLines: this.packLines(),
      resolve: this.resolve,
      ...(some
        ? {
            declared: {
              blocks: [...declared.blocks].sort(),
              items: [...declared.items].sort(),
              entities: [...declared.entities].sort(),
            },
          }
        : {}),
    };
  }

  /** Runs one part, catching a part that throws (it then answers nothing). */
  call(
    name: keyof Omit<BedrockAddonParts, 'translate'>,
    entries: readonly BedrockElementEntry[],
  ): BedrockPartResult | undefined {
    // A shared list given as a file of your own is merged with the add-on's, which needs the
    // list's bytes even for the card (B1433).
    const mode = name !== 'structures' && this.ownLists.size > 0 ? 'build' : this.mode;
    try {
      return this.parts[name](this.input, this.context(entries, mode));
    } catch (error) {
      this.problems.push({
        severity: 'warning',
        code: ExportProblemCodes.bedrockPartFailed,
        message: `The ${name} of the add-on could not be written: ${
          error instanceof Error ? error.message : String(error)
        }`,
      });
      return undefined;
    }
  }

  /** Applies a part's lines; true when an element is now left out whole. */
  apply(result: BedrockPartResult): boolean {
    let changed = false;
    const byKey = new Map(this.working.map((element) => [element.key, element]));
    for (const line of result.leftOut) {
      const element = byKey.get(keyOf(line.element));
      if (element === undefined || element.status !== 'candidate') {
        this.stray.push(line);
        continue;
      }
      if (line.part === undefined) {
        this.leave(element, { reason: line.reason, words: line.words });
        changed = true;
      } else element.round.push({ ...line, element: element.ref });
    }
    return changed;
  }

  /** Step 4a: the structures part; a structure file it does not write is left out. */
  structures(): boolean {
    const going = this.candidates();
    if (!going.some((element) => element.structures.length > 0)) return false;
    const result = this.call('structures', []);
    if (result !== undefined && this.apply(result)) return true;
    const written = new Map<string, Uint8Array | undefined>();
    for (const file of result?.files ?? []) {
      if ('element' in file.from) {
        written.set(`${keyOf(file.from.element)}|${file.pack}|${file.path}`, file.bytes);
      }
    }
    let changed = false;
    for (const element of going) {
      if (element.status !== 'candidate') continue;
      let kept = 0;
      for (const structure of element.structures) {
        const key = `${element.key}|${structure.pack}|${structure.path}`;
        if (written.has(key)) {
          const bytes = written.get(key);
          element.files.push(
            bytes === undefined
              ? { pack: structure.pack, path: structure.path }
              : { pack: structure.pack, path: structure.path, bytes },
          );
          kept++;
        } else if (result === undefined) {
          element.round.push({
            element: element.ref,
            part: 'its structure',
            reason: 'not-yet',
            words: 'Export to Bedrock does not write structures yet.',
          });
        } else if (!result.leftOut.some((line) => keyOf(line.element) === element.key)) {
          element.round.push({
            element: element.ref,
            part: 'its structure',
            reason: 'too-large',
            words: 'Its structure does not go to Bedrock.',
          });
        }
      }
      if (element.structures.length > 0 && kept === 0 && element.files.length === 0) {
        const first = element.round.find((line) => line.part === 'its structure');
        element.round = element.round.filter((line) => line !== first);
        this.leave(element, {
          reason: first?.reason ?? 'too-large',
          words: first?.words ?? 'Its structure does not go to Bedrock.',
        });
        changed = true;
      }
    }
    return changed;
  }

  /** The pack's own lines: each pack's name and description in every language written. */
  packLines(): Extract<BedrockSharedEntry, { kind: 'language' }>[] {
    const { facts, input } = this;
    const first = facts.languages.fromJava.en_us ?? facts.languages.codes[0] ?? 'en_US';
    const codes = new Set([first]);
    for (const element of this.candidates()) {
      for (const entry of element.entries) if (entry.kind === 'language') codes.add(entry.code);
    }
    const keys = facts.languages.keys;
    const description = input.description.trim() === '' ? input.projectName : input.description;
    const lines: Extract<BedrockSharedEntry, { kind: 'language' }>[] = [];
    for (const code of [...codes].sort()) {
      for (const pack of ['behaviour', 'resources'] as const) {
        const name = `${input.projectName} (${pack === 'behaviour' ? 'behaviour' : 'resources'})`;
        lines.push({ kind: 'language', pack, code, key: keys.packName, text: name });
        lines.push({ kind: 'language', pack, code, key: keys.packDescription, text: description });
      }
    }
    return lines;
  }

  /** Step 4b: pictures, sounds and words, each with its entries. */
  shared(): boolean {
    const entries: BedrockElementEntry[] = [];
    for (const element of this.candidates()) {
      for (const entry of element.entries) entries.push({ element: element.ref, entry });
    }
    const grouped = entriesByPart(entries);
    const words: Record<'pictures' | 'sounds' | 'words', string> = {
      pictures: 'pictures',
      sounds: 'sounds',
      words: 'words',
    };
    let changed = false;
    this.partFiles = [];
    this.wordsWritten = false;
    for (const name of ['pictures', 'sounds', 'words'] as const) {
      const own = grouped[name];
      // Words always run (the packs' own lines); pictures too, for the pictures a client
      // entity names by path with no entry of its own (B1304).
      if (own.length === 0 && name === 'sounds') continue;
      const result = this.call(name, own);
      if (result === undefined) {
        const named = new Set<string>();
        for (const item of own) {
          const key = keyOf(item.element);
          if (named.has(key)) continue;
          named.add(key);
          const element = this.working.find((candidate) => candidate.key === key);
          element?.round.push({
            element: item.element,
            part: `its ${words[name]}`,
            reason: 'not-yet',
            words: `Export to Bedrock does not write ${words[name]} yet.`,
          });
        }
        continue;
      }
      if (name === 'words') this.wordsWritten = true;
      if (this.apply(result)) changed = true;
      this.partFiles.push(...result.files);
    }
    return changed;
  }

  /**
   * Step 4c: `tick.json` names only functions the add-on holds. A value whose function is left
   * out, missing or Minecraft's own is dropped and named; with no value left the file is not
   * written, and the tag with no other file is left out.
   */
  tickList(): void {
    const { paths } = this.facts;
    const tick = paths.behaviour.tickList;
    const folder = `${paths.behaviour.functions}/`;
    const ending = paths.extensions.function;
    const held = new Set<string>();
    for (const element of this.candidates()) {
      for (const file of element.files) {
        if (
          file.pack === 'behaviour' &&
          file.path.startsWith(folder) &&
          file.path.endsWith(ending)
        ) {
          held.add(file.path.slice(folder.length, -ending.length));
        }
      }
    }
    for (const element of this.candidates()) {
      const at = element.files.findIndex((file) => file.pack === 'behaviour' && file.path === tick);
      const file = element.files[at];
      if (file === undefined || file.json === null || typeof file.json !== 'object') continue;
      const json = file.json as { values?: Json };
      const values = Array.isArray(json.values) ? json.values : [];
      const kept: Json[] = [];
      for (const value of values) {
        const name = typeof value === 'string' ? value : '';
        const slash = name.indexOf('/');
        const java = slash < 0 ? name : `${name.slice(0, slash)}:${name.slice(slash + 1)}`;
        if (name !== '' && !name.startsWith('minecraft/') && held.has(name)) {
          kept.push(value);
          continue;
        }
        element.round.push({
          element: element.ref,
          part: `the function ${java}`,
          reason: name.startsWith('minecraft/') ? 'minecraft-content' : 'missing-name',
          words: name.startsWith('minecraft/')
            ? "Minecraft's own functions stay in the Java edition."
            : 'It does not go to Bedrock, so it is not run every tick.',
          // The tag's list: `tick.json` is written from it, value for value or through the
          // tags it names, so the value is marked on the list.
          ...(element.ref.kind === FUNCTION_TAG_KIND ? { at: '/values' } : {}),
        });
      }
      if (kept.length === values.length) continue;
      if (kept.length > 0) {
        element.files[at] = { ...file, json: { ...json, values: kept } };
        continue;
      }
      element.files.splice(at, 1);
      if (element.files.length === 0 && element.structures.length === 0) {
        this.leave(element, {
          reason: 'missing-name',
          words: 'None of the functions it runs every tick goes to Bedrock.',
        });
      }
    }
  }

  /**
   * Step 5a (ADR 0160 D4, B1433): each Bedrock extras element merged into its element's file, in
   * id order; one whose element does not go, or has no such file, is left out with the field.
   * Since B1446 a recipe's, loot table's or function's extras add only to an element of that
   * kind: a recipe's into every file it goes as, a function's lines at its end; a cooking station
   * a recipe was kept from (FX15) is not added back.
   */
  extras(): void {
    for (const element of this.candidates()) {
      if (element.ref.kind !== BEDROCK_EXTRAS_KIND) continue;
      const extras = readExtras(element.files[0]?.json);
      element.files = [];
      if (extras === undefined || extras.for === '') {
        this.leave(element, {
          reason: 'missing-name',
          words: 'It names no block, item, mob, recipe, loot table or function to add to.',
          at: '/for',
        });
        continue;
      }
      const place = extrasFolder(extras.file, this.facts);
      if (place === undefined) {
        this.leave(element, {
          reason: 'not-checked',
          words:
            'It names no Bedrock file that a block, item, mob, recipe, loot table or function has.',
          at: '/file',
        });
        continue;
      }
      const lines = extras.file === 'function';
      if (!lines && !isObject(extras.merge)) {
        this.leave(element, {
          reason: 'not-checked',
          words: 'What it adds is not a set of fields.',
          at: '/merge',
        });
        continue;
      }
      const kind = EXTRAS_FILE_KINDS[extras.file];
      const holders = this.working.filter(
        (other) =>
          other.ref.id === extras.for &&
          !isOwnKind(other.ref.kind) &&
          (kind === undefined || other.ref.kind === kind),
      );
      const going = holders.filter((other) => other.status === 'candidate');
      const fits = (one: ReadyFile): boolean =>
        one.pack === place.pack &&
        one.path.startsWith(`${place.folder}/`) &&
        (lines
          ? one.text !== undefined && one.path.endsWith(this.facts.paths.extensions.function)
          : one.json !== undefined);
      const files = going.flatMap((other) => other.files.filter(fits));
      const file = files[0];
      if (file === undefined) {
        const words =
          holders.length === 0
            ? kind === undefined
              ? `The project has nothing called ${extras.for}.`
              : `The project has no ${EXTRAS_FILE_WORDS[extras.file]} called ${extras.for}.`
            : going.length === 0
              ? EXTRAS_THING_WORDS[extras.file] !== undefined
                ? `${EXTRAS_THING_WORDS[extras.file]} does not go to Bedrock (its own line under Left out says why), so nothing is added to it.`
                : 'What it adds to does not go to Bedrock.'
              : `${extras.for} has no Bedrock ${EXTRAS_FILE_WORDS[extras.file] ?? 'file'}.`;
        this.leave(element, {
          reason: 'missing-name',
          words,
          at: holders.length > 0 && going.length > 0 ? '/file' : '/for',
        });
        continue;
      }
      const push = (line: Omit<BedrockLeftOut, 'element'>): void => {
        const all = element.round;
        if (all.some((one) => one.part === line.part && one.at === line.at)) return;
        all.push({ element: element.ref, ...line });
      };
      if (lines) {
        if (isObject(extras.merge) && Object.keys(extras.merge).length > 0) {
          push({
            part: 'its fields',
            reason: 'not-checked',
            words: 'A function is lines, not fields, so what it changes as fields is not used.',
            at: '/merge',
          });
        }
        const added = appendLines(file.text ?? '', extras.append, this.facts);
        file.text = added.text;
        for (const line of added.lines) push(line);
        continue;
      }
      if (extras.append !== undefined) {
        push({
          part: 'its lines',
          reason: 'not-checked',
          words: 'Only a function takes lines added at its end, so these lines are not used.',
          at: '/append',
        });
      }
      const stationsLeftOut =
        extras.file === 'recipe' &&
        going.some((other) =>
          [...other.base, ...other.round].some((line) => line.reason === 'minecraft-content'),
        );
      for (const one of extras.file === 'recipe' ? files : [file]) {
        const merged = mergeExtras(
          one.json as Json,
          extras.merge as { [key: string]: Json },
          this.facts,
          {
            file: extras.file,
            stationsLeftOut,
          },
        );
        one.json = merged.json;
        for (const line of merged.lines) push(line);
      }
    }
  }

  /**
   * Step 5b (BPQ5): a shared list given as a file of your own merged with the list the add-on
   * writes, by key, the add-on's entries first; a place where both differ keeps the add-on's and
   * is a warning. With no list of the add-on's at that path the file is written as written.
   */
  lists(): void {
    if (this.ownLists.size === 0) return;
    const decoder = new TextDecoder();
    const flipbooks = this.facts.paths.resources.flipbookList;
    for (const element of this.candidates()) {
      element.files = element.files.filter((file) => {
        if (!this.ownLists.has(`${element.key}|${file.pack}|${file.path}`)) return true;
        const own = parseBedrockJson(file.text ?? '');
        if (file.pack === 'behaviour') return !this.tickOfYourOwn(element, own);
        const list = this.partFiles.find((one) => one.pack === file.pack && one.path === file.path);
        if (list?.bytes === undefined || own === undefined) return true;
        const merged = mergeSharedList(
          JSON.parse(decoder.decode(list.bytes)) as Json,
          own,
          file.path === flipbooks ? this.facts.textures.flipbook.texture : undefined,
        );
        list.bytes = jsonBytes(merged.json);
        for (const at of merged.clashes) {
          element.round.push({
            element: element.ref,
            part: `the entry ${at === '' ? '/' : at} of ${file.path}`,
            reason: 'identifier-clash',
            words:
              "MCSuperMods writes this entry for the add-on's own things, so yours is not used.",
            at: '/text',
          });
          this.problems.push({
            severity: 'warning',
            code: ExportProblemCodes.bedrockPathConflict,
            message: `${element.name} and the add-on both write ${at === '' ? 'the whole of' : at} ${file.path}; the add-on's is kept.`,
            elementId: element.ref.id as ResourceLocation,
            elementKind: element.ref.kind,
            file: file.path,
          });
        }
        return false;
      });
    }
  }

  /**
   * Step 5b for `tick.json` (G3, FX11): a tick list of your own runs its functions beside the
   * add-on's. With no tick list of the add-on's it is written as written; otherwise its values
   * the add-on's list lacks are added to it, the add-on's first. True when it was merged (the
   * file of your own then writes nothing itself).
   */
  tickOfYourOwn(element: Working, own: Json | undefined): boolean {
    const tick = this.facts.paths.behaviour.tickList;
    const holder = this.candidates()
      .filter((other) => other !== element && !isOwnKind(other.ref.kind))
      .flatMap((other) => other.files)
      .find((one) => one.pack === 'behaviour' && one.path === tick && isObject(one.json));
    if (holder === undefined || !isObject(own)) return false;
    const json = holder.json as { [key: string]: Json };
    const values = Array.isArray(json.values) ? json.values : [];
    const merged = mergeSharedList(values, Array.isArray(own.values) ? own.values : []);
    holder.json = { ...json, values: merged.json };
    return true;
  }

  /** Steps 3 and 4 until nothing more is left out. */
  settle(): void {
    for (let rounds = 0; rounds <= this.working.length + 1; rounds++) {
      if (this.references()) continue;
      if (this.structures()) continue;
      if (this.shared()) continue;
      return;
    }
  }

  statusOf(element: Working): BedrockAddonPlanElement['status'] {
    if (element.status !== 'candidate') return element.status;
    return element.base.length + element.round.length > 0 ? 'changes' : 'goes';
  }

  plan(record: BedrockAddonRecord, notes: readonly string[]): BedrockAddonPlan {
    const elements: BedrockAddonPlanElement[] = this.working.map((element) => ({
      id: element.ref.id,
      kind: element.ref.kind,
      name: element.name,
      bedrockId: element.bedrockId,
      part: element.part,
      status: this.statusOf(element),
    }));
    const lines = [...this.working.flatMap((element) => [...element.base, ...element.round])];
    lines.push(...this.stray);
    lines.sort(
      (a, b) =>
        compare(a.element.kind, b.element.kind) ||
        compare(a.element.id, b.element.id) ||
        compare(a.part ?? '', b.part ?? '') ||
        compare(a.words, b.words),
    );
    const counts = Object.fromEntries(REPORT_PARTS.map(([part]) => [part, 0])) as Record<
      BedrockReportPart,
      number
    >;
    const pictures = new Set<string>();
    const sounds = new Set<string>();
    const languages = new Set<string>();
    for (const element of elements) {
      if (element.status === 'goes' || element.status === 'changes') counts[element.part]++;
    }
    for (const element of this.candidates()) {
      for (const entry of element.entries) {
        if (entry.kind === 'picture') pictures.add(entry.name);
        if (entry.kind === 'sound') sounds.add(entry.event);
        if (entry.kind === 'language') languages.add(entry.code);
      }
    }
    const ref = (element: BedrockAddonPlanElement): BedrockElementRef => ({
      id: element.id,
      kind: element.kind,
    });
    return {
      goes: elements.filter((element) => element.status === 'goes').map(ref),
      goesWithChanges: elements.filter((element) => element.status === 'changes').map(ref),
      leftOut: lines,
      record,
      elements,
      counts,
      shared: { pictures: pictures.size, sounds: sounds.size, languages: languages.size },
      bedrockVersion: bedrockVersionName(this.facts),
      notes: [
        ...notes,
        ...this.stray.map((line) => line.words).filter((words, i, all) => all.indexOf(words) === i),
      ],
    };
  }
}

/** Runs the steps; `build` also makes the bytes. */
function run(
  input: BedrockAddonInput,
  mode: 'plan' | 'build',
  options: BedrockAssembleOptions,
): { run: Run; record: BedrockAddonRecord; icon: ReturnType<typeof packIcon>; notes: string[] } {
  const state = new Run(input, mode, options);
  state.start();
  state.clashes();
  state.settle();
  state.tickList();
  state.extras();
  state.lists();
  state.kept = keptBedrockFiles(input.assets, input.facts);
  const record = nextRecord({
    ...(input.record !== undefined ? { previous: input.record } : {}),
    ...(input.newUuids === true ? { renew: true } : {}),
    ...(input.uuids !== undefined ? { uuids: input.uuids } : {}),
    ...(input.version !== undefined ? { version: input.version } : {}),
  });
  const icon = packIcon(input.packPicture);
  const notes: string[] = [...state.kept.notes];
  if (icon.unreadable) {
    notes.push("The pack picture could not be read, so both packs show MSM's own icon.");
    state.problems.push({
      severity: 'info',
      code: ExportProblemCodes.bedrockIconUnreadable,
      message: "The pack picture could not be read, so both packs show MSM's own icon.",
    });
  }
  if (state.candidates().length === 0) {
    state.problems.push({
      severity: 'warning',
      code: ExportProblemCodes.bedrockNothingGoes,
      message: 'Nothing of this project goes to Bedrock: the add-on holds only its two packs.',
    });
  }
  return { run: state, record, icon, notes };
}

/**
 * What the add-on would hold, for the card **What Bedrock gets**: the same steps as
 * {@link build}, without the bytes.
 *
 * @experimental
 */
export function plan(
  input: BedrockAddonInput,
  options: BedrockAssembleOptions = {},
): BedrockAddonPlan {
  const done = run(input, 'plan', options);
  return done.run.plan(done.record, done.notes);
}

/** A pack's files by path, with where each came from. */
type PackFiles = Map<string, { bytes: Uint8Array; from: BedrockFileFrom }>;

/**
 * Builds the add-on: its files laid out as `input.output` asks (one `.mcaddon` holding the two
 * packs as the facts' `paths.addonLayout` says, two `.mcpack` files, or two folders), and
 * `MSM Bedrock report.txt` beside them.
 *
 * @experimental
 */
export function build(
  input: BedrockAddonInput,
  options: BedrockAssembleOptions = {},
): BedrockAddonResult {
  const done = run(input, 'build', options);
  const state = done.run;
  const { facts } = input;
  const paths = facts.paths;
  const packs: Record<BedrockPack, PackFiles> = { behaviour: new Map(), resources: new Map() };
  const put = (pack: BedrockPack, path: string, bytes: Uint8Array, from: BedrockFileFrom): void => {
    if (packs[pack].has(path)) {
      state.problems.push({
        severity: 'warning',
        code: ExportProblemCodes.bedrockPathConflict,
        message: `Two parts of the add-on write ${path}; the first is kept.`,
        file: path,
      });
      return;
    }
    packs[pack].set(path, { bytes, from });
  };

  for (const pack of ['behaviour', 'resources'] as const) {
    put(
      pack,
      paths.manifest,
      jsonBytes(
        packManifest(pack, {
          facts,
          record: done.record,
          msmVersion: input.msmVersion,
          ...(input.authors !== undefined ? { authors: input.authors } : {}),
        }),
      ),
      { msm: 'manifest' },
    );
    put(pack, paths.icon, done.icon.png, { msm: 'icon' });
  }
  for (const element of state.candidates()) {
    for (const file of element.files) {
      const bytes =
        file.json !== undefined
          ? jsonBytes(file.json)
          : file.text !== undefined
            ? textBytes(file.text)
            : file.bytes;
      if (bytes !== undefined) put(file.pack, file.path, bytes, { element: element.ref });
    }
  }
  for (const file of state.partFiles) {
    if (file.bytes !== undefined) put(file.pack, file.path, file.bytes, file.from);
  }
  for (const file of state.kept.files) put(file.pack, file.path, file.bytes, { asset: file.asset });
  const blockSounds: Extract<BedrockSharedEntry, { kind: 'block_sound' }>[] = [];
  for (const element of state.candidates()) {
    for (const entry of element.entries) if (entry.kind === 'block_sound') blockSounds.push(entry);
  }
  if (blockSounds.length > 0) {
    put('resources', paths.resources.blocksList, jsonBytes(blocksJson(blockSounds, facts)), {
      msm: 'list',
    });
  }
  if (!state.wordsWritten) {
    const lines = state.packLines();
    for (const pack of ['behaviour', 'resources'] as const) {
      const own = lines.filter((line) => line.pack === pack);
      const codes = [...new Set(own.map((line) => line.code))].sort();
      for (const code of codes) {
        put(
          pack,
          `${paths.texts}/${code}${paths.extensions.lang}`,
          textBytes(langText(own.filter((line) => line.code === code))),
          { msm: 'texts' },
        );
      }
      put(pack, paths.languagesList, jsonBytes(languagesJson(codes)), { msm: 'texts' });
    }
  }

  const planned = state.plan(done.record, done.notes);
  const report = reportText(planned, input.projectName);
  const name = fileName(input.projectName);
  const folders: Record<BedrockPack, string> = {
    behaviour: `${name} behaviour`,
    resources: `${name} resources`,
  };
  const entriesOf = (pack: BedrockPack): { path: string; data: Uint8Array }[] =>
    [...packs[pack].entries()].map(([path, file]) => ({ path, data: file.bytes }));
  const files: { path: string; bytes: Uint8Array }[] = [];
  const ext = paths.extensions;
  if (input.output === 'folders') {
    for (const pack of ['behaviour', 'resources'] as const) {
      for (const entry of entriesOf(pack)) {
        files.push({ path: `${folders[pack]}/${entry.path}`, bytes: entry.data });
      }
    }
  } else if (input.output === 'mcpacks') {
    for (const pack of ['behaviour', 'resources'] as const) {
      files.push({ path: `${folders[pack]}${ext.pack}`, bytes: createZipBytes(entriesOf(pack)) });
    }
  } else {
    const inside: { path: string; data: Uint8Array }[] = [];
    for (const pack of ['behaviour', 'resources'] as const) {
      if (paths.addonLayout === 'folders') {
        for (const entry of entriesOf(pack)) {
          inside.push({ path: `${folders[pack]}/${entry.path}`, data: entry.data });
        }
      } else {
        inside.push({ path: `${folders[pack]}${ext.pack}`, data: createZipBytes(entriesOf(pack)) });
      }
    }
    files.push({ path: `${name}${ext.addon}`, bytes: createZipBytes(inside) });
  }
  files.push({ path: REPORT_FILE, bytes: textBytes(report) });
  files.sort((a, b) => comparePaths(a.path, b.path));

  const origins = (['behaviour', 'resources'] as const).flatMap((pack) =>
    [...packs[pack].entries()]
      .map(([path, file]) => ({ pack, path, from: file.from }))
      .sort((a, b) => comparePaths(a.path, b.path)),
  );
  return {
    plan: planned,
    files,
    report,
    record: done.record,
    origins,
    problems: state.problems,
  };
}

/**
 * Assembles the add-on: the same as {@link build} (B1302's name for the entry's one step).
 *
 * @experimental
 */
export function assemble(
  input: BedrockAddonInput,
  options: BedrockAssembleOptions = {},
): BedrockAddonResult {
  return build(input, options);
}
