/**
 * The mob look pictures 26.x renamed (B1396): a mob variant's `asset_id` names a picture under
 * `textures/`, and 26.1 renamed the cat, chicken, cow, frog and pig pictures
 * (`entity/cat/tabby` to `entity/cat/cat_tabby`). A variant lowered for 1.21.11 names the
 * picture as 1.21.11 has it, and one raised from 1.21.11 names it as the current versions do.
 * The table is the moves of `mc-26.3`'s change set from 1.21.11 (`generated.vanilla-files.json`,
 * `moved`) in those folders; `test/textures.test.ts` ties it to that file.
 *
 * @packageDocumentation
 */

/** The current name of each renamed picture to its name on 1.21.11, both without namespace. */
export const RENAMED_MOB_TEXTURES: Readonly<Record<string, string>> = Object.freeze({
  'entity/cat/cat_all_black': 'entity/cat/all_black',
  'entity/cat/cat_black': 'entity/cat/black',
  'entity/cat/cat_british_shorthair': 'entity/cat/british_shorthair',
  'entity/cat/cat_calico': 'entity/cat/calico',
  'entity/cat/cat_jellie': 'entity/cat/jellie',
  'entity/cat/cat_persian': 'entity/cat/persian',
  'entity/cat/cat_ragdoll': 'entity/cat/ragdoll',
  'entity/cat/cat_red': 'entity/cat/red',
  'entity/cat/cat_siamese': 'entity/cat/siamese',
  'entity/cat/cat_tabby': 'entity/cat/tabby',
  'entity/cat/cat_white': 'entity/cat/white',
  'entity/chicken/chicken_cold': 'entity/chicken/cold_chicken',
  'entity/chicken/chicken_temperate': 'entity/chicken/temperate_chicken',
  'entity/chicken/chicken_warm': 'entity/chicken/warm_chicken',
  'entity/cow/cow_cold': 'entity/cow/cold_cow',
  'entity/cow/cow_temperate': 'entity/cow/temperate_cow',
  'entity/cow/cow_warm': 'entity/cow/warm_cow',
  'entity/cow/mooshroom_brown': 'entity/cow/brown_mooshroom',
  'entity/cow/mooshroom_red': 'entity/cow/red_mooshroom',
  'entity/frog/frog_cold': 'entity/frog/cold_frog',
  'entity/frog/frog_temperate': 'entity/frog/temperate_frog',
  'entity/frog/frog_warm': 'entity/frog/warm_frog',
  'entity/pig/pig_cold': 'entity/pig/cold_pig',
  'entity/pig/pig_temperate': 'entity/pig/temperate_pig',
  'entity/pig/pig_warm': 'entity/pig/warm_pig',
});

const OLDER_TO_CURRENT: Readonly<Record<string, string>> = Object.freeze(
  Object.fromEntries(Object.entries(RENAMED_MOB_TEXTURES).map(([now, then]) => [then, now])),
);

const NAMESPACE = 'minecraft:';

/** `id` (`minecraft:` or no namespace) renamed through `table`, its namespace as written. */
function renamed(id: string, table: Readonly<Record<string, string>>): string {
  const prefixed = id.startsWith(NAMESPACE);
  const path = prefixed ? id.slice(NAMESPACE.length) : id;
  if (!prefixed && path.includes(':')) return id;
  const to = Object.hasOwn(table, path) ? table[path] : undefined;
  return to === undefined ? id : `${prefixed ? NAMESPACE : ''}${to}`;
}

/** A picture id as 1.21.11 names it (unchanged when 26.x did not rename it). */
export const textureDown = (id: string): string => renamed(id, RENAMED_MOB_TEXTURES);

/** A picture id as the current versions name it (unchanged when 26.x did not rename it). */
export const textureUp = (id: string): string => renamed(id, OLDER_TO_CURRENT);
