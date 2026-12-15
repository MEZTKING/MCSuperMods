/**
 * What differs between Minecraft versions in an ejected Java project (ADR 0157 D2): each target
 * fills a {@link JavaSeams} in its own `src/java-project/seams.ts` and makes its generator with
 * `makeJavaProjectGenerator(seams)`. The shared generator never names a class, method or field
 * that exists in one version only; where the Java differs, it asks the seam. The members are the
 * sites the spike B1340 found (`docs/reference/spikes/b1340/README.md`, JQ3: C01 to C18, and the
 * emitted lines that name a version), each named by its change.
 *
 * Text members are Java exactly as written into the file: whole lines carry their indentation and
 * no line end, and a list of lines is written one line each (an empty list writes nothing).
 *
 * @packageDocumentation
 */

import type { ArgumentTypes } from './commands';
import type { ThrowableSpec } from './items';
import type { JavaFile } from './java';
import type { OptionField } from './particles';
import type { BlockSoundsSpec } from './sounds-and-pairs';

/** Block sounds, set types and plants (C01 to C07). */
export interface BlockSeams {
  /** The `sound_type` names a block may give, in lower case (C01). */
  readonly soundTypes: readonly string[];
  /**
   * Imports the class whose constants are the sound types into `file` and returns how the code
   * names it (C01). Called once for `ModBlocks`, whether or not a block uses it.
   */
  soundTypeClass(file: JavaFile): string;
  /** The constant of a sound type, given its name in upper case (C01). */
  soundTypeConstant(name: string): string;
  /**
   * `ModBlocks.ownSounds(...)` of a block with `block_sounds` (C02), given the upper-case name of
   * the block's `sound_type`.
   */
  ownSounds(
    file: JavaFile,
    modBlocks: string,
    blockId: string,
    soundType: string,
    spec: BlockSoundsSpec,
  ): string;
  /**
   * The `ModBlocks` helpers `ownSounds`, `ownSetType` and `soundEvent` (C02, C03), as lines at
   * indentation level 0, starting with an empty line.
   */
  ownSoundsHelpers(file: JavaFile, modId: string): string[];
  /** The `WoodType` accessors of a sign's and a hanging sign's sounds (C04). */
  readonly woodTypeSounds: { readonly sign: string; readonly hangingSign: string };
  /** MSM's set type names (`BlockType.SetType`) to vanilla's `BlockSetType` constants (C05). */
  readonly setTypes: Readonly<Record<string, string>>;
  /** The argument of a leaves block that gives it no ambient sound (C06). */
  leavesNoAmbientSound(file: JavaFile): string;
  /**
   * The last lines of a sapling's `GROWER` comment (from its last text line through ` *\/`) and
   * the field's first line, up to the first tree list (C07), given the simple name of
   * `TreeGrower` and the sapling's id.
   */
  saplingGrower(treeGrower: string, blockId: string): string[];
}

/** How a dispenser throws a throwable item (C08, with C20's `dispensable`). */
export interface ThrowableSeams {
  /** Lines of `ModItems.register()` for one throwable, given its field. */
  registerLines(file: JavaFile, field: string, throwable: ThrowableSpec): string[];
  /** Lines added to a throwable's item properties chain (each begins `        .`). */
  propertyLines(file: JavaFile, throwable: ThrowableSpec): string[];
  /**
   * `item/ThrowableItem.java`: what follows the class comment's sentence on damage (its words on
   * dispensers, line breaks included).
   */
  readonly classNote: string;
  /**
   * `item/ThrowableItem.java`: the members after `asProjectile` (each line indented, the empty
   * line before each member included).
   */
  readonly dispenseMembers: readonly string[];
}

/** Boats (C10's raw form is in {@link EntityRendererSeams}; C13 here). */
export interface BoatSeams {
  /** The factory `ModBoats.itemFor` takes, up to the item properties: `boat -> new <type>(boat, `. */
  itemFactory(type: string): string;
  /** Lines added to a boat item's properties chain. */
  itemPropertyLines(file: JavaFile): string[];
  /** The constructor of a boat item class of the project's own, given the simple names. */
  itemConstructor(
    name: string,
    entityType: string,
    abstractBoat: string,
    itemType: string,
  ): string[];
  /** `boat/ModBoats.java`: import lines between `Registry` and `BuiltInRegistries`. */
  readonly imports: readonly string[];
  /** `boat/ModBoats.java`: import lines between `Item` and the logger. */
  readonly blockImports: readonly string[];
  /** `boat/ModBoats.java`: the chest boat item, given the entity type's and the key's variables. */
  chestItem(type: string, key: string): string;
  /** `boat/ModBoats.java`: statements giving a boat item its dispenser behaviour. */
  dispenseLines(item: string, type: string): string[];
  /**
   * `boat/ModBoats.java`: the class comment's last paragraph, from ` * <p>{@link #register}` to the
   * line naming `BoatRenderers`, which says where the boats' dispenser behaviour comes from (F2).
   */
  readonly registerNote: string;
}

