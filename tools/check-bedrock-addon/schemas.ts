/**
 * The schema check of `check-bedrock-addon` (ADR 0155 D14 as amended by A11): each JSON file of
 * an add-on validated against the JSON schema of its file type, and each `.lang` file against the
 * line rule.
 *
 * - **`@minecraft/bedrock-schemas`** (MIT, Microsoft; a devDependency of `@msm/tools` only, at the
 *   paired Bedrock version, B1302): each file's schema is found through the package's catalogue
 *   (`schemas/catalog.json`: each document's pack type and pack folder, and the root
 *   `catalog.json`'s file patterns where one folder holds several document types). Its schemas
 *   are draft-07 and name each other by relative path; they are given to Ajv under one base
 *   address so those references resolve. One file they name, `common/expression.schema.json`, is
 *   not in the package: it is taken as any value and listed in {@link SchemaSet.missing}.
 * - **MSM's own** (`packages/targets/<id>/bedrock-schemas/`, from Microsoft's pages, CC BY 4.0):
 *   shaped, shapeless and furnace recipes, `sounds.json` and the `.lang` line rule.
 *
 * A JSON file with neither is a failure: every file the add-on writes must have a schema.
 *
 * @packageDocumentation
 */

import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { posix } from 'node:path';
import Ajv, { type ErrorObject, type ValidateFunction } from 'ajv';

/** The pack a file sits in. */
export type Pack = 'behaviour' | 'resources';

/** Where a schema comes from. */
export type SchemaSource = 'package' | 'msm';

/** A schema chosen for a file. */
export interface SchemaChoice {
  source: SchemaSource;
  /** The schema's path in the package (`bp/blocks/index.schema.json`) or MSM's file name. */
  schema: string;
}

/** What one file's validation found. */
export interface SchemaResult {
  /** The schema used, or `undefined` when the file type has none (a failure). */
  choice?: SchemaChoice;
  /** The errors in words, empty when the file is valid. */
  errors: string[];
}

/** The schemas of one target, ready to validate. */
export interface SchemaSet {
  /** The schema for a JSON file of a pack, or `undefined` when its type has none. */
  choose(pack: Pack, path: string, json: unknown): SchemaChoice | undefined;
  /** Validates a JSON file. */
  validateJson(pack: Pack, path: string, json: unknown): SchemaResult;
  /** Validates a `.lang` file's text by MSM's line rule. */
  validateLang(text: string): SchemaResult;
  /** Files the package's schemas name that the package does not hold (taken as any value). */
  missing: readonly string[];
  /** The package's version. */
  packageVersion: string;
  /** How many places each correction changed (each must be above 0). */
  corrections: ReadonlyMap<SchemaCorrection, number>;
}

/** A document of the package's catalogue (`schemas/catalog.json`). */
interface CatalogDocument {
  folder: string;
  schemaFile: string;
  packType: 'behavior' | 'resource' | 'world';
  packFolder: string;
  title: string;
}

/** An entry of the package's root `catalog.json`. */
interface CatalogPattern {
  fileMatch: string[];
  url: string;
}

/** MSM's own `.lang` line rule (`lang.rule.json`). */
interface LangRule {
  blank: string;
  comment: string;
  entry: string;
  uniqueKeys: boolean;
}

/** The base address the package's schemas are given to Ajv under. */
const PACKAGE_BASE = 'https://bedrock-schemas.msm.invalid/';
/** The base address of MSM's own schemas. */
const MSM_BASE = 'https://msm-schemas.msm.invalid/';

/** MSM's own schema for each recipe type the package lacks, by the file's top-level key. */
export const MSM_RECIPES: Readonly<Record<string, string>> = {
  'minecraft:recipe_furnace': 'recipe_furnace.schema.json',
  'minecraft:recipe_shaped': 'recipe_shaped.schema.json',
  'minecraft:recipe_shapeless': 'recipe_shapeless.schema.json',
};

/** The one recipe type the package's recipe schema describes. */
const PACKAGE_RECIPE = 'minecraft:recipe_brewing_mix';

