/**
 * The client entrypoint (when the project has entities, throwables, tinted leaves or particle
 * types, ADR 0055 D10, ADR 0068 D8, ADR 0080 D11): vanilla's
 * `ThrownItemRenderer` for the thrown item entity as the runtime's `MsmRuntimeClient` registers
 * it, with or without GeckoLib (ADR 0056 D4); and the GeckoLib models, mirroring the runtime's `GeckolibRenderers` and
 * `MsmGeoModel`: one `GeoModelBase.renderer(ctx, model, scale)` (a `GeoEntityRenderer` that
 * draws babies at their age scale and hides the unsaddled saddle bone; ADR 0071 D3, D4, D6) per
 * entity type, the model class drawing variant textures, through
 * vanilla `EntityRenderers.register` (private in vanilla, widened by Fabric API's transitive
 * access wideners); and the leaf tints, mirroring `MsmRuntimeClient`: Fabric's
 * `BlockColorRegistry.register(List.of(source), block)` with vanilla's `BlockTintSources`
 * (`foliage`, `grass`, `dryFoliage`, or `constant` with full alpha); and one particle provider per
 * project particle type (`particles.ts`), as `MsmRuntimeClient.registerParticleProviders`; and,
 * through `context.clientInit` (`fluids.ts`), a fluid's cauldron in its `tint` (ADR 0148 D6).
 * GeckoLib 5, Mojang names.
 *
 * @packageDocumentation
 */

import type { LeafTint } from './block-types';
import type { LeafTintEntry } from './blocks';
import { classPath, type GenerationContext, packageOf } from './context';
import { aimsWithBow, type EntityNames, triggerableList } from './entities';
import { identifierExpression, indent, JavaFile, javaFloat, javaString } from './java';
import { type ParticleEntry, particleProviderLines } from './particles';
import {
  COPY_PACKAGE,
  copiedClass,
  copyRuntime,
  isCopied,
  markCopied,
  writeRuntimeStandIn,
} from './runtime-copies';
import { boatRenderersJava } from './templates/boats-java';
import { geoModelBaseJava } from './templates/geo-model-base-java';

/**
 * Generates `client/<ModClass>Client.java` and, with entities, `client/entity/GeoModelBase.java`
 * and one model class per entity; GeckoLib is imported only with entities.
 *
 * @param entities - The entities, or none.
 * @param throwables - Whether the project has throwables (the thrown item entity is written).
 * @param leafTints - The tinted leaves, or none.
 * @param particles - The project particle types, or none.
 * @returns The fully qualified client entrypoint class.
 */
