/**
 * B889: a mod with several games, made the way **Make this** → **Add it to this mod** makes it
 * (`gamehub/add-game.ts`), for the hub's, the add plan's and the Main lobby Studio's tests: each
 * starter built in namespace `demo` and added to the project by its plan's change items, applied
 * here as the session applies an accepted change set (created, updated and asset items).
 */
import type { Element, Json, Project, ResourceLocation } from '@msm/core';
import type { ContentBundle, Target } from '@msm/plugin-api';
import { libraryStarters } from '@msm/plugin-library';
import type { ChangeItem } from '../../../src/renderer/src/changeset/changeset';
import { addGamePlan } from '../../../src/renderer/src/gamehub/add-game';
import { element } from '../fixtures';

/** The project's elements. */
export const elementsOfProject = (project: Project): Element[] =>
  project.namespaces.flatMap((one) => one.elements);

/** `items` applied to a copy of `project` (namespace `demo`). */
export function applyItems(project: Project, items: readonly ChangeItem[]): Project {
  const [first, ...rest] = project.namespaces;
  if (first === undefined) throw new Error('no namespace');
  let elements = [...first.elements];
  const assets = [...first.assets];
  for (const item of items) {
    if (item.op === 'create' && item.elementId !== undefined && item.kind !== undefined) {
      if (elements.some((one) => one.id === item.elementId)) {
        throw new Error(`id used twice: ${item.elementId}`);
      }
      elements.push(element(item.elementId, item.kind, item.after as Json));
    } else if (item.op === 'update' && item.elementId !== undefined) {
      elements = elements.map((one) =>
        one.id === item.elementId ? { ...one, data: item.after as Json } : one,
      );
    } else if (item.op === 'asset' && item.asset !== undefined) {
      assets.push(item.asset as never);
    }
  }
  return { ...project, namespaces: [{ ...first, elements, assets }, ...rest] };
}

/** An empty mod in namespace `demo`. */
export const emptyMod = (target: Target): Project => ({
  formatVersion: 1,
  name: 'Demo',
  targets: [target.id],
  plugins: [],
  settings: {},
  namespaces: [{ name: 'demo', elements: [], assets: [] }],
});

/** A starter's bundle, named `name` when given. */
export async function starterBundle(
  id: string,
  target: Target,
  name?: string,
): Promise<ContentBundle> {
  const starter = libraryStarters.find((one) => one.id === id);
  if (starter?.build === undefined) throw new Error(`no starter ${id}`);
  const values: Record<string, string> = {};
  for (const parameter of starter.parameters ?? []) {
    if (parameter.default !== undefined) values[parameter.id] = String(parameter.default);
  }
  if (name !== undefined) values.game_name = name;
  return (await starter.build({
    namespace: 'demo',
    projectName: 'Demo',
    target,
    values,
  })) as ContentBundle;
}

/** The first starter's elements as a project (its own **Make this** in an empty mod). */
export async function firstGame(id: string, target: Target, name?: string): Promise<Project> {
  const bundle = await starterBundle(id, target, name);
  const mod = emptyMod(target);
  const elements = bundle.elements.map((one) =>
    element(one.id as ResourceLocation, one.kind, one.data),
  );
  return { ...mod, namespaces: [{ name: 'demo', elements, assets: [...bundle.assets] as never }] };
}

/** `project` with the starter `id` added by **Add it to this mod**. */
export async function addStarter(
  project: Project,
  id: string,
  target: Target,
  name?: string,
): Promise<{ project: Project; plan: ReturnType<typeof addGamePlan> }> {
  const plan = addGamePlan(project, await starterBundle(id, target, name), 'demo');
  return { project: applyItems(project, plan.items), plan };
}

/** A mod holding the starters in `ids`, each added after the first. */
export async function modOf(ids: readonly string[], target: Target): Promise<Project> {
  const [first, ...rest] = ids;
  if (first === undefined) throw new Error('no starters');
  let project = await firstGame(first, target);
  for (const id of rest) project = (await addStarter(project, id, target)).project;
  return project;
}