/** MSM's own schema for the resource pack's `sounds.json`. */
export const MSM_SOUNDS = 'sounds.schema.json';
/** MSM's own `.lang` line rule. */
export const MSM_LANG = 'lang.rule.json';
/** Every file of a target's `bedrock-schemas/` folder that the tool reads. */
export const MSM_SCHEMA_FILES: readonly string[] = [
  ...Object.values(MSM_RECIPES),
  MSM_SOUNDS,
  MSM_LANG,
].sort();

/**
 * Resource pack folders whose documents the package describes only under the behaviour pack's
 * folder of the same name: its animation and animation controller documents say they are used
 * in both packs.
 */
const BOTH_PACKS: readonly string[] = ['animations', 'animation_controllers'];

/** A schema node, as read. */
type Node = Record<string, unknown>;

/** A named correction of one of the package's schemas, applied before it is used. */
export interface SchemaCorrection {
  /** The schemas it changes, by their path in the package (a prefix ends with `/`). */
  schemas: string;
  /** Why, in a sentence: where the package contradicts itself or Microsoft's pages. */
  why: string;
  /** Changes the schema in place; answers how many places it changed (0 means it no longer fits). */
  apply(schema: Node): number;
}

/** Every node of a schema. */
function eachNode(value: unknown, visit: (node: Node) => void): void {
  if (Array.isArray(value)) {
    for (const item of value) eachNode(item, visit);
  } else if (value !== null && typeof value === 'object') {
    visit(value as Node);
    for (const item of Object.values(value)) eachNode(item, visit);
  }
}

/** The named property schemas of a node's `properties`. */
function property(node: Node, name: string): Node | undefined {
  const properties = node.properties as Record<string, Node> | undefined;
  return properties?.[name];
}

/** Three non-negative integers: a format 2 manifest's version. */
const VERSION_ARRAY = {
  type: 'array',
  items: { type: 'integer', minimum: 0 },
  minItems: 3,
  maxItems: 3,
};

/**
 * The package's schemas are made from sampled files, and some contradict their own descriptions
 * or Microsoft's pages (B1314). Each correction is named here and tested to still apply, so an
 * update of the package that fixes one is noticed.
 */
