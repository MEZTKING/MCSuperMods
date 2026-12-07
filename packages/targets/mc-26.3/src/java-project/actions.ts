/**
 * Events and actions (ADR 0025 D4): each event of a definition becomes a private method
 * `event_<name>(ServerLevel level, BlockPos base, Vec3 origin, Player player, Entity entity,
 * int depth)` on the owning class, whose body is the actions as straight-line calls to the
 * generated `Actions` helpers. Mirrors the runtime's `EventRunner.run`: the depth guard
 * first (16), then the actions in order; `trigger_event` is a direct call with `depth + 1`;
 * `play_animation` calls `triggerAnim` on entities and is left out with a comment elsewhere
 * (the runtime drops it at load); `apply_effect` (ADR 0044 D2) gives its effect to `self` (the
 * player, else the entity of an entity definition) or `other` (the player for block and item
 * events; for entity events the player, or the mob an entity hits through `on_attack`, passed
 * as an extra `LivingEntity other` parameter only to entity definitions that need it).
 * Status effects (ADR 0055) and throwable items (ADR 0056) are owners too: in an effect event
 * the holder is `entity`, `other` and (when a player) `player`; in a throwable's events `self`
 * is the thrower (the player, else the thrower entity) and `other` the living entity hit, so
 * both take the `other` parameter when an action targets it, as entities do. `damage` and
 * `heal` (ADR 0055 D4) take the same targets as `apply_effect`. A block with `msm:on_step`
 * (ADR 0058 D1, the runtime's `EventContext.forBlockStep`) passes a stepper that is not a
 * player as `entity`: `self` and `other` are then the player, else the stepper (living for
 * `apply_effect`, `damage`, `heal` and an `other` launch), `run_function` runs as the player,
 * else the stepper, and `play_sound` stays in the block sound source. The triggers of ADR 0061
 * follow the same actor rule: a block with `msm:on_place` or `msm:on_entity_inside` is a
 * `step_block` (the placer or the entity inside is the actor), and an item with `msm:on_hit`,
 * `msm:while_held` or `msm:while_worn` is an `actor_item`: `self` is the player, else the mob
 * attacking with or holding the item, `other` is a parameter (the entity hit, the holder, or the
 * player of `msm:on_use` and `msm:on_use_on_block`), and `run_function` runs as the player, else
 * that mob (the runtime's `EventContext.forItemHit` and `forHolder`, ADR 0061 D1). In an
 * entity's own events `run_function` runs as the player when the event has one (the player who
 * interacts with, hurts or kills the entity, or the player it hits), else as the entity itself,
 * so `@s` in `msm:on_tick` and `msm:on_spawn` is the mob (the runtime's `EventRunner`).
 * `light_portal` (ADR 0077 D3 (b)) lights the named portal block of the project in an empty frame
 * at the event's block (else its base) or a neighbour, through the generated
 * `portal/PortalLighting` (`portals.ts` fails generation for a `portal` that is no project portal).
 * `spawn_particle` (ADR 0080 D5) with a plain particle id keeps `Actions.spawnParticle`; with an
 * options object, `motion` or `force` it calls the generated `particle/ParticleSpecs.spawn` with
 * a constant of the class holding the particle, parsed once (`particles.ts`, which also checks the
 * particle more strictly than the runtime).
 *
 * @packageDocumentation
 */

import { writeModelActions } from './client-batch';
import type { GenerationContext } from './context';
import {
  identifierExpression,
  indent,
  type JavaFile,
  javaFloat,
  javaInt,
  javaString,
} from './java';
import { eventMethodNames } from './names';
import {
  needsParticleSpecs,
  noteParticleSpecs,
  readSpawnParticle,
  spawnLine,
  specExpression,
} from './particles';
import type { Reader } from './read';

/**
 * Where an event's definition lives. `step_block` is a block with `msm:on_step`,
 * `msm:on_place` or `msm:on_entity_inside`, whose events may run with an actor that is not a
 * player (ADR 0058 D1, ADR 0061 D2); `actor_item` is an item with `msm:on_hit`,
 * `msm:while_held` or `msm:while_worn`, whose events may run with a mob as the actor (ADR 0061
 * D1).
 */
export type EventOwnerKind =
  | 'block'
  | 'step_block'
  | 'item'
  | 'actor_item'
  | 'entity'
  | 'effect'
  | 'throwable';

