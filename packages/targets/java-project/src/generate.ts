/**
 * The Java generator of the `java-project` exporter (ADR 0033 D3, ADR 0034), shared by every
 * target (ADR 0157 D1): writes the Java sources of an ejected Fabric project that does what
 * `msm_runtime` v1 does with the same definitions, with no dependency on the runtime. The
 * runtime's registrar, driver classes and GeckoLib bridge
 * (`engine-mod/src/main/java/dev/mcsupermods/runtime/`) are the reference implementation. Every
 * Mojang, Fabric and GeckoLib name that differs between versions is one of the target's
 * {@link JavaSeams} (ADR 0157 D2); the rest is written here once.
 *
 * Output: `src/main/java/<package>/` with `<ModClass>.java`, `ModSounds.java` (when the
 * resource pack defines sound events, ADR 0057 D5), `ModEffects.java`, `ModPotions.java` (when
 * the project has potions, ADR 0063 D8),
 * `ModBlocks.java`, `ModBlockEntities.java` and `ModRecipes.java` (with containers and machines,
 * ADR 0074 D9, ADR 0075 D11), `ModItems.java`, `ModEntities.java`, `Actions.java`,
 * `VanillaComponents.java` (when an item uses `msm:components`), `effect/` (with
 * `MobEffectBase.java`, ADR 0055 D10), `block/` (with the shared container and machine classes
 * copied from the runtime: `StorageBlockEntity`, `ContainerSpec`, `ContainerMenus`,
 * `ContainerOpeners`, `HolderInteraction`, `ContainerBlockItem`, `MachineBlockEntity`,
 * `MachineSpec`, `MachineData`, `MachineFurnaceMenu`, `MachineResultSlot`, `BlockEvents`, and one
 * `<Name>BlockEntity.java` per container or machine block), `recipe/` (`MachineRecipe`,
 * `MachineInput`, `MachineRecipes`, with machines), `item/` (with `ThrowableItem.java` when an item has `msm:throwable`), `entity/`
 * (with `FollowTypesGoal.java` when a follow goal exists, `MobRangedAttackGoal.java` when a
 * ranged attack goal exists (ADR 0070 D8) and `ThrownItemEntity.java` with
 * throwables, ADR 0056 D7), and `client/` with `<ModClass>Client.java` when the project has
 * entities, throwables, tinted leaves (ADR 0068 D8) or particle types, plus `client/entity/` GeckoLib models
 * with entities. Additions to
 * vanilla content (ADR 0060 D9) add `ModWorldgen.java` (biome additions through Fabric's
 * `BiomeModifications`) and `ModLoot.java` (loot additions in a `LootTableEvents.MODIFY`
 * listener); the triggers of ADR 0061 add `TickLimiter.java` (tick triggers) and
 * `CooldownMap.java` (`msm:on_entity_inside`). Portal blocks (ADR 0077 D9) add `portal/` with
 * the shared classes copied from the runtime (`PortalSpec`, `PortalBlock`, `PortalFrame`,
 * `ExitPortals`, `PortalIndex`, `PortalIndexAttachment`, `PortalLighting`, `PortalTravel`), one
 * `block/<Name>Block.java` per portal extending `PortalBlock`, and the attachment, the igniter
 * callback and the levels check in the mod initialiser. Particle types (ADR 0080 D11) add
 * `ModParticles.java` (registered after the sound events) and, in the client entrypoint, one
 * provider per type with `client/particle/` (`ModParticle`, `ModParticleProvider`,
 * `ParticleLook`, copied from the runtime); a `spawn_particle` with an options object, `motion`
 * or `force` and `msm:ambient_particles` add `particle/ParticleSpecs.java` and
 * `particle/AmbientParticles.java` (copied from the runtime). Paths are sorted; text uses LF and
 * four-space indentation. Batch 2 (ADR 0112 D3, B537): `ModFluids.java` (before the blocks) with
 * `fluid/` (the runtime's fluid, liquid block, mixing, cauldron and bottle classes) and
 * `client/fluid/FluidRenderers.java`, `ModProfessions.java` (after the entities),
 * `ModVillagerTypes.java`, `ModGameRules.java`, `ModStats.java` and `ModVanillaBlockRules.java`
 * (after the commands, in the runtime's order); `ModCommands` writes all 44 argument types and
 * `Actions` the `open_dialog` action.
 *
 * @packageDocumentation
 */

