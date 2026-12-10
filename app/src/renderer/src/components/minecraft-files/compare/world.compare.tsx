/**
 * Compare world generation (ADR 0150 D7, B1229): a change of Minecraft's own world generation, a
 * dimension or a dimension type is compared on the live world map with **Compare with vanilla**
 * on: the land the project makes beside Minecraft's own of the same seed and place, drawn from the
 * user's own Minecraft files (ADR 0119 D9). It is the worldgen Studios' own map line
 * (`studios/worldgen/MapLine.tsx`), which opens a change with the map shown and Compare on; the
 * map follows each edit as in the Studios.
 *
 * The change is found in the open project by its kind and its id (ADR 0156: never by id alone),
 * the id read from the pack path.
 *
 * @packageDocumentation
 */

import type { Element, Project } from '@msm/plugin-api';
import { targetById } from '@msm/targets';
import { useUiStore } from '../../../store/ui-store';
import { MapLine } from '../../../studios/worldgen/MapLine';
import type { CompareEntry, CompareSubject } from './index';

/** Whether the map draws `kindId` (world generation, dimensions and dimension types). */
export function isWorldKind(kindId: string | undefined): boolean {
  return (
    kindId !== undefined &&
    (kindId.startsWith('minecraft:worldgen/') ||
      kindId === 'minecraft:dimension' ||
      kindId === 'minecraft:dimension_type')
  );
}

/**
 * Kinds the map draws inside a world that uses them (as their Studios' map lines do); every other
 * world kind is drawn by its own map view.
 */
const HOSTED_KINDS: ReadonlySet<string> = new Set([
  'minecraft:dimension_type',
  'minecraft:worldgen/placed_feature',
  'minecraft:worldgen/configured_feature',
]);

/** The element id of a data pack path: `data/<ns>/<folders…>/<path>.json` has `<ns>:<path>`. */
function idCandidates(packPath: string): string[] {
  const match = /^data\/([^/]+)\/(.+)\.json$/.exec(packPath);
  if (match === null) return [];
  const namespace = match[1] as string;
  const parts = (match[2] as string).split('/');
  // The folder may be one part (`dimension_type`) or two (`worldgen/biome`): try both.
  return [1, 2]
    .filter((skip) => parts.length > skip)
    .map((skip) => `${namespace}:${parts.slice(skip).join('/')}`);
}

/** The project's element for `subject`, by its kind and id; `undefined` when there is none. */
export function changedElement(project: Project, subject: CompareSubject): Element | undefined {
  const kind = subject.kindId;
  if (kind === undefined) return undefined;
  const ids = idCandidates(subject.packPath);
  for (const namespace of project.namespaces) {
    for (const element of namespace.elements) {
      if (element.kind === kind && ids.includes(element.id)) return element;
    }
  }
  return undefined;
}

/** The project's land beside Minecraft's on the live map. */
export function WorldCompare({ subject }: { subject: CompareSubject }) {
  const project = useUiStore((state) => state.snapshot?.project ?? null);
  const element = project === null ? undefined : changedElement(project, subject);
  const target = project === null ? undefined : targetById(project.targets[0] ?? '')?.target;
  if (project === null || element === undefined || target === undefined) {
    return (
      <p className="text-muted text-sm" data-testid="compare-world-none">
        Your change could not be found in this mod.
      </p>
    );
  }
  return (
    <div className="flex flex-col gap-2" data-testid="compare-world">
      <p className="text-muted text-xs">
        Your land beside Minecraft&apos;s, at the same seed and place.
      </p>
      <MapLine
        project={project}
        target={target}
        element={element}
        mode={HOSTED_KINDS.has(element.kind) ? 'host' : 'element'}
        words="Your land, drawn as you change it."
      />
    </div>
  );
}

export const compare: CompareEntry = {
  id: 'world',
  place: 'side-by-side',
  order: 0,
  accepts: (subject) => isWorldKind(subject.kindId),
  component: WorldCompare,
};
