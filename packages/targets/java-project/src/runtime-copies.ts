/**
 * Runtime classes copied into the eject (ADR 0142 D10 as amended; B1014): the client batch's
 * classes, from `runtime-client-sources.generated.ts`, and their version seams, from the target's
 * `JavaSeams.clientSeams` (both written by `node tools/sync-runtime-sources/index.ts`, ADR 0157
 * D4), written under `<package>/msm/` at their path under the runtime's package.
 *
 * A copy keeps the runtime's text but for:
 *
 * - its package names: `dev.mcsupermods.runtime.` becomes `<package>.msm.`;
 * - the classes the eject has its own of ({@link CopyOptions.classes}): the runtime's fully
 *   qualified name becomes the eject's, and a different simple name is renamed throughout;
 * - its deliberate differences ({@link CopyOptions.edits}): exact text of the runtime's source and
 *   its replacement, each of which must be found (so a change in the runtime fails generation and
 *   its tests rather than ejecting stale code);
 * - the runtime's mod id `msm_runtime`, which becomes the ejected mod's, so its payloads, menu
 *   type, translation keys and Mixin config are its own and no ejected file claims `msm_runtime:`.
 *
 * Two small stand-ins hold what the copies name of classes the eject does not copy: `msm/MsmRuntime`
 * (the mod id and logger) and `msm/components/ItemComponents` (the held hand and vanilla
 * component passthrough codec of `ClientComponents`).
 *
 * @packageDocumentation
 */

import { classPath, type GenerationContext } from './context';
import { JavaFile, javaString } from './java';
import { RUNTIME_CLIENT_SOURCES, RUNTIME_PACKAGE } from './runtime-client-sources.generated';
import { RUNTIME_VERSION } from './runtime-sources.generated';

/** The sub-package of everything copied from the runtime (shared with the script engine). */
export const COPY_PACKAGE = 'msm';

/** How one runtime class is copied. */
export interface CopyOptions {
  /** Runtime class (fully qualified) to the eject's own class (fully qualified). */
  readonly classes?: Readonly<Record<string, string>>;
  /**
   * Exact runtime text and its replacement, applied in order before the renames; a third element
   * `'all'` replaces every occurrence, else the text must occur once.
   */
  readonly edits?: readonly (readonly [string, string] | readonly [string, string, 'all'])[];
  /**
   * Runs of the runtime's text cut out, applied before the edits: from `start` (which must occur
   * once) through the first `end` after it, replaced by `to`.
   */
  readonly cuts?: readonly { readonly start: string; readonly end: string; readonly to: string }[];
}

/** The package a copied class is in: `<package>.msm.<path>`. */
export function copiedPackage(context: GenerationContext, subPackage: string): string {
  return `${context.input.javaPackage}.${COPY_PACKAGE}${subPackage === '' ? '' : `.${subPackage}`}`;
}

/** The fully qualified eject name of the runtime class at `path` (`client/portal/PortalClient.java`). */
export function copiedClass(context: GenerationContext, path: string): string {
  return `${copiedPackage(context, '')}.${path.replace(/\.java$/, '').replaceAll('/', '.')}`;
}

/** The copies written so far in this generation (by path). */
const WRITTEN = new WeakMap<GenerationContext, Set<string>>();

function writtenOf(context: GenerationContext): Set<string> {
  let set = WRITTEN.get(context);
  if (set === undefined) {
    set = new Set();
    WRITTEN.set(context, set);
  }
  return set;
}

/** Whether `path` was copied in this generation. */
export function isCopied(context: GenerationContext, path: string): boolean {
  return writtenOf(context).has(path);
}

/** Records `path` as written in this generation (a generated class among the copies). */
export function markCopied(context: GenerationContext, path: string): void {
  writtenOf(context).add(path);
}

/**
 * The runtime's text of `path`, with the copy rules applied (pure; for the tests too). A path
 * that is no version-free source is looked up in `clientSeams`, the target's copies of the
 * runtime's version seams.
 */
