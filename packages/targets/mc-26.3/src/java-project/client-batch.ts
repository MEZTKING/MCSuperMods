/**
 * The client batch in the eject (ADR 0142 D10 as amended; B1014): the runtime's own client classes
 * copied under `msm/` (`runtime-copies.ts`), fed by this project's definitions.
 *
 * - **A fluid's own fog** (D5): `msm/client/fog/FogRendererMixin` (the one client Mixin, in
 *   `<mod id>.client.mixins.json` with `environment: client`), `msm/client/fluid/FluidFog` (the 26.3
 *   seam) and `msm/client/fluid/FluidFogTable`, built at client start from the fluids' `fog`.
 *
 * Minecraft 26.3, Mojang names.
 *
 * @packageDocumentation
 */

import type { GenerationContext } from './context';
import { copyDisplayServer } from './displays';
import { identifierExpression, JavaFile, javaFloat, javaInt } from './java';
import { noteParticleSpecs } from './particles';
import type { Reader } from './read';
import { RUNTIME_PACKAGE } from './runtime-client-sources.generated';
import { copiedClass, copyClientComponents, copyRuntime } from './runtime-copies';

/** The client-only Mixin config's file name, in `src/main/resources/`. */
export function clientMixinConfigName(modId: string): string {
  return `${modId}.client.mixins.json`;
}

/** A fluid's `fog` (`ClientComponents.Fog`), read with the runtime's checks. */
export interface FluidFog {
  readonly id: string;
  readonly colour: number;
  readonly start: number | undefined;
  readonly end: number | undefined;
}

/** Reads a fluid's `fog` with `ClientComponents.Fog`'s closed Codec rules, or `undefined`. */
export function readFluidFog(reader: Reader, id: string): FluidFog | undefined {
  const fog = reader.object('fog');
  if (fog === undefined) return undefined;
  fog.onlyKeys(['colour', 'start', 'end'], 'fog field');
  const colour = fog.requiredInteger('colour');
  if (colour < 0 || colour > 0xffffff) fog.fail('colour must be 0 to 16777215');
  const start = fog.optionalNumber('start');
  const end = fog.optionalNumber('end');
  if (end !== undefined && end < 0) fog.fail('end must be at least 0');
  return { id, colour, start, end };
}

/** The ClientComponents class, written with what it needs. */
function clientComponents(context: GenerationContext): string {
  return copyClientComponents(context, () => noteParticleSpecs(context));
}

/**
 * Fluids with a fog of their own (ADR 0142 D5): the Mixin, its helpers and the table's build at
 * client start (after the fluids' renderers, as `FluidClient.init`).
 */
export function writeFluidFogs(context: GenerationContext, fogs: readonly FluidFog[]): void {
  if (fogs.length === 0) return;
  const pkg = context.input.javaPackage;
  const components = clientComponents(context);
  copyRuntime(context, 'client/fluid/FluidFog.java');
  const table = copyRuntime(context, 'client/fluid/FluidFogTable.java', {
    edits: [
      [
        'import net.minecraft.client.renderer.fog.FogData;\n',
        'import net.minecraft.client.renderer.fog.FogData;\nimport net.minecraft.resources.Identifier;\n',
      ],
      // The eject's fluids carry no fog: the client entrypoint hands the fogs over by fluid id.
      [
        '    static void build(List<MsmFluids.Entry> fluids) {',
        '    public static void build(List<MsmFluids.Entry> fluids, Map<Identifier, ClientComponents.Fog> fogs) {',
      ],
      [
        'entry.definition().fog().ifPresent(fog -> {',
        'Optional.ofNullable(fogs.get(entry.id())).ifPresent(fog -> {',
      ],
      ['entry.definition().behavesLike()', 'entry.spec().behavesLike()'],
    ],
    classes: {
      [`${RUNTIME_PACKAGE}.registry.fluid.MsmFluids`]: `${pkg}.fluid.FluidRegistry`,
      [`${RUNTIME_PACKAGE}.registry.fluid.FluidDefinition`]: `${pkg}.fluid.FluidSpec`,
    },
  });
  copyRuntime(context, 'client/fog/FogRendererMixin.java');
  context.clientMixins.push('FogRendererMixin');
  context.clientInit.push((file: JavaFile) => {
    const map = file.use('java.util.Map');
    const optional = file.use('java.util.Optional');
    const fog = `${file.use(components)}.Fog`;
    const maybe = (value: number | undefined): string =>
      value === undefined ? `${optional}.empty()` : `${optional}.of(${javaFloat(value)})`;
    return [
      "// A fluid's own fog (ADR 0142 D5), drawn by the client Mixin while the camera is inside it.",
      `${file.use(table)}.build(${file.use(`${pkg}.fluid.FluidRegistry`)}.registered(), ${map}.ofEntries(`,
      ...fogs.map(
        (f, i) =>
          `        ${map}.entry(${identifierExpression(file, f.id)}, new ${fog}(${javaInt(f.colour)}, ${maybe(f.start)}, ${maybe(f.end)}))${i === fogs.length - 1 ? '));' : ','}`,
      ),
    ];
  });
}