export function generateClient(
  context: GenerationContext,
  entities: readonly EntityNames[],
  throwables: boolean,
  leafTints: readonly LeafTintEntry[] = [],
  particles: readonly ParticleEntry[] = [],
  fluids = false,
  boats = false,
): string {
  const clientPackage = packageOf(context, 'client');
  const modelPackage = packageOf(context, 'client.entity');
  // ADR 0157 D5 as amended: without GeckoLib, the runtime's own renderer draws the mobs.
  const drawn = context.seams.mobRenderer === 'runtime';
  if (entities.length > 0 && !drawn) {
    context.files.push({
      path: classPath(context, 'client.entity', 'GeoModelBase'),
      contents: geoModelBaseJava(modelPackage),
    });
  }

  const name = `${context.input.modClassName}Client`;
  const source = joined([
    entities.length > 0 ? 'the msm/<namespace>/entity/*.json definitions' : undefined,
    throwables ? 'the msm:throwable components' : undefined,
    leafTints.length > 0 ? 'the leaves in msm/<namespace>/block/*.json' : undefined,
    particles.length > 0 ? 'the msm/<namespace>/particle/*.json definitions' : undefined,
    fluids ? 'the msm/<namespace>/fluid/*.json definitions' : undefined,
    boats ? 'the msm:boat components' : undefined,
    context.clientInit.length > 0 ? 'the client features of the definitions' : undefined,
  ]);
  const file = new JavaFile(clientPackage, source);
  const initializer = file.use('net.fabricmc.api.ClientModInitializer');
  // `<renderers>.register(` with the target's arguments before the entity type (ADR 0157 D4, C10).
  const register = (): string => context.seams.entityRenderers.register(file);

  const body: string[] = [];
  if (fluids) {
    const renderers = file.use(`${packageOf(context, 'client.fluid')}.FluidRenderers`);
    body.push(
      '// Fluids (ADR 0099 D2): their still, flowing and overlay pictures and their tint.',
      `${renderers}.init();`,
    );
  }
  if (boats) {
    const boatRenderers = file.use(`${packageOf(context, 'client.boat')}.BoatRenderers`);
    body.push(
      "// Project boats (ADR 0110 D2): vanilla's boat renderers over their own model layers.",
      `${boatRenderers}.init();`,
    );
    context.files.push({
      path: classPath(context, 'client.boat', 'BoatRenderers'),
      contents: boatRenderersJava(
        packageOf(context, 'client.boat'),
        packageOf(context, 'boat'),
        context.input.modId,
        context.seams,
      ),
    });
  }
  if (throwables) {
    const thrownRenderer = file.use('net.minecraft.client.renderer.entity.ThrownItemRenderer');
    const thrown = file.use(`${packageOf(context, 'entity')}.ThrownItemEntity`);
    body.push(
      '// Thrown items: their item model as a camera-facing sprite, as a snowball.',
      `${register()}${thrown}.TYPE, ${thrownRenderer}<${thrown}>::new);`,
    );
  }
  for (const entity of drawn ? [] : entities) {
    const modEntities = file.use(`${context.input.javaPackage}.ModEntities`);
    const modelBase = file.use(`${modelPackage}.GeoModelBase`);
    const modelClass = file.use(`${modelPackage}.${entity.modelClass}`);
    const variable = `${entity.modelClass.charAt(0).toLowerCase()}${entity.modelClass.slice(1)}`;
    const { hands } = entity.spec.model;
    const handed = hands !== undefined || aimsWithBow(entity.spec);
    const bone = (name: string | undefined): string =>
      name === undefined ? 'null' : javaString(name);
    body.push(
      `${modelClass} ${variable} = new ${modelClass}();`,
      handed
        ? `${register()}${modEntities}.${entity.field}, ctx -> ${modelBase}.renderer(ctx, ${variable}, ${javaFloat(entity.spec.model.scale)}, ${bone(hands?.right)}, ${bone(hands?.left)}, ${hands !== undefined}));`
        : `${register()}${modEntities}.${entity.field}, ctx -> ${modelBase}.renderer(ctx, ${variable}, ${javaFloat(entity.spec.model.scale)}));`,
    );
    writeModel(context, entity);
  }
  if (drawn && entities.length > 0)
    body.push(...drawnRendererLines(context, file, entities, register));
  if (leafTints.length > 0) {
    const colours = file.use('net.fabricmc.fabric.api.client.rendering.v1.BlockColorRegistry');
    const list = file.use('java.util.List');
    const modBlocks = file.use(`${context.input.javaPackage}.ModBlocks`);
    if (body.length > 0) body.push('');
    body.push(
      "// Leaf tints: the biome's foliage, grass or dry foliage colour, or a constant colour.",
    );
    for (const { field, tint } of leafTints) {
      body.push(
        `${colours}.register(${list}.of(${tintSource(file, tint)}), ${modBlocks}.${field});`,
      );
    }
  }
  if (particles.length > 0) {
    if (body.length > 0) body.push('');
    body.push(...particleProviderLines(context, file, particles));
  }
  // The client batch (ADR 0142, B1014): the runtime's client classes copied under msm/.
  for (const lines of context.clientInit) {
    if (body.length > 0) body.push('');
    body.push(...lines(file));
  }
  const renders = entities.length > 0 || throwables || boats;
  const lines = [
    `/** Client entrypoint: ${joined([throwables ? "vanilla's thrown item renderer" : undefined, entities.length > 0 ? (drawn ? "MCSuperMods' vanilla renderer per entity type" : 'a GeckoLib renderer per entity type') : undefined, leafTints.length > 0 ? 'leaf tints' : undefined, particles.length > 0 ? 'a particle provider per particle type' : undefined, boats ? "vanilla's boat renderers" : undefined, context.clientInit.length > 0 ? "the client features copied from MCSuperMods' runtime" : undefined])}. */`,
    `public final class ${name} implements ${initializer} {`,
    ...(renders
      ? [
          '    // Renderer providers are read when the client builds its entity renderers, after client initialisation.',
        ]
      : []),
    '    @Override',
    '    public void onInitializeClient() {',
    ...indent(body, 2),
    '    }',
    '}',
  ];
  context.files.push({ path: classPath(context, 'client', name), contents: file.render(lines) });
  return `${clientPackage}.${name}`;
}

