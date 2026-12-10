/**
 * Cross-element checks of the mob fields of the client batch (ADR 0142 D6 to D8): hand bones and
 * items in hands, variants with a model and animations of their own, and the particles a mob
 * gives off. Every validator is pure and reads only the project's elements, the target's
 * particle facts (`target.particles`; the emitter checks are skipped without them) and the
 * registry ids. Models, animation sets and particle types are `msm:geo_model`, `msm:animation`
 * and `msm:particle` elements, read by kind string only. Codes:
 *
 * - `entities.hand-bone-unknown` (warning): an `msm:animated_model.hands` bone that the mob's
 *   geo model, or a variant's own geometry, lacks; no item is drawn at that hand (skipped when
 *   the model is not in the project).
 * - `entities.held-items-without-hands` (warning): `msm:held_items` on a mob with no hand bones,
 *   so it holds the items but nothing is drawn.
 * - `entities.variant-unknown-model` (error): a variant's `geometry` is not an `msm:geo_model` of
 *   the project.
 * - `entities.variant-unknown-animations` (error): a variant's `animations` is not an
 *   `msm:animation` of the project.
 * - `entities.variant-animation-missing` (warning): an animation the mob names (`idle`, `walk`,
 *   `attack`, `sit`, `fly`, `swim`, `shoot`, a `play_animation` action) that the animation set a
 *   variant with a model or animations of its own uses lacks; nothing plays for that variant.
 * - `entities.variant-bone-missing` (warning): bones those animations move that a variant's own
 *   geometry lacks; the animation skips them.
 * - `entities.particles-bone-unknown` (warning): `msm:particles.bone` is not a bone of the mob's
 *   geo model, so the particles come from the body's centre.
 * - `entities.emitter-needs-options` (error): an emitter's plain particle id of a vanilla type
 *   that takes options (the target's `particles.withOptions`); the game refuses it.
 * - `entities.emitter-unknown-particle` (error): an emitter's options object whose `type` is
 *   neither a vanilla particle type nor a project particle.
 *
 * The vanilla pack export adds `entities.client-needs-jar` through
 * {@link entityClientNeedsJarProblems}.
 */
import type {
  Element,
  Json,
  JsonObject,
  Problem,
  ProjectValidator,
  TargetFacts,
  ValidationRegistry,
} from '@msm/plugin-api';
import { ANIMATION_KIND, ENTITY_KIND, GEO_MODEL_KIND } from './kinds';
import { isRecord } from './lowering/paths';
import { boneNames } from './validators-mobs';

/** Every code the client validators report. */
export const ENTITIES_CLIENT_PROBLEM_CODES = Object.freeze([
  'entities.hand-bone-unknown',
  'entities.held-items-without-hands',
  'entities.variant-unknown-model',
  'entities.variant-unknown-animations',
  'entities.variant-animation-missing',
  'entities.variant-bone-missing',
  'entities.particles-bone-unknown',
  'entities.emitter-needs-options',
  'entities.emitter-unknown-particle',
] as const);

/** The code of the vanilla pack export's note about mobs' client features (ADR 0142). */
export const ENTITIES_CLIENT_NEEDS_JAR_CODE = 'entities.client-needs-jar';

/** The mob component of items held at spawn (ADR 0142 D6). */
export const HELD_ITEMS_COMPONENT = 'msm:held_items';
/** The mob component of particles it gives off (ADR 0142 D8). */
export const MOB_PARTICLES_COMPONENT = 'msm:particles';

const ANIMATED_MODEL = 'msm:animated_model';
const VARIANTS = 'msm:variants';
/** The kind of `@msm/plugin-blocks-items` particle types, read by kind string only. */
const PARTICLE_KIND = 'msm:particle';
const PARTICLE_TYPE_REGISTRY = 'particle_type';
/** The animation fields of `msm:animated_model` (ADR 0071 D6). */
const ANIMATION_FIELDS = ['idle', 'walk', 'attack', 'sit', 'fly', 'swim', 'shoot'] as const;

const token = (key: string): string => key.replaceAll('~', '~0').replaceAll('/', '~1');
const pointer = (...keys: (string | number)[]): string =>
  keys.map((key) => `/${token(String(key))}`).join('');
