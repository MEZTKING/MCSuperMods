/**
 * The structured places the schemas leave untyped (ADR 0163 D10, ADR 0161 F12's first half), for
 * the reference index: a model's texture ids, ids written in their dotted form in language and
 * other dotted keys, and a mob's model, animation set and event ids. Ids inside script text and
 * NBT text are not here (reserve B1512). A lazy chunk, loaded with the schemas
 * (`loadSchemaContext`), so the first paint does not carry it.
 *
 * @packageDocumentation
 */

import type { Element, Reference } from '@msm/core';
import { collectDottedReferences, dottedForms } from '@msm/core/dotted-references';

/** An object value of `data` at `key`, if any. */
const objectAt = (data: unknown, key: string): Record<string, unknown> | undefined => {
  const value = (data as Record<string, unknown> | null)?.[key];
  return value !== null && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : undefined;
};

/**
 * The structured places the schemas leave untyped (ADR 0163 D10): a model's texture ids
 * (`texture`); a mob's model (`geo_model`, the registry of `msm:geo_model`), animation set
 * (`animation`) and picture in `msm:animated_model`, its variants' own models and animation
 * sets (`msm:variants`); and its event ids (`event`), each key of
 * `events` and every string that names one.
 */
function structuredReferences(element: Element): Reference[] {
  const out: Reference[] = [];
  const add = (path: string, registry: string, to: unknown, key?: true) => {
    if (typeof to !== 'string' || to === '' || to.startsWith('#')) return;
    out.push({
      from: element.id,
      fromKind: element.kind,
      path,
      registry,
      // `normaliseReferenceId` without importing the first paint's core (no preload list).
      to: to.includes(':') ? to : `minecraft:${to}`,
      ...(key === undefined ? {} : { key }),
    });
  };
  const data = element.data;
  if (element.kind === 'minecraft:model') {
    for (const [slot, to] of Object.entries(objectAt(data, 'textures') ?? {})) {
      add(`/textures/${slot.replaceAll('~', '~0').replaceAll('/', '~1')}`, 'texture', to);
    }
  } else if (element.kind === 'msm:entity') {
    const model = objectAt(objectAt(data, 'components'), 'msm:animated_model') ?? {};
    const at = '/components/msm:animated_model/';
    add(`${at}model`, 'geo_model', model.model);
    add(`${at}animations`, 'animation', model.animations);
    add(`${at}texture`, 'texture', model.texture);
    const variants = objectAt(objectAt(data, 'components'), 'msm:variants')?.variants;
    if (Array.isArray(variants)) {
      variants.forEach((variant, i) => {
        const own = variant as Record<string, unknown> | null;
        add(`/components/msm:variants/variants/${i}/geometry`, 'geo_model', own?.geometry);
        add(`/components/msm:variants/variants/${i}/animations`, 'animation', own?.animations);
      });
    }
    const events = new Set(Object.keys(objectAt(data, 'events') ?? {}));
    const visit = (value: unknown, path: string) => {
      if (typeof value === 'string') {
        if (events.has(value)) add(path, 'event', value);
      } else if (value !== null && typeof value === 'object') {
        for (const [name, item] of Object.entries(value)) {
          const next = `${path}/${name.replaceAll('~', '~0').replaceAll('/', '~1')}`;
          if (path === '/events') add(next, 'event', name, true);
          visit(item, next);
        }
      }
    };
    if (events.size > 0) visit(data, '');
  }
  return out;
}

/** Kinds whose lines are text: function lines have their own finder, script text is left. */
const TEXT_KINDS = new Set(['minecraft:function', 'msm:script']);

/**
 * The finder of the structured forms for a project whose element ids are `knownIds`: an
 * element's structured references and its dotted ones (none for function and script lines).
 *
 * @param knownIds - The project's element ids (the ids a dotted key may name).
 */
export function structuredFinder(knownIds: ReadonlySet<string>): (element: Element) => Reference[] {
  const forms = dottedForms(knownIds);
  return (element) => {
    if (TEXT_KINDS.has(element.kind)) return [];
    const dotted = collectDottedReferences(element, forms);
    const structured = structuredReferences(element);
    return dotted.length === 0 ? structured : [...structured, ...dotted];
  };
}