/** Writes `<mod id>.client.mixins.json` when a copied client Mixin is used (environment client). */
export function writeClientMixinConfig(context: GenerationContext): void {
  if (context.clientMixins.length === 0) return;
  context.files.push({
    path: `src/main/resources/${clientMixinConfigName(context.input.modId)}`,
    contents: `${JSON.stringify(
      {
        client: [...context.clientMixins].sort(),
        compatibilityLevel: 'JAVA_25',
        injectors: { defaultRequire: 1 },
        minVersion: '0.8',
        package: `${context.input.javaPackage}.msm.client.fog`,
        required: true,
      },
      null,
      2,
    )}\n`,
  });
}

/** `entity/VariantMob.java`: a project mob with `msm:variants` (`set_variant`, ADR 0142 D12). */
export function variantMobJava(entityPackage: string): string {
  return `// Generated by MCSuperMods: the variant hook of msm_runtime's EventRunner.setVariant.
package ${entityPackage};

/** A project mob with {@code msm:variants}: {@code set_variant} and the script API's {@code setVariant} (ADR 0142 D12). */
public interface VariantMob {
    /**
     * Takes the variant {@code id}, or when null one picked at random by weight over every variant (as {@code choose:
     * random}); false, changing nothing, for an id the mob does not have.
     */
    boolean chooseVariant(String id);

    /** The current variant's id. */
    String variantId();
}
`;
}

/**
 * Writes `msm/ModelActions.java` once: the \`set_variant\` and \`play_block_animation\` actions
 * (ADR 0142 D12) as the runtime's \`EventRunner\` runs them, each failure logged once per owner
 * and reason; returns its fully qualified name.
 */
export function writeModelActions(context: GenerationContext): string {
  const pkg = context.input.javaPackage;
  const fqcn = `${pkg}.msm.ModelActions`;
  if (context.files.some((f) => f.path === `${context.javaRoot}/msm/ModelActions.java`))
    return fqcn;
  copyDisplayServer(context);
  context.mobShared.add('VariantMob');
  const file = new JavaFile(`${pkg}.msm`, 'the set_variant and play_block_animation actions');
  const blockDisplays = file.use(copiedClass(context, 'registry/display/BlockDisplays.java'));
  const runtime = file.use(`${pkg}.msm.MsmRuntime`);
  const variantMob = file.use(`${pkg}.entity.VariantMob`);
  const entity = file.use('net.minecraft.world.entity.Entity');
  const serverLevel = file.use('net.minecraft.server.level.ServerLevel');
  const blockPos = file.use('net.minecraft.core.BlockPos');
  const block = file.use('net.minecraft.world.level.block.Block');
  const builtIn = file.use('net.minecraft.core.registries.BuiltInRegistries');
  const set = file.use('java.util.Set');
  const keySet = file.use('java.util.concurrent.ConcurrentHashMap');
  context.files.push({
    path: `${context.javaRoot}/msm/ModelActions.java`,
    contents: file.render([
      '/**',
      " * The {@code set_variant} and {@code play_block_animation} actions (ADR 0142 D12), as MCSuperMods' runtime runs them",
      ' * ({@code EventRunner}): an action that does nothing is logged once per owner and reason.',
      ' */',
      'public final class ModelActions {',
      `    private static final ${set}<String> SKIPPED = ${keySet}.newKeySet();`,
      '',
      '    private ModelActions() {}',
      '',
      '    /**',
      "     * {@code set_variant}: the event's entity takes the variant {@code id}, or one at random when null. Nothing happens,",
      '     * logged once, without a project mob with {@code msm:variants} or for an unknown id.',
      '     */',
      `    public static void setVariant(String owner, ${entity} entity, String id) {`,
      `        if (entity instanceof ${variantMob} mob && mob.chooseVariant(id)) {`,
      '            return;',
      '        }',
      `        String why = !(entity instanceof ${variantMob}) ? "the event has no project mob with msm:variants"`,
      `                : ${builtIn}.ENTITY_TYPE.getKey(entity.getType()) + " has no variant '" + (id == null ? "" : id) + "'";`,
      '        if (SKIPPED.add(owner + " set_variant " + why)) {',
      `            ${runtime}.LOGGER.warn("[{}] {}: set_variant did nothing: {}", ${runtime}.MOD_ID, owner, why);`,
      '        }',
      '    }',
      '',
      '    /**',
      "     * {@code play_block_animation}: the event's block plays the animation once for the players tracking it. Nothing",
      '     * happens, logged once, without a block in the event or a display model on it.',
      '     */',
      `    public static void playBlockAnimation(String owner, ${serverLevel} level, ${blockPos} pos, String animation) {`,
      `        if (pos != null && ${blockDisplays}.playAnimation(level, pos, animation)) {`,
      '            return;',
      '        }',
      `        ${block} shown = pos == null ? null : level.getBlockState(pos).getBlock();`,
      '        String why = shown == null ? "the event has no block"',
      `                : ${blockDisplays}.of(shown).filter(d -> d.display().model().isPresent()).isEmpty()`,
      `                        ? ${builtIn}.BLOCK.getKey(shown) + " shows no display model"`,
      '                        : "the animation name is longer than the payload\'s limit";',
      '        if (SKIPPED.add(owner + " play_block_animation " + why)) {',
      `            ${runtime}.LOGGER.warn("[{}] {}: play_block_animation did nothing: {}", ${runtime}.MOD_ID, owner, why);`,
      '        }',
      '    }',
      '}',
    ]),
  });
  return fqcn;
}