/**
 * Whether `self` falls back to the event's entity when there is no player (entities, effect
 * holders, throwers and the stepper of a step block); for other blocks and plain items `self`
 * is the player.
 */
function selfFallsBackToEntity(kind: EventOwnerKind): boolean {
  return (
    kind === 'entity' ||
    kind === 'effect' ||
    kind === 'throwable' ||
    kind === 'step_block' ||
    kind === 'actor_item'
  );
}

/**
 * Whether the event methods take an `other` parameter when an action targets it (entities,
 * effects, throwables). Blocks and plain items use the player; a step block derives `other`
 * from the player or the stepper, as the runtime's `forBlockStep`.
 */
function takesOther(kind: EventOwnerKind): boolean {
  return kind === 'entity' || kind === 'effect' || kind === 'throwable' || kind === 'actor_item';
}

/**
 * Action types the generator writes. `run_script` (ADR 0032 D4) calls the copied script engine's
 * `ScriptHost.runAction` (ADR 0142 D10, B1013; `scripts.ts`); the exporter removes it only when it
 * leaves the scripts out (a host without a transpiler).
 */
export const ACTION_TYPES = [
  'run_function',
  'spawn_particle',
  'set_block_state',
  'give_item',
  'play_sound',
  'trigger_event',
  'play_animation',
  'apply_effect',
  'launch',
  'damage',
  'heal',
  'light_portal',
  'open_dialog',
  'run_script',
  'set_variant',
  'play_block_animation',
] as const;

/** The default `play_animation` controller (the runtime's `TRIGGERED_CONTROLLER`). */
export const TRIGGERED_CONTROLLER = 'msm_triggered';

/** The parsed `events` object of a definition. */
export interface Events {
  /** Action readers per event id, ids sorted. */
  readonly byId: ReadonlyMap<string, readonly Reader[]>;
  /** Method name per event id. */
  readonly methods: ReadonlyMap<string, string>;
  /**
   * Whether the event methods take a `LivingEntity other` parameter after `entity`: entity,
   * effect and throwable definitions with an action whose target is `other` (blocks and plain
   * items use `player`).
   */
  readonly otherParameter: boolean;
  /** Whether any action is `apply_effect` (the `Actions` helper then has `applyEffect`). */
  readonly appliesEffects: boolean;
  /** Whether an `open_dialog` action is used (ADR 0111 D4; `Actions.openDialog` is then written). */
  readonly opensDialogs: boolean;
  /** Whether a `run_script` action is used (the script engine is then written, B1013). */
  readonly runsScripts: boolean;
  /** Whether any action is `launch` (the `Actions` helper then has `launch`, ADR 0052). */
  readonly launches: boolean;
  /** Whether any action is `damage` (the `Actions` helper then has `damage`, ADR 0055 D4). */
  readonly damages: boolean;
  /** Whether any action is `heal` (the `Actions` helper then has `heal`, ADR 0055 D4). */
  readonly heals: boolean;
  /**
   * Whether `run_function` runs as the player, else the event's entity (a step block's stepper,
   * ADR 0058 D1; an ADR 0061 trigger's actor; an entity definition's own mob), rather than as
   * the player only.
   */
  readonly functionsAsActor: boolean;
  /** Whether the owner is an entity definition (`run_function` then runs as the mob itself). */
  readonly ownMob: boolean;
  /**
   * Whether the owner has an ADR 0061 trigger whose actor may be an entity that is not a player
   * (`msm:on_place`, `msm:on_entity_inside`, `msm:on_hit`, `msm:while_held`, `msm:while_worn`).
   */
  readonly triggerActor: boolean;
  /**
   * Whether an event uses `run_function` with {@link Events.functionsAsActor}
   * (`Actions.runFunction` then takes any entity to run as).
   */
  readonly runsFunctionsAsStepper: boolean;
  /**
   * Whether a `spawn_particle` has an options object, `motion` or `force` (the generated
   * `ParticleSpecs` is then written, ADR 0080 D5).
   */
  readonly particleSpecs: boolean;
}

/** Actions whose `target` is `self` or `other`. */
const TARGETED_ACTIONS = ['apply_effect', 'launch', 'damage', 'heal', 'open_dialog'];

