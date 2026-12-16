/**
 * Scripts in the eject (ADR 0142 D10 as amended after the spike B1000, CS21; B1013): an ejected
 * project with scripts, or with a `run_script` action, carries the runtime's script engine.
 *
 * - `msm/scripting/`: the runtime's `scripting/` sources, copied from
 *   `runtime-sources.generated.ts` (`node tools/sync-runtime-sources/index.ts`) with only the
 *   runtime's package names rewritten to `<package>.msm.scripting` and `<package>.msm.mixin`.
 *   `engine-mod`'s `ScriptingClosureTest` keeps them free of any other runtime class: they reach
 *   the mod through `ScriptServices`.
 * - `msm/ModScriptServices.java`: this mod's `ScriptServices`: its own mod id and logger, its own
 *   scripts (`src/main/resources/msm_scripts/<namespace>/script/**.js`, so neither this mod nor
 *   an installed `msm_runtime` runs the other's scripts), no dev mode; block states, particles,
 *   motion and the tick limiter as the event actions here do them (`particle/ParticleSpecs`,
 *   `TickLimiter`); animations through GeckoLib's `triggerAnim` on the project's own mobs; no HUD
 *   elements, key binds or vehicles, which the eject leaves out (B1014 adds HUD elements and
 *   key binds, reserve B1018 vehicles).
 * - `msm/mixin/`: the seven Mixins that feed script events (`block.place`, `world.explosion`,
 *   `item.crafted`, `item.picked_up`, `player.ate`, `player.advancement`), copied as they are,
 *   in `<mod id>.mixins.json` (the exporter names it in `fabric.mod.json`); no Mixin plugin,
 *   since none of the seven differs between versions.
 * - The mod initialiser installs the services first and registers the script bridges, the bed
 *   events and the `<mod id>:script_data` attachment after the content, as `MsmRuntime` does.
 *
 * The scripts themselves come from the exporter, transpiled to ES5 JavaScript (ADR 0031 D2), as
 * the hidden `scripts` field of the generator's input ({@link EjectedScript}; not yet a member of
 * the plugin API's `JavaProjectInput`).
 *
 * @packageDocumentation
 */

import type { JavaProjectInput } from '@msm/plugin-api';
import { TRIGGERED_CONTROLLER } from './actions';
import { classPath, type GenerationContext, packageOf } from './context';
import { drawnMobClass } from './entities';
import { JavaFile, javaString } from './java';
import { noteParticleSpecs } from './particles';
import { copiedClass, isCopied } from './runtime-copies';
import {
  RUNTIME_MIXIN_PACKAGE,
  RUNTIME_SCRIPTING_PACKAGE,
  RUNTIME_VERSION,
  SCRIPT_MIXIN_SOURCES,
  SCRIPTING_SOURCES,
} from './runtime-sources.generated';

/** One transpiled script the exporter hands over. */
export interface EjectedScript {
  /** `msm/<namespace>/script/<path>.js`, as in a content jar. */
  readonly path: string;
  /** The ES5 JavaScript. */
  readonly contents: string;
}

/** The resource folder of the ejected scripts, beside `assets/` and `data/`. */
export const SCRIPT_RESOURCE_FOLDER = 'msm_scripts';

/** The sub-package of everything copied from the runtime. */
const MSM_PACKAGE = 'msm';

const SCRIPT_PATH = /^msm\/([a-z0-9_.-]+)\/script\/([a-z0-9_.\-/]+\.js)$/;

/** The transpiled scripts of the input (the hidden `scripts` field), checked. */
export function ejectedScripts(input: JavaProjectInput): readonly EjectedScript[] {
  const scripts = (input as JavaProjectInput & { scripts?: readonly EjectedScript[] }).scripts;
  if (scripts === undefined) return [];
  if (!Array.isArray(scripts)) throw new Error('scripts: expected a list');
  for (const script of scripts) {
    if (
      typeof script?.path !== 'string' ||
      typeof script.contents !== 'string' ||
      !SCRIPT_PATH.test(script.path) ||
      script.path.split('/').some((part: string) => part === '.' || part === '..' || part === '')
    ) {
      throw new Error(`scripts: ${String(script?.path)} is not msm/<namespace>/script/<path>.js`);
    }
  }
  return scripts;
}