export const PACKAGE_CORRECTIONS: readonly SchemaCorrection[] = [
  {
    schemas: 'rp/texts/languages.schema.json',
    why: 'languages.json is "a simple array of locale codes" by the schema\'s own description and Microsoft\'s pack contents page (["en_US"]); the schema says object.',
    apply(schema) {
      if (schema.type !== 'object') return 0;
      for (const key of Object.keys(schema))
        if (key !== '$schema' && key !== 'title' && key !== 'description') delete schema[key];
      Object.assign(schema, { type: 'array', items: { type: 'string' } });
      return 1;
    },
  },
  {
    schemas: 'rp/textures/flipbook_textures.schema.json',
    why: 'flipbook_textures.json is a list of entries ("Each entry specifies a texture", by the schema\'s own description, and Microsoft\'s texture pack pages); the schema describes one entry as the whole file.',
    apply(schema) {
      if (schema.type !== 'object' || schema.properties === undefined) return 0;
      const entry = { type: 'object', properties: schema.properties };
      delete schema.properties;
      Object.assign(schema, { type: 'array', items: entry });
      return 1;
    },
  },
  {
    schemas: 'rp/manifest/',
    why: 'A format 2 manifest gives module and dependency versions as three numbers (Microsoft\'s pack contents page: "version": [1, 0, 0]); the schema takes only format 3\'s text.',
    apply(schema) {
      let changed = 0;
      for (const list of ['modules', 'dependencies']) {
        const items = property(schema, list)?.items as Node | undefined;
        const version = items === undefined ? undefined : property(items, 'version');
        if (version?.type === 'string') {
          delete version.type;
          version.anyOf = [{ type: 'string' }, VERSION_ARRAY];
          changed++;
        }
      }
      return changed;
    },
  },
  {
    schemas: 'rp/models/',
    why: "Geometry gives pivots, rotations, origins, sizes, UVs and bounds as numbers (Microsoft's geometry pages and every Blockbench model); the schemas type each entry as text only.",
    apply(schema) {
      let changed = 0;
      eachNode(schema, (node) => {
        const items = node.items as Node | undefined;
        if (
          node.type === 'array' &&
          items !== undefined &&
          items.type === 'string' &&
          Object.keys(items).length === 1
        ) {
          items.type = ['number', 'string'];
          changed++;
        }
      });
      return changed;
    },
  },
  {
    schemas: 'bp/loot_tables/loot_loot_function.schema.json',
    why: 'set_data\'s data is "the data value or range" by the schema\'s own description; the schema takes only a range.',
    apply(schema) {
      const data = property(schema, 'data');
      if (data?.type !== 'object') return 0;
      const range = { ...data };
      for (const key of Object.keys(data))
        if (key !== 'title' && key !== 'description') delete data[key];
      data.anyOf = [{ type: 'integer' }, range];
      return 1;
    },
  },
  {
    schemas: 'bp/entities/entity_minecraft_behavior_tempt.schema.json',
    why: 'The items that tempt a mob are a list by the schema\'s own samples (["wheat"]); the schema takes a text or a map.',
    apply(schema) {
      const items = property(schema, 'items');
      const any = items?.anyOf as Node[] | undefined;
      if (any === undefined || any.some((one) => one.type === 'array')) return 0;
      any.push({ type: 'array', items: { type: 'string' } });
      return 1;
    },
  },
  {
    schemas: 'bp/blocks/block_components',
    why: 'A block\'s minecraft:loot is "the path to the loot table" by the schema\'s own description, a text; the schema says object.',
    apply(schema) {
      const loot = property(schema, 'minecraft:loot');
      if (loot?.type !== 'object') return 0;
      loot.type = 'string';
      return 1;
    },
  },
  {
    schemas: 'bp/blocks/block_components.schema.json',
    why: "One collision box as an object is taken by the package's other block components schema and shown by Microsoft's minecraft:collision_box page; this schema takes only a list of boxes.",
    apply(schema) {
      const box = property(schema, 'minecraft:collision_box');
      const any = box?.anyOf as Node[] | undefined;
      if (any === undefined || any.some((one) => one.type === 'object')) return 0;
      any.push({ $ref: './block_bounding_box_data.schema.json' });
      return 1;
    },
  },
];

/** Applies the corrections that name a schema; answers each one's count of changes. */
export function correct(
  schemaPath: string,
  schema: Node,
  counts: Map<SchemaCorrection, number>,
): void {
  for (const correction of PACKAGE_CORRECTIONS) {
    const fits = correction.schemas.endsWith('.json')
      ? schemaPath === correction.schemas
      : schemaPath.startsWith(correction.schemas);
    if (!fits) continue;
    counts.set(correction, (counts.get(correction) ?? 0) + correction.apply(schema));
  }
}

/** The folder holding the package's `schemas/` and catalogues. */
function packageRoot(): string {
  const require = createRequire(import.meta.url);
  return posix.dirname(
    require.resolve('@minecraft/bedrock-schemas/catalog.json').split('\\').join('/'),
  );
}

/** MSM's own schemas folder of a built-in target. */
export function msmSchemaFolder(targetId: string): URL {
  return new URL(`../../packages/targets/${targetId}/bedrock-schemas/`, import.meta.url);
}

/** A `**`/`*` file pattern of the root catalogue as a test on a path. */
function globTest(pattern: string): (path: string) => boolean {
  let source = '';
  for (let i = 0; i < pattern.length; i++) {
    const char = pattern[i] as string;
    if (pattern.startsWith('**/', i)) {
      source += '(?:.*/)?';
      i += 2;
    } else if (char === '*') source += '[^/]*';
    else source += char.replace(/[.+?^${}()|[\]\\]/g, '\\$&');
  }
  const regex = new RegExp(`^${source}$`);
  return (path) => regex.test(path);
}

/** Every relative `$ref` file a schema names. */
function refsOf(value: unknown, out: Set<string>): void {
  if (Array.isArray(value)) {
    for (const item of value) refsOf(item, out);
  } else if (value !== null && typeof value === 'object') {
    for (const [key, item] of Object.entries(value)) {
      if (key === '$ref' && typeof item === 'string') {
        const file = item.split('#')[0] as string;
        if (file !== '') out.add(file);
      } else refsOf(item, out);
    }
  }
}