import type { GeneratedFile, JavaProjectGenerator, JavaProjectInput } from '@msm/plugin-api';
import { generateBlocks } from './blocks';
import { generateClient } from './client';
import { variantMobJava, writeClientMixinConfig } from './client-batch';
import { generateCommands } from './commands';
import { BLOCK_ENTITY_CLASS_NAMES, generateBlockEntities } from './containers';
import { classPath, type GenerationContext, packageOf } from './context';
import { generateCreativeTabs, projectTabIds } from './creative-tabs';
import { generateDisplays } from './displays';
import { generateEffects } from './effects';
import { writeEmitters } from './emitters';
import { generateEntities } from './entities';
import { generateFluids } from './fluids';
import { generateGameRules, generateStats } from './game-rules';
import { generateItems } from './items';
import { generateLoot } from './loot';
import { generateRecipes } from './machines';
import { generateMod } from './mod';
import { NameTable, splitId } from './names';
import { generateParticles, writeParticleSpecFiles } from './particles';
import { checkLightPortals, isPortal, portalInitLines } from './portals';
import { generatePotions } from './potions';
import { generateProfessions } from './professions';
import { writeScreens } from './screens';
import { ejectedScripts, writeMixinConfig, writeScripting } from './scripts';
import type { JavaSeams, ProjectSeams } from './seams';
import { generateSounds } from './sounds';
import { actionsJava } from './templates/actions-java';
import { modBoatsJava } from './templates/boats-java';
import { cooldownMapJava } from './templates/cooldown-map-java';
import { followTypesGoalJava } from './templates/follow-types-goal-java';
import { hoverMoveControlJava } from './templates/hover-move-control-java';
import { mobAimJava, mobLauncherGoalJava } from './templates/mob-aim-java';
import {
  barterGoalJava,
  collectItemsGoalJava,
  digForItemsGoalJava,
  dryBucketItemJava,
  habitGoalJava,
  mobHabitsJava,
  mobStorageJava,
  phaseChargeGoalJava,
  playDeadGoalJava,
  roostGoalJava,
  swoopGoalJava,
} from './templates/mob-habits-java';
import {
  mobShoulderJava,
  mobTraderJava,
  perchOnOwnerGoalJava,
  restockAtWorkSiteGoalJava,
  traderJava,
  traderReputationJava,
} from './templates/mob-traders-java';
import { rangedAttackGoalJava } from './templates/ranged-attack-goal-java';
import { throwableItemJava } from './templates/throwable-item-java';
import { thrownItemEntityJava } from './templates/thrown-item-entity-java';
import { tickLimiterJava } from './templates/tick-limiter-java';
import { DRIVER_CLASSES } from './templates/vanilla-blocks-java';
import { vanillaComponentsJava } from './templates/vanilla-components-java';
import { useVanillaFacts } from './vanilla';
import { generateVanillaBlockRules } from './vanilla-rules';
import { generateVillagerTypes } from './villager-types';
import { generateWorldgen } from './worldgen';

/** The entrypoint classes of a generated project, for `fabric.mod.json`. */
export interface JavaEntrypoints {
  main: string;
  client: string | undefined;
}

/**
 * Generates the Java sources, returning the files and the entrypoints. Throws an `Error`
 * naming the definition when one cannot be generated (an unknown component, action or goal,
 * an undeclared event).
 */