/** Parts joined as `a`, `a and b` or `a, b and c`. */
function joined(parts: readonly (string | undefined)[]): string {
  const present = parts.filter((part) => part !== undefined);
  const last = present.pop();
  return present.length === 0 ? (last ?? '') : `${present.join(', ')} and ${last}`;
}

/** The vanilla tint source of a leaf tint (`MsmRuntimeClient.tintSource`). */
function tintSource(file: JavaFile, tint: LeafTint): string {
  const sources = file.use('net.minecraft.client.color.block.BlockTintSources');
  if ('rgb' in tint) {
    // A constant colour gets full alpha, as vanilla's spruce and birch leaves.
    const argb = (0xff000000 | tint.rgb) >>> 0;
    return `${sources}.constant(0x${argb.toString(16).toUpperCase().padStart(8, '0')})`;
  }
  switch (tint.source) {
    case 'foliage':
      return `${sources}.foliage()`;
    case 'grass':
      return `${sources}.grass()`;
    case 'dry_foliage':
      return `${sources}.dryFoliage()`;
  }
}

function writeModel(context: GenerationContext, entity: EntityNames): void {
  const { model } = entity.spec;
  const file = new JavaFile(packageOf(context, 'client.entity'), entity.spec.input.path);
  const entityClass = file.use(`${packageOf(context, 'entity')}.${entity.entityClass}`);
  const overrides: string[] = [];
  if (entity.spec.variants !== undefined) {
    const identifier = file.use('net.minecraft.resources.Identifier');
    overrides.push(
      '',
      "    /** The current variant's texture (synched, so the client agrees; ADR 0071 D4). */",
      '    @Override',
      `    protected ${identifier} texture(${entityClass} entity) {`,
      '        return entity.variantTexture();',
      '    }',
    );
  }
  const variants = entity.spec.variants?.variants ?? [];
  if (variants.some((v) => v.geometry !== undefined)) {
    const identifier = file.use('net.minecraft.resources.Identifier');
    overrides.push(
      '',
      "    /** The current variant's own geometry (ADR 0142 D7), or null for the mob's. */",
      '    @Override',
      `    protected ${identifier} geometry(${entityClass} entity) {`,
      '        return entity.variantGeometry();',
      '    }',
    );
  }
  if (variants.some((v) => v.animations !== undefined)) {
    const identifier = file.use('net.minecraft.resources.Identifier');
    overrides.push(
      '',
      "    /** The current variant's own animations (ADR 0142 D7), else the mob's. */",
      '    @Override',
      `    protected ${identifier} animations(${entityClass} entity) {`,
      `        ${identifier} own = entity.variantAnimations();`,
      '        return own == null ? super.animations(entity) : own;',
      '    }',
    );
  }
  if (aimsWithBow(entity.spec)) {
    const geoRenderState = file.use('com.geckolib.renderer.base.GeoRenderState');
    const mobAim = file.use(`${packageOf(context, 'entity')}.MobAim`);
    const aimPose = file.use(copyRuntime(context, 'client/mob/AimPose.java'));
    overrides.push(
      '',
      '    /**',
      "     * While the mob draws its bow (ADR 0142 D6): the aim animation's clip for its msm_aim controller when the animation",
      '     * file has one, else the fixed aim pose for its hand bones.',
      '     */',
      '    @Override',
      `    protected void aimData(${entityClass} entity, ${geoRenderState} renderState) {`,
      `        boolean aiming = ${mobAim}.aiming(entity);`,
      `        boolean clip = aiming && hasAnimation(getAnimationResource(entity), ${mobAim}.AIM);`,
      `        renderState.addGeckolibData(${mobAim}.AIM_CLIP, clip);`,
      '        renderState.addGeckolibData(AIM_POSE, aiming && !clip);',
      '    }',
      '',
      '    /** The fixed aim pose (ADR 0142 D6 as amended after B1000 CS16). */',
      '    @Override',
      '    protected float[] aimPose(boolean right, float pitch, float yaw) {',
      `        return right ? ${aimPose}.right(pitch, yaw) : ${aimPose}.left(pitch, yaw);`,
      '    }',
    );
  }
  if (entity.spec.rideable?.saddleBone !== undefined) {
    overrides.push(
      '',
      '    /** msm:rideable saddle_bone while unsaddled (ADR 0071 D3). */',
      '    @Override',
      `    protected String hiddenBone(${entityClass} entity) {`,
      '        return entity.hiddenBone();',
      '    }',
    );
  }
  const what = [
    'model, animations and texture',
    entity.spec.variants !== undefined
      ? variants.some((v) => v.geometry !== undefined || v.animations !== undefined)
        ? 'variant textures and models'
        : 'variant textures'
      : undefined,
    aimsWithBow(entity.spec) ? 'aim' : undefined,
    entity.spec.rideable?.saddleBone !== undefined ? 'saddle bone' : undefined,
  ].filter((part) => part !== undefined);
  const last = what.pop();
  const lines = [
    `/** The GeckoLib ${what.length === 0 ? last : `${what.join(', ')} and ${last}`} of {@code ${entity.spec.input.id}}. */`,
    `public class ${entity.modelClass} extends GeoModelBase<${entityClass}> {`,
    `    public ${entity.modelClass}() {`,
    `        super(${identifierExpression(file, model.model)},`,
    `                ${identifierExpression(file, model.animations)},`,
    `                ${identifierExpression(file, model.texture)});`,
    '    }',
    ...overrides,
    '}',
  ];
  context.files.push({
    path: classPath(context, 'client.entity', entity.modelClass),
    contents: file.render(lines),
  });
}