/** Entity renderer registration (C10). */
export interface EntityRendererSeams {
  /** `<renderers>.register(` with the arguments before the entity type, imports into `file`. */
  register(file: JavaFile): string;
  /** The same in a class whose imports are written out, with a type argument (`AbstractBoat`). */
  registerQualified(typeArgument: string): string;
}

/** Points of interest of villager professions (C14). */
export interface ProfessionSeams {
  /** Classes `ModProfessions` imports for its point of interest registration. */
  readonly imports: readonly string[];
  /** The comment line above the registration call. */
  readonly registerComment: string;
  /** The lines logging a failed registration. */
  readonly registerFailure: readonly string[];
  /** The method `registerPoi(Identifier id, Block jobSite)`, with its annotations. */
  readonly registerPoi: readonly string[];
}

/** Commands (C15, C16). */
export interface CommandSeams {
  /** MSM's argument kinds as the target's `TargetFacts.commands.argumentTypes` write them. */
  readonly argumentTypes: ArgumentTypes;
  /** The `.requires(...)` of a command with a permission level from 1 to 4. */
  permission(file: JavaFile, commands: string, level: number): string;
}

/** Fluids (C17). */
export interface FluidSeams {
  /** The fluid classes, by simple name, in the `fluid` package. */
  readonly classNames: readonly string[];
  /** The fluid classes' sources, as `[simple name, source]`. */
  classes(fluidPackage: string): [string, string][];
  /** `fluid/FluidRegistry.java`: import lines between `Registry` and `BuiltInRegistries`. */
  readonly registryImports: readonly string[];
  /** `fluid/FluidRegistry.java`: import lines between `Block` and `BlockEntity`. */
  readonly registryBlockImports: readonly string[];
  /** `fluid/FluidRegistry.java`: lines before the block and bucket keys (the dispenser lookup). */
  readonly dispenseLookup: readonly string[];
  /** `fluid/FluidRegistry.java`: what follows `.setId(bucketKey)` on the bucket's properties. */
  readonly bucketProperties: string;
  /** `fluid/FluidRegistry.java`: lines after the bucket is set (its dispenser behaviour). */
  readonly dispenseRegistration: readonly string[];
  /** `fluid/FluidRegistry.java`: the list of fluid ids one definition takes. */
  readonly registeredIds: string;
  /** `client/fluid/FluidRenderers.java`: the statement registering one fluid's renderer. */
  readonly rendererRegister: string;
  /**
   * `fluid/FluidRegistry.java`: the class comment's first line, which says what one definition
   * registers (two fluids, or one fluid whose states are its source and flowing liquid).
   */
  readonly registryNote: string;
  /** `fluid/FluidRegistry.java`: the comment of the `Fluids` record. */
  readonly fluidsNote: string;
  /** `fluid/FluidRegistry.java`: the `flowingId` method with the empty line before it; none for one fluid a liquid. */
  readonly flowingIdMethod: readonly string[];
  /** `client/fluid/FluidRenderers.java`: the class comment's second line (which fluids a renderer covers). */
  readonly renderersNote: string;
  /**
   * The version-only Mixins of the runtime the eject copies for a project with a water-like or
   * lava-like fluid (C19; `tools/sync-runtime-sources`), by path under the runtime's package: on a
   * version whose entities need one to swim in such a fluid. Empty when the fluid tags suffice.
   */
  readonly entityMixins: Readonly<Record<string, string>>;
}

/**
 * Vanilla facts the generator checks definitions against (the target's `TargetFacts`, which this
 * package cannot import; each target's tests keep them equal).
 */
