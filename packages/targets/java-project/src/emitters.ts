/**
 * Particle emitters in the eject (ADR 0142 D8 as amended after B1000 CS20; B1014b): a mob's
 * `msm:particles`, an item's `msm:held_particles` and a throwable's `trail`, spawned on the client
 * by the runtime's own `client/emitter/EmitterClient` and `EmitterMath`, copied under `msm/`
 * (`runtime-copies.ts`).
 *
 * The runtime's `EmitterClient` finds its sources in the runtime's definitions; the copy finds
 * them in a generated `msm/client/emitter/EmitterSources` that holds this project's emitters,
 * kept as their JSON and decoded at client start with the copied closed Codecs
 * (`ClientComponents.EntityParticles`, `HeldParticles`, `Emitter`), so they read exactly as the
 * runtime reads them. Everything else of the copy (the cap of 250 a tick with the nearest
 * sources first, the bone and hand places, the counts) is the runtime's text. On a target with
 * GeckoLib the eject draws every mob with it (ADR 0072 D8, limit M15), so a mob's emitters spawn at
 * its body centre and held items at the hand bone's rest place, as the runtime does under GeckoLib;
 * on a target without it the copied runtime renderer draws them (ADR 0157 D5). The Java comments
 * below still say GeckoLib on every target: changing them would change the ejects' bytes.
 *
 * Mojang names.
 *
 * @packageDocumentation
 */

import type { JsonObject } from '@msm/plugin-api';
import { classPath, type GenerationContext } from './context';
import { identifierExpression, JavaFile, javaFloat, javaString } from './java';
import { noteParticleSpecs, readParticleSpec } from './particles';
import type { Reader } from './read';
import { RUNTIME_PACKAGE } from './runtime-client-sources.generated';
import {
  COPY_PACKAGE,
  copiedPackage,
  copyClientComponents,
  copyRuntime,
  decodeExpression,
  writeRuntimeStandIn,
} from './runtime-copies';

/** `Emitter`'s keys (`ClientComponents.Emitter.KEYS`). */
const EMITTER_KEYS = ['particle', 'rate', 'offset', 'spread', 'motion', 'when'];
const WHEN = ['always', 'moving', 'still', 'angry', 'in_water', 'burning'];

/** Reads one emitter with `ClientComponents.Emitter`'s closed Codec rules (the Codec checks it again at start). */
export function readEmitter(emitter: Reader): void {
  emitter.onlyKeys(EMITTER_KEYS, 'emitter field');
  readParticleSpec(emitter, 'particle');
  const rate = emitter.requiredNumber('rate');
  if (rate < 0.05 || rate > 20) emitter.fail('rate must be 0.05 to 20');
  for (const key of ['offset', 'spread', 'motion']) {
    if (!emitter.has(key)) continue;
    const value = emitter.value[key];
    if (!Array.isArray(value) || value.length !== 3 || value.some((n) => typeof n !== 'number')) {
      emitter.fail(`${key} must be three numbers [x, y, z]`);
    }
  }
  const when = emitter.string('when', 'always');
  if (!WHEN.includes(when)) emitter.fail(`when '${when}' is not one of ${WHEN.join(', ')}`);
}

/** Reads `msm:held_particles` (one or two emitters and a hand); kept as written. */
export function readHeldParticles(component: Reader | undefined): JsonObject | undefined {
  if (component === undefined) return undefined;
  component.onlyKeys(['emitters', 'hand'], 'msm:held_particles field');
  const emitters = component.objects('emitters');
  if (emitters.length < 1 || emitters.length > 2) {
    component.fail(`emitters must list 1 or 2 emitters, not ${emitters.length}`);
  }
  for (const emitter of emitters) readEmitter(emitter);
  const hand = component.string('hand', 'either');
  if (!['main', 'off', 'either'].includes(hand)) {
    component.fail(`hand '${hand}' is not one of main, off, either`);
  }
  return component.value;
}

/** A mob's emitters and hand bones, for `EmitterSources`. */
export interface MobEmitters {
  /** The `ModEntities` field of its type. */
  readonly field: string;
  readonly id: string;
  /** `msm:particles` as written, or `undefined`. */
  readonly particles: JsonObject | undefined;
  /** `msm:animated_model.hands`, or `undefined`. */
  readonly hands: { right: string | undefined; left: string | undefined } | undefined;
  /** `msm:animated_model.model` (`ns:entity/x`). */
  readonly model: string;
  /** `msm:animated_model.scale`. */
  readonly scale: number;
}