/** The runtime renderer's classes the eject copies (ADR 0157 D5 as amended), with what they read. */
const DRAWN_RENDERER_COPIES = [
  'model/GeoMesh.java',
  'model/GeoMeshReader.java',
  'model/GeoAnimationClip.java',
  'model/GeoAnimationReader.java',
  'client/vanilla/GeoModelBaker.java',
  'client/vanilla/GeoAnimationBaker.java',
  'client/mob/AimPose.java',
  'client/mob/HandChain.java',
  'client/vanilla/MsmVanillaModel.java',
  'client/vanilla/MsmVanillaRenderState.java',
  // The renderer's submit, whose camera differs between versions, is a seam (ADR 0158 D8): copied from the target.
  'client/vanilla/VersionedMobRenderer.java',
  'client/vanilla/MsmVanillaRenderer.java',
] as const;

/**
 * The client lines registering MCSuperMods' vanilla renderer (`MsmVanillaRenderer`, copied from
 * the runtime) for each mob, with its `MobLook` written from `msm:animated_model`, `msm:variants`
 * and `msm:rideable` as the runtime reads them from the definition (ADR 0157 D5 as amended after
 * B1340); writes the copies and `msm/client/vanilla/MobLook.java` once.
 */
function drawnRendererLines(
  context: GenerationContext,
  file: JavaFile,
  entities: readonly EntityNames[],
  register: () => string,
): string[] {
  writeRuntimeStandIn(context);
  for (const path of DRAWN_RENDERER_COPIES) copyRuntime(context, path);
  const renderer = file.use(copiedClass(context, 'client/vanilla/MsmVanillaRenderer.java'));
  const look = file.use(writeMobLook(context));
  const modEntities = file.use(`${context.input.javaPackage}.ModEntities`);
  const optional = file.use('java.util.Optional');
  const list = file.use('java.util.List');
  const identifier = (id: string): string => identifierExpression(file, id);
  const maybe = (value: string | undefined, text: (v: string) => string = javaString): string =>
    value === undefined ? `${optional}.empty()` : `${optional}.of(${text(value)})`;
  const lines = [
    "// Mobs (ADR 0072, ADR 0157 D5): MCSuperMods' vanilla renderer over the GeckoLib-format model and animations.",
  ];
  for (const entity of entities) {
    const { model } = entity.spec;
    const hands =
      model.hands === undefined
        ? `${optional}.empty()`
        : `${optional}.of(new ${look}.HandBones(${maybe(model.hands.right)}, ${maybe(model.hands.left)}))`;
    const variants =
      entity.spec.variants === undefined
        ? `${optional}.empty()`
        : `${optional}.of(new ${look}.Variants(${list}.of(${entity.spec.variants.variants
            .map(
              (v) =>
                `\n                new ${look}.Variant(${javaString(v.id)}, ${maybe(v.geometry, identifier)}, ${maybe(v.animations, identifier)})`,
            )
            .join(',')})))`;
    const triggerable = triggerableMap(file, look, entity.spec);
    lines.push(
      `${register()}${modEntities}.${entity.field}, ${renderer}.provider(${identifier(entity.spec.input.id)}, new ${look}(`,
      `        ${identifier(model.model)}, ${maybe(model.ownAnimations, identifier)}, ${identifier(model.textureId)}, ${javaFloat(model.scale)},`,
      `        ${maybe(model.idle)}, ${maybe(model.walk)}, ${maybe(model.sit)}, ${maybe(model.fly)}, ${maybe(model.swim)},`,
      `        ${hands}, ${maybe(entity.spec.rideable?.saddleBone)},`,
      `        ${variants},`,
      `        ${triggerable})));`,
    );
  }
  return lines;
}