const dataOf = (element: Element): JsonObject => (isRecord(element.data) ? element.data : {});
const record = (value: Json | undefined): JsonObject | undefined =>
  isRecord(value) ? value : undefined;
const text = (value: Json | undefined): string | undefined =>
  typeof value === 'string' && value.length > 0 ? value : undefined;
const namespaced = (id: string): string => (id.includes(':') ? id : `minecraft:${id}`);
const listed = (names: Iterable<string>): string =>
  [...names]
    .sort()
    .map((name) => `"${name}"`)
    .join(', ');

const entities = (elements: readonly Element[]): Element[] =>
  elements.filter((element) => element.kind === ENTITY_KIND);

const component = (element: Element, name: string): JsonObject | undefined =>
  record(record(dataOf(element).components)?.[name]);

const byId = (elements: readonly Element[], kind: string): Map<string, Element> =>
  new Map(
    elements
      .filter((element) => element.kind === kind)
      .map((element) => [element.id as string, element] as const),
  );

/** The variants of `msm:variants`, with their index. */
function variantsOf(element: Element): { variant: JsonObject; index: number }[] {
  const list = component(element, VARIANTS)?.variants;
  if (!Array.isArray(list)) return [];
  return list.flatMap((variant, index) => {
    const fields = record(variant);
    return fields === undefined ? [] : [{ variant: fields, index }];
  });
}

/** The animation names a mob plays, with where each is named. */
function namedAnimations(element: Element): { name: string; path: string }[] {
  const found: { name: string; path: string }[] = [];
  const animated = component(element, ANIMATED_MODEL);
  for (const field of ANIMATION_FIELDS) {
    const name = text(animated?.[field]);
    if (name !== undefined)
      found.push({ name, path: pointer('components', ANIMATED_MODEL, field) });
  }
  for (const [event, value] of Object.entries(record(dataOf(element).events) ?? {})) {
    const actions = record(value)?.actions;
    if (!Array.isArray(actions)) continue;
    actions.forEach((action, index) => {
      const fields = record(action);
      const name = text(fields?.animation);
      if (fields?.type !== 'play_animation' || name === undefined) return;
      found.push({ name, path: pointer('events', event, 'actions', index, 'animation') });
    });
  }
  return found;
}

/** The bones the named animations of an animation set move. */
function animatedBones(set: Element, names: Iterable<string>): Set<string> {
  const animations = record(dataOf(set).animations) ?? {};
  const bones = new Set<string>();
  for (const name of names) {
    for (const bone of Object.keys(record(record(animations[name])?.bones) ?? {})) bones.add(bone);
  }
  return bones;
}

// ---------------------------------------------------------------------------------------------
// Hands and held items (ADR 0142 D6)

function handChecks(elements: readonly Element[]): Problem[] {
  const models = byId(elements, GEO_MODEL_KIND);
  const problems: Problem[] = [];
  for (const element of entities(elements)) {
    const animated = component(element, ANIMATED_MODEL);
    const hands = record(animated?.hands);
    const right = text(hands?.right);
    const left = text(hands?.left);
    if (component(element, HELD_ITEMS_COMPONENT) !== undefined && !right && !left) {
      problems.push({
        severity: 'warning',
        code: 'entities.held-items-without-hands',
        elementId: element.id,
        elementKind: element.kind,
        path: pointer('components', HELD_ITEMS_COMPONENT),
        message:
          'This mob holds items but its model has no hand bones, so the items are not drawn. Pick the bones of its hands in the model.',
      });
    }
    if (!right && !left) continue;
    const geometries: { model: Element; where: string }[] = [];
    const own = models.get(text(animated?.model) ?? '');
    if (own !== undefined) geometries.push({ model: own, where: `geo model "${own.id}"` });
    for (const { variant } of variantsOf(element)) {
      const model = models.get(text(variant.geometry) ?? '');
      if (model === undefined || model === own) continue;
      geometries.push({
        model,
        where: `the geo model "${model.id}" of variant "${String(variant.id ?? '')}"`,
      });
    }
    for (const [side, bone] of [
      ['right', right],
      ['left', left],
    ] as const) {
      if (bone === undefined) continue;
      for (const { model, where } of geometries) {
        const names = boneNames(model);
        if (names.has(bone)) continue;
        problems.push({
          severity: 'warning',
          code: 'entities.hand-bone-unknown',
          elementId: element.id,
          elementKind: element.kind,
          path: pointer('components', ANIMATED_MODEL, 'hands', side),
          message: `Bone "${bone}" is not in ${where}, so no item is drawn in that hand. Pick one of: ${listed(names) || '(none)'}.`,
        });
      }
    }
  }
  return problems;
}