/** An item's held emitters or a throwable's trail, for `EmitterSources`. */
export interface ItemEmitters {
  /** The `ModItems` (or `ModBlocks` item) field of the item. */
  readonly field: string;
  readonly id: string;
  readonly held: JsonObject | undefined;
  /** `msm:throwable.trail`, or `undefined`. */
  readonly trail: JsonObject | undefined;
}

/** What the project's emitters are, collected while the mobs and items are generated. */
interface EmitterUse {
  readonly mobs: MobEmitters[];
  readonly items: ItemEmitters[];
}

const USES = new WeakMap<GenerationContext, EmitterUse>();

function useOf(context: GenerationContext): EmitterUse {
  let use = USES.get(context);
  if (use === undefined) {
    use = { mobs: [], items: [] };
    USES.set(context, use);
  }
  return use;
}

/** Notes a mob whose emitters or hand bones the client reads (a mob with `msm:particles` or `hands`). */
export function noteMobEmitters(context: GenerationContext, mob: MobEmitters): void {
  useOf(context).mobs.push(mob);
}

/** Notes an item with `msm:held_particles` or a throwable `trail`. */
export function noteItemEmitters(context: GenerationContext, item: ItemEmitters): void {
  useOf(context).items.push(item);
}

/**
 * Writes the copied emitter classes and `EmitterSources` when the project has any emitter, and
 * the client entrypoint's `EmitterClient.init()`. Called once, after the mobs and items.
 */
export function writeEmitters(context: GenerationContext): void {
  const use = useOf(context);
  const anyEmitter =
    use.mobs.some((mob) => mob.particles !== undefined) ||
    use.items.some((item) => item.held !== undefined || item.trail !== undefined);
  if (!anyEmitter) return;
  const pkg = context.input.javaPackage;
  writeRuntimeStandIn(context);
  const components = copyClientComponents(context, () => noteParticleSpecs(context));
  copyRuntime(context, 'model/GeoMesh.java');
  copyRuntime(context, 'model/GeoMeshReader.java');
  copyRuntime(context, 'client/emitter/EmitterMath.java');
  writeEmitterSources(context, use, components);
  const client = copyRuntime(context, 'client/emitter/EmitterClient.java', {
    classes: {
      [`${RUNTIME_PACKAGE}.events.ParticleSpecs`]: `${pkg}.particle.ParticleSpecs`,
    },
    cuts: [
      {
        // The definitions: the eject's EmitterSources in place of the runtime's registrars.
        start: '    // Definitions\n',
        end: '            default -> Optional.empty();\n        };\n    }\n',
        to: `    // Definitions: this project's, from EmitterSources (generated by MCSuperMods when it ejected the project).

    /** An item's {@code msm:held_particles}. */
    static Optional<ClientComponents.HeldParticles> heldParticles(Item item) {
        return ITEMS.computeIfAbsent(item, EmitterSources::held);
    }
`,
      },
    ],
    edits: [
      ...[
        'components.EntityComponents',
        'loader.EntityDefinition',
        'loader.ItemDefinition',
        'registry.MsmBowItem',
        'registry.MsmCrossbowItem',
        'registry.MsmEntityRegistrar',
        'registry.MsmItem',
        'registry.MsmMaceItem',
        'registry.MsmThrownItem',
        'registry.boat.MsmBoatItem',
        'registry.inventory.MsmBundleItem',
      ].map((name) => [`import ${RUNTIME_PACKAGE}.${name};\n`, ''] as const),
      [
        '    private static final Map<EntityType<?>, Optional<EntityDefinition>> MOBS = new IdentityHashMap<>();\n',
        '',
      ],
      [
        '            mobDefinition(mob).flatMap(def -> def.components().particles()).ifPresent(particles -> {',
        '            EmitterSources.particles(mob.getType()).ifPresent(particles -> {',
      ],
      [
        `        if (entity instanceof MsmThrownItem thrown) {
            thrown.throwable().flatMap(ItemComponents.Throwable::trail)
                    .ifPresent(trail -> add(out, Kind.TRAIL, entity, entity.position(), trail, time, 8, camera));
        }`,
        `        EmitterSources.trail(entity)
                .ifPresent(trail -> add(out, Kind.TRAIL, entity, entity.position(), trail, time, 8, camera));`,
      ],
      [
        `        if (bone.isPresent() && !MsmEntityRegistrar.geoTypes().contains(mob.getType())) {`,
        `        if (bone.isPresent() && !EmitterSources.geo(mob.getType())) {`,
      ],
      [
        `            Optional<EntityDefinition> def = mobDefinition(mob);
            Optional<String> boneName = def.flatMap(d -> d.components().animatedModel().hands())
                    .flatMap(h -> arm == HumanoidArm.RIGHT ? h.right() : h.left());
            if (boneName.isPresent()) {
                boolean geo = MsmEntityRegistrar.geoTypes().contains(mob.getType());`,
        `            Optional<String> boneName = EmitterSources.hand(mob.getType(), arm == HumanoidArm.RIGHT);
            if (boneName.isPresent()) {
                boolean geo = EmitterSources.geo(mob.getType());`,
      ],
      [
        `        Optional<EntityDefinition> def = mobDefinition(mob);
        if (def.isEmpty()) {
            return Optional.empty();
        }
        EntityComponents.AnimatedModel model = def.get().components().animatedModel();
        GeoMesh.Vec3 pivot = pivots(model.model()).get(name);`,
        `        Optional<EmitterSources.Model> found = EmitterSources.model(mob.getType());
        if (found.isEmpty()) {
            return Optional.empty();
        }
        EmitterSources.Model model = found.get();
        GeoMesh.Vec3 pivot = pivots(model.model()).get(name);`,
      ],
      ['import net.minecraft.world.entity.EntityType;\n', ''],
    ],
  });
  context.clientInit.push((file: JavaFile) => [
    '// Particle emitters on mobs, held items and thrown items (ADR 0142 D8).',
    `${file.use(client)}.init();`,
  ]);
}