export function copiedText(
  path: string,
  javaPackage: string,
  modId: string,
  options: CopyOptions = {},
  clientSeams: Readonly<Record<string, string>> = {},
): string {
  let text = RUNTIME_CLIENT_SOURCES[path] ?? clientSeams[path];
  if (text === undefined) throw new Error(`no runtime source ${path} to copy`);
  for (const cut of options.cuts ?? []) {
    const begin = text.indexOf(cut.start);
    if (begin < 0)
      throw new Error(`${path}: the runtime no longer has ${JSON.stringify(cut.start)}`);
    if (text.indexOf(cut.start, begin + 1) >= 0) {
      throw new Error(`${path}: ${JSON.stringify(cut.start)} occurs more than once`);
    }
    const stop = text.indexOf(cut.end, begin + cut.start.length);
    if (stop < 0)
      throw new Error(`${path}: no ${JSON.stringify(cut.end)} after ${JSON.stringify(cut.start)}`);
    text = text.slice(0, begin) + cut.to + text.slice(stop + cut.end.length);
  }
  for (const edit of options.edits ?? []) {
    const [from, to, all] = edit;
    const count = text.split(from).length - 1;
    if (count === 0) throw new Error(`${path}: the runtime no longer has ${JSON.stringify(from)}`);
    if (all === 'all') text = text.replaceAll(from, to);
    else if (count > 1) throw new Error(`${path}: ${JSON.stringify(from)} occurs ${count} times`);
    else text = text.replace(from, () => to);
  }
  for (const [runtime, ejected] of Object.entries(options.classes ?? {})) {
    if (!text.includes(runtime)) throw new Error(`${path}: names no ${runtime}`);
    text = text.replaceAll(`import ${runtime};`, `import ${ejected};`).replaceAll(runtime, ejected);
    const from = runtime.slice(runtime.lastIndexOf('.') + 1);
    const to = ejected.slice(ejected.lastIndexOf('.') + 1);
    if (from !== to) text = text.replace(new RegExp(`\\b${from}\\b`, 'g'), to);
  }
  text = text
    .replaceAll(`${RUNTIME_PACKAGE}.`, `${javaPackage}.${COPY_PACKAGE}.`)
    .replace(/\bmsm_runtime\b/g, modId);
  // An import of a class in the file's own package (an eject class moved beside it) is dropped.
  const own = /^package ([\w.]+);$/m.exec(text)?.[1];
  if (own !== undefined) {
    text = text.replace(
      new RegExp(`^import ${own.replaceAll('.', '\\.')}\\.[A-Z]\\w*;\\n`, 'gm'),
      '',
    );
  }
  return `// Copied by MCSuperMods from its runtime (msm_runtime ${RUNTIME_VERSION}; MIT licence, see LICENSE-NOTES.md).\n${text}`;
}

/** An import of one of the runtime's loader seams (`platform/`), whose Fabric copy the eject carries. */
const PLATFORM_IMPORT = new RegExp(
  `^import ${RUNTIME_PACKAGE.replaceAll('.', '\\.')}\\.platform\\.(\\w+);$`,
  'gm',
);

/** Writes the copy of the runtime class at `path` once; returns its fully qualified eject name. */
export function copyRuntime(
  context: GenerationContext,
  path: string,
  options: CopyOptions = {},
): string {
  const written = writtenOf(context);
  if (!written.has(path)) {
    written.add(path);
    context.files.push({
      path: `${context.javaRoot}/${COPY_PACKAGE}/${path}`,
      contents: copiedText(
        path,
        context.input.javaPackage,
        context.input.modId,
        options,
        context.seams.clientSeams,
      ),
    });
    // The runtime's loader seams a copy imports (ADR 0159 D2): its Fabric ones, copied with it.
    const source = RUNTIME_CLIENT_SOURCES[path] ?? context.seams.clientSeams[path] ?? '';
    for (const match of source.matchAll(PLATFORM_IMPORT)) {
      copyRuntime(context, `platform/${match[1]}.java`);
    }
  }
  return copiedClass(context, path);
}

/** Writes `msm/MsmRuntime.java` once: the mod id and logger the copies name. */
export function writeRuntimeStandIn(context: GenerationContext): string {
  const written = writtenOf(context);
  const fqcn = `${copiedPackage(context, '')}.MsmRuntime`;
  if (written.has('MsmRuntime.java')) return fqcn;
  written.add('MsmRuntime.java');
  const { javaPackage, modClassName } = context.input;
  const file = new JavaFile(copiedPackage(context, ''), 'the project');
  const mod = file.use(`${javaPackage}.${modClassName}`);
  const logger = file.use('org.slf4j.Logger');
  const loggerFactory = file.use('org.slf4j.LoggerFactory');
  context.files.push({
    path: classPath(context, COPY_PACKAGE, 'MsmRuntime'),
    contents: file.render([
      '/**',
      " * What the classes copied from MCSuperMods' runtime ({@code msm/}) name of it: this mod's id, under which their",
      ' * payloads, menu types and logs go, and its logger.',
      ' */',
      'public final class MsmRuntime {',
      `    public static final String MOD_ID = ${mod}.MOD_ID;`,
      `    public static final ${logger} LOGGER = ${loggerFactory}.getLogger(MOD_ID);`,
      '',
      '    private MsmRuntime() {}',
      '}',
    ]),
  });
  return fqcn;
}

/**
 * Writes `msm/components/ItemComponents.java` once: the two members of the runtime's item
 * components `ClientComponents` names (the held hand of `msm:held_particles`, and the vanilla
 * component passthrough of a held item's `components`).
 */