export function generateJavaProject(
  input: JavaProjectInput,
  seams: JavaSeams,
): {
  files: GeneratedFile[];
  entrypoints: JavaEntrypoints;
} {
  // The readers check projectiles, mob effects and particle options against the target's facts.
  useVanillaFacts(seams.vanilla);
  const context: GenerationContext = {
    input,
    seams: projectSeams(input, seams),
    javaRoot: `src/main/java/${input.javaPackage.replaceAll('.', '/')}`,
    files: [],
    scripts: ejectedScripts(input),
    projectTabs: projectTabIds(input.creativeTabs),
    usesActions: false,
    usesApplyEffect: false,
    usesOpenDialog: false,
    usesLaunch: false,
    usesDamage: false,
    usesHeal: false,
    usesRunFunctionAsEntity: false,
    usesRunFunctionAsTriggerActor: false,
    usesRunFunctionAsOwnMob: false,
    usesRunScript: false,
    usesTickLimiter: false,
    usesCooldownMap: false,
    usesVanillaComponents: false,
    usesFollowGoal: false,
    usesBoats: false,
    mobShared: new Set(),
    clientInit: [],
    clientMixins: [],
    mixins: [],
  };
  const throwables = input.items.some((item) => {
    const components = item.definition.components;
    return (
      typeof components === 'object' &&
      components !== null &&
      !Array.isArray(components) &&
      Object.hasOwn(components, 'msm:throwable')
    );
  });
  const classNames = new NameTable();
  classNames.reserve(
    'entity.FollowTypesGoal',
    'entity.MobRangedAttackGoal',
    // The shared mob classes of batch 2 (ADR 0109; B537b).
    ...[
      'MobHabits',
      'HabitGoal',
      'SwoopGoal',
      'RoostGoal',
      'CollectItemsGoal',
      'DigForItemsGoal',
      'PlayDeadGoal',
      'BarterGoal',
      'PhaseChargeGoal',
      'HoverMoveControl',
      'DryBucketItem',
      'MobStorage',
      // The bow pose (ADR 0142 D6; B1014b).
      'MobLauncherGoal',
      'MobAim',
    ].map((name) => `entity.${name}`),
    'client.entity.GeoModelBase',
    'effect.MobEffectBase',
    ...BLOCK_ENTITY_CLASS_NAMES,
    // The shared classes of ADR 0094 and 0095 (imported next to the project's own block and item classes).
    ...Object.values(DRIVER_CLASSES).map((name) => `block.${name}`),
    'item.BagItem',
    'item.BagMenus',
  );
  if (throwables) classNames.reserve('item.ThrowableItem', 'entity.ThrownItemEntity');
  // A block named portal would share the shared class's simple name (ADR 0077 D9).
  const portals = input.blocks.some(isPortal);
  if (portals) classNames.reserve('block.PortalBlock');
  checkLightPortals(input);
  const registrations: string[] = [];
  // Creative tabs before everything that names them (ADR 0096 D2).
  const tabs = generateCreativeTabs(context);
  if (tabs !== undefined) registrations.push(tabs);
  // Sound events first (ADR 0057 D5): effects, items, events and entities name them.
  const sounds = generateSounds(context);
  if (sounds !== undefined) registrations.push(sounds);
  // Particle types next (ADR 0080 D3, D11): effects, blocks and events name them.
  const particles = generateParticles(context);
  if (particles !== undefined) registrations.push(particles.className);
  const effects = generateEffects(context, classNames);
  if (effects !== undefined) registrations.push(effects);
  // Potions after the effects they name and before blocks and items (ADR 0063 D4, D8).
  const potions = generatePotions(context);
  if (potions !== undefined) registrations.push(potions);
  if (throwables) {
    registrations.push('entity.ThrownItemEntity');
    context.files.push(
      {
        path: `${context.javaRoot}/item/ThrowableItem.java`,
        contents: throwableItemJava(input.javaPackage, input.modId, context.seams),
      },
      {
        path: `${context.javaRoot}/entity/ThrownItemEntity.java`,
        contents: thrownItemEntityJava(input.javaPackage, input.modId, thrownItemPath(input)),
      },
    );
  }
  // Fluids after the particle types and before the blocks, as the runtime's registrar (ADR 0099 D1).
  const fluids = generateFluids(context);
  if (fluids !== undefined) registrations.push(fluids.before);
  const blocks = generateBlocks(context, classNames);
  if (blocks !== undefined) registrations.push(blocks.className);
  // Block entity types after the blocks, then the machines' recipe types (ADR 0074 D9, ADR 0075 D11).
  const blockEntities = generateBlockEntities(context, blocks?.blockEntities ?? []);
  if (blockEntities !== undefined) registrations.push(blockEntities);
  // Display blocks after their block entity types (ADR 0142 D4).
  const displays = generateDisplays(context, blocks?.displays ?? []);
  if (displays !== undefined) registrations.push(displays);
  const recipes = generateRecipes(context, blocks?.machines ?? []);
  if (recipes !== undefined) registrations.push(recipes);
  // Screens of a container's or machine's own (ADR 0142 D2), once the blocks are known.
  const screens = writeScreens(context);
  if (screens !== undefined) registrations.push(screens);
  const items = generateItems(context, classNames);
  if (items !== undefined) registrations.push(items);
  const entities = generateEntities(context, classNames);
  if (entities !== undefined) registrations.push(entities.className);
  // Particle emitters of mobs, held items and thrown items (ADR 0142 D8), once both are known.
  writeEmitters(context);
  // Professions after the blocks and items their job sites, secondary blocks and requested items name (ADR 0098 D2).
  const professions = generateProfessions(context);
  if (professions !== undefined) registrations.push(professions);
  // Additions to vanilla content last, as the runtime registers them (ADR 0060 D9).
  const worldgen = generateWorldgen(context);
  if (worldgen !== undefined) registrations.push(worldgen);
  const loot = generateLoot(context);
  if (loot !== undefined) registrations.push(loot);
  // Commands last: they run functions and events at run time (ADR 0096 D1).
  const commands = generateCommands(context);
  if (commands !== undefined) registrations.push(commands);
  // Batch 2 of vanilla parity 3, in the runtime's order: villager types, fluid cauldrons and bottles,
  // game rules, statistics, then mixing (ADR 0112 D3); the rules for vanilla blocks after them (ADR 0105 D4).
  const villagerTypes = generateVillagerTypes(context);
  if (villagerTypes !== undefined) registrations.push(villagerTypes);
  // Boats after every item, as the runtime's MsmBoats.register (ADR 0110 D1).
  if (context.usesBoats) {
    registrations.push('boat.ModBoats');
    context.files.push({
      path: classPath(context, 'boat', 'ModBoats'),
      contents: modBoatsJava(packageOf(context, 'boat'), input.modId, context.seams),
    });
  }
  if (fluids?.after.includes('fluid.FluidCauldrons') === true)
    registrations.push('fluid.FluidCauldrons');
  const gameRules = generateGameRules(context);
  if (gameRules !== undefined) registrations.push(gameRules);
  const stats = generateStats(context);
  if (stats !== undefined) registrations.push(stats);
  if (fluids?.after.includes('fluid.FluidMixing') === true) registrations.push('fluid.FluidMixing');
  const vanillaRules = generateVanillaBlockRules(context);
  if (vanillaRules !== undefined) registrations.push(vanillaRules);
  // The script engine (B1013) with scripts or a run_script action: its services before the
  // registrations, its bridges after them and before the portals' lines, as MsmRuntime orders them.
  const scripting =
    context.scripts.length > 0 || context.usesRunScript
      ? writeScripting(context, context.scripts)
      : undefined;
  const main = generateMod(
    context,
    registrations,
    scripting !== undefined || portals
      ? (file) => [
          ...(scripting?.after(file) ?? []),
          ...(portals ? portalInitLines(file, context) : []),
        ]
      : undefined,
    scripting?.before,
  );
  const leafTints = blocks?.leafTints ?? [];
  const particleTypes = particles?.particles ?? [];
  const client =
    entities === undefined &&
    !throwables &&
    leafTints.length === 0 &&
    particleTypes.length === 0 &&
    fluids === undefined &&
    !context.usesBoats &&
    context.clientInit.length === 0
      ? undefined
      : generateClient(
          context,
          entities?.entities ?? [],
          throwables,
          leafTints,
          particleTypes,
          fluids !== undefined,
          context.usesBoats,
        );
  writeClientMixinConfig(context);
  writeMixinConfig(context);
  writeParticleSpecFiles(context);
  if (context.usesActions) {
    context.files.push({
      path: `${context.javaRoot}/Actions.java`,
      contents: actionsJava(
        input.javaPackage,
        input.modId,
        context.usesApplyEffect,
        context.usesLaunch,
        context.usesDamage,
        context.usesHeal,
        context.usesRunFunctionAsEntity,
        context.usesRunFunctionAsTriggerActor,
        context.usesRunFunctionAsOwnMob,
        context.usesOpenDialog,
      ),
    });
  }
  if (context.usesVanillaComponents) {
    context.files.push({
      path: `${context.javaRoot}/VanillaComponents.java`,
      contents: vanillaComponentsJava(input.javaPackage, input.modId, context.seams),
    });
  }
  if (context.usesTickLimiter) {
    context.files.push({
      path: `${context.javaRoot}/TickLimiter.java`,
      contents: tickLimiterJava(input.javaPackage, input.modId),
    });
  }
  if (context.usesCooldownMap) {
    context.files.push({
      path: `${context.javaRoot}/CooldownMap.java`,
      contents: cooldownMapJava(input.javaPackage),
    });
  }
  if (context.usesFollowGoal) {
    context.files.push({
      path: `${context.javaRoot}/entity/FollowTypesGoal.java`,
      contents: followTypesGoalJava(`${input.javaPackage}.entity`),
    });
  }
  // The shared mob classes of batch 2 (ADR 0109; B537b; traders and shoulder pets since eject 2c), in the entity package.
  const entityPackage = `${input.javaPackage}.entity`;
  const mobShared: Record<string, () => string> = {
    MobHabits: () => mobHabitsJava(entityPackage, input.modId),
    HabitGoal: () => habitGoalJava(entityPackage),
    SwoopGoal: () => swoopGoalJava(entityPackage),
    RoostGoal: () => roostGoalJava(entityPackage),
    CollectItemsGoal: () => collectItemsGoalJava(entityPackage),
    DigForItemsGoal: () => digForItemsGoalJava(entityPackage),
    PlayDeadGoal: () => playDeadGoalJava(entityPackage),
    BarterGoal: () => barterGoalJava(entityPackage),
    PhaseChargeGoal: () => phaseChargeGoalJava(entityPackage),
    HoverMoveControl: () => hoverMoveControlJava(entityPackage),
    DryBucketItem: () => dryBucketItemJava(entityPackage),
    MobStorage: () => mobStorageJava(entityPackage),
    // Traders and shoulder pets (ADR 0098 D1, D4; ADR 0107; ADR 0109 D2; eject 2c).
    Trader: () => traderJava(entityPackage),
    MobTrader: () => mobTraderJava(entityPackage, input.modId),
    TraderReputation: () => traderReputationJava(entityPackage),
    RestockAtWorkSiteGoal: () => restockAtWorkSiteGoalJava(entityPackage, input.modId),
    MobShoulder: () => mobShoulderJava(entityPackage, input.modId),
    PerchOnOwnerGoal: () => perchOnOwnerGoalJava(entityPackage),
    // set_variant and the script API's setVariant (ADR 0142 D12; B1014).
    VariantMob: () => variantMobJava(entityPackage),
    // The bow pose (ADR 0142 D6; B1014b).
    MobLauncherGoal: () => mobLauncherGoalJava(entityPackage),
    MobAim: () => mobAimJava(entityPackage),
  };
  for (const name of [...context.mobShared].sort()) {
    const make = mobShared[name];
    if (make === undefined) throw new Error(`no shared mob class ${name}`);
    context.files.push({ path: `${context.javaRoot}/entity/${name}.java`, contents: make() });
  }
  if (entities?.usesRangedGoal === true) {
    context.files.push({
      path: `${context.javaRoot}/entity/MobRangedAttackGoal.java`,
      contents: rangedAttackGoalJava(`${input.javaPackage}.entity`),
    });
  }
  const files = [...context.files].sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0));
  return { files, entrypoints: { main, client } };
}