export interface VanillaSeams {
  /** The vanilla items a mob may fire (`TargetFacts.entities.projectileItems`). */
  readonly projectileItems: readonly string[];
  /** Vanilla's mob effects by path (the vendored `mob_effect` registry). */
  readonly mobEffects: readonly string[];
  /**
   * The options fields of each particle type that takes options, as vanilla's codecs read them
   * (the vendored vanilla-mcdoc `minecraft:particle` dispatcher); every other particle type takes
   * none.
   */
  readonly particleOptions: Readonly<Record<string, Readonly<Record<string, OptionField>>>>;
}

/**
 * How ejected mobs are drawn (ADR 0157 D5 as amended after B1340): `geckolib`, GeckoLib's
 * controllers and models with GeckoLib nested; or `runtime`, the runtime's own renderer of `auto`
 * and `vanilla` mobs copied into the project (`MsmVanillaRenderer` with a generated `MobLook` and
 * `DrawnMob`), with no GeckoLib, where a `renderer: geckolib` mob cannot be ejected.
 */
export type MobRenderer = 'geckolib' | 'runtime';

/**
 * Which projects' mobs GeckoLib draws on a target with GeckoLib (`JavaProjectInput.geckolib`;
 * ADR 0157's amendment G2, B1219). `every-project`: every mob of every project, whatever its
 * renderer (ADR 0072 D8). `with-a-geckolib-mob`: every mob of a project that has a
 * `renderer: geckolib` mob, written with `notes` in place of the target's `emitterMobs` and
 * `emitterGeo`; a project without one keeps the runtime's renderer copied (ADR 0157 D5 as
 * amended). Without GeckoLib, `with-a-geckolib-mob` always keeps the runtime's renderer and a
 * `renderer: geckolib` mob cannot be ejected. Each target's `seams.ts` says which it takes.
 */
export type GeckolibMobs =
  | { readonly projects: 'every-project' }
  | {
      readonly projects: 'with-a-geckolib-mob';
      readonly notes: Pick<VersionNotes, 'emitterMobs' | 'emitterGeo'>;
    };

/** Emitted comment lines that name a Minecraft version, the same bytes as the target wrote them. */
export interface VersionNotes {
  /** `block/type/ModBedBlock.java`, `addHome`'s comment, first line. */
  readonly bedHome: string;
  /** `portal/PortalFrame.java`, `FILL_FLAGS`' comment, second line. */
  readonly portalFillFlags: string;
  /** `ModVanillaBlockRules.java`, the comment of `age`. */
  readonly copperAge: string;
  /** `block/ContainerMenus.java`, the class comment's last line. */
  readonly containerMenusSlot: string;
  /** `client/particle/ModParticle.java`, the class comment's last two lines. */
  readonly particleLayers: string;
  /**
   * `client/emitter/EmitterSources.java`, the class comment's last two lines, which say how the
   * project's mobs are drawn (F2).
   */
  readonly emitterMobs: string;
  /** `client/emitter/EmitterSources.java`, the comment of `geo` (F2). */
  readonly emitterGeo: string;
}

/** Everything that differs between versions in an ejected project (ADR 0157 D2). */
export interface JavaSeams {
  readonly blocks: BlockSeams;
  readonly throwables: ThrowableSeams;
  /** The properties after `.setId(key)` of a spawn egg, given the entity type's variable (C09). */
  spawnEggProperties(file: JavaFile, entityType: string): string;
  readonly entityRenderers: EntityRendererSeams;
  /** `VanillaComponents.java`: the registry lookup its ops decode over (C11). */
  readonly componentLookup: string;
  /** The `getUpdateTag` method of the container and machine block entities, without `@Override` (C12). */
  readonly blockEntityUpdateTag: string;
  readonly boats: BoatSeams;
  readonly professions: ProfessionSeams;
  readonly commands: CommandSeams;
  readonly fluids: FluidSeams;
  /**
   * The runtime's version seams the client batch copies (C18), by path under the runtime's package,
   * byte for byte (`tools/sync-runtime-sources`).
   */
  readonly clientSeams: Readonly<Record<string, string>>;
  readonly notes: VersionNotes;
  readonly vanilla: VanillaSeams;
  /** Which projects' mobs GeckoLib draws (B1219). */
  readonly geckolibMobs: GeckolibMobs;
}

/**
 * A target's seams for one project (B1219): its mobs' renderer resolved from `geckolibMobs` and the
 * input, and the notes that go with it. The generator reads only these.
 */
export interface ProjectSeams extends JavaSeams {
  readonly mobRenderer: MobRenderer;
}