/**
 * Reads and checks a definition's `events`: every event has an `actions` list, every action
 * a known `type`, every `trigger_event` names a declared event.
 *
 * @param triggerActor - Whether the owner has an ADR 0061 trigger with a non-player actor
 *   (`run_function` then runs as that actor when there is no player, also for a throwable).
 */
export function readEvents(definition: Reader, kind: EventOwnerKind, triggerActor = false): Events {
  const events = definition.object('events');
  const byId = new Map<string, Reader[]>();
  if (events !== undefined) {
    for (const id of events.keys()) {
      const event = events.requiredObject(id);
      event.onlyKeys(['actions'], 'event key');
      if (!event.has('actions')) event.fail('actions is missing');
      const actions = event.objects('actions');
      for (const action of actions) {
        const type = action.requiredString('type');
        if (!(ACTION_TYPES as readonly string[]).includes(type)) {
          action.fail(`action type '${type}' cannot be ejected`);
        }
      }
      byId.set(id, actions);
    }
  }
  for (const actions of byId.values()) {
    for (const action of actions) {
      if (action.requiredString('type') === 'trigger_event') {
        const target = action.requiredString('event');
        if (!byId.has(target))
          action.fail(`trigger_event names event ${target}, which is not declared in events`);
      }
    }
  }
  const used = new Set<string>();
  let otherTarget = false;
  let particleSpecs = false;
  for (const actions of byId.values()) {
    for (const action of actions) {
      const type = action.requiredString('type');
      used.add(type);
      if (type === 'spawn_particle') {
        // Checked here, so an event no component fires is still checked (ADR 0080 D11).
        readSpawnParticle(action);
        if (needsParticleSpecs(action)) particleSpecs = true;
      }
      if (TARGETED_ACTIONS.includes(type) && effectTarget(action) === 'other') otherTarget = true;
    }
  }
  return {
    byId,
    methods: eventMethodNames([...byId.keys()]),
    // A run_script handler sees the other entity (ActionEvent.other), so it takes the parameter too.
    otherParameter: takesOther(kind) && (otherTarget || used.has('run_script')),
    appliesEffects: used.has('apply_effect'),
    opensDialogs: used.has('open_dialog'),
    runsScripts: used.has('run_script'),
    launches: used.has('launch'),
    damages: used.has('damage'),
    heals: used.has('heal'),
    functionsAsActor: actorFunctions(kind, triggerActor),
    triggerActor,
    ownMob: kind === 'entity',
    runsFunctionsAsStepper: actorFunctions(kind, triggerActor) && used.has('run_function'),
    particleSpecs,
  };
}

/**
 * Whether `run_function` runs as the actor when there is no player (ADR 0058 D1, ADR 0061 D1;
 * for an entity definition the mob itself).
 */
function actorFunctions(kind: EventOwnerKind, triggerActor: boolean): boolean {
  return kind === 'step_block' || kind === 'actor_item' || kind === 'entity' || triggerActor;
}

/** The `target` of an `apply_effect`, `launch`, `damage` or `heal`: `self` (the default) or `other`. */
function effectTarget(action: Reader): string {
  const target = action.string('target', 'self');
  if (target !== 'self' && target !== 'other') {
    action.fail(`target '${target}' is not one of self, other`);
  }
  return target;
}

/**
 * The duration in ticks of `seconds`, as the runtime's `Math.round(seconds * 20)` over Java
 * floats.
 */
export function ticksOf(seconds: number): number {
  return Math.round(Math.fround(Math.fround(seconds) * 20));
}

/**
 * The method name of an event a component names; fails when the event is not declared.
 *
 * @param reader - The component, for the error message.
 * @param events - The definition's events.
 * @param id - The event id.
 */
export function eventMethod(reader: Reader, events: Events, id: string): string {
  return (
    events.methods.get(id) ?? reader.fail(`names event ${id}, which is not declared in events`)
  );
}

/**
 * Whether the events need the `Actions` helper class: every event method starts with the
 * `Actions.tooDeep` depth guard, so any declared event does, even one whose actions are only
 * `trigger_event` and `play_animation`.
 */
export function usesActions(events: Events): boolean {
  return events.byId.size > 0;
}

/**
 * Records which `Actions` helpers a definition's events need and returns the name to call
 * them by from `file` (`Actions`, imported when the events use it).
 */
