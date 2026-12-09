/**
 * The files a rule book lowers for the hosts without MSM's Fabric mod (ADR 0144 A2, A3), all on
 * the `msm` layer under `msm/<book ns>/paper/rules/`, which the Fabric jar, the eject, the
 * vanilla packs and Play leave out (ADR 0134 D10, `isPaperOnlyFile`) and the Paper and data pack
 * exporters read (`applyNoModRules`):
 *
 * - the sidecar `<book path>.json`: each rule's route on each host, and the hook tags whose
 *   signal function the run functions stand in for;
 * - the data pack files `datapack/<data pack path>`: the run functions (`language:
 *   'mcfunction'`), and, when a rule keeps a score of its own, the book's load function with its
 *   `minecraft:load` tag entry (`merge: 'tag'`); on the one book that hosts the four player
 *   triggers of ADR 0144 A9, also the tick function with its `minecraft:tick` tag entry;
 * - the Paper script `script/<book path>.ts` (`language: 'typescript'`), as the book's own
 *   script is.
 *
 * The compiler writes them into the expanded copy of the book at {@link RULES_OVERLAY_FIELD}
 * (`compile/overlay.ts`); lowering only turns that into files, so this module holds no compiler.
 */
import type { Json, JsonObject, OutputFile, TargetFacts } from '@msm/plugin-api';

/**
 * The field of an expanded rule book's copy that holds what the hosts without the mod get. It is
 * written by the expander only, never saved, and hidden in the editor (`hiddenPaths`).
 */
export const RULES_OVERLAY_FIELD = 'generated_overlay';

/** The schema of function tag files, shared with the games kinds' empty tags. */
export const FUNCTION_TAG_SCHEMA = 'tag:function';

/** The overlay on an expanded book's copy, read defensively. */
export interface GeneratedOverlay {
  readonly functions: ReadonlyMap<string, readonly string[]>;
  readonly load?: string;
  readonly tick?: string;
  readonly objective: readonly string[];
  readonly bossbar: readonly string[];
  readonly script?: readonly string[];
  readonly sidecar?: JsonObject;
}

const isObject = (value: Json | undefined): value is JsonObject =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const lines = (value: Json | undefined): string[] | undefined =>
  Array.isArray(value) && value.every((line) => typeof line === 'string')
    ? (value as string[])
    : undefined;

const FUNCTION_ID = /^[a-z0-9_.-]+:[a-z0-9_.-]+(\/[a-z0-9_.-]+)*$/;

/** A function id that is safe as a file path. */
const safeId = (id: string): boolean =>
  FUNCTION_ID.test(id) &&
  !id
    .slice(id.indexOf(':') + 1)
    .split('/')
    .some((segment) => segment === '.' || segment === '..');

/** The overlay on an expanded book's copy, or undefined. */
export function generatedOverlay(data: Json): GeneratedOverlay | undefined {
  if (!isObject(data)) return undefined;
  const field = data[RULES_OVERLAY_FIELD];
  if (!isObject(field)) return undefined;
  const functions = new Map<string, readonly string[]>();
  for (const [id, value] of Object.entries(isObject(field.functions) ? field.functions : {})) {
    const text = lines(value);
    if (text !== undefined && safeId(id)) functions.set(id, text);
  }
  const names = isObject(field.names) ? field.names : {};
  const script = lines(field.script);
  // A tagged function is one of the overlay's own.
  const own = (id: Json | undefined): string | undefined =>
    typeof id === 'string' && functions.has(id) ? id : undefined;
  const load = own(field.load);
  const tick = own(field.tick);
  return {
    functions,
    ...(load === undefined ? {} : { load }),
    ...(tick === undefined ? {} : { tick }),
    objective: lines(names.objective) ?? [],
    bossbar: lines(names.bossbar) ?? [],
    ...(script === undefined || script.length === 0 ? {} : { script }),
    ...(isObject(field.sidecar) ? { sidecar: field.sidecar } : {}),
  };
}

/** The folder of a book namespace's overlay: `msm/<ns>/paper/rules`. */
export const rulesOverlayFolder = (namespace: string): string => `msm/${namespace}/paper/rules`;

/**
 * The overlay's files for one book's copy; none without `generated_overlay`.
 *
 * @param data - The (expanded) book's data.
 * @param namespace - The book's namespace, already checked as a safe one.
 * @param path - The book's path, already checked.
 * @param target - The target supplying the function and tag folders.
 */
export function lowerOverlay(
  data: Json,
  namespace: string,
  path: string,
  target: TargetFacts,
): OutputFile[] {
  const overlay = generatedOverlay(data);
  if (overlay === undefined) return [];
  const folder = rulesOverlayFolder(namespace);
  const encoder = new TextEncoder();
  const text = (value: readonly string[]): Uint8Array => encoder.encode(`${value.join('\n')}\n`);
  const files: OutputFile[] = [];
  if (overlay.sidecar !== undefined) {
    files.push({ path: `${folder}/${path}.json`, contents: overlay.sidecar, layer: 'msm' });
  }
  if (overlay.script !== undefined) {
    // The content jar and the eject leave Paper-only files out before they gather scripts
    // (B1102), so this script reaches only the Paper plugin.
    files.push({
      path: `${folder}/script/${path}.ts`,
      contents: text(overlay.script),
      layer: 'msm',
      language: 'typescript',
    });
  }
  const { function: functionFolder, tags } = target.folders.data;
  for (const id of [...overlay.functions.keys()].sort()) {
    const colon = id.indexOf(':');
    files.push({
      path: `${folder}/datapack/data/${id.slice(0, colon)}/${functionFolder}/${id.slice(colon + 1)}.mcfunction`,
      contents: text(overlay.functions.get(id) ?? []),
      layer: 'msm',
      language: 'mcfunction',
    });
  }
  for (const name of ['load', 'tick'] as const) {
    const id = overlay[name];
    if (id === undefined) continue;
    files.push({
      path: `${folder}/datapack/data/minecraft/${tags}/${functionFolder}/${name}.json`,
      contents: { values: [id] },
      layer: 'msm',
      schema: FUNCTION_TAG_SCHEMA,
      merge: 'tag',
    });
  }
  return files;
}