/**
 * The path of the thrown item entity type id in the mod's namespace: `thrown_item`, or
 * `thrown_item_<n>` when a project entity already has `<mod id>:thrown_item`.
 */
function thrownItemPath(input: JavaProjectInput): string {
  const taken = new Set(
    input.entities
      .map((entity) => splitId(entity.id))
      .filter((id) => id.namespace === input.modId)
      .map((id) => id.path),
  );
  let path = 'thrown_item';
  for (let n = 2; taken.has(path); n++) path = `thrown_item_${n}`;
  return path;
}

/** Whether the input has an entity whose `msm:animated_model` asks for `renderer: geckolib`. */
function hasGeckolibMob(input: JavaProjectInput): boolean {
  return input.entities.some((entity) => {
    const components = (entity.definition as { components?: unknown }).components;
    if (typeof components !== 'object' || components === null || Array.isArray(components))
      return false;
    const model = (components as Record<string, unknown>)['msm:animated_model'];
    if (typeof model !== 'object' || model === null || Array.isArray(model)) return false;
    return (model as Record<string, unknown>).renderer === 'geckolib';
  });
}

/**
 * The target's seams for one project (ADR 0157's amendment G2, B1219): on `every-project` mobs
 * are drawn with GeckoLib, as before; on `with-a-geckolib-mob` with GeckoLib, only when the
 * project has a `renderer: geckolib` mob, and then the GeckoLib notes replace the target's.
 */
export function projectSeams(input: JavaProjectInput, seams: JavaSeams): ProjectSeams {
  const rule = seams.geckolibMobs;
  if (rule.projects === 'every-project') return { ...seams, mobRenderer: 'geckolib' };
  if (input.geckolib && hasGeckolibMob(input)) {
    return { ...seams, notes: { ...seams.notes, ...rule.notes }, mobRenderer: 'geckolib' };
  }
  return { ...seams, mobRenderer: 'runtime' };
}

/**
 * A target's `JavaProjectGenerator` from its seams (ADR 0157 D1, D2). The entrypoints follow ADR
 * 0033 D2: `<package>.<ModClass>` always and `<package>.client.<ModClass>Client` when the project
 * has entities, throwables, tinted leaves or particle types (the exporter adds the client
 * entrypoint when that file is generated).
 */
export function makeJavaProjectGenerator(seams: JavaSeams): JavaProjectGenerator {
  return {
    generate(input) {
      return generateJavaProject(input, seams).files;
    },
  };
}