export function noteActions(context: GenerationContext, file: JavaFile, events: Events): string {
  MOD_PACKAGES.set(file, context.input.javaPackage);
  CONTEXTS.set(file, context);
  if (!usesActions(events)) return 'Actions';
  context.usesActions = true;
  if (events.appliesEffects) context.usesApplyEffect = true;
  if (events.opensDialogs) context.usesOpenDialog = true;
  if (events.launches) context.usesLaunch = true;
  if (events.damages) context.usesDamage = true;
  if (events.heals) context.usesHeal = true;
  if (events.runsFunctionsAsStepper) context.usesRunFunctionAsEntity = true;
  if (events.runsFunctionsAsStepper && events.triggerActor)
    context.usesRunFunctionAsTriggerActor = true;
  if (events.runsFunctionsAsStepper && events.ownMob) context.usesRunFunctionAsOwnMob = true;
  if (events.particleSpecs) noteParticleSpecs(context);
  if (events.runsScripts) context.usesRunScript = true;
  return file.use(`${context.input.javaPackage}.Actions`);
}

/**
 * The mod package of each file whose events are written, recorded by {@link noteActions} (which
 * every owner calls before {@link eventMethods}), for actions that call a generated class
 * outside the `Actions` helper (`light_portal`).
 */
const MOD_PACKAGES = new WeakMap<JavaFile, string>();

/** The generation of each file whose events are written (for actions that write shared classes). */
const CONTEXTS = new WeakMap<JavaFile, GenerationContext>();

/** Every `play_animation` of the events as `[controller, animation]`, events in id order. */
export function playAnimations(events: Events): [string, string][] {
  const out: [string, string][] = [];
  for (const actions of events.byId.values()) {
    for (const action of actions) {
      if (action.requiredString('type') === 'play_animation') {
        out.push([
          action.string('controller', TRIGGERED_CONTROLLER),
          action.requiredString('animation'),
        ]);
      }
    }
  }
  return out;
}

/**
 * A call of an event method from a trigger.
 *
 * @param method - The event method name.
 * @param args - `level, base, origin, player, entity` expressions, plus `other` when the
 *   events take it ({@link Events.otherParameter}).
 */
export function fireCall(method: string, args: string): string {
  return `${method}(${args}, 1);`;
}

/**
 * The event methods of a definition, sorted by event id.
 *
 * @param file - The file the methods go into (imports are added to it).
 * @param events - The definition's events.
 * @param kind - The owner's kind; only entities play animations.
 * @param actionsClass - The simple name of the `Actions` helper class as seen from `file`.
 */
export function eventMethods(
  file: JavaFile,
  events: Events,
  kind: EventOwnerKind,
  actionsClass: string,
): string[] {
  if (events.byId.size === 0) return [];
  const serverLevel = file.use('net.minecraft.server.level.ServerLevel');
  const blockPos = file.use('net.minecraft.core.BlockPos');
  const vec3 = file.use('net.minecraft.world.phys.Vec3');
  const player = file.use('net.minecraft.world.entity.player.Player');
  const entity = file.use('net.minecraft.world.entity.Entity');
  const other = events.otherParameter
    ? `, ${file.use('net.minecraft.world.entity.LivingEntity')} other`
    : '';
  const lines: string[] = [];
  // Particles of spawn_particle actions that go through ParticleSpecs, as constants parsed once.
  const particleFields = new Map<Reader, string>();
  if (events.particleSpecs) {
    const modPackage =
      MOD_PACKAGES.get(file) ??
      [...events.byId.values()][0]?.[0]?.fail('spawn_particle: the events were not noted');
    const specs = file.use(`${modPackage}.particle.ParticleSpecs`);
    lines.push(
      '',
      '/** The particles of the spawn_particle actions below (ADR 0080 D5), parsed once. */',
    );
    const byExpression = new Map<string, string>();
    for (const actions of events.byId.values()) {
      for (const action of actions) {
        if (action.requiredString('type') !== 'spawn_particle' || !needsParticleSpecs(action)) {
          continue;
        }
        const info = readSpawnParticle(action);
        const expression = specExpression(file, info.particle, modPackage as string);
        let field = byExpression.get(expression);
        if (field === undefined) {
          field = `PARTICLE_${byExpression.size + 1}`;
          byExpression.set(expression, field);
          lines.push(`private static final ${specs}.Spec ${field} = ${expression};`);
        }
        particleFields.set(action, field);
      }
    }
  }
  for (const [id, actions] of events.byId) {
    const method = events.methods.get(id) as string;
    lines.push(
      '',
      `/** Event {@code ${id}}. */`,
      `private void ${method}(${serverLevel} level, ${blockPos} base, ${vec3} origin, ${player} player, ${entity} entity${other}, int depth) {`,
    );
    const body: string[] = [
      `if (${actionsClass}.tooDeep(OWNER, ${javaString(id)}, depth)) {`,
      '    return;',
      '}',
    ];
    for (const action of actions) {
      body.push(...actionLines(file, id, action, events, kind, actionsClass, particleFields));
    }
    lines.push(...indent(body), '}');
  }
  return lines;
}