/**
 * The mob's triggerable animations by controller, in `DATA_ANIM` order: `MobLook.byController` over
 * one list a controller (its name, then its animations).
 */
function triggerableMap(file: JavaFile, look: string, spec: EntityNames['spec']): string {
  const byController = new Map<string, string[]>();
  for (const [controller, name] of triggerableList(spec)) {
    byController.set(controller, [...(byController.get(controller) ?? []), name]);
  }
  const list = file.use('java.util.List');
  return `${look}.byController(${list}.of(${[...byController]
    .map(
      ([controller, names]) => `${list}.of(${[controller, ...names].map(javaString).join(', ')})`,
    )
    .join(', ')}))`;
}

/** Writes `msm/client/vanilla/MobLook.java` once: a mob's look, as the runtime's renderer reads it from the definition. */
function writeMobLook(context: GenerationContext): string {
  const fqcn = copiedClass(context, 'client/vanilla/MobLook.java');
  if (isCopied(context, 'client/vanilla/MobLook.java')) return fqcn;
  markCopied(context, 'client/vanilla/MobLook.java');
  const pkg = fqcn.slice(0, fqcn.lastIndexOf('.'));
  const file = new JavaFile(pkg, 'the msm/<namespace>/entity/*.json definitions');
  const identifier = file.use('net.minecraft.resources.Identifier');
  const optional = file.use('java.util.Optional');
  const list = file.use('java.util.List');
  const map = file.use('java.util.Map');
  const set = file.use('java.util.Set');
  const linkedMap = file.use('java.util.LinkedHashMap');
  const linkedSet = file.use('java.util.LinkedHashSet');
  const collections = file.use('java.util.Collections');
  context.files.push({
    path: `${context.javaRoot}/${COPY_PACKAGE}/client/vanilla/MobLook.java`,
    contents: file.render([
      '/**',
      " * A mob's look as {@link MsmVanillaRenderer} draws it (ADR 0157 D5): msm:animated_model's model, animations and",
      " * texture ids ({@code <ns>:entity/x}, as GeckoLib's paths name them), scale, loops and hand bones; msm:rideable's",
      " * saddle bone; msm:variants' own geometry and animations; and the triggerable animations by controller, in the",
      " * mob's {@code DrawnMob.triggerable()} order. Written by the generator for each mob, as the runtime reads it from the",
      ' * definition.',
      ' */',
      `public record MobLook(${identifier} model, ${optional}<${identifier}> animations, ${identifier} texture, float scale,`,
      `        ${optional}<String> idle, ${optional}<String> walk, ${optional}<String> sit, ${optional}<String> fly,`,
      `        ${optional}<String> swim, ${optional}<HandBones> hands, ${optional}<String> saddleBone,`,
      `        ${optional}<Variants> variants, ${map}<String, ${set}<String>> triggerableAnimations) {`,
      '    /** The bones the mob holds its items at. */',
      `    public record HandBones(${optional}<String> right, ${optional}<String> left) {}`,
      '',
      "    /** One variant's id and its own geometry and animations, if any. */",
      `    public record Variant(String id, ${optional}<${identifier}> geometry, ${optional}<${identifier}> animations) {}`,
      '',
      '    /** The variants in definition order (the synched variant index). */',
      `    public record Variants(${list}<Variant> variants) {}`,
      '',
      '    /** Triggerable animations by controller, in order: each list is a controller, then its animations. */',
      `    public static ${map}<String, ${set}<String>> byController(${list}<${list}<String>> byController) {`,
      `        ${map}<String, ${set}<String>> out = new ${linkedMap}<>();`,
      `        for (${list}<String> controller : byController) {`,
      `            out.put(controller.get(0), new ${linkedSet}<>(controller.subList(1, controller.size())));`,
      '        }',
      `        return ${collections}.unmodifiableMap(out);`,
      '    }',
      '}',
    ]),
  });
  return fqcn;
}
