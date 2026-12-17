/**
 * Dotted references (ADR 0163 D10): a known id written in its dotted form inside a language or
 * other dotted key, as Minecraft builds description ids from ids (`block.ns.ruby` for
 * `ns:ruby`, `painting.ns.dawn.title` for `ns:dawn`).
 *
 * The subpath `@msm/core/dotted-references`, so the window's first paint, which holds the core
 * index and the rename's rewrite (`./dotted`), does not carry the finder: the app loads it with
 * the schemas.
 *
 * @packageDocumentation
 */

import type { Element } from '@msm/plugin-api';
import type { Reference } from './reference-index';

// Only types are imported: a runtime import of the first paint's core modules would make the
// window preload them with this chunk. The two lines below match `normaliseReferenceId` and
// `dottedId` (`./dotted`), which the tests compare.
const normalise = (id: string) => (id.includes(':') ? id : `minecraft:${id}`);
const dotted = (id: string) => id.replace(':', '.').replaceAll('/', '.');

/** The ids a dotted key may name, by dotted form, and their namespaces. */
export interface DottedForms {
  /** Dotted form to id; the first id wins when two ids share a dotted form. */
  readonly ids: ReadonlyMap<string, string>;
  /** The namespaces of `ids`: a dotted reference starts with one. */
  readonly namespaces: ReadonlySet<string>;
}

/**
 * The dotted forms of `ids` for {@link collectDottedReferences}. Ids in `minecraft` are left
 * out, so a vanilla language key is never taken for a project thing.
 *
 * @param ids - The ids to look for, for example every project element id.
 */
export function dottedForms(ids: Iterable<string>): DottedForms {
  const forms = new Map<string, string>();
  const namespaces = new Set<string>();
  for (const written of ids) {
    const id = normalise(written.startsWith('#') ? written.slice(1) : written);
    const namespace = id.slice(0, id.indexOf(':'));
    if (namespace === 'minecraft') continue;
    namespaces.add(namespace);
    const form = dotted(id);
    if (!forms.has(form)) forms.set(form, id);
  }
  return { ids: forms, namespaces };
}

/** A dotted key: lower-case id characters with at least one dot, no `:`, `/` or space. */
const DOTTED = /^[a-z0-9_\-.]+$/;

/**
 * Finds every known id written in its dotted form in the string values and keys of an
 * element's data: a run of whole dot-separated parts that starts with a known namespace, the
 * longest at each start. Each is a reference with the empty registry (a dotted key is not
 * typed), `dotted`, the form's `range` within the string and `key` when the string is a map key.
 *
 * @param element - The element whose data is searched.
 * @param forms - The ids to look for ({@link dottedForms}).
 */
export function collectDottedReferences(element: Element, forms: DottedForms): Reference[] {
  const references: Reference[] = [];
  if (forms.ids.size === 0) return references;
  const prefixes = [...forms.namespaces].map((namespace) => `${namespace}.`);
  // The path as segments, joined into a pointer only for a match.
  const segments: string[] = [];
  const pointer = () =>
    segments.map((name) => `/${name.replaceAll('~', '~0').replaceAll('/', '~1')}`).join('');
  const find = (text: string, key: boolean) => {
    if (text.indexOf('.') < 1) return;
    let near = false;
    for (const prefix of prefixes) if (text.includes(prefix)) near = true;
    if (!near || !DOTTED.test(text)) return;
    const parts = text.split('.');
    let offset = 0;
    for (let i = 0; i < parts.length; i++) {
      const start = offset;
      offset += (parts[i] as string).length + 1;
      if (!forms.namespaces.has(parts[i] as string)) continue;
      for (let j = parts.length; j > i + 1; j--) {
        const form = parts.slice(i, j).join('.');
        const to = forms.ids.get(form);
        if (to === undefined) continue;
        const reference: Reference = {
          from: element.id,
          fromKind: element.kind,
          path: pointer(),
          registry: '',
          to,
          range: { start, end: start + form.length },
          dotted: true,
        };
        if (key) reference.key = true;
        references.push(reference);
        for (let k = i + 1; k < j; k++) offset += (parts[k] as string).length + 1;
        i = j - 1;
        break;
      }
    }
  };
  const visit = (value: unknown) => {
    if (typeof value === 'string') find(value, false);
    else if (value !== null && typeof value === 'object') {
      const array = Array.isArray(value);
      for (const name in value) {
        segments.push(name);
        if (!array) find(name, true);
        visit((value as Record<string, unknown>)[name]);
        segments.pop();
      }
    }
  };
  visit(element.data);
  return references;
}
