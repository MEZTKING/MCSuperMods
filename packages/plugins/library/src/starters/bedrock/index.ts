/**
 * The five starters made for Bedrock (ADR 0160 D2 as found, B1426 BPQ8; brief B1440) and the
 * example of each (ADR 0129 D2): Bedrock blocks, tools, creature, crafting and structure. These
 * declarations are in the window's first paint, so they are kept small: the title is
 * `Bedrock <slug>`, the example has the starter's words, and the bundles (`bundles.ts`) load on
 * the first build in the window (`#bedrock-starters`, at once in Node). `requiresKinds` is
 * written out, as the bundles are not there to probe; the library's test checks it.
 *
 * @packageDocumentation
 */
import type { BundleContext, ContentBundle, ExampleProject, ProjectStarter } from '@msm/plugin-api';
import { eagerBedrockBundles } from '#bedrock-starters';
import { withArt } from '../../art/blockloom/core';
import { KINDS } from '../../content/bundle';

type Build = (context: BundleContext) => ContentBundle;

let loaded: Readonly<Record<string, Build>> | null = eagerBedrockBundles;
let loading: Promise<void> | undefined;

/** A slug's bundle: at once when loaded (as the showroom's lists are), else after loading. */
const bundleOf = (slug: string, context: BundleContext): ContentBundle | Promise<ContentBundle> => {
  const run = () => withArt(loaded?.[slug] as Build)(context);
  if (loaded !== null) return run();
  loading ??= import('./bundles').then((module) => {
    loaded = module.BEDROCK_BUNDLES;
  });
  return loading.then(run);
};

/** The kinds by letter: the first letter of an entry's kinds is its example's kind. */
const K: Readonly<Record<string, string>> = {
  a: KINDS.animation,
  b: KINDS.block,
  d: KINDS.mod,
  e: KINDS.entity,
  g: KINDS.geoModel,
  i: KINDS.item,
  l: KINDS.lang,
  m: KINDS.model,
  p: KINDS.pack,
  r: KINDS.recipe,
  s: KINDS.structureTemplate,
  t: KINDS.lootTable,
  x: KINDS.tagItem,
};

/** Slug, kinds by letter and description, in list order. */
const SPECS = [
  ['blocks', 'bdlmpr', 'Slate bricks, tiles, a pillar and a carved block, with recipes.'],
  ['tools', 'idlmprx', 'Jade with a pickaxe, axe, shovel, hoe and sword made of it.'],
  ['creature', 'eadgpt', 'A meadow hopper that spawns in plains, with its model and drops.'],
  ['crafting', 'idlmpr', 'Plant fibre, twine and rope, with crafting and furnace recipes.'],
  ['structure', 'sp', 'A small stone hut of plain blocks.'],
];

/** The starters: ids `bedrock-<slug>`. */
export const bedrockStarters: readonly ProjectStarter[] = SPECS.map(
  ([slug = '', kinds = '', description = '']) =>
    Object.freeze<ProjectStarter>({
      id: `bedrock-${slug}`,
      title: `Bedrock ${slug}`,
      description,
      category: 'content',
      layers: slug === 'structure' ? ['datapack'] : ['resourcepack', 'datapack'],
      requiresKinds: [...kinds].map((one) => K[one] as string).sort(),
      build: (context: BundleContext) => bundleOf(slug, context),
    }),
);

/**
 * The examples: ids `example_bedrock_<slug>`, each its starter's bundle without the pack and the
 * mod, its elements tagged `example` and `made-for-bedrock` as the gallery's other examples are.
 */
export const bedrockExamples: readonly ExampleProject[] = SPECS.map(
  ([slug = '', kinds = '', description = '']) =>
    Object.freeze<ExampleProject>({
      id: `example_bedrock_${slug}`,
      title: `Bedrock ${slug}`,
      description,
      kind: K[kinds[0] as string] as string,
      category: 'Made for Bedrock',
      tags: ['bedrock', slug],
      requiresKinds: [...kinds.replace(/[dp]/g, '')].map((one) => K[one] as string).sort(),
      build: (context: BundleContext) => {
        const made = (bundle: ContentBundle): ContentBundle => ({
          elements: bundle.elements
            .filter((one) => one.kind !== KINDS.pack && one.kind !== KINDS.mod)
            .map((one) => ({ ...one, tags: ['example', 'made-for-bedrock'] })),
          assets: bundle.assets,
        });
        const bundle = bundleOf(slug, context);
        return bundle instanceof Promise ? bundle.then(made) : made(bundle);
      },
    }),
);