/** The package of the copied scripting sources. */
export function scriptingPackage(javaPackage: string): string {
  return `${javaPackage}.${MSM_PACKAGE}.scripting`;
}

/** A runtime source with the runtime's package names as this project's. */
function rewrite(text: string, javaPackage: string): string {
  const copied = text
    .replaceAll(RUNTIME_SCRIPTING_PACKAGE, scriptingPackage(javaPackage))
    .replaceAll(RUNTIME_MIXIN_PACKAGE, `${javaPackage}.${MSM_PACKAGE}.mixin`);
  return `// Copied by MCSuperMods from its runtime (msm_runtime ${RUNTIME_VERSION}; MIT licence, see LICENSE-NOTES.md).\n${copied}`;
}

/** The Mixin config's file name, in `src/main/resources/`. */
export function mixinConfigName(modId: string): string {
  return `${modId}.mixins.json`;
}

/**
 * Writes `<mod id>.mixins.json` when a Mixin was copied (`context.mixins`: the script events' and
 * a version's own, ADR 0157 D4), all in `<package>.msm.mixin`.
 */
export function writeMixinConfig(context: GenerationContext): void {
  if (context.mixins.length === 0) return;
  context.files.push({
    path: `src/main/resources/${mixinConfigName(context.input.modId)}`,
    contents: `${JSON.stringify(
      {
        compatibilityLevel: 'JAVA_25',
        injectors: { defaultRequire: 1 },
        minVersion: '0.8',
        mixins: context.mixins,
        package: `${context.input.javaPackage}.${MSM_PACKAGE}.mixin`,
        required: true,
      },
      null,
      2,
    )}\n`,
  });
}

/**
 * Writes the script engine, this mod's services, the script Mixins and their config and the
 * scripts, and returns the initialiser's lines: `before` the registrations (the services) and
 * `after` them (the bridges, as `MsmRuntime.onInitialize` orders them).
 */
export function writeScripting(
  context: GenerationContext,
  scripts: readonly EjectedScript[],
): { before: (file: JavaFile) => string[]; after: (file: JavaFile) => string[] } {
  const { javaPackage } = context.input;
  const msmRoot = `${context.javaRoot}/${MSM_PACKAGE}`;
  for (const [name, text] of Object.entries(SCRIPTING_SOURCES)) {
    context.files.push({
      path: `${msmRoot}/scripting/${name}`,
      contents: rewrite(text, javaPackage),
    });
  }
  // The scripts' calls that differ between versions (ADR 0158 D8): the target's copy of the seam.
  const versioned = context.seams.clientSeams['scripting/VersionedCalls.java'];
  if (versioned === undefined)
    throw new Error('the target has no scripting/VersionedCalls.java seam');
  context.files.push({
    path: `${msmRoot}/scripting/VersionedCalls.java`,
    contents: rewrite(versioned, javaPackage),
  });
  for (const [name, text] of Object.entries(SCRIPT_MIXIN_SOURCES)) {
    context.files.push({ path: `${msmRoot}/mixin/${name}`, contents: rewrite(text, javaPackage) });
    context.mixins.push(name.replace(/\.java$/, ''));
  }
  for (const script of scripts) {
    context.files.push({
      path: `src/main/resources/${SCRIPT_RESOURCE_FOLDER}/${script.path.slice('msm/'.length)}`,
      contents: script.contents,
    });
  }
  // The services share the event actions' particle and tick limiter classes.
  noteParticleSpecs(context);
  context.usesTickLimiter = true;
  context.files.push({
    path: classPath(context, MSM_PACKAGE, 'ModScriptServices'),
    contents: scriptServicesJava(context),
  });
  const scripting = scriptingPackage(javaPackage);
  const servicesClass = `${packageOf(context, MSM_PACKAGE)}.ModScriptServices`;
  return {
    before: (file) => [
      '// What the scripts reach in this mod (ADR 0142 D10): first, before any script class is used.',
      `${file.use(`${scripting}.ScriptServices`)}.install(new ${file.use(servicesClass)}());`,
    ],
    after: (file) => [
      '// Scripts (ADR 0031): bed events, then the script host per server, then the saved script data.',
      `${file.use(`${scripting}.MoreEvents`)}.init();`,
      `${file.use(`${scripting}.ScriptBridges`)}.register();`,
      `${file.use(`${scripting}.ScriptDataAttachment`)}.register();`,
    ],
  };
}