/** A schema without its own `$id`s (the tool gives each its address). */
function withoutIds(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(withoutIds);
  if (value !== null && typeof value === 'object') {
    return Object.fromEntries(
      Object.entries(value)
        .filter(([key]) => key !== '$id')
        .map(([key, item]) => [key, withoutIds(item)]),
    );
  }
  return value;
}

/** An Ajv error in words. */
function words(error: ErrorObject): string {
  const where = error.instancePath === '' ? 'the file' : error.instancePath;
  const params = error.params as Record<string, unknown>;
  const extra =
    error.keyword === 'additionalProperties'
      ? ` (${String(params.additionalProperty)})`
      : error.keyword === 'enum'
        ? ` (${JSON.stringify(params.allowedValues)})`
        : '';
  return `${where} ${error.message ?? error.keyword}${extra}`;
}

const cache = new Map<string, Promise<SchemaSet>>();

/** The schemas of a built-in target: the package's and MSM's own. */
export function loadSchemas(targetId: string): Promise<SchemaSet> {
  let pending = cache.get(targetId);
  if (pending === undefined) {
    pending = load(targetId);
    cache.set(targetId, pending);
  }
  return pending;
}

async function readJson(path: string | URL): Promise<unknown> {
  return JSON.parse(await readFile(path, 'utf8')) as unknown;
}