function actionLines(
  file: JavaFile,
  eventId: string,
  action: Reader,
  events: Events,
  kind: EventOwnerKind,
  actions: string,
  particleFields: ReadonlyMap<Reader, string>,
): string[] {
  const type = action.requiredString('type');
  switch (type) {
    case 'run_function': {
      action.onlyKeys(['type', 'function'], 'run_function field');
      // ADR 0058 D1: in a block step event without a player, the function runs as the stepper;
      // ADR 0061 D1, D2: the same for a placer, an entity inside and an item's mob actor; in an
      // entity's own event, the mob itself.
      const as = events.functionsAsActor ? 'player != null ? player : entity' : 'player';
      return [
        `${actions}.runFunction(OWNER, level, origin, ${as}, ${javaString(action.requiredString('function'))});`,
      ];
    }
    case 'spawn_particle': {
      const info = readSpawnParticle(action);
      const field = particleFields.get(action);
      if (field !== undefined) {
        const modPackage =
          MOD_PACKAGES.get(file) ?? action.fail('spawn_particle: the events were not noted');
        return [spawnLine(file, info, field, modPackage)];
      }
      // A plain particle id without motion or force: the Actions helper, as before ADR 0080.
      const particle = javaString(action.requiredString('particle'));
      const count = javaInt(info.count);
      const spread = javaFloat(info.spread);
      const speed = javaFloat(info.speed);
      return [
        `${actions}.spawnParticle(OWNER, level, origin, ${particle}, ${count}, ${spread}, ${speed});`,
      ];
    }
    case 'set_block_state': {
      action.onlyKeys(['type', 'state', 'offset'], 'set_block_state field');
      const state = javaString(action.requiredString('state'));
      const offset = offsetOf(action);
      return [
        `${actions}.setBlockState(OWNER, level, base, ${state}, ${offset.map(javaInt).join(', ')});`,
      ];
    }
    case 'give_item':
      action.onlyKeys(['type', 'item', 'count'], 'give_item field');
      return [
        `${actions}.giveItem(OWNER, level, player, ${javaString(action.requiredString('item'))}, ${javaInt(action.integer('count', 1))});`,
      ];
    case 'play_sound': {
      action.onlyKeys(['type', 'sound', 'volume', 'pitch'], 'play_sound field');
      const sound = javaString(action.requiredString('sound'));
      const volume = javaFloat(action.number('volume', 1));
      const pitch = javaFloat(action.number('pitch', 1));
      // Block events always play in the block sound source (ADR 0058 D1), even with a stepping mob.
      const entity = kind === 'step_block' ? 'null' : 'entity';
      return [
        `${actions}.playSound(OWNER, level, origin, ${entity}, ${sound}, ${volume}, ${pitch});`,
      ];
    }
    case 'trigger_event': {
      action.onlyKeys(['type', 'event'], 'trigger_event field');
      const method = eventMethod(action, events, action.requiredString('event'));
      const other = events.otherParameter ? ', other' : '';
      return [`${method}(level, base, origin, player, entity${other}, depth + 1);`];
    }
    case 'play_animation': {
      action.onlyKeys(['type', 'animation', 'controller'], 'play_animation field');
      const animation = action.requiredString('animation');
      const controller = action.string('controller', TRIGGERED_CONTROLLER);
      if (kind === 'entity')
        return [`triggerAnim(${javaString(controller)}, ${javaString(animation)});`];
      return [
        `// play_animation '${animation.replace(/[\r\n]/g, ' ')}' left out: only entities with GeckoLib play animations.`,
      ];
    }
    case 'apply_effect': {
      action.onlyKeys(['type', 'effect', 'seconds', 'amplifier', 'target'], 'apply_effect field');
      const effect = javaString(action.requiredString('effect'));
      const seconds = action.requiredNumber('seconds');
      if (seconds < 0) action.fail('seconds must be at least 0');
      const amplifier = action.integer('amplifier', 0);
      if (amplifier < 0 || amplifier > 255) action.fail('amplifier must be 0 to 255');
      const target = livingTarget(file, action, events, kind);
      return [
        `${actions}.applyEffect(OWNER, ${target}, ${effect}, ${javaInt(ticksOf(seconds))}, ${javaInt(amplifier)});`,
      ];
    }
    case 'open_dialog': {
      // ADR 0111 D4 (the runtime's EventRunner.openDialog): the target as launch's, a player only.
      action.onlyKeys(['type', 'dialog', 'target'], 'open_dialog field');
      const dialog = action.requiredString('dialog');
      if (!/^([a-z0-9_.-]+:)?[a-z0-9_./-]+$/.test(dialog))
        action.fail(`dialog '${dialog}' is not an id`);
      let target: string;
      if (effectTarget(action) === 'other') {
        target = events.otherParameter
          ? 'other'
          : kind === 'step_block'
            ? livingFallback(file)
            : 'player';
      } else if (selfFallsBackToEntity(kind)) {
        target = 'player != null ? player : entity';
      } else {
        target = 'player';
      }
      return [
        `${actions}.openDialog(OWNER, ${target}, ${javaString(dialog.includes(':') ? dialog : `minecraft:${dialog}`)});`,
      ];
    }
    case 'launch': {
      action.onlyKeys(['type', 'strength', 'direction', 'up', 'add', 'target'], 'launch field');
      const strength = action.requiredNumber('strength');
      if (strength < 0 || strength > 10) action.fail('strength must be 0 to 10');
      const direction = action.string('direction', 'look');
      if (!['look', 'horizontal', 'up'].includes(direction)) {
        action.fail(`direction '${direction}' is not one of look, horizontal, up`);
      }
      const up = action.optionalNumber('up') ?? 0;
      if (up < -10 || up > 10) action.fail('up must be -10 to 10');
      const add = action.boolean('add', false);
      let target: string;
      if (effectTarget(action) === 'other') {
        target = events.otherParameter
          ? 'other'
          : kind === 'step_block'
            ? livingFallback(file)
            : 'player';
      } else if (selfFallsBackToEntity(kind)) {
        target = 'player != null ? player : entity';
      } else {
        target = 'player';
      }
      return [
        `${actions}.launch(${target}, ${javaFloat(strength)}, ${javaString(direction)}, ${javaFloat(up)}, ${add});`,
      ];
    }
    case 'damage':
    case 'heal': {
      action.onlyKeys(['type', 'amount', 'target'], `${type} field`);
      const amount = action.requiredNumber('amount');
      if (amount < 0) action.fail('amount must be at least 0');
      const target = livingTarget(file, action, events, kind);
      return type === 'damage'
        ? [`${actions}.damage(level, ${target}, ${javaFloat(amount)});`]
        : [`${actions}.heal(${target}, ${javaFloat(amount)});`];
    }
    case 'light_portal': {
      action.onlyKeys(['type', 'portal'], 'light_portal field');
      const raw = action.requiredString('portal');
      const portal = raw.includes(':') ? raw : `minecraft:${raw}`;
      const modPackage =
        MOD_PACKAGES.get(file) ?? action.fail('light_portal: the events were not noted');
      const lighting = file.use(`${modPackage}.portal.PortalLighting`);
      // As the runtime's EventRunner.lightPortal: the event's block, else its base (both are base here).
      return [
        `${lighting}.byId(${identifierExpression(file, portal)}).ifPresent(portal -> ${lighting}.lightNear(level, portal, base));`,
      ];
    }
    case 'set_variant': {
      // ADR 0142 D12, as the runtime's EventRunner.setVariant: the event's entity.
      action.onlyKeys(['type', 'variant'], 'set_variant field');
      const variant = action.optionalString('variant');
      if (variant === '') action.fail('variant must not be empty');
      const context = CONTEXTS.get(file) ?? action.fail('set_variant: the events were not noted');
      const helper = file.use(writeModelActions(context));
      return [
        `${helper}.setVariant(OWNER, entity, ${variant === undefined ? 'null' : javaString(variant)});`,
      ];
    }
    case 'play_block_animation': {
      // ADR 0142 D12, as the runtime's EventRunner.playBlockAnimation: the event's block (at: self).
      action.onlyKeys(['type', 'animation', 'at'], 'play_block_animation field');
      const animation = action.requiredString('animation');
      if (animation === '') action.fail('animation must not be empty');
      if (action.string('at', 'self') !== 'self') action.fail("at must be 'self'");
      const context =
        CONTEXTS.get(file) ?? action.fail('play_block_animation: the events were not noted');
      const helper = file.use(writeModelActions(context));
      return [
        `${helper}.playBlockAnimation(OWNER, level, ${runScriptBlock(kind, events)}, ${javaString(animation)});`,
      ];
    }
    case 'run_script': {
      // ADR 0032 D4 (the runtime's ScriptHost.runAction): the handler sees the event's block, place,
      // player, entity and other entity (ActionEvent), as the runtime's EventContext gives them.
      action.onlyKeys(['type', 'handler'], 'run_script field');
      const handler = action.requiredString('handler');
      if (!/^([a-z0-9_.-]+:)?[a-z0-9_./-]+$/.test(handler))
        action.fail(`handler '${handler}' is not an id`);
      const modPackage =
        MOD_PACKAGES.get(file) ?? action.fail('run_script: the events were not noted');
      const scripting = `${modPackage}.msm.scripting`;
      const host = file.use(`${scripting}.ScriptHost`);
      const context = file.use(`${scripting}.ScriptActionContext`);
      const identifier = file.use('net.minecraft.resources.Identifier');
      const args = [
        'level',
        runScriptBlock(kind, events),
        'origin',
        'player',
        'entity',
        runScriptOther(file, kind, events),
      ].join(', ');
      return [
        `${host}.runAction(${identifier}.parse(OWNER), ${identifierExpression(file, eventId)}, ${identifierExpression(file, handler)},`,
        `        ${context}.of(${args}));`,
      ];
    }
    default:
      return action.fail(`action type '${type}' cannot be ejected`);
  }
}