/** `variant` and `setVariant` (Script API 1.9, ADR 0142 D12): the project mobs with `msm:variants`. */
function variantServices(
  context: GenerationContext,
  file: JavaFile,
  optional: string,
  entity: string,
): string[] {
  if (!context.mobShared.has('VariantMob')) {
    return [
      '    /** No mob of this project has msm:variants. */',
      '    @Override',
      `    public ${optional}<String> variant(${entity} entity) {`,
      `        return ${optional}.empty();`,
      '    }',
      '',
      '    @Override',
      `    public boolean setVariant(${entity} entity, String id) {`,
      '        return false;',
      '    }',
      '',
    ];
  }
  const variantMob = file.use(`${context.input.javaPackage}.entity.VariantMob`);
  return [
    '    /** The variant of a project mob with msm:variants (ADR 0142 D12). */',
    '    @Override',
    `    public ${optional}<String> variant(${entity} entity) {`,
    `        return entity instanceof ${variantMob} mob ? ${optional}.of(mob.variantId()) : ${optional}.empty();`,
    '    }',
    '',
    '    /** Sets it: the id, or one at random when null; false for another entity or an unknown id. */',
    '    @Override',
    `    public boolean setVariant(${entity} entity, String id) {`,
    `        return entity instanceof ${variantMob} mob && mob.chooseVariant(id);`,
    '    }',
    '',
  ];
}

/** `playBlockAnimation` (Script API 1.9, ADR 0142 D12): the copied `BlockDisplays`, when the project has it. */
function blockAnimationService(
  context: GenerationContext,
  file: JavaFile,
  serverLevel: string,
  blockPos: string,
): string[] {
  if (!isCopied(context, 'registry/display/BlockDisplays.java')) {
    return [
      '    /** No block of this project shows a display model. */',
      '    @Override',
      `    public boolean playBlockAnimation(${serverLevel} level, ${blockPos} pos, String name) {`,
      '        return false;',
      '    }',
      '',
    ];
  }
  const displays = file.use(copiedClass(context, 'registry/display/BlockDisplays.java'));
  return [
    "    /** The display model's animation, once, for the players tracking the block (ADR 0142 D4, D12). */",
    '    @Override',
    `    public boolean playBlockAnimation(${serverLevel} level, ${blockPos} pos, String name) {`,
    `        return ${displays}.playAnimation(level, pos, name);`,
    '    }',
    '',
  ];
}

/** `msm/ModScriptServices.java`. */
/**
 * `slotRole` (Script API 1.9; B1014b), as the runtime's `RuntimeScriptServices.slotRole`: a
 * machine's inputs, fuel and outputs by its `MachineLayout`; every slot of a container is storage.
 */
function slotRoleService(
  context: GenerationContext,
  file: JavaFile,
  optional: string,
  blockEntity: string,
): string[] {
  const has = (name: string): boolean =>
    context.files.some((generated) => generated.path === classPath(context, 'block', name));
  const machines = has('MachineBlockEntity');
  const containers = has('StorageBlockEntity');
  const body: string[] = [];
  if (machines) {
    const machine = file.use(`${packageOf(context, 'block')}.MachineBlockEntity`);
    const layout = file.use(`${packageOf(context, 'block')}.MachineLayout`);
    body.push(
      `        if (entity instanceof ${machine} machine) {`,
      `            ${layout} layout = machine.layout();`,
      `            return layout.isInput(slot) ? ${optional}.of("input")`,
      `                    : slot == layout.fuelSlot() ? ${optional}.of("fuel")`,
      `                    : layout.isOutput(slot) ? ${optional}.of("output")`,
      `                    : ${optional}.empty();`,
      '        }',
    );
  }
  body.push(
    containers
      ? `        return entity instanceof ${file.use(`${packageOf(context, 'block')}.StorageBlockEntity`)} ? ${optional}.of("storage") : ${optional}.empty();`
      : `        return ${optional}.empty();`,
  );
  return [
    machines || containers
      ? "    /** A machine's inputs, fuel and outputs by its {@code MachineLayout}; every slot of a container is storage. */"
      : '    /** This project has no containers or machines of its own: vanilla blocks answer by their own slots. */',
    '    @Override',
    `    public ${optional}<String> slotRole(${blockEntity} entity, int slot) {`,
    ...body,
    '    }',
  ];
}

