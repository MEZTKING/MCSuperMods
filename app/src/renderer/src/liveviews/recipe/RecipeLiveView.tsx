/**
 * The recipe's live view (B1228b; ADR 0150, ADR 0119 D1): the recipe picture of
 * `components/recipe-grid/` with its result, for every recipe type the target has. The types are
 * the target's own (its `recipe_serializer` registry, read once per target through the preload
 * bridge); a type the version does not have is said, a special one is said to be made in the
 * game's code. Slots show the item's picture as live views' slots find it (Minecraft's from the
 * user's jar cache when set up, the project's own, else the name in words); a `#tag` shows its
 * first members in turn (the first one only under reduced motion) or, with none found, its name.
 *
 * A function of its props, so an edit redraws it in the same render (the registry's rule).
 *
 * @packageDocumentation
 */

import { defaultTargetId, targetById } from '@msm/targets';
import { useEffect, useMemo, useState } from 'react';
import { RecipeFullView } from '../../components/recipe-grid/RecipeFullView';
import {
  bareRecipeType,
  idWords,
  isSpecialRecipeType,
} from '../../components/recipe-grid/recipe-words';
import { itemPicture, resourceFoldersOf, useVanillaLang } from '../frame/item-picture';
import { LiveViewFrame, needsSetUpBanner } from '../frame/LiveViewFrame';
import type { LiveViewProps } from '../registry';
import type { VanillaFolderFiles } from '../vanilla-data';
import {
  needsMinecraftTag,
  recipeTags,
  recipeThings,
  tagMembers,
  useRecipeTypes,
} from './recipe-things';

/** How long each of a tag's members shows, in milliseconds. */
export const TAG_TURN_MS = 1000;

/** The line for a type the version does not have. */
export function notInVersionWords(mcVersion: string, type: string): string {
  return `Minecraft ${mcVersion} has no recipe type “${idWords(type).toLowerCase()}”, so the game leaves this recipe out.`;
}

/** The note under a recipe that names a group of things. */
export const TAG_NOTE = 'A group shows a few of its things in turn; any of them works.';

const reducedMotion = (): boolean =>
  globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true;

/** The live view. */
export default function RecipeLiveView(props: LiveViewProps) {
  const { project, element, vanilla, vanillaAssets, readProject } = props;
  const target = targetById(project.targets[0] ?? defaultTargetId)?.target;
  const folders = resourceFoldersOf(project);
  const serializers = useRecipeTypes(project.targets[0] ?? defaultTargetId);
  const lang = useVanillaLang(vanillaAssets, folders);
  const recipe = element.data;
  const type = bareRecipeType(
    typeof recipe === 'object' && recipe !== null && !Array.isArray(recipe)
      ? recipe.type
      : undefined,
  );

  // Minecraft's item tags, read only when the recipe names one of them.
  const tags = useMemo(() => recipeTags(recipe), [recipe]);
  const wantsVanillaTags = tags.some(needsMinecraftTag);
  const tagFolder = `${target?.folders.data.tags ?? 'tags'}/item`;
  const [vanillaTags, setVanillaTags] = useState<{
    status: 'ready' | 'not_set_up' | 'loading';
    files: VanillaFolderFiles | null;
  }>({ status: 'loading', files: null });
  useEffect(() => {
    if (!wantsVanillaTags) return;
    let live = true;
    void vanilla.folder(tagFolder).then(
      (answer) => {
        if (!live) return;
        setVanillaTags(
          answer.status === 'ready'
            ? { status: 'ready', files: answer.files }
            : { status: 'not_set_up', files: null },
        );
      },
      () => {
        if (live) setVanillaTags({ status: 'not_set_up', files: null });
      },
    );
    return () => {
      live = false;
    };
  }, [vanilla, tagFolder, wantsVanillaTags]);

  const members = useMemo(() => {
    const out = new Map<string, string[]>();
    for (const tag of tags) out.set(tag, tagMembers(tag, project, vanillaTags.files));
    return out;
  }, [tags, project, vanillaTags.files]);

  // Pictures of every item named, tag members included, as `data:` URLs once found.
  const ids = useMemo(() => {
    const out = new Set<string>();
    for (const id of recipeThings(recipe)) if (!id.startsWith('#')) out.add(id);
    for (const list of members.values()) for (const id of list) out.add(id);
    return [...out];
  }, [recipe, members]);
  const [pictures, setPictures] = useState<ReadonlyMap<string, string>>(new Map());
  useEffect(() => {
    if (folders === null) return;
    let live = true;
    const source = { vanillaAssets, folders, ...(readProject ? { readProject } : {}) };
    void Promise.all(ids.map(async (id) => [id, await itemPicture(id, source)] as const)).then(
      (found) => {
        if (!live) return;
        const next = new Map<string, string>();
        for (const [id, url] of found) if (url !== null) next.set(id, url);
        setPictures(next);
      },
    );
    return () => {
      live = false;
    };
  }, [ids, vanillaAssets, folders, readProject]);

  // A tag's members in turn.
  const turns = Math.max(0, ...[...members.values()].map((list) => list.length));
  const [turn, setTurn] = useState(0);
  useEffect(() => {
    if (turns < 2 || reducedMotion()) return;
    const timer = setInterval(() => setTurn((value) => value + 1), TAG_TURN_MS);
    return () => clearInterval(timer);
  }, [turns]);

  const memberOf = (id: string): string | undefined => {
    const list = members.get(id.includes(':') ? id.slice(1) : `minecraft:${id.slice(1)}`);
    return list === undefined || list.length === 0 ? undefined : list[turn % list.length];
  };
  const nameOf = (id: string): string => {
    const full = id.includes(':') ? id : `minecraft:${id}`;
    const [namespace, path] = [full.slice(0, full.indexOf(':')), full.slice(full.indexOf(':') + 1)];
    const key = path.replaceAll('/', '.');
    return (
      lang?.[`item.${namespace}.${key}`] ?? lang?.[`block.${namespace}.${key}`] ?? idWords(full)
    );
  };
  const icon = (id: string): string | undefined => {
    if (id.startsWith('#')) {
      const member = memberOf(id);
      return member === undefined ? undefined : pictures.get(member);
    }
    return pictures.get(id.includes(':') ? id : `minecraft:${id}`);
  };
  const name = (id: string): string => {
    if (!id.startsWith('#')) return nameOf(id);
    const member = memberOf(id);
    const words = idWords(id);
    return member === undefined ? words : `${words}, such as ${nameOf(member)}`;
  };

  const known =
    type === '' || serializers === null
      ? true
      : serializers.some((entry) => bareRecipeType(entry) === type);
  const special = isSpecialRecipeType(type);
  const cookingTypes = target?.blocks?.machineRecipeTypes;
  const notes: string[] = [];
  if (!known && target !== undefined) notes.push(notInVersionWords(target.mcVersion, type));
  if (tags.length > 0) notes.push(TAG_NOTE);

  return (
    <LiveViewFrame
      title="Recipe"
      fidelity={special || !known ? 'only_in_game' : 'about_right'}
      notes={notes}
      needsSetUp={needsSetUpBanner(wantsVanillaTags ? vanillaTags.status : null, wantsVanillaTags)}
      onSetup={props.onSetup}
    >
      <div data-testid="recipe-live-view" data-recipe-type={type}>
        <RecipeFullView
          recipe={recipe}
          label={element.id}
          icon={icon}
          name={name}
          {...(cookingTypes === undefined ? {} : { cookingTypes })}
        />
      </div>
    </LiveViewFrame>
  );
}