// ---------------------------------------------------------------------------------------------
// Variants with a model of their own (ADR 0142 D7)

function variantChecks(elements: readonly Element[]): Problem[] {
  const models = byId(elements, GEO_MODEL_KIND);
  const sets = byId(elements, ANIMATION_KIND);
  const problems: Problem[] = [];
  for (const element of entities(elements)) {
    const animated = component(element, ANIMATED_MODEL);
    const used = namedAnimations(element);
    for (const { variant, index } of variantsOf(element)) {
      const at = (field: string) => pointer('components', VARIANTS, 'variants', index, field);
      const name = String(variant.id ?? index);
      const geometryId = text(variant.geometry);
      const setOwn = text(variant.animations);
      const geometry = geometryId === undefined ? undefined : models.get(geometryId);
      if (geometryId !== undefined && geometry === undefined) {
        problems.push({
          severity: 'error',
          code: 'entities.variant-unknown-model',
          elementId: element.id,
          elementKind: element.kind,
          path: at('geometry'),
          message: `Geo model "${geometryId}" is not in the project, so variant "${name}" cannot be drawn. Add or import it, or pick an existing geo model.`,
        });
      }
      if (setOwn !== undefined && !sets.has(setOwn)) {
        problems.push({
          severity: 'error',
          code: 'entities.variant-unknown-animations',
          elementId: element.id,
          elementKind: element.kind,
          path: at('animations'),
          message: `Animation set "${setOwn}" is not in the project, so variant "${name}" does not move. Add or import it, or pick an existing animation set.`,
        });
      }
      if (geometryId === undefined && setOwn === undefined) continue;
      const set = sets.get(setOwn ?? text(animated?.animations) ?? '');
      if (set === undefined) continue;
      const names = new Set(Object.keys(record(dataOf(set).animations) ?? {}));
      const missing = [...new Set(used.map((entry) => entry.name))].filter(
        (animation) => !names.has(animation),
      );
      if (missing.length > 0) {
        problems.push({
          severity: 'warning',
          code: 'entities.variant-animation-missing',
          elementId: element.id,
          elementKind: element.kind,
          path: setOwn === undefined ? at('geometry') : at('animations'),
          message: `Variant "${name}" plays animation set "${set.id}", which has no ${listed(missing)}, so nothing plays there for this variant. Add ${missing.length === 1 ? 'it' : 'them'} to the set, or give the variant a set that has ${missing.length === 1 ? 'it' : 'them'}.`,
        });
      }
      if (geometry === undefined) continue;
      const bones = boneNames(geometry);
      const lacking = [
        ...animatedBones(
          set,
          used.map((entry) => entry.name),
        ),
      ].filter((bone) => !bones.has(bone));
      if (lacking.length === 0) continue;
      problems.push({
        severity: 'warning',
        code: 'entities.variant-bone-missing',
        elementId: element.id,
        elementKind: element.kind,
        path: at('geometry'),
        message: `The model of variant "${name}" has no ${listed(lacking)}, which its animations move; they skip ${lacking.length === 1 ? 'that bone' : 'those bones'}. Add the bones to the model, or use animations made for it.`,
      });
    }
  }
  return problems;
}

// ---------------------------------------------------------------------------------------------
// Particles (ADR 0142 D8)