function scriptServicesJava(context: GenerationContext): string {
  const { javaPackage, modClassName } = context.input;
  const file = new JavaFile(packageOf(context, MSM_PACKAGE), 'the project (its scripts)');
  const services = file.use(`${scriptingPackage(javaPackage)}.ScriptServices`);
  const mod = file.use(`${javaPackage}.${modClassName}`);
  const specs = file.use(`${javaPackage}.particle.ParticleSpecs`);
  const tickLimiter = file.use(`${javaPackage}.TickLimiter`);
  const logger = file.use('org.slf4j.Logger');
  const loggerFactory = file.use('org.slf4j.LoggerFactory');
  const list = file.use('java.util.List');
  const map = file.use('java.util.Map');
  const optional = file.use('java.util.Optional');
  const concurrentMap = file.use('java.util.concurrent.ConcurrentHashMap');
  const files = file.use('java.nio.file.Files');
  const fabricLoader = file.use('net.fabricmc.loader.api.FabricLoader');
  const jsonElement = file.use('com.google.gson.JsonElement');
  const dataResult = file.use('com.mojang.serialization.DataResult');
  const jsonOps = file.use('com.mojang.serialization.JsonOps');
  const syntax = file.use('com.mojang.brigadier.exceptions.CommandSyntaxException');
  const stateParser = file.use('net.minecraft.commands.arguments.blocks.BlockStateParser');
  const registries = file.use('net.minecraft.core.registries.BuiltInRegistries');
  const particleOptions = file.use('net.minecraft.core.particles.ParticleOptions');
  const identifier = file.use('net.minecraft.resources.Identifier');
  const serverLevel = file.use('net.minecraft.server.level.ServerLevel');
  const serverPlayer = file.use('net.minecraft.server.level.ServerPlayer');
  const entity = file.use('net.minecraft.world.entity.Entity');
  const blockState = file.use('net.minecraft.world.level.block.state.BlockState');
  const blockPos = file.use('net.minecraft.core.BlockPos');
  const blockEntity = file.use('net.minecraft.world.level.block.entity.BlockEntity');
  const vec3 = file.use('net.minecraft.world.phys.Vec3');
  const animated = [...new Set(context.input.entities.map((e) => e.id))].sort();
  const drawn = context.seams.mobRenderer === 'runtime';
  const animation =
    drawn && animated.length > 0
      ? (() => {
          // ADR 0157 D5: mobs drawn by the runtime's renderer play through their synched animation value.
          const set = file.use('java.util.Set');
          const mob = file.use(drawnMobClass(context));
          return {
            field: [
              '',
              "    /** The project's mobs, which play animations through their synched animation value (as their play_animation actions do). */",
              `    private static final ${set}<${identifier}> ANIMATED = ${set}.of(`,
              ...animated.map(
                (id, i) =>
                  `            ${identifier}.parse(${javaString(id)})${i === animated.length - 1 ? ');' : ','}`,
              ),
            ],
            body: [
              `        if (entity instanceof ${mob} drawn && ANIMATED.contains(${registries}.ENTITY_TYPE.getKey(entity.getType()))) {`,
              `            drawn.triggerAnim(controller == null ? ${javaString(TRIGGERED_CONTROLLER)} : controller, name);`,
              '        }',
            ],
          };
        })()
      : context.input.geckolib && animated.length > 0
        ? (() => {
            const set = file.use('java.util.Set');
            const geo = file.use('com.geckolib.animatable.GeoEntity');
            return {
              field: [
                '',
                "    /** The project's mobs, which play animations through GeckoLib (as their play_animation actions do). */",
                `    private static final ${set}<${identifier}> ANIMATED = ${set}.of(`,
                ...animated.map(
                  (id, i) =>
                    `            ${identifier}.parse(${javaString(id)})${i === animated.length - 1 ? ');' : ','}`,
                ),
              ],
              body: [
                `        if (entity instanceof ${geo} geo && ANIMATED.contains(${registries}.ENTITY_TYPE.getKey(entity.getType()))) {`,
                `            geo.triggerAnim(controller == null ? ${javaString(TRIGGERED_CONTROLLER)} : controller, name);`,
                '        }',
              ],
            };
          })()
        : {
            field: [],
            body: ['        // The project has no animated mobs: nothing plays animations here.'],
          };
  const lines = [
    '/**',
    " * What the copied script engine ({@code msm/scripting/}) reaches in this mod (ADR 0142 D10): this mod's id and",
    ` * logger, its scripts in {@code ${SCRIPT_RESOURCE_FOLDER}/}, and the block states, particles, motion, animations and`,
    ' * tick limiter the event actions use. There are no HUD elements, key binds or vehicles in this project, so those',
    " * members do nothing (in MCSuperMods they are the runtime's, which an exported Fabric mod jar has).",
    ' */',
    `public final class ModScriptServices implements ${services} {`,
    `    private static final ${logger} LOGGER = ${loggerFactory}.getLogger(${mod}.MOD_ID);`,
    `    private static final ${map}<String, ${optional}<${blockState}>> STATES = new ${concurrentMap}<>();`,
    "    /** The largest speed per axis a script sets, in blocks per tick (the launch action's). */",
    '    private static final double MOTION_LIMIT = 10.0;',
    ...animation.field,
    '',
    '    @Override',
    '    public String modId() {',
    `        return ${mod}.MOD_ID;`,
    '    }',
    '',
    '    @Override',
    `    public ${logger} log() {`,
    '        return LOGGER;',
    '    }',
    '',
    '    /** The MCSuperMods runtime version the script engine was copied from ({@code msm.runtime.version}). */',
    '    @Override',
    '    public String runtimeVersion() {',
    `        return ${javaString(RUNTIME_VERSION)};`,
    '    }',
    '',
    `    /** This mod's {@code ${SCRIPT_RESOURCE_FOLDER}/} folder: {@code <namespace>/script/**.js}. */`,
    '    @Override',
    `    public ${list}<ScriptRoot> scriptRoots() {`,
    `        return ${fabricLoader}.getInstance().getModContainer(${mod}.MOD_ID)`,
    `                .flatMap(mod -> mod.findPath(${javaString(SCRIPT_RESOURCE_FOLDER)}))`,
    `                .filter(${files}::isDirectory)`,
    `                .map(folder -> ${list}.of(new ScriptRoot(${mod}.MOD_ID, folder, ${javaString(SCRIPT_RESOURCE_FOLDER)})))`,
    `                .orElse(${list}.of());`,
    '    }',
    '',
    '    /** No dev mode outside MCSuperMods. */',
    '    @Override',
    `    public ${optional}<DevOverlay> devOverlay() {`,
    `        return ${optional}.empty();`,
    '    }',
    '',
    '    /** A block state string, as the set_block_state action reads it; cached. */',
    '    @Override',
    `    public ${optional}<${blockState}> parseState(String text) {`,
    '        return STATES.computeIfAbsent(text, s -> {',
    '            try {',
    `                return ${optional}.of(${stateParser}.parseForBlock(${registries}.BLOCK, s, false).blockState());`,
    `            } catch (${syntax} e) {`,
    `                return ${optional}.empty();`,
    '            }',
    '        });',
    '    }',
    '',
    '    @Override',
    `    public ${dataResult}<${particleOptions}> particle(${serverLevel} level, ${jsonElement} options) {`,
    `        ${dataResult}<${specs}.Spec> parsed = ${specs}.Spec.CODEC.parse(${jsonOps}.INSTANCE, options);`,
    '        if (parsed.isError()) {',
    `            String message = "particle: " + parsed.error().map(${dataResult}.Error::message).orElse("");`,
    `            return ${dataResult}.error(() -> message);`,
    '        }',
    '        return decode(level, parsed.getOrThrow());',
    '    }',
    '',
    '    @Override',
    `    public ${dataResult}<${particleOptions}> particle(${serverLevel} level, ${identifier} type) {`,
    `        return decode(level, ${specs}.Spec.of(type));`,
    '    }',
    '',
    `    private static ${dataResult}<${particleOptions}> decode(${serverLevel} level, ${specs}.Spec spec) {`,
    `        ${dataResult}<${particleOptions}> decoded = ${specs}.decode(spec, level.registryAccess());`,
    '        if (decoded.isError()) {',
    `            String message = "particle " + spec.describe() + ": " + decoded.error().map(${dataResult}.Error::message).orElse("");`,
    `            return ${dataResult}.error(() -> message);`,
    '        }',
    '        return decoded;',
    '    }',
    '',
    '    @Override',
    '    public int maxParticleCount() {',
    `        return ${specs}.MAX_COUNT;`,
    '    }',
    '',
    '    @Override',
    `    public void sendParticles(${serverLevel} level, ${particleOptions} particle, ${vec3} at, int count, double spread, double speed,`,
    `            ${optional}<${vec3}> motion, boolean force) {`,
    `        ${specs}.send(level, particle, at, count, spread, speed, motion, force);`,
    '    }',
    '',
    '    private static double clamp(double value) {',
    '        return Double.isFinite(value) ? Math.max(-MOTION_LIMIT, Math.min(MOTION_LIMIT, value)) : 0.0;',
    '    }',
    '',
    '    /** Replaces the velocity and has the game send it to the clients, as the launch action does. */',
    '    @Override',
    `    public void setVelocity(${entity} entity, double x, double y, double z) {`,
    '        entity.setDeltaMovement(clamp(x), clamp(y), clamp(z));',
    '        entity.syncVelocity = true;',
    '        entity.needsSync = true;',
    '    }',
    '',
    '    @Override',
    `    public void addVelocity(${entity} entity, double x, double y, double z) {`,
    `        ${vec3} current = entity.getDeltaMovement();`,
    '        setVelocity(entity, current.x + x, current.y + y, current.z + z);',
    '    }',
    '',
    '    @Override',
    `    public void playAnimation(${entity} entity, String controller, String name) {`,
    ...animation.body,
    '    }',
    '',
    '    @Override',
    `    public boolean allowTick(${serverLevel} level) {`,
    `        return ${tickLimiter}.tryFire(level);`,
    '    }',
    '',
    ...variantServices(context, file, optional, entity),
    ...blockAnimationService(context, file, serverLevel, blockPos),
    ...slotRoleService(context, file, optional, blockEntity),
    '',
    '    /** HUD elements are not in this project. */',
    '    @Override',
    `    public boolean showHud(${serverPlayer} player, ${identifier} id) {`,
    '        return false;',
    '    }',
    '',
    '    @Override',
    `    public boolean hideHud(${serverPlayer} player, ${identifier} id) {`,
    '        return false;',
    '    }',
    '',
    '    @Override',
    `    public boolean setHud(${serverPlayer} player, ${identifier} id, double value) {`,
    '        return false;',
    '    }',
    '',
    '    @Override',
    `    public boolean setHud(${serverPlayer} player, ${identifier} id, String value) {`,
    '        return false;',
    '    }',
    '',
    '    /** Key binds and vehicles are not in this project, so no key or vehicle event fires. */',
    '    @Override',
    '    public void listen(Listener listener) {}',
    '',
    '    @Override',
    `    public ${optional}<Vehicle> vehicle(${entity} entity) {`,
    `        return ${optional}.empty();`,
    '    }',
    '}',
  ];
  return file.render(lines);
}