/** Writes `msm/client/emitter/EmitterSources.java`: this project's emitters by type and item. */
function writeEmitterSources(
  context: GenerationContext,
  use: EmitterUse,
  components: string,
): string {
  const pkg = context.input.javaPackage;
  const packageName = copiedPackage(context, 'client.emitter');
  const file = new JavaFile(packageName, 'the project');
  const cc = file.use(components);
  const optional = file.use('java.util.Optional');
  const map = file.use('java.util.Map');
  const identity = file.use('java.util.IdentityHashMap');
  const identifier = file.use('net.minecraft.resources.Identifier');
  const entityType = file.use('net.minecraft.world.entity.EntityType');
  const entity = file.use('net.minecraft.world.entity.Entity');
  const item = file.use('net.minecraft.world.item.Item');
  const lines: string[] = [];
  const decode = (codec: string, value: JsonObject, where: string): string =>
    decodeExpression(context, file, codec, value, where);
  const mobs = use.mobs;
  const items = use.items;
  const modEntities = mobs.length === 0 ? '' : file.use(`${pkg}.ModEntities`);
  const thrown = items.some((i) => i.trail !== undefined)
    ? file.use(`${pkg}.entity.ThrownItemEntity`)
    : '';
  lines.push(
    '/**',
    " * This project's particle emitters for the copied {@link EmitterClient} (ADR 0142 D8): a mob's {@code msm:particles}",
    " * and hand bones, an item's {@code msm:held_particles} and a thrown item's {@code trail}, kept as the JSON they were",
    " * written in and decoded with the runtime's closed Codecs when the client starts. Every mob of the project is drawn",
    ' * with GeckoLib.',
    ' */',
    'public final class EmitterSources {',
    "    /** A mob's model, for its bones' places. */",
    `    public record Model(${identifier} model, float scale) {}`,
    '',
    "    /** A mob's emitters, hand bones and model. */",
    `    private record Mob(${optional}<${cc}.EntityParticles> particles, ${optional}<String> right, ${optional}<String> left, Model model) {}`,
    '',
    `    private static final ${map}<${entityType}<?>, Mob> MOBS = new ${identity}<>();`,
    `    private static final ${map}<${item}, ${cc}.HeldParticles> HELD = new ${identity}<>();`,
    `    private static final ${map}<${item}, ${cc}.Emitter> TRAILS = new ${identity}<>();`,
    '',
    '    private EmitterSources() {}',
    '',
    '    /** Fills the tables; called once from the client entrypoint, after registration. */',
    '    static synchronized void load() {',
    '        if (!MOBS.isEmpty() || !HELD.isEmpty() || !TRAILS.isEmpty()) {',
    '            return;',
    '        }',
  );
  const opt = (value: string | undefined): string =>
    value === undefined ? `${optional}.empty()` : `${optional}.of(${javaString(value)})`;
  for (const mob of mobs) {
    const particles =
      mob.particles === undefined
        ? `${optional}.empty()`
        : `${optional}.of(${decode(`${cc}.EntityParticles.CODEC`, mob.particles, `${mob.id}: components: msm:particles`)})`;
    lines.push(
      `        MOBS.put(${modEntities}.${mob.field}, new Mob(${particles},`,
      `                ${opt(mob.hands?.right)}, ${opt(mob.hands?.left)},`,
      `                new Model(${identifierExpression(file, mob.model)}, ${javaFloat(mob.scale)})));`,
    );
  }
  for (const entry of items) {
    const field = itemExpression(file, context, entry.field);
    if (entry.held !== undefined) {
      lines.push(
        `        HELD.put(${field}, ${decode(`${cc}.HeldParticles.CODEC`, entry.held, `${entry.id}: components: msm:held_particles`)});`,
      );
    }
    if (entry.trail !== undefined) {
      lines.push(
        `        TRAILS.put(${field}, ${decode(`${cc}.Emitter.CODEC`, entry.trail, `${entry.id}: components: msm:throwable: trail`)});`,
      );
    }
  }
  lines.push(
    '    }',
    '',
    "    /** A project mob type's {@code msm:particles}. */",
    `    static ${optional}<${cc}.EntityParticles> particles(${entityType}<?> type) {`,
    '        load();',
    '        Mob mob = MOBS.get(type);',
    `        return mob == null ? ${optional}.empty() : mob.particles();`,
    '    }',
    '',
    "    /** A project mob type's hand bone ({@code hands}) on the right or the left. */",
    `    static ${optional}<String> hand(${entityType}<?> type, boolean right) {`,
    '        load();',
    '        Mob mob = MOBS.get(type);',
    `        return mob == null ? ${optional}.empty() : right ? mob.right() : mob.left();`,
    '    }',
    '',
    "    /** A project mob type's model, for its bones' places. */",
    `    static ${optional}<Model> model(${entityType}<?> type) {`,
    '        load();',
    '        Mob mob = MOBS.get(type);',
    `        return mob == null ? ${optional}.empty() : ${optional}.of(mob.model());`,
    '    }',
    '',
    '    /** Whether {@code type} is drawn with GeckoLib: every project mob is. */',
    `    static boolean geo(${entityType}<?> type) {`,
    '        load();',
    '        return MOBS.containsKey(type);',
    '    }',
    '',
    "    /** An item's {@code msm:held_particles}. */",
    `    static ${optional}<${cc}.HeldParticles> held(${item} item) {`,
    '        load();',
    `        return ${optional}.ofNullable(HELD.get(item));`,
    '    }',
    '',
    "    /** A thrown project item's {@code trail}. */",
    `    static ${optional}<${cc}.Emitter> trail(${entity} entity) {`,
    ...(thrown === ''
      ? [`        return ${optional}.empty();`]
      : [
          '        load();',
          `        return entity instanceof ${thrown} thrown ? ${optional}.ofNullable(TRAILS.get(thrown.getItem().getItem())) : ${optional}.empty();`,
        ]),
    '    }',
    '}',
  );
  context.files.push({
    path: classPath(context, `${COPY_PACKAGE}.client.emitter`, 'EmitterSources'),
    contents: file.render(lines),
  });
  return `${packageName}.EmitterSources`;
}

/** The registered item of a `ModItems` field, or a block item named `block:<FIELD>`. */
function itemExpression(file: JavaFile, context: GenerationContext, field: string): string {
  const pkg = context.input.javaPackage;
  return field.startsWith('block:')
    ? `${file.use(`${pkg}.ModBlocks`)}.${field.slice('block:'.length)}.asItem()`
    : `${file.use(`${pkg}.ModItems`)}.${field}`;
}
