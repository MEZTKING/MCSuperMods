/**
 * State shared by the generator modules while one project is generated.
 *
 * @packageDocumentation
 */

import type { GeneratedFile, JavaProjectInput } from '@msm/plugin-api';
import type { JavaFile } from './java';
import type { EjectedScript } from './scripts';
import type { ProjectSeams } from './seams';

/** The generation of one ejected project. */
export interface GenerationContext {
  readonly input: JavaProjectInput;
  /**
   * What differs between Minecraft versions, from the target (ADR 0157 D2), with this project's
   * mob renderer resolved (B1219).
   */
  readonly seams: ProjectSeams;
  /**
   * The ids of the project's own creative tabs (ADR 0096 D2): their members are listed by the
   * generated `ModCreativeTabs`, so blocks, items and spawn eggs naming one add no tab line.
   */
  readonly projectTabs: ReadonlySet<string>;
  /** `src/main/java/<package path>`. */
  readonly javaRoot: string;
  /** Files generated so far. */
  readonly files: GeneratedFile[];
  /**
   * The project's transpiled scripts (B1013; the input's hidden `scripts`): with any, the script
   * engine is written and project commands fire the script event `command`.
   */
  readonly scripts: readonly EjectedScript[];
  /** Set when a generated class calls the `Actions` helpers. */
  usesActions: boolean;
  /** Set when an event uses `apply_effect` (`Actions.applyEffect` is then written). */
  usesApplyEffect: boolean;
  /** Set when an event uses `open_dialog` (`Actions.openDialog` is then written, ADR 0111 D4). */
  usesOpenDialog: boolean;
  /** Set when an event uses `launch` (`Actions.launch` is then written, ADR 0052). */
  usesLaunch: boolean;
  /** Set when an event uses `damage` (`Actions.damage` is then written, ADR 0055 D4). */
  usesDamage: boolean;
  /** Set when an event uses `heal` (`Actions.heal` is then written, ADR 0055 D4). */
  usesHeal: boolean;
  /**
   * Set when a step block's event uses `run_function` (`Actions.runFunction` then takes the
   * entity to run as, ADR 0058 D1).
   */
  usesRunFunctionAsEntity: boolean;
  /**
   * Set when an ADR 0061 trigger's event uses `run_function` with a non-player actor (the
   * `Actions.runFunction` comment then names every actor).
   */
  usesRunFunctionAsTriggerActor: boolean;
  /**
   * Set when an entity definition's event uses `run_function` (it runs as the mob when there is
   * no player; the `Actions.runFunction` comment then names the mob too).
   */
  usesRunFunctionAsOwnMob: boolean;
  /** Set when an event uses `run_script` (the script engine is then written, B1013; `scripts.ts`). */
  usesRunScript: boolean;
  /** Set when a tick trigger is generated (`TickLimiter.java` is then written, ADR 0061 D4). */
  usesTickLimiter: boolean;
  /** Set when a block has `msm:on_entity_inside` (`CooldownMap.java` is then written). */
  usesCooldownMap: boolean;
  /** Set when an item uses `msm:components` (`VanillaComponents.java` is then written). */
  usesVanillaComponents: boolean;
  /** Set when an entity uses the `follow` goal. */
  usesFollowGoal: boolean;
  /** Set when an item has `msm:boat` (`boat/ModBoats.java` and the client's `BoatRenderers` are then written). */
  usesBoats: boolean;
  /**
   * The shared mob classes of batch 2 (ADR 0109; B537b) a generated entity uses, by simple name in the `entity`
   * package (`MobHabits`, `HabitGoal`, the habit goals, `PhaseChargeGoal`, `HoverMoveControl`, `DryBucketItem`).
   */
  readonly mobShared: Set<string>;
  /**
   * Lines of the client entrypoint's `onInitializeClient` from the client batch's features (B1014),
   * in the order the runtime's `MsmRuntimeClient` inits them; any makes the client entrypoint.
   */
  readonly clientInit: ((file: JavaFile) => string[])[];
  /** Simple names of the client-only Mixins (`<mod id>.client.mixins.json`, B1014). */
  readonly clientMixins: string[];
  /**
   * Simple names of the Mixins in `<mod id>.mixins.json`, in its order: the script events' (B1013)
   * and a version's own (ADR 0157 D4, C19); the config is written when there is any.
   */
  readonly mixins: string[];
}

/** The file path of a class in a sub-package (`''` for the mod package itself). */
export function classPath(
  context: GenerationContext,
  subPackage: string,
  simpleName: string,
): string {
  return subPackage === ''
    ? `${context.javaRoot}/${simpleName}.java`
    : `${context.javaRoot}/${subPackage.replaceAll('.', '/')}/${simpleName}.java`;
}

/** The fully qualified name of a sub-package. */
export function packageOf(context: GenerationContext, subPackage: string): string {
  return subPackage === ''
    ? context.input.javaPackage
    : `${context.input.javaPackage}.${subPackage}`;
}