/**
 * The living entity an action with a `target` affects, as the runtime's
 * `EventRunner.livingTarget`: `self` is the player, else (entities, effects, throwables, the
 * stepper of a step block) the event's entity when it is living; `other` is the `other`
 * parameter, the player for blocks and plain items, or for a step block the player, else the
 * living stepper (the runtime's `forBlockStep` sets `other` to the living stepper).
 */
function livingTarget(
  file: JavaFile,
  action: Reader,
  events: Events,
  kind: EventOwnerKind,
): string {
  if (effectTarget(action) === 'other') {
    if (events.otherParameter) return 'other';
    return kind === 'step_block' ? livingFallback(file) : 'player';
  }
  if (!selfFallsBackToEntity(kind)) return 'player';
  return livingFallback(file);
}

/**
 * The block a `run_script` handler sees (`ActionEvent.block`), as the runtime's `EventContext`:
 * the block of a block event; the block a thrown item hit (its events have no other entity then);
 * none for items, entities and effects. An item's `msm:on_use_on_block` has none here (the runtime
 * gives the clicked block), since its event method is shared with the item's other triggers.
 */
function runScriptBlock(kind: EventOwnerKind, events: Events): string {
  if (kind === 'block' || kind === 'step_block') return 'base';
  if (kind === 'throwable' && events.otherParameter) return 'other == null ? base : null';
  return 'null';
}

/**
 * The other entity a `run_script` handler sees (`ActionEvent.other`): the `other` parameter, the
 * player of a block or plain item event, or for a step block the player, else the living stepper.
 */
function runScriptOther(file: JavaFile, kind: EventOwnerKind, events: Events): string {
  if (events.otherParameter) return 'other';
  return kind === 'step_block' ? livingFallback(file) : 'player';
}

/** The player, else the event's entity when it is living. */
function livingFallback(file: JavaFile): string {
  const living = file.use('net.minecraft.world.entity.LivingEntity');
  return `player != null ? player : entity instanceof ${living} living ? living : null`;
}

function offsetOf(action: Reader): [number, number, number] {
  const raw = action.value.offset;
  if (raw === undefined) return [0, 0, 0];
  if (
    !Array.isArray(raw) ||
    raw.length !== 3 ||
    raw.some((n) => typeof n !== 'number' || !Number.isInteger(n))
  ) {
    return action.fail('offset must be three integers');
  }
  return raw as [number, number, number];
}
