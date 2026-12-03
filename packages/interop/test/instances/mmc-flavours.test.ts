/**
 * B768: MultiMC and PolyMC by the same writer. ADR 0133 D5 on a made-up MultiMC root and a
 * made-up PolyMC root full of foreign instances: every instance recipe, run twice on both
 * targets, leaves every foreign folder byte for byte as it was, and no half-made instance was
 * ever visible. Plus the differences between the three launchers.
 */

import { describe, expect, it } from 'vitest';
import {
  ensureInstance,
  flavourSentences,
  listManaged,
  MMC_FLAVOURS,
  mmcFlavourOf,
  type RecipeProjectFacts,
  type RunAction,
  recipeFor,
} from '../../src/index';
import { MemoryInstallFileSystem } from '../helpers/memory-install-fs';
import {
  bytesOf,
  RELEASE,
  ROOT,
  StagingMemoryFs,
  seedForeignPrism,
  seedWorld,
  sha512,
  snapshot,
  stagingIds,
  TARGETS,
  text,
} from './helpers';

const modded: RecipeProjectFacts = { namespace: 'gems', modId: 'gems', playsWithoutMods: false };
const plainGame: RecipeProjectFacts = {
  namespace: 'parkour',
  modId: 'parkour',
  playsWithoutMods: true,
};

const ACTIONS: [RunAction, RecipeProjectFacts][] = [
  [{ kind: 'test' }, modded],
  [
    {
      kind: 'plain',
      world: { folder: 'msm-game-parkour', source: '/msm/worlds/parkour', replace: true },
    },
    plainGame,
  ],
  [{ kind: 'modpack', name: 'Adventure', modIds: ['gems'] }, modded],
  [
    { kind: 'map', name: 'Gem hunt', world: { folder: 'Gem hunt', source: '/msm/worlds/sky' } },
    modded,
  ],
];

/**
 * The foreign Prism folder of `helpers.ts`, moved to `root` with the launcher's own config file
 * in place of `prismlauncher.cfg` (and MultiMC's own `_LAUNCHER_TEMP` staging folder).
 */
function seedForeignMmc(fs: StagingMemoryFs, root: string, config: string): void {
  const prism = new MemoryInstallFileSystem();
  seedForeignPrism(prism);
  for (const [path, data] of prism.files) {
    if (!path.startsWith(`${ROOT}/`)) continue;
    const rest = path.slice(ROOT.length);
    fs.seed(rest === '/prismlauncher.cfg' ? `${root}/${config}` : `${root}${rest}`, data);
  }
  fs.seed(`${root}/instances/_LAUNCHER_TEMP/half/instance.cfg`, 'MultiMC is copying this');
}

describe('B768: MultiMC and PolyMC folders by the same writer', () => {
  for (const [launcher, config] of [
    ['multimc', 'multimc.cfg'],
    ['polymc', 'polymc.cfg'],
  ] as const) {
    it(`D5 on a made-up ${launcher} root: foreign instances stay byte for byte the same`, async () => {
      const root = `/${launcher}`;
      const instances = `${root}/instances`;
      const fs = new StagingMemoryFs();
      fs.watched = [instances];
      seedForeignMmc(fs, root, config);
      seedWorld(fs, '/msm/worlds/parkour', 'parkour');
      seedWorld(fs, '/msm/worlds/sky', 'sky');
      fs.markForeign();
      expect(await mmcFlavourOf(fs, root)).toBe(launcher);
      const ours = (path: string): boolean =>
        path.startsWith(`${instances}/MCSuperMods `) &&
        !/MCSuperMods (Plain \(9\.1\)|Pack Adventure \(9\.1\))(\/|$)/.test(path);
      const before = snapshot(fs, (path) => path.startsWith(root) && !ours(path));
      expect(before.size).toBeGreaterThan(100);

      const deps = { fs, sha512, bytesOf, stagingId: stagingIds() };
      const made = new Set<string>();
      for (let round = 0; round < 2; round++) {
        for (const target of TARGETS) {
          for (const [action, project] of ACTIONS) {
            const result = await ensureInstance(deps, root, recipeFor(action, project, target));
            expect(result.instancesDir).toBe(instances);
            made.add(result.folder);
          }
        }
      }

      expect(fs.violations).toEqual([]);
      expect(snapshot(fs, (path) => path.startsWith(root) && !ours(path))).toEqual(before);
      for (const line of fs.log) {
        for (const p of line.replace(/^(write|remove|rename) /, '').split(' -> ')) {
          expect(ours(p) || /\/\.msm-staging\/stage-\d+(\/|$)/.test(p), p).toBe(true);
        }
      }
      // MultiMC's own staging folder is never touched.
      expect(await fs.exists(`${instances}/_LAUNCHER_TEMP/half/instance.cfg`)).toBe(true);
      // Every instance is a OneSix instance (a missing type is a Legacy instance in MultiMC).
      for (const folder of made) {
        const cfg = text(await fs.readFile(`${instances}/${folder}/instance.cfg`));
        expect(cfg).toMatch(/^InstanceType=OneSix$/m);
      }
      expect((await listManaged(fs, [root])).map((entry) => entry.folder).sort()).toEqual(
        [...made].sort(),
      );
    });
  }

  it('tells the launcher of a data folder by its first config file', async () => {
    const fs = new MemoryInstallFileSystem();
    fs.seed('/a/prismlauncher.cfg', '').seed('/a/polymc.cfg', '');
    fs.seed('/b/polymc.cfg', '').seed('/b/multimc.cfg', '');
    fs.seed('/c/multimc.cfg', '');
    fs.seed('/d/instances/x/instance.cfg', '');
    expect(await mmcFlavourOf(fs, '/a')).toBe('prism');
    expect(await mmcFlavourOf(fs, '/b')).toBe('polymc');
    expect(await mmcFlavourOf(fs, '/c')).toBe('multimc');
    expect(await mmcFlavourOf(fs, '/d')).toBeNull();
    expect(fs.log).toEqual([]);
  });

  it('knows which launchers open a world and bring Java, and says so on the card', () => {
    expect(MMC_FLAVOURS.prism).toMatchObject({ opensWorld: true, bringsJava: true });
    expect(MMC_FLAVOURS.multimc).toMatchObject({ opensWorld: true, bringsJava: false });
    expect(MMC_FLAVOURS.polymc).toMatchObject({ opensWorld: false, bringsJava: false });
    const test = recipeFor({ kind: 'test' }, modded, RELEASE);
    expect(flavourSentences(test, 'prism')).toEqual([]);
    expect(flavourSentences(test, 'multimc')).toEqual([
      "Minecraft 9.1 needs Java 25. MultiMC does not download it, so if the game does not start, choose a Java 25 in the instance's settings there.",
    ]);
    const plain = recipeFor(ACTIONS[1]?.[0] as RunAction, plainGame, RELEASE);
    expect(flavourSentences(plain, 'multimc')).toHaveLength(1);
    expect(flavourSentences(plain, 'polymc').at(-1)).toBe(
      'PolyMC cannot open the world by itself: choose "msm-game-parkour" from Singleplayer when the game starts.',
    );
    expect(flavourSentences(recipeFor({ kind: 'server' }, modded, RELEASE), 'polymc')).toEqual([]);
  });
});