async function load(targetId: string): Promise<SchemaSet> {
  const root = packageRoot();
  const packageJson = (await readJson(`${root}/package.json`)) as { version: string };
  const documents = (
    (await readJson(`${root}/schemas/catalog.json`)) as { documents: CatalogDocument[] }
  ).documents;
  const patterns = ((await readJson(`${root}/catalog.json`)) as { schemas: CatalogPattern[] })
    .schemas;
  const testsOf = new Map<string, ((path: string) => boolean)[]>();
  for (const entry of patterns) {
    const schema = entry.url.replace(/^\.\/schemas\//, '');
    testsOf.set(schema, entry.fileMatch.map(globTest));
  }

  const ajv = new Ajv({ strict: false, allErrors: true, validateFormats: false });
  const added = new Set<string>();
  const missing: string[] = [];
  const corrections = new Map<SchemaCorrection, number>();
  const addPackageSchema = async (schema: string): Promise<void> => {
    if (added.has(schema)) return;
    added.add(schema);
    let body: unknown;
    try {
      body = await readJson(`${root}/schemas/${schema}`);
    } catch {
      missing.push(schema);
      ajv.addSchema({}, `${PACKAGE_BASE}${schema}`);
      return;
    }
    const clean = withoutIds(body) as Node;
    correct(schema, clean, corrections);
    ajv.addSchema(clean, `${PACKAGE_BASE}${schema}`);
    const refs = new Set<string>();
    refsOf(body, refs);
    for (const ref of refs)
      await addPackageSchema(posix.normalize(posix.join(posix.dirname(schema), ref)));
  };
  for (const document of documents) {
    await addPackageSchema(`${document.folder}/${document.schemaFile}`);
  }

  const own = msmSchemaFolder(targetId);
  for (const file of [...Object.values(MSM_RECIPES), MSM_SOUNDS]) {
    ajv.addSchema(withoutIds(await readJson(new URL(file, own))) as object, `${MSM_BASE}${file}`);
  }
  const rule = (await readJson(new URL(MSM_LANG, own))) as LangRule;

  const validators = new Map<string, ValidateFunction>();
  const validatorOf = (choice: SchemaChoice): ValidateFunction => {
    const key = `${choice.source === 'package' ? PACKAGE_BASE : MSM_BASE}${choice.schema}`;
    let validate = validators.get(key);
    if (validate === undefined) {
      validate = ajv.getSchema(key);
      if (validate === undefined) throw new Error(`No schema ${key}.`);
      validators.set(key, validate);
    }
    return validate;
  };

  const packType = (pack: Pack): CatalogDocument['packType'] =>
    pack === 'behaviour' ? 'behavior' : 'resource';
  const schemaOf = (document: CatalogDocument): string =>
    `${document.folder}/${document.schemaFile}`;

  const choose = (pack: Pack, path: string, json: unknown): SchemaChoice | undefined => {
    const slash = path.indexOf('/');
    const folder = slash < 0 ? '' : path.slice(0, slash);
    const name = posix.basename(path);
    if (pack === 'resources' && path === 'sounds.json') {
      return { source: 'msm', schema: MSM_SOUNDS };
    }
    if (pack === 'behaviour' && folder === 'recipes') {
      const keys = json !== null && typeof json === 'object' ? Object.keys(json) : [];
      const own = keys.map((key) => MSM_RECIPES[key]).find((file) => file !== undefined);
      if (own !== undefined) return { source: 'msm', schema: own };
      // The package's recipe schema is the brewing mix's alone (A11).
      if (!keys.includes(PACKAGE_RECIPE)) return undefined;
    }
    // `blocks.json` sits at the resource pack's root; the catalogue files its document under
    // `textures` and names the file in its title.
    const titled = documents.find(
      (document) => document.packType === packType(pack) && document.title.includes(`(${name})`),
    );
    if (titled !== undefined && folder === '')
      return { source: 'package', schema: schemaOf(titled) };
    // The texts folder's `languages.json` is the same document in both packs.
    const types =
      folder === 'texts' || (pack === 'resources' && BOTH_PACKS.includes(folder))
        ? ['behavior', 'resource']
        : [packType(pack)];
    const candidates = documents.filter(
      (document) =>
        types.includes(document.packType) &&
        (folder === '' ? document.packFolder === '' : document.packFolder === folder),
    );
    const matching = candidates.filter((document) =>
      (testsOf.get(schemaOf(document)) ?? []).some((test) => test(path)),
    );
    const named = matching.find((document) => {
      const tests = testsOf.get(schemaOf(document)) ?? [];
      return tests.length > 0 && !document.schemaFile.startsWith('index.');
    });
    if (named !== undefined) return { source: 'package', schema: schemaOf(named) };
    if (folder === '' && name === 'manifest.json') {
      const manifest = candidates.find((document) => document.folder.endsWith('/manifest'));
      return manifest === undefined ? undefined : { source: 'package', schema: schemaOf(manifest) };
    }
    const index = candidates.find(
      (document) => document.schemaFile === 'index.schema.json' && document.packFolder !== '',
    );
    if (index === undefined) return undefined;
    // A folder's index covers only the files no named document of the folder claims.
    const claimed = candidates.some(
      (document) =>
        document !== index &&
        (testsOf.get(schemaOf(document)) ?? []).some((test) => test(`x/${name}`)),
    );
    return claimed ? undefined : { source: 'package', schema: schemaOf(index) };
  };

  const entry = new RegExp(rule.entry);
  const comment = new RegExp(rule.comment);
  const blank = new RegExp(rule.blank);

  return {
    packageVersion: packageJson.version,
    missing,
    corrections,
    choose,
    validateJson(pack, path, json) {
      const choice = choose(pack, path, json);
      if (choice === undefined) {
        return {
          errors: [
            `no schema for ${pack === 'behaviour' ? 'a behaviour' : 'a resource'} pack's ${path}`,
          ],
        };
      }
      const validate = validatorOf(choice);
      const ok = validate(json);
      return { choice, errors: ok ? [] : (validate.errors ?? []).map(words) };
    },
    validateLang(text) {
      const errors: string[] = [];
      const keys = new Set<string>();
      const lines = text.replace(/^\uFEFF/, '').split('\n');
      if (lines.at(-1) === '') lines.pop();
      lines.forEach((raw, i) => {
        const line = raw.endsWith('\r') ? raw.slice(0, -1) : raw;
        if (blank.test(line) || comment.test(line)) return;
        const found = entry.exec(line);
        if (found === null) {
          errors.push(`line ${i + 1} is not a key=value entry: ${JSON.stringify(line)}`);
          return;
        }
        const key = found[1] as string;
        if (rule.uniqueKeys && keys.has(key)) errors.push(`line ${i + 1} repeats the key ${key}`);
        keys.add(key);
      });
      return { choice: { source: 'msm', schema: MSM_LANG }, errors };
    },
  };
}