export function writeItemComponentsStandIn(context: GenerationContext): void {
  const written = writtenOf(context);
  if (written.has('components/ItemComponents.java')) return;
  written.add('components/ItemComponents.java');
  const file = new JavaFile(copiedPackage(context, 'components'), 'the project');
  const codecs = file.use(`${copiedPackage(context, 'loader')}.MsmCodecs`);
  const codec = file.use('com.mojang.serialization.Codec');
  const dynamic = file.use('com.mojang.serialization.Dynamic');
  const jsonOps = file.use('com.mojang.serialization.JsonOps');
  const jsonElement = file.use('com.google.gson.JsonElement');
  const identifier = file.use('net.minecraft.resources.Identifier');
  const map = file.use('java.util.Map');
  const linked = file.use('java.util.LinkedHashMap');
  const collections = file.use('java.util.Collections');
  const locale = file.use('java.util.Locale');
  context.files.push({
    path: classPath(context, `${COPY_PACKAGE}.components`, 'ItemComponents'),
    contents: file.render([
      "/** The members of the runtime's {@code ItemComponents} that {@link ClientComponents} names (ADR 0142). */",
      'public final class ItemComponents {',
      '    private ItemComponents() {}',
      '',
      '    /**',
      '     * {@code msm:components} (ADR 0044 D1): vanilla data component ids to their vanilla JSON, decoded with the',
      "     * component's own Codec where the item is made.",
      '     */',
      `    public static final ${codec}<${map}<${identifier}, ${jsonElement}>> VANILLA_CODEC = ${codec}.unboundedMap(${codecs}.ID, ${codec}.PASSTHROUGH).xmap(`,
      '            m -> {',
      `                ${map}<${identifier}, ${jsonElement}> out = new ${linked}<>();`,
      `                m.forEach((k, v) -> out.put(k, v.convert(${jsonOps}.INSTANCE).getValue()));`,
      `                return ${collections}.unmodifiableMap(out);`,
      '            },',
      '            m -> {',
      `                ${map}<${identifier}, ${dynamic}<?>> out = new ${linked}<>();`,
      `                m.forEach((k, v) -> out.put(k, new ${dynamic}<>(${jsonOps}.INSTANCE, v)));`,
      '                return out;',
      '            });',
      '',
      '    /** The hand a held item fires in ({@code HeldHand}). */',
      '    public enum HeldHand {',
      '        MAIN, OFF, EITHER;',
      '',
      '        public String serialName() {',
      `            return name().toLowerCase(${locale}.ROOT);`,
      '        }',
      '',
      `        public static final ${codec}<HeldHand> CODEC = ${codecs}.named("hand", values(), HeldHand::serialName);`,
      '    }',
      '}',
    ]),
  });
}

/**
 * A Java expression decoding `value` (a definition's JSON) with the copied `codec` at start-up:
 * `ClientData.decode(<codec>, "<json>", "<where>")`. The eject keeps a component's JSON as written
 * and decodes it with the runtime's own closed Codec, so it reads exactly as the runtime does.
 */
export function decodeExpression(
  context: GenerationContext,
  file: JavaFile,
  codec: string,
  value: unknown,
  where: string,
): string {
  const data = writeClientData(context);
  return `${file.use(data)}.decode(${codec}, ${javaString(JSON.stringify(value))}, ${javaString(where)})`;
}

/** Writes `msm/ClientData.java` once. */
function writeClientData(context: GenerationContext): string {
  const written = writtenOf(context);
  const fqcn = `${copiedPackage(context, '')}.ClientData`;
  if (written.has('ClientData.java')) return fqcn;
  written.add('ClientData.java');
  const file = new JavaFile(copiedPackage(context, ''), 'the project');
  const codec = file.use('com.mojang.serialization.Codec');
  const jsonOps = file.use('com.mojang.serialization.JsonOps');
  const jsonParser = file.use('com.google.gson.JsonParser');
  context.files.push({
    path: classPath(context, COPY_PACKAGE, 'ClientData'),
    contents: file.render([
      '/**',
      ' * Decodes a component of a definition, kept as the JSON it was written in, with the closed Codec copied from',
      " * MCSuperMods' runtime ({@code msm/components/ClientComponents}), so it reads exactly as the runtime reads it.",
      ' */',
      'public final class ClientData {',
      '    private ClientData() {}',
      '',
      '    /** {@code json} decoded with {@code codec}; a broken value stops the start with {@code where} named. */',
      `    public static <T> T decode(${codec}<T> codec, String json, String where) {`,
      `        return codec.parse(${jsonOps}.INSTANCE, ${jsonParser}.parseString(json))`,
      '                .getOrThrow(message -> new IllegalStateException(where + ": " + message));',
      '    }',
      '}',
    ]),
  });
  return fqcn;
}

/**
 * Writes the copied `ClientComponents` with what it needs (`MsmCodecs`, the item components
 * stand-in and the event actions' `ParticleSpecs`); returns its fully qualified name.
 */
export function copyClientComponents(context: GenerationContext, noteSpecs: () => void): string {
  noteSpecs();
  copyRuntime(context, 'loader/MsmCodecs.java');
  writeItemComponentsStandIn(context);
  return copyRuntime(context, 'components/ClientComponents.java', {
    classes: {
      [`${RUNTIME_PACKAGE}.events.ParticleSpecs`]: `${context.input.javaPackage}.particle.ParticleSpecs`,
    },
  });
}
