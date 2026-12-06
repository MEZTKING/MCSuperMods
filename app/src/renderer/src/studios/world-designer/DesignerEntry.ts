/**
 * The World designer's entry points (ADR 0139 D10; B927): Home's **Design my own world**, the
 * palette's **Open the World designer**, the search's World designer doors and the New element
 * way in all make a new world design from a preset and open it in the designer.
 *
 * The app loads this module with a dynamic `import()` when a design is made, and it reads the
 * presets the same way, so neither adds to the first paint. Pure apart from that import: the
 * host adds the element and opens it. Home, the palette and the search start from Blank.
 *
 * @packageDocumentation
 */

import type { Json } from '@msm/plugin-api';

/** The world design kind (`@msm/plugin-worldgen`, ADR 0139 D1). */
export const WORLD_DESIGN_KIND = 'msm:world_design';

/** What an entry point asks for. */
export interface NewDesignRequest {
  /** The preset the design starts from (`presets.ts` `PRESETS`). */
  readonly presetId: string;
}

/** What {@link openNewDesign} reads of the open mod. */
export interface DesignerProjectView {
  readonly namespaces: readonly {
    readonly name: string;
    readonly elements: readonly { readonly id: string }[];
  }[];
}

/** What {@link openNewDesign} needs of the app. */
export interface DesignerEntryHost {
  /** The open mod, or `null` with none open. */
  readonly project: DesignerProjectView | null;
  /** Adds the element as one undo step (the session's `addElement`). */
  addElement(input: { id: `${string}:${string}`; kind: string; data: Json }): void;
  /** Opens the element in the editor (the designer, for a world design). */
  open(id: `${string}:${string}`): void;
}

/** The mod's own namespace: the first that is not `minecraft`. */
export function ownNamespaceOf(project: DesignerProjectView): string | undefined {
  return project.namespaces.find((namespace) => namespace.name !== 'minecraft')?.name;
}

/**
 * The id and name of a new design in `namespace`: `my_world` and "My World", then `my_world_2`
 * and "My World 2" and so on, skipping every id the mod already has (of any kind: a design
 * lowers to a world preset and noise settings under its own id).
 */
export function newDesignName(
  project: DesignerProjectView,
  namespace: string,
): { id: `${string}:${string}`; name: string } {
  const taken = new Set(
    project.namespaces.flatMap((entry) => entry.elements.map((element) => element.id)),
  );
  for (let number = 1; ; number += 1) {
    const suffix = number === 1 ? '' : `_${number}`;
    const id = `${namespace}:my_world${suffix}` as const;
    if (!taken.has(id)) return { id, name: number === 1 ? 'My World' : `My World ${number}` };
  }
}

/**
 * Makes a new world design from the preset and opens it in the designer. Returns the new id, or
 * `null` when no mod is open, the mod has no namespace of its own or the preset is unknown.
 */
export async function openNewDesign(
  request: NewDesignRequest,
  host: DesignerEntryHost,
): Promise<`${string}:${string}` | null> {
  const project = host.project;
  if (project === null) return null;
  const namespace = ownNamespaceOf(project);
  if (namespace === undefined) return null;
  const { applyPreset, presetById } = await import('./presets');
  const preset = presetById(request.presetId);
  if (preset === undefined) return null;
  const { id, name } = newDesignName(project, namespace);
  host.addElement({
    id,
    kind: WORLD_DESIGN_KIND,
    data: applyPreset({ display_name: name }, preset),
  });
  host.open(id);
  return id;
}