function particleChecks(
  elements: readonly Element[],
  target: TargetFacts,
  registry: ValidationRegistry,
): Problem[] {
  const models = byId(elements, GEO_MODEL_KIND);
  const projectParticles = new Set<string>(byId(elements, PARTICLE_KIND).keys());
  const facts = target.particles;
  const withOptions = new Set(facts?.withOptions ?? []);
  const checkTypes = facts !== undefined && registry.ids(PARTICLE_TYPE_REGISTRY).length > 0;
  const problems: Problem[] = [];
  for (const element of entities(elements)) {
    const particles = component(element, MOB_PARTICLES_COMPONENT);
    if (particles === undefined) continue;
    const bone = text(particles.bone);
    const model = models.get(text(component(element, ANIMATED_MODEL)?.model) ?? '');
    if (bone !== undefined && model !== undefined && !boneNames(model).has(bone)) {
      problems.push({
        severity: 'warning',
        code: 'entities.particles-bone-unknown',
        elementId: element.id,
        elementKind: element.kind,
        path: pointer('components', MOB_PARTICLES_COMPONENT, 'bone'),
        message: `Bone "${bone}" is not in geo model "${model.id}", so the particles come from the middle of the body. Pick one of: ${listed(boneNames(model)) || '(none)'}.`,
      });
    }
    if (facts === undefined) continue;
    const emitters = Array.isArray(particles.emitters) ? particles.emitters : [];
    emitters.forEach((emitter, index) => {
      const particle = record(emitter)?.particle;
      const path = pointer('components', MOB_PARTICLES_COMPONENT, 'emitters', index, 'particle');
      if (typeof particle === 'string') {
        if (!withOptions.has(namespaced(particle))) return;
        problems.push({
          severity: 'error',
          code: 'entities.emitter-needs-options',
          elementId: element.id,
          elementKind: element.kind,
          path,
          message: `"${particle}" is a particle type that takes options (a colour, a block or an item), so the game refuses it as a plain id. Write it with its options, for example { "type": "${particle}", ... }, or pick a particle without options.`,
        });
        return;
      }
      const type = text(record(particle)?.type);
      if (type === undefined || !checkTypes) return;
      const id = namespaced(type);
      if (projectParticles.has(id) || registry.has(PARTICLE_TYPE_REGISTRY, id)) return;
      problems.push({
        severity: 'error',
        code: 'entities.emitter-unknown-particle',
        elementId: element.id,
        elementKind: element.kind,
        path: `${path}/type`,
        message: `"${type}" is neither a particle type of the game nor a particle of this project, so the mob gives off nothing. Pick an existing particle type.`,
      });
    });
  }
  return problems;
}

// ---------------------------------------------------------------------------------------------

/** Whether a mob uses a client feature of ADR 0142 (D6 to D8). */
function usesClientFeatures(element: Element): boolean {
  if (record(component(element, ANIMATED_MODEL)?.hands) !== undefined) return true;
  if (component(element, HELD_ITEMS_COMPONENT) !== undefined) return true;
  if (component(element, MOB_PARTICLES_COMPONENT) !== undefined) return true;
  return variantsOf(element).some(
    ({ variant }) =>
      variant.geometry !== undefined ||
      variant.animations !== undefined ||
      variant.scale !== undefined,
  );
}

/**
 * The notes of a vanilla pack export of a project whose mobs hold items, give off particles or
 * have variants with a model or size of their own (ADR 0142 D6 to D8): one
 * `entities.client-needs-jar` info per such mob. Mobs need the Fabric mod jar anyway; the note
 * says these parts too are drawn only there. Pure; the elements' order is kept.
 *
 * @param elements - The project's elements.
 */
export function entityClientNeedsJarProblems(elements: readonly Element[]): Problem[] {
  return entities(elements)
    .filter(usesClientFeatures)
    .map((element) => ({
      severity: 'info' as const,
      code: ENTITIES_CLIENT_NEEDS_JAR_CODE,
      elementId: element.id,
      elementKind: element.kind,
      message: `The mob ${element.id} holds items, gives off particles or has variants with a model of their own, which only the Fabric mod jar draws: the vanilla packs leave them out.`,
    }));
}

const REFERENCE_KINDS = [ENTITY_KIND, GEO_MODEL_KIND, ANIMATION_KIND] as const;

/** The client validators (ADR 0142 D6 to D8), registered after the villager validators. */
export const entitiesClientValidators: readonly ProjectValidator[] = Object.freeze([
  {
    id: 'msm.entities.hands',
    kinds: REFERENCE_KINDS,
    validate: ({ elements }) => handChecks(elements),
  },
  {
    id: 'msm.entities.variant-models',
    kinds: REFERENCE_KINDS,
    validate: ({ elements }) => variantChecks(elements),
  },
  {
    id: 'msm.entities.particles',
    kinds: [ENTITY_KIND, GEO_MODEL_KIND, PARTICLE_KIND],
    validate: ({ elements, target, registry }) => particleChecks(elements, target, registry),
  },
] satisfies ProjectValidator[]);
