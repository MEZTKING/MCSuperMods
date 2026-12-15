import { readFile } from 'node:fs/promises';
import { createSchemaIndex, parseVanillaMcdocSymbols } from '@msm/schemas';
import { describe, expect, it } from 'vitest';
import { target } from '../src/index';
import { redstoneFacts } from '../src/redstone';

/** The version line (`26.4`; for a test version, `26.4-snapshot-7` → `26.4`). */
const runtimeVersion = target.mcVersion.split('-')[0] as string;

async function readJson(relative: string): Promise<Record<string, unknown>> {
  const text = await readFile(new URL(relative, import.meta.url), 'utf8');
  return JSON.parse(text) as Record<string, unknown>;
}

describe('target mc-26.4', () => {
  it('sets the Fabric toolchain versions', () => {
    expect(target.fabric).toEqual({
      loader: '0.20.1',
      api: '0.169.3+26.4',
      loom: '1.19.7',
      minecraftDependency: '~26.4',
      gradle: '9.8.2',
      apiModrinth: expect.any(Object),
    });
    // The Modrinth copy of Fabric API (ADR 0046 D7) is the same version as the Maven one.
    const file = target.fabric?.apiModrinth;
    expect(file?.fileName).toBe(`fabric-api-${target.fabric?.api}.jar`);
    expect(file?.url).toBe(
      `https://cdn.modrinth.com/data/P7dR8mSH/versions/${file?.versionId}/${encodeURIComponent(file?.fileName ?? '')}`,
    );
    expect(file?.sha1).toMatch(/^[0-9a-f]{40}$/);
    expect(file?.sha512).toMatch(/^[0-9a-f]{128}$/);
    // Fabric API builds name the version line.
    expect(target.fabric?.api.endsWith(`+${runtimeVersion}`)).toBe(true);
  });

  it('is a release target pinned to 26.4 (re-pinned from 26.4-snapshot-7, B1210)', () => {
    expect(target.channel).toBe('release');
    expect(target.mcVersion).toBe('26.4');
    expect(target.mcmetaRef).toBe(target.mcVersion);
    expect(target.packFormats).toEqual({
      resource: { major: 104, minor: 0 },
      data: { major: 129, minor: 0 },
    });
    expect(target.dataVersion).toBe(5136);
    expect(target.java).toBe(25);
  });

  it('sets the Gradle version of the engine-mod wrapper', async () => {
    const properties = await readFile(
      new URL('../../../../engine-mod/gradle/wrapper/gradle-wrapper.properties', import.meta.url),
      'utf8',
    );
    const match = /^distributionUrl=.*\/gradle-([^/]+?)-(?:bin|all)\.zip\s*$/m.exec(properties);
    expect(match?.[1]).toBeDefined();
    expect(target.fabric?.gradle).toBe(match?.[1]);
  });

  it("sets the GeckoLib facts to GeckoLib's own test build for 26.4 (B1219)", async () => {
    const geckolib = target.geckolib;
    expect(geckolib).toBeDefined();
    if (geckolib === undefined) return;
    expect(geckolib.version).toBe('5.6-alpha-1');
    expect(geckolib.modId).toBe('geckolib');
    expect(geckolib.dependency).toBe(`>=${geckolib.version}`);
    expect(geckolib.fileName).toBe(`geckolib-fabric-${target.mcVersion}-${geckolib.version}.jar`);
    expect(geckolib.url.startsWith('https://cdn.modrinth.com/')).toBe(true);
    expect(geckolib.url.endsWith(`/${geckolib.fileName}`)).toBe(true);
    expect(geckolib.sha512).toMatch(/^[0-9a-f]{128}$/);
    expect(geckolib.modrinthVersionId).toBe('L2ekeT1K');
    expect(geckolib.url).toContain(`/versions/${geckolib.modrinthVersionId}/`);
    // The runtime's build names the same build (ADR 0038 D1).
    const properties = await readFile(
      new URL('../../../../engine-mod/versions/26.4.properties', import.meta.url),
      'utf8',
    );
    expect(/^geckolib_version=(.*)$/m.exec(properties)?.[1]?.trim()).toBe(geckolib.version);
    expect(/^geckolib_modrinth_version_id=(.*)$/m.exec(properties)?.[1]?.trim()).toBe(
      geckolib.modrinthVersionId,
    );
  });

  it('lists the projectile items and the saddle tag (26.4 adds the ice ball; ADR 0070 D7)', () => {
    expect(target.entities?.projectileItems).toEqual([
      'minecraft:arrow',
      'minecraft:tipped_arrow',
      'minecraft:spectral_arrow',
      'minecraft:snowball',
      'minecraft:egg',
      'minecraft:blue_egg',
      'minecraft:brown_egg',
      'minecraft:experience_bottle',
      'minecraft:fire_charge',
      'minecraft:firework_rocket',
      'minecraft:splash_potion',
      'minecraft:lingering_potion',
      'minecraft:trident',
      'minecraft:wind_charge',
      'minecraft:ice_ball',
    ]);
    expect(target.entities?.saddleTag).toBe('minecraft:can_equip_saddle');
  });

  it('lists the container sounds and machine recipe types (ADR 0074 D7, ADR 0075 D7)', async () => {
    const registries = (await readJson('../vendor/mcmeta/registries.json')) as Record<
      string,
      string[]
    >;
    expect(target.blocks?.containerSounds).toEqual({
      open: 'minecraft:block.barrel.open',
      close: 'minecraft:block.barrel.close',
    });
    expect(target.blocks?.machineRecipeTypes).toEqual([
      'minecraft:smelting',
      'minecraft:blasting',
      'minecraft:smoking',
      'minecraft:campfire_cooking',
    ]);
    const sounds = target.blocks?.containerSounds;
    for (const id of [sounds?.open, sounds?.close]) {
      expect(registries.sound_event, id).toContain(id?.slice('minecraft:'.length));
    }
    for (const id of target.blocks?.machineRecipeTypes ?? []) {
      expect(registries.recipe_type, id).toContain(id.slice('minecraft:'.length));
    }
  });

  it('lists the portal sounds and particle (ADR 0077 D7)', async () => {
    const registries = (await readJson('../vendor/mcmeta/registries.json')) as Record<
      string,
      string[]
    >;
    const portal = target.blocks?.portal;
    expect(portal).toEqual({
      ambientSound: 'minecraft:block.portal.ambient',
      travelSound: 'minecraft:block.portal.travel',
      triggerSound: 'minecraft:block.portal.trigger',
      particle: 'minecraft:portal',
    });
    for (const id of [portal?.ambientSound, portal?.travelSound, portal?.triggerSound]) {
      expect(registries.sound_event, id).toContain(id?.slice('minecraft:'.length));
    }
    expect(registries.particle_type).toContain(portal?.particle.slice('minecraft:'.length));
  });

  it('derives its id from the Minecraft version line', () => {
    // The runtime version key: mcVersion up to the first '-' (the plan's fixed names).
    expect(target.id).toBe(`mc-${runtimeVersion}`);
  });

  it('pins vanilla-mcdoc to a full commit sha', () => {
    expect(target.mcdocRef).toMatch(/^[0-9a-f]{40}$/);
  });

  it('matches the vendored vanilla-mcdoc ref', async () => {
    const source = await readJson('../vendor/vanilla-mcdoc/SOURCE.json');
    expect(source.ref).toBe(target.mcdocRef);
    const symbols = await readJson('../vendor/vanilla-mcdoc/symbols.json');
    expect(symbols.ref).toBe(target.mcdocRef);
  });

  it('matches the vendored mcmeta refs', async () => {
    const source = await readJson('../vendor/mcmeta/SOURCE.json');
    const refs = source.refs as { summary: string; registries: string };
    expect(refs.summary).toBe(`${target.mcmetaRef}-summary`);
    expect(refs.registries).toBe(`${target.mcmetaRef}-registries`);
  });

  it('names every resource pack folder', () => {
    expect(target.folders.resource).toEqual({
      model: 'models',
      block_definition: 'blockstates',
      item_definition: 'items',
      lang: 'lang',
      sounds_file: 'sounds.json',
      textures: 'textures',
      atlases: 'atlases',
      font: 'font',
    });
    for (const name of Object.values(target.folders.resource)) {
      expect(name).toMatch(/^[a-z_]+(\.json)?$/);
    }
  });

  it('names every data pack folder as a single path segment', () => {
    expect(target.folders.data).toEqual({
      recipe: 'recipe',
      loot_table: 'loot_table',
      advancement: 'advancement',
      predicate: 'predicate',
      item_modifier: 'item_modifier',
      function: 'function',
      tags: 'tags',
      enchantment: 'enchantment',
      damage_type: 'damage_type',
      dimension_type: 'dimension_type',
      chat_type: 'chat_type',
      jukebox_song: 'jukebox_song',
      banner_pattern: 'banner_pattern',
      painting_variant: 'painting_variant',
      trim_material: 'trim_material',
      trim_pattern: 'trim_pattern',
      dialog: 'dialog',
      structure: 'structure',
      dimension: 'dimension',
      worldgen: 'worldgen',
      villager_trade: 'villager_trade',
      trade_set: 'trade_set',
      wolf_variant: 'wolf_variant',
      cat_variant: 'cat_variant',
      pig_variant: 'pig_variant',
      cow_variant: 'cow_variant',
      chicken_variant: 'chicken_variant',
      frog_variant: 'frog_variant',
      zombie_nautilus_variant: 'zombie_nautilus_variant',
      wolf_sound_variant: 'wolf_sound_variant',
      cat_sound_variant: 'cat_sound_variant',
      pig_sound_variant: 'pig_sound_variant',
      cow_sound_variant: 'cow_sound_variant',
      chicken_sound_variant: 'chicken_sound_variant',
      instrument: 'instrument',
      enchantment_provider: 'enchantment_provider',
      trial_spawner: 'trial_spawner',
      timeline: 'timeline',
      world_clock: 'world_clock',
      decorated_pot_pattern: 'decorated_pot_pattern',
      block_transformer: 'block_transformer',
      test_environment: 'test_environment',
      test_instance: 'test_instance',
      sulfur_cube_archetype: 'sulfur_cube_archetype',
      context_int_provider: 'context_int_provider',
      context_float_provider: 'context_float_provider',
    });
    for (const name of Object.values(target.folders.data)) {
      expect(name).not.toBe('');
      expect(name).not.toContain('/');
      expect(name).not.toContain('\\');
      expect(name).not.toMatch(/^\.\.?$/);
      expect(name).toMatch(/^[a-z0-9_.-]+$/);
    }
  });

  it('lists the nine vanilla armour materials, each a vanilla equipment asset', async () => {
    const registries = (await readJson('../vendor/mcmeta/registries.json')) as Record<
      string,
      string[]
    >;
    expect(target.items?.armorMaterials).toEqual([
      'leather',
      'copper',
      'chainmail',
      'iron',
      'gold',
      'diamond',
      'turtle_scute',
      'netherite',
      'armadillo_scute',
    ]);
    for (const name of target.items?.armorMaterials ?? []) {
      expect(registries.equipment).toContain(name);
    }
  });

  it('maps the five compost chances to the vanilla providers (ADR 0060 D4)', () => {
    expect(target.items?.compostProviders).toEqual({
      '30%': 'minecraft:compostable/low',
      '50%': 'minecraft:compostable/low_medium',
      '65%': 'minecraft:compostable/medium',
      '85%': 'minecraft:compostable/medium_high',
      '100%': 'minecraft:compostable/always_add_one',
    });
  });

  it('has the villager_trade and trade_set data folders, each a registry (ADR 0060 D5)', async () => {
    expect(target.folders.data.villager_trade).toBe('villager_trade');
    expect(target.folders.data.trade_set).toBe('trade_set');
    const registries = (await readJson('../vendor/mcmeta/registries.json')) as Record<
      string,
      string[]
    >;
    expect(registries.villager_trade?.length).toBeGreaterThan(0);
    expect(registries.trade_set?.length).toBeGreaterThan(0);
  });

  it('maps the data kinds sweep 2 keys to registry folders world data loads (ADR 0106 D1)', async () => {
    const keys = [
      'decorated_pot_pattern',
      'block_transformer',
      'test_environment',
      'test_instance',
      'sulfur_cube_archetype',
      'context_int_provider',
      'context_float_provider',
    ] as const;
    const registries = (await readJson('../vendor/mcmeta/registries.json')) as Record<
      string,
      string[]
    >;
    for (const key of keys) {
      expect(target.folders.data[key]).toBe(key);
      expect(registries[key]?.length, key).toBeGreaterThan(0);
    }
    // The two context providers are reloadable registries (`/reload` reads them; B507 read
    // `RegistryDataLoader.RELOADABLE_REGISTRIES` in the game), so `dev.worldDataFolders` leaves
    // them out; the other five are world data.
    for (const key of keys.slice(0, 5)) {
      expect(target.dev?.worldDataFolders, key).toContain(target.folders.data[key]);
    }
    for (const key of keys.slice(5)) {
      expect(target.dev?.worldDataFolders, key).not.toContain(target.folders.data[key]);
    }
  });

  it('maps the seventeen data kinds sweep keys to registry folders (ADR 0064 D5)', async () => {
    const keys = [
      'wolf_variant',
      'cat_variant',
      'pig_variant',
      'cow_variant',
      'chicken_variant',
      'frog_variant',
      'zombie_nautilus_variant',
      'wolf_sound_variant',
      'cat_sound_variant',
      'pig_sound_variant',
      'cow_sound_variant',
      'chicken_sound_variant',
      'instrument',
      'enchantment_provider',
      'trial_spawner',
      'timeline',
      'world_clock',
    ] as const;
    const registries = (await readJson('../vendor/mcmeta/registries.json')) as Record<
      string,
      string[]
    >;
    for (const key of keys) {
      expect(target.folders.data[key]).toBe(key);
      expect(registries[key]?.length, key).toBeGreaterThan(0);
    }
  });

  it('matches the vendored mcmeta data version', async () => {
    const version = await readJson('../vendor/mcmeta/version.json');
    expect(target.dataVersion).toBe(version.data_version);
    expect(Number.isInteger(target.dataVersion)).toBe(true);
  });

  it('lists the dimension height bounds of the vendored mcdoc (ADR 0100 D5)', async () => {
    type Range = { min: number; max: number };
    type Field = {
      key?: string;
      type: {
        valueRange?: Range;
        attributes?: { name: string; value?: { value?: { value?: unknown } } }[];
      };
    };
    const symbols = (await readJson('../vendor/vanilla-mcdoc/symbols.json')) as {
      mcdoc: Record<string, { fields: Field[] }>;
    };
    const fields = symbols.mcdoc['::java::data::worldgen::dimension::DimensionType']?.fields ?? [];
    const field = (key: string): Field['type'] => {
      const found = fields.find((entry) => entry.key === key);
      if (found === undefined) throw new Error(`no ${key}`);
      return found.type;
    };
    const divisor = (type: Field['type']): unknown =>
      type.attributes?.find((entry) => entry.name === 'divisible_by')?.value?.value?.value;
    const facts = target.worldgen.dimensionHeight;
    expect(facts).toEqual({ minY: -2032, maxY: 2031, step: 16 });
    if (facts === undefined) return;
    expect(field('min_y').valueRange?.min).toBe(facts.minY);
    expect(field('min_y').valueRange?.max).toBe(facts.maxY);
    expect(field('height').valueRange?.min).toBe(facts.step);
    expect(field('height').valueRange?.max).toBe(facts.maxY - facts.minY + 1);
    expect(divisor(field('min_y'))).toBe(facts.step);
    expect(divisor(field('height'))).toBe(facts.step);
  });

  it('lists every environment attribute of the vendored registries (ADR 0100 D5)', async () => {
    const registries = (await readJson('../vendor/mcmeta/registries.json')) as Record<
      string,
      string[]
    >;
    const expected = (registries.environment_attribute ?? []).map((id) => `minecraft:${id}`).sort();
    expect(target.worldgen.environmentAttributes).toEqual(expected);
    expect(target.worldgen.environmentAttributes).toHaveLength(52);
    expect(target.worldgen.environmentAttributes).toContain('minecraft:visual/has_sky_occluder');
    for (const id of target.worldgen.biomeAttributes?.colours ?? []) {
      expect(target.worldgen.environmentAttributes, id).toContain(id);
    }
  });

  it('lists the fluid model and tags of this version (ADR 0099 D4)', async () => {
    const registries = (await readJson('../vendor/mcmeta/registries.json')) as Record<
      string,
      string[]
    >;
    // One fluid per liquid, and the swimming pose's own tag (B470).
    expect(target.blocks?.fluidModel).toBe('one_fluid');
    expect(registries.fluid).toEqual(['empty', 'lava', 'water']);
    expect(target.blocks?.fluidTags).toEqual({
      water: ['minecraft:water', 'minecraft:swimmable'],
      lava: ['minecraft:lava'],
    });
    expect(registries['tag/fluid']).toContain('swimmable');
  });

  it('lists the block sound names and model of this version (ADR 0105 D5)', async () => {
    const registries = (await readJson('../vendor/mcmeta/registries.json')) as Record<
      string,
      string[]
    >;
    const soundTypes = target.blocks?.soundTypes ?? [];
    expect(soundTypes).toEqual([...new Set(soundTypes)].sort());
    expect(target.blocks?.soundModel).toBe('block_sound_set');
    // The names are the ids of the vendored `block_sound_set` registry, a world data folder.
    expect(soundTypes).toEqual([...(registries.block_sound_set ?? [])].sort());
    // 137 on 26.4-snapshot-7; the release adds `fire` (B1210).
    expect(soundTypes).toHaveLength(138);
    expect(soundTypes).toContain('fire');
    expect(target.dev?.worldDataFolders).toContain('block_sound_set');
    expect(soundTypes).toContain('amethyst_block');
    expect(soundTypes).not.toContain('amethyst');
  });

  it("lists each sound set's events, volume and pitch (ADR 0105 D1, D5)", async () => {
    const registries = (await readJson('../vendor/mcmeta/registries.json')) as Record<
      string,
      string[]
    >;
    const events = new Set((registries.sound_event ?? []).map((name) => `minecraft:${name}`));
    const sets = target.blocks?.soundSetEvents ?? {};
    // One entry per `soundTypes` name, sorted (the jar test reads the entries themselves).
    expect(Object.keys(sets)).toEqual(target.blocks?.soundTypes);
    for (const [name, set] of Object.entries(sets)) {
      for (const event of ['break', 'step', 'place', 'hit', 'fall'] as const) {
        const id = set[event];
        if (id !== undefined) expect(events.has(id), `${name} ${event} ${id}`).toBe(true);
      }
      expect(set.volume, name).toBeGreaterThan(0);
      expect(set.pitch, name).toBeGreaterThan(0);
      expect(set.pitch, name).toBeLessThanOrEqual(2);
    }
    expect(sets.stone).toEqual({
      break: 'minecraft:block.stone.break',
      step: 'minecraft:block.stone.step',
      place: 'minecraft:block.stone.place',
      hit: 'minecraft:block.stone.hit',
      fall: 'minecraft:block.stone.fall',
      volume: 1,
      pitch: 1,
    });
    expect(sets.metal?.pitch).toBe(1.5);
    expect(sets.anvil?.volume).toBe(0.3);
    // A cactus flower has no step, hit or fall sound in vanilla.
    expect(sets.cactus_flower?.step).toBeUndefined();
  });

  it("lists vanilla's block pairs over registered blocks (ADR 0105 D4, D5)", async () => {
    const registries = (await readJson('../vendor/mcmeta/registries.json')) as Record<
      string,
      string[]
    >;
    const blocks = new Set((registries.block ?? []).map((name) => `minecraft:${name}`));
    const pairs: Readonly<Record<string, Readonly<Record<string, string>>>> | undefined =
      target.blocks?.vanillaPairs === undefined ? undefined : { ...target.blocks.vanillaPairs };
    expect(pairs).toBeDefined();
    const sizes = Object.fromEntries(
      Object.entries(pairs ?? {}).map(([kind, map]) => [kind, Object.keys(map).length]),
    );
    expect(sizes).toEqual({ strip: 25, flatten: 6, till: 5, wax: 60, age: 45 });
    for (const [kind, map] of Object.entries(pairs ?? {})) {
      const entries = Object.entries(map);
      expect(Object.keys(map), kind).toEqual(Object.keys(map).sort());
      for (const [from, into] of entries) {
        expect(blocks.has(from), `${kind} ${from}`).toBe(true);
        expect(blocks.has(into), `${kind} ${into}`).toBe(true);
        expect(from, kind).not.toBe(into);
      }
    }
    // Waxing and ageing are one-to-one: the axe's wax-off and scrape rules are their reverse.
    for (const kind of ['wax', 'age'] as const) {
      const into = Object.values(pairs?.[kind] ?? {});
      expect(new Set(into).size, kind).toBe(into.length);
    }
    expect(target.blocks?.vanillaPairs?.strip['minecraft:oak_log']).toBe(
      'minecraft:stripped_oak_log',
    );
    expect(target.blocks?.vanillaPairs?.flatten['minecraft:grass_block']).toBe(
      'minecraft:dirt_path',
    );
    expect(target.blocks?.vanillaPairs?.till['minecraft:coarse_dirt']).toBe('minecraft:dirt');
    expect(target.blocks?.vanillaPairs?.wax['minecraft:copper_block']).toBe(
      'minecraft:waxed_copper_block',
    );
    expect(target.blocks?.vanillaPairs?.age['minecraft:copper_block']).toBe(
      'minecraft:exposed_copper',
    );
  });

  it('names plant soil tags of the vendored registries (ADR 0103 D5)', async () => {
    const registries = (await readJson('../vendor/mcmeta/registries.json')) as Record<
      string,
      string[]
    >;
    const soils = target.blocks?.plantSoils;
    expect(soils).toEqual({
      cane: 'minecraft:supports_sugar_cane',
      caneWater: 'minecraft:supports_sugar_cane_adjacently',
      cactus: 'minecraft:supports_cactus',
      cactusFlower: 'minecraft:support_override_cactus_flower',
      bamboo: 'minecraft:supports_bamboo',
      bigDripleaf: 'minecraft:supports_big_dripleaf',
      smallDripleaf: 'minecraft:supports_small_dripleaf',
      notKelp: 'minecraft:cannot_support_kelp',
      caveVines: 'minecraft:cave_vines',
    });
    for (const tag of Object.values(soils ?? {})) {
      expect(registries['tag/block'], tag).toContain(tag.replace('minecraft:', ''));
    }
  });

  it('lists the trade sets and points of interest of this version (ADR 0098 D2, D5)', async () => {
    const registries = (await readJson('../vendor/mcmeta/registries.json')) as Record<
      string,
      string[]
    >;
    const sets = target.entities?.vanillaTradeSets ?? {};
    expect(Object.keys(sets)).toHaveLength(68);
    expect(registries.point_of_interest_type).toHaveLength(21);
    expect(Object.keys(target.entities?.vanillaJobSites ?? {})).toHaveLength(21);
    // Only the cartographer's maps and banners and the fisherman's boats depend on the
    // villager's biome type (B469 found them missing for a project trader).
    const villagerOnly = Object.entries(sets)
      .filter(([, facts]) => facts.villagerOnly)
      .map(([id]) => id);
    expect(villagerOnly).toEqual([
      'minecraft:cartographer/level_2',
      'minecraft:cartographer/level_4',
      'minecraft:fisherman/level_5',
    ]);
    expect(sets['minecraft:wandering_trader/common']).toEqual({
      trades: 80,
      villagerOnlyTrades: 0,
      villagerOnly: false,
    });
    expect(target.entities?.vanillaJobSites?.['minecraft:librarian']).toEqual([
      'minecraft:lectern',
    ]);
  });

  it('lists the feature decoration steps in the vendored mcdoc order', async () => {
    const symbols = (await readJson('../vendor/vanilla-mcdoc/symbols.json')) as {
      mcdoc: Record<string, { kind: string; values?: { value: unknown }[] }>;
    };
    const step = symbols.mcdoc['::java::data::worldgen::DecorationStep'];
    expect(step?.kind).toBe('enum');
    expect(target.worldgen.featureSteps).toEqual(step?.values?.map((entry) => entry.value));
    expect(target.worldgen.featureSteps).toHaveLength(11);
  });

  it('names biome attributes the vendored mcdoc and mcmeta know, with the expected value types', async () => {
    const symbols = (await readJson('../vendor/vanilla-mcdoc/symbols.json')) as {
      'mcdoc/dispatcher': Record<string, Record<string, unknown>>;
    };
    const registries = (await readJson('../vendor/mcmeta/registries.json')) as Record<
      string,
      string[]
    >;
    const attributes = symbols['mcdoc/dispatcher']['minecraft:environment_attribute'] ?? {};
    const facts = target.worldgen.biomeAttributes;
    expect(facts).toBeDefined();
    if (facts === undefined) return;
    const bare = (id: string): string => id.replace(/^minecraft:/, '');
    for (const id of [...facts.colours, facts.skyColour, facts.naturalMobSpawns]) {
      expect(id).toMatch(/^minecraft:/);
      expect(Object.hasOwn(attributes, bare(id)), id).toBe(true);
      expect(registries.environment_attribute, id).toContain(bare(id));
    }
    expect(facts.colours).toContain(facts.skyColour);
    for (const id of facts.colours) {
      expect(JSON.stringify(attributes[bare(id)]), id).toContain('RGBColorAttribute');
    }
    expect(JSON.stringify(attributes[bare(facts.naturalMobSpawns)])).toContain('NaturalMobSpawns');
  });
  it('lists the data components that name data pack registry entries, as the mcdoc does', async () => {
    const symbols = (await readJson('../vendor/vanilla-mcdoc/symbols.json')) as {
      mcdoc: Record<string, unknown>;
      'mcdoc/dispatcher': Record<string, Record<string, unknown>>;
    };
    // The game's data pack (dynamic) registries a data component can name (ADR 0050).
    const dataPack = new Set([
      'banner_pattern',
      'block_transformer',
      'cat_sound_variant',
      'cat_variant',
      'chicken_sound_variant',
      'chicken_variant',
      'cow_sound_variant',
      'cow_variant',
      'damage_type',
      'decorated_pot_pattern',
      'dispense_behavior',
      'enchantment',
      'frog_variant',
      'instrument',
      'jukebox_song',
      'painting_variant',
      'pig_sound_variant',
      'pig_variant',
      'trim_material',
      'trim_pattern',
      'wolf_sound_variant',
      'wolf_variant',
      'zombie_nautilus_variant',
    ]);
    type Node = Record<string, unknown>;
    const attribute = (node: Node, name: string): Node | undefined =>
      (node.attributes as Node[] | undefined)?.find((entry) => entry.name === name)?.value as
        | Node
        | undefined;
    const literal = (value: Node | undefined): unknown =>
      value?.kind === 'literal' ? (value.value as Node).value : undefined;
    const registriesOf = (node: unknown, seen: Set<string>, out: Set<string>): void => {
      if (Array.isArray(node)) {
        for (const entry of node) registriesOf(entry, seen, out);
        return;
      }
      if (typeof node !== 'object' || node === null) return;
      const value = node as Node;
      if (attribute(value, 'until') !== undefined) return;
      const id = attribute(value, 'id');
      const named =
        id?.kind === 'tree' ? literal((id.values as Record<string, Node>).registry) : literal(id);
      if (typeof named === 'string') out.add(named);
      if (value.kind === 'reference') {
        const path = value.path as string;
        if (seen.has(path)) return;
        seen.add(path);
        registriesOf(symbols.mcdoc[path], seen, out);
        return;
      }
      for (const [key, child] of Object.entries(value)) {
        if (key !== 'attributes') registriesOf(child, seen, out);
      }
    };
    const components = symbols['mcdoc/dispatcher']['minecraft:data_component'] ?? {};
    const derived = Object.entries(components)
      .filter(([, schema]) => {
        const out = new Set<string>();
        registriesOf(schema, new Set(), out);
        return [...out].some((registry) => dataPack.has(registry));
      })
      .map(([id]) => id)
      .sort();
    expect(target.items?.dataPackComponents).toEqual(derived);
  });
  it('has the vanilla tool numbers for every tier and tool type', () => {
    const tools = target.items?.vanillaTools ?? {};
    const tiers = ['wooden', 'stone', 'copper', 'iron', 'golden', 'diamond', 'netherite'];
    expect(Object.keys(tools)).toEqual(tiers);
    for (const tier of tiers) {
      expect(Object.keys(tools[tier] ?? {})).toEqual([
        'sword',
        'pickaxe',
        'axe',
        'shovel',
        'hoe',
        'spear',
      ]);
    }
    expect(tools.iron?.sword).toEqual({
      attackDamage: 6,
      attackSpeed: 1.6,
      durability: 250,
      enchantability: 14,
    });
    expect(tools.diamond?.pickaxe?.miningSpeed).toBe(8);
  });

  it('lists the particle types that take options, as the vendored mcdoc and mcmeta do (ADR 0080 D9)', async () => {
    const symbols = parseVanillaMcdocSymbols(
      await readJson('../vendor/vanilla-mcdoc/symbols.json'),
    );
    const index = createSchemaIndex(symbols, { mcVersion: target.mcVersion });
    const registries = (await readJson('../vendor/mcmeta/registries.json')) as Record<
      string,
      string[]
    >;
    const facts = target.particles;
    expect(facts?.withOptions).toEqual([
      'minecraft:block',
      'minecraft:block_crumble',
      'minecraft:block_marker',
      // The release gives both bubble particles options (B826 section 1; B1210).
      'minecraft:bubble_column_up',
      'minecraft:current_down',
      'minecraft:dragon_breath',
      'minecraft:dust',
      'minecraft:dust_color_transition',
      'minecraft:dust_pillar',
      'minecraft:effect',
      'minecraft:entity_effect',
      'minecraft:falling_dust',
      'minecraft:flash',
      'minecraft:geyser',
      'minecraft:geyser_base',
      'minecraft:geyser_plume',
      'minecraft:geyser_poof',
      'minecraft:instant_effect',
      'minecraft:item',
      'minecraft:sculk_charge',
      'minecraft:shriek',
      'minecraft:tinted_leaves',
      'minecraft:trail',
      'minecraft:vibration',
    ]);
    // The dispatcher keys available in this version (`since`/`until` honoured), without the
    // `%none`/`%unknown` fallbacks, are exactly the types that take options.
    const keys = index
      .dispatcherKeys('minecraft:particle')
      .filter((key) => !key.startsWith('%'))
      .map((key) => `minecraft:${key}`);
    expect([...(facts?.withOptions ?? [])].sort()).toEqual(keys);
    for (const id of facts?.withOptions ?? []) {
      expect(registries.particle_type, id).toContain(id.slice('minecraft:'.length));
    }
    expect(facts?.descriptionFolder).toBe('particles');
    expect(facts?.textureFolder).toBe('particle');
  });

  it('sets the test world game rules and the world data folders (ADR 0084 D10)', async () => {
    const registries = (await readJson('../vendor/mcmeta/registries.json')) as Record<
      string,
      string[]
    >;
    const commands = (await readJson('../vendor/mcmeta/commands.json')) as {
      children: Record<string, { children?: Record<string, unknown> }>;
    };
    const facts = target.dev;
    expect(facts?.gameRules).toEqual({
      advanceTime: 'advance_time',
      advanceWeather: 'advance_weather',
      spawnMobs: 'spawn_mobs',
      keepInventory: 'keep_inventory',
    });
    for (const id of Object.values(facts?.gameRules ?? {})) {
      expect(registries.game_rule, id).toContain(id);
      expect(Object.keys(commands.children.gamerule?.children ?? {}), id).toContain(id);
    }
    // `RegistryDataLoader.WORLD_REGISTRIES` and `DIMENSION_REGISTRIES` in the merged jar (javap,
    // 2026-11-14): the 26.3 list plus `block_sound_set`.
    expect(facts?.worldDataFolders).toEqual([
      'banner_pattern',
      'block_sound_set',
      'block_transformer',
      'cat_sound_variant',
      'cat_variant',
      'chat_type',
      'chicken_sound_variant',
      'chicken_variant',
      'cow_sound_variant',
      'cow_variant',
      'damage_type',
      'decorated_pot_pattern',
      'dialog',
      'dimension',
      'dimension_type',
      'enchantment',
      'enchantment_provider',
      'frog_variant',
      'instrument',
      'jukebox_song',
      'painting_variant',
      'pig_sound_variant',
      'pig_variant',
      'sulfur_cube_archetype',
      'test_environment',
      'test_instance',
      'timeline',
      'trade_set',
      'trial_spawner',
      'trim_material',
      'trim_pattern',
      'villager_trade',
      'wolf_sound_variant',
      'wolf_variant',
      'world_clock',
      'worldgen/biome',
      'worldgen/block_state_provider',
      'worldgen/carver',
      'worldgen/density_function',
      'worldgen/feature',
      'worldgen/flat_level_generator_preset',
      'worldgen/material_condition',
      'worldgen/material_rule',
      'worldgen/multi_noise_biome_source_parameter_list',
      'worldgen/noise',
      'worldgen/noise_settings',
      'worldgen/placed_feature',
      'worldgen/processor_list',
      'worldgen/structure',
      'worldgen/structure_set',
      'worldgen/template_pool',
      'worldgen/world_preset',
      'zombie_nautilus_variant',
    ]);
    for (const folder of facts?.worldDataFolders ?? []) {
      expect(Object.keys(registries), folder).toContain(folder);
    }
  });

  it('lists the control facts of the release client dump (ADR 0088 D9; B1215)', async () => {
    const dump = (await readJson(
      '../../../../docs/reference/vanilla-keys/vanilla-keys-26.4.json',
    )) as {
      minecraft: string;
      keyNames: string[];
      unboundName: string;
      vanillaKeys: Record<string, string>;
      keyboardNamesByCode0to400: Record<string, string>;
      mouseNamesByCode0to10: Record<string, string>;
    };
    // Dumped in the 26.4 release client (B1215, 2026-12-10; snapshot-7's dump said 26.4-alpha.7).
    expect(dump.minecraft).toBe(target.mcVersion);
    const facts = target.controls;
    expect(facts).toBeDefined();
    if (facts === undefined) return;
    expect(facts.keyNames).toEqual(dump.keyNames);
    expect(facts.unboundKey).toBe(dump.unboundName);
    expect(facts.vanillaKeys).toEqual(dump.vanillaKeys);
    expect(Object.keys(facts.vanillaKeys)).toHaveLength(63);
    // The release's one new control (snapshot-7 had 62).
    expect(facts.vanillaKeys['key.repeatRecipeOrTrade']).toBe('key.keyboard.r');
    // 26.3 `key.socialInteractions` is 26.4 `key.otherPlayers` (B406).
    expect(facts.vanillaKeys['key.otherPlayers']).toBe('key.keyboard.p');
    expect(facts.vanillaKeys['key.socialInteractions']).toBeUndefined();
    // Code tables: the dump, with names the game cannot parse back shown as unbound.
    const valid = new Set(facts.keyNames);
    expect(facts.keyboardNamesByCode).toHaveLength(401);
    facts.keyboardNamesByCode.forEach((name, code) => {
      const dumped = dump.keyboardNamesByCode0to400[String(code)];
      expect(name, String(code)).toBe(
        dumped !== undefined && valid.has(dumped) ? dumped : facts.unboundKey,
      );
    });
    expect(facts.keyboardNamesByCode[4]).toBe('key.keyboard.a');
    expect(facts.keyboardNamesByCode[21]).toBe('key.keyboard.r');
    expect(facts.keyboardNamesByCode[226]).toBe('key.keyboard.left.alt');
    expect(facts.mouseNamesByCode).toHaveLength(11);
    facts.mouseNamesByCode.forEach((name, code) => {
      const dumped = dump.mouseNamesByCode0to10[String(code)];
      expect(name, String(code)).toBe(
        dumped !== undefined && valid.has(dumped) ? dumped : facts.unboundKey,
      );
    });
    expect(facts.mouseNamesByCode[1]).toBe('key.mouse.left');
    // The debug combinations: every `key.debug.*` control not on the modifier's own key (F3).
    const modifier = facts.vanillaKeys['key.debug.modifier'];
    expect(modifier).toBe('key.keyboard.f3');
    expect(facts.vanillaCombinations).toEqual(
      Object.keys(facts.vanillaKeys)
        .filter(
          (control) => control.startsWith('key.debug.') && facts.vanillaKeys[control] !== modifier,
        )
        .sort(),
    );
  });

  it('sets runtime keys no vanilla control uses as a plain key (ADR 0088 D5)', () => {
    const facts = target.controls;
    expect(facts?.runtimeKeys).toEqual({
      fire: 'key.keyboard.b',
      second: 'key.keyboard.v',
      horn: 'key.keyboard.h',
      descend: 'key.keyboard.left.alt',
    });
    if (facts === undefined) return;
    // Debug combinations (F3 plus a key) are not plain bindings and do not clash (decision B410).
    const combinations = new Set(facts.vanillaCombinations);
    const plain = Object.entries(facts.vanillaKeys).filter(
      ([control, key]) => !combinations.has(control) && key !== facts.unboundKey,
    );
    const defaults = Object.values(facts.runtimeKeys);
    expect(new Set(defaults).size).toBe(defaults.length);
    for (const key of defaults) {
      expect(facts.keyNames, key).toContain(key);
      expect(
        plain.filter(([, bound]) => bound === key).map(([control]) => control),
        key,
      ).toEqual([]);
    }
    // The fire key is not R: R is the release's `key.repeatRecipeOrTrade` (B1215, B1215b).
    expect(facts.vanillaKeys['key.repeatRecipeOrTrade']).toBe('key.keyboard.r');
    // The second weapon is not G: G is `key.quickActions` (B406).
    expect(facts.vanillaKeys['key.quickActions']).toBe('key.keyboard.g');
  });

  it('sets the vehicle facts of ADR 0090 D3 and D4', () => {
    expect(target.vehicles).toEqual({
      modes: ['ground', 'water', 'amphibious', 'air', 'hover'],
      maxSpeed: 3,
    });
  });

  it("lists vanilla's placed feature order per step (ADR 0097 D1)", async () => {
    const order = target.worldgen.vanillaFeatureOrder;
    expect(order).toBeDefined();
    if (order === undefined) return;
    expect(Object.keys(order)).toEqual([...target.worldgen.featureSteps]);
    const registries = (await readJson('../vendor/mcmeta/registries.json')) as Record<
      string,
      string[]
    >;
    const placed = new Set(registries['worldgen/placed_feature']);
    let total = 0;
    for (const [step, ids] of Object.entries(order)) {
      expect(new Set(ids).size, step).toBe(ids.length);
      for (const id of ids) {
        expect(id, step).toMatch(/^minecraft:/);
        expect(placed.has(id.slice('minecraft:'.length)), id).toBe(true);
      }
      total += ids.length;
    }
    expect(total).toBe(238);
    // Ores, then vegetation, where vanilla runs them; the vendored file names its source.
    expect(order.underground_ores?.[0]).toBe('minecraft:ore_dirt');
    expect(order.vegetal_decoration?.indexOf('minecraft:patch_pumpkin')).toBeLessThan(
      order.vegetal_decoration?.indexOf('minecraft:patch_sugar_cane') ?? -1,
    );
    const source = (await readJson('../vendor/worldgen/feature-order.json')).source as {
      ref: string;
    };
    expect(source.ref).toBe(`${target.mcmetaRef}-summary`);
  });

  it('sets the game kit facts B547 measured (ADR 0113 D8)', () => {
    expect(target.worlds).toEqual({
      structurePlacements: [
        'minecraft:concentric_rings',
        'minecraft:dimension_origin',
        'minecraft:random_spread',
      ],
      voidBiome: 'minecraft:the_void',
      floatingIslandsSettings: 'minecraft:floating_islands',
      // this version refuses an empty `positions` list (B547 Y8).
      fixedPlacementShape: { type: 'minecraft:fixed_placement', minPositions: 1 },
      firstJoinCriterion: 'minecraft:tick',
    });
    // B547 Y10's three, then B720 K1's three (plugin API 1.27.0).
    expect(target.scoreboard?.criteria).toEqual([
      'deathCount',
      'dummy',
      'health',
      'playerKillCount',
      'totalKillCount',
      'trigger',
    ]);
    expect(target.scoreboard?.displaySlots.slice(0, 3)).toEqual(['list', 'sidebar', 'below_name']);
    expect(target.scoreboard?.displaySlots).toHaveLength(19);
    expect(target.scoreboard?.renderTypes).toEqual(['integer', 'hearts']);
    expect(target.scoreboard?.numberFormats).toEqual(['blank', 'fixed', 'styled']);
    const forms = target.commands?.forms;
    // 49 game kit forms of 1.22.0, then the five Rules forms and 26 game kit lines of 1.26.0,
    // then the 37 lines of the community game types of 1.27.0, the 15 of batch 2 (1.33.0) and the
    // nine of batch 3 (1.34.0), then the 13 of the Rules' function route (1.43.0, B1098).
    expect(Object.keys(forms ?? {})).toHaveLength(154);
    expect(forms?.xp_add_levels).toBe('xp add <players> <amount> levels');
    expect(forms?.weather_for).toBe('weather <weather> <seconds>s');
    expect(forms?.set_fire).toBe('data merge entity <entities> {Fire:<ticks>s}');
    expect(forms?.teleport).toBe('tp <entities> <x> <y> <z>');
    expect(forms?.place_template).toBe(
      'place template <template> <x> <y> <z> [rotation] [mirror] [integrity] [seed]',
    );
    expect(forms?.worldborder_set_over_seconds).toBe('worldborder set <width> <seconds>s');
    expect(forms?.random_value).toBe('random value <min>..<max> [sequence]');
  });
  it('sets the dye colour values B619 measured (ADR 0121 D5; plugin API 1.25.0)', async () => {
    const dyes = target.dyes ?? {};
    // Keyed by the dye names, in the game's order.
    expect(Object.keys(dyes)).toEqual([...(target.blocks?.dyeColours ?? [])]);
    for (const value of Object.values(dyes)) expect(value).toMatch(/^#[0-9a-f]{6}$/);
    expect(dyes.white).toBe('#f9fffe');
    expect(dyes.black).toBe('#1d1d21');
    expect(dyes.red).toBe('#b02e26');
    // The spike's reading of 26.3's DyeColor (26.4 has no accessor and draws the same values).
    const spike = JSON.parse(
      await readFile(
        new URL('../../../../docs/reference/spikes/b619/results/client-26.3.json', import.meta.url),
        'utf8',
      ),
    ) as { 'dyes.textureDiffuseColor': Record<string, string> };
    const measured = Object.fromEntries(
      Object.entries(spike['dyes.textureDiffuseColor']).map(([name, hex]) => [
        name,
        hex.toLowerCase(),
      ]),
    );
    expect(dyes).toEqual(measured);
  });
});

describe('target mc-26.4 World designer facts (ADR 0139 D11; plugin API 1.38.0)', () => {
  const designer = target.worldgen?.designer;

  /** The vendored mcdoc struct's field keys, every version of the struct. */
  async function structKeys(symbol: string): Promise<string[]> {
    const symbols = (await readJson('../vendor/vanilla-mcdoc/symbols.json')) as {
      mcdoc?: Record<string, { fields?: { key?: unknown }[] }>;
    };
    const struct = symbols.mcdoc?.[`::java::data::worldgen::noise_settings::${symbol}`];
    return (struct?.fields ?? []).flatMap((field) =>
      typeof field.key === 'string' ? [field.key] : [],
    );
  }

  it('carries the fact', () => {
    expect(designer).toBeDefined();
  });

  it('names the cell cache and the noise settings fields of this target (B920 S10)', async () => {
    expect(designer?.cellCache).toEqual({ type: 'minecraft:upscale' });
    expect(designer?.noiseSettingsFields.includes('default_block')).toBe(false);
    // The field follows the older fact of the same thing (ADR 0036 D8).
    expect(designer?.noiseSettingsFields.includes('default_block')).toBe(
      target.worldgen?.noiseSettingsDefaultBlock !== false,
    );
    // The other target's cell cache is not in this one's registry, and this one's is not in the
    // other's: the two targets differ as stated.
    const registries = (await readJson('../vendor/mcmeta/registries.json')) as Record<
      string,
      string[]
    >;
    const otherRegistries = (await readJson(
      '../../mc-26.3/vendor/mcmeta/registries.json',
    )) as Record<string, string[]>;
    expect(registries['worldgen/density_function_type']).not.toContain('interpolated');
    expect(otherRegistries['worldgen/density_function_type']).not.toContain('upscale');
    expect([...(designer?.noiseSettingsFields ?? [])]).toEqual(
      [...(designer?.noiseSettingsFields ?? [])].sort(),
    );
    const settingsKeys = await structKeys('NoiseGeneratorSettings');
    for (const field of designer?.noiseSettingsFields ?? []) {
      expect(settingsKeys, field).toContain(field);
    }
    expect(designer?.noiseSettingsFields).not.toContain('debug_functions');
  });

  it("lists the noise router's fields of the vendored mcdoc", async () => {
    expect(designer?.routerFields).toEqual([
      'chunk_surface_level',
      'continents',
      'depth',
      'erosion',
      'final_density',
      'ridges',
      'temperature',
      'vegetation',
    ]);
    const routerKeys = await structKeys('NoiseRouter');
    for (const field of designer?.routerFields ?? []) {
      expect(routerKeys, field).toContain(field);
    }
  });

  it('finds every id in the vendored registries', async () => {
    const registries = (await readJson('../vendor/mcmeta/registries.json')) as Record<
      string,
      string[]
    >;
    const missing: string[] = [];
    const check = (registry: string, id: string | undefined) => {
      const name = (id ?? '').replace(/^#/, '');
      if (!name.startsWith('minecraft:') || !registries[registry]?.includes(name.slice(10))) {
        missing.push(`${registry}: ${id}`);
      }
    };
    if (designer === undefined) throw new Error('no designer facts');
    check('worldgen/density_function_type', designer.cellCache?.type);
    const land = designer.minecraftLand;
    check('worldgen/noise_settings', land.noiseSettings);
    check('worldgen/material_rule', land.materialRule);
    for (const family of Object.values(land.families)) {
      for (const id of Object.values(family)) check('worldgen/density_function', id);
    }
    check('worldgen/noise', land.climateNoises.temperature);
    check('worldgen/noise', land.climateNoises.vegetation);
    check('worldgen/density_function', land.shift.x);
    check('worldgen/density_function', land.shift.z);
    check('worldgen/multi_noise_biome_source_parameter_list', land.biomeParameterList);
    for (const id of Object.values(designer.aquiferNoises)) check('worldgen/noise', id);
    for (const id of designer.oreVeinRules) check('worldgen/material_rule', id);
    check('worldgen/material_rule', designer.bedrockFloorRule);
    for (const id of designer.carvers) check('worldgen/carver', id);
    for (const biome of designer.biomes) check('worldgen/biome', biome.id);
    for (const structure of designer.structures) {
      check('worldgen/structure', structure.id);
      expect(structure.biomeTag).toMatch(/^#minecraft:has_structure\//);
      check('tag/worldgen/biome', structure.biomeTag);
    }
    for (const placements of Object.values(designer.ores)) {
      for (const { placed, feature } of placements) {
        check('worldgen/placed_feature', placed);
        check('worldgen/feature', feature);
      }
    }
    // The Nether and the End (plugin API 1.40.0, B1032): the 19 ids the B1030 spike checked.
    const nether = designer.nether;
    const end = designer.end;
    if (nether === undefined || end === undefined) throw new Error('no Nether or End facts');
    let checked = 0;
    const checkCounted = (registry: string, id: string) => {
      checked += 1;
      check(registry, id);
    };
    checkCounted('worldgen/noise_settings', nether.noiseSettings);
    checkCounted('dimension_type', nether.dimensionType);
    checkCounted('worldgen/multi_noise_biome_source_parameter_list', nether.biomeParameterList);
    for (const biome of nether.biomes) checkCounted('worldgen/biome', biome.id);
    for (const carver of nether.carvers) checkCounted('worldgen/carver', carver);
    checkCounted('worldgen/noise_settings', end.noiseSettings);
    checkCounted('dimension_type', end.dimensionType);
    checkCounted('worldgen/material_rule', end.materialRule);
    checkCounted('worldgen/biome', end.middleBiome);
    for (const biome of end.outerBiomes) checkCounted('worldgen/biome', biome.id);
    checkCounted('worldgen/density_function', end.islands);
    checkCounted('worldgen/density_function', end.slopedCheese);
    expect(checked).toBe(19);
    expect(missing).toEqual([]);
  });

  it("holds the B1030 spike's sea thresholds, Nether and End (plugin API 1.40.0)", async () => {
    const draft = (await readJson(
      '../../../../docs/reference/spikes/b1030/results/mc-26.4/facts-draft.json',
    )) as Record<string, unknown>;
    const { checked: _checked, ...facts } = draft;
    expect(designer?.minecraftLand.seaThresholds).toEqual({
      deepOcean: -0.455,
      ocean: -0.19,
      coast: -0.11,
    });
    expect({
      minecraftLand: { seaThresholds: designer?.minecraftLand.seaThresholds },
      nether: designer?.nether,
      end: designer?.end,
    }).toEqual(facts);
    const nether = designer?.nether;
    const end = designer?.end;
    if (nether === undefined || end === undefined) throw new Error('no Nether or End facts');
    expect(nether.biomes.map((biome) => biome.name)).toEqual([
      'Basalt deltas',
      'Crimson forest',
      'Nether wastes',
      'Soul sand valley',
      'Warped forest',
    ]);
    const ids = nether.biomes.map((biome) => biome.id);
    expect(ids).toEqual([...ids].sort());
    expect(nether.carvers).toEqual(['minecraft:nether_cave']);
    for (const table of [nether.climate.temperature, nether.climate.vegetation]) {
      expect(table).toHaveLength(41);
      table.forEach(([value, share], index) => {
        expect(value).toBeCloseTo(-1 + index * 0.05, 10);
        expect(share).toBeGreaterThanOrEqual(0);
        expect(share).toBeLessThanOrEqual(1);
        if (index > 0) expect(share).toBeGreaterThanOrEqual(table[index - 1]?.[1] ?? 0);
      });
    }
    const outer = end.outerBiomes.map((biome) => biome.id);
    expect(outer).toEqual([
      'minecraft:end_barrens',
      'minecraft:end_highlands',
      'minecraft:end_midlands',
      'minecraft:small_end_islands',
    ]);
    expect(outer).not.toContain(end.middleBiome);
    expect([end.middleRadius, end.outerFrom, end.outerFull]).toEqual([1024, 1100, 1500]);
  });

  it('names the three land families, large biomes with its own climate', () => {
    const families = designer?.minecraftLand.families;
    expect(families?.normal.finalDensity).toBe('minecraft:overworld/final_density');
    expect(families?.large_biomes.continents).toBe('minecraft:overworld_large_biomes/continents');
    expect(families?.large_biomes.ridges).toBe('minecraft:overworld/ridges');
    expect(families?.amplified.finalDensity).toBe('minecraft:overworld_amplified/final_density');
    expect(families?.amplified.temperature).toBe('minecraft:overworld/temperature');
  });

  it('classes 57 overworld biomes, sorted and once each', () => {
    const biomes = designer?.biomes ?? [];
    expect(biomes).toHaveLength(57);
    const ids = biomes.map((biome) => biome.id);
    expect(ids).toEqual([...new Set(ids)].sort());
    const count = (kind: string) => biomes.filter((biome) => biome.kind === kind).length;
    expect([
      count('land'),
      count('mountain'),
      count('ocean'),
      count('river'),
      count('beach'),
    ]).toEqual([33, 6, 9, 2, 2]);
    expect(count('cave')).toBe(5);
    expect(biomes.find((biome) => biome.id === 'minecraft:desert')).toEqual({
      id: 'minecraft:desert',
      kind: 'land',
      climate: 'warm',
      dry: true,
    });
    expect(biomes.some((biome) => biome.id === 'minecraft:ice_caves')).toBe(true);
  });

  it('lists the 47 overworld structures and no Nether or End one', () => {
    const ids = designer?.structures.map((structure) => structure.id) ?? [];
    expect(ids).toHaveLength(47);
    expect(ids).toEqual([...new Set(ids)].sort());
    for (const left of [
      'bastion_remnant',
      'end_city',
      'fortress',
      'nether_fossil',
      'ruined_portal_nether',
    ]) {
      expect(ids).not.toContain(`minecraft:${left}`);
    }
    expect(designer?.structures.find((structure) => structure.id === 'minecraft:mansion')).toEqual({
      id: 'minecraft:mansion',
      biomeTag: '#minecraft:has_structure/woodland_mansion',
    });
  });

  it("orders each ore's placed features as vanilla's feature order does", () => {
    const order = target.worldgen?.vanillaFeatureOrder?.underground_ores ?? [];
    const ores = designer?.ores;
    if (ores === undefined) throw new Error('no ores');
    expect(
      Object.fromEntries(Object.entries(ores).map(([ore, list]) => [ore, list.length])),
    ).toEqual({
      coal: 2,
      iron: 3,
      copper: 2,
      gold: 3,
      redstone: 2,
      lapis: 2,
      diamond: 4,
      emerald: 1,
    });
    for (const list of Object.values(ores)) {
      const positions = list.map(({ placed }) => order.indexOf(placed));
      expect(positions.every((position) => position >= 0)).toBe(true);
      expect(positions).toEqual([...positions].sort((a, b) => a - b));
    }
    expect(ores.diamond[0]).toEqual({
      placed: 'minecraft:ore_diamond',
      feature: 'minecraft:ore_diamond_small',
    });
  });
});

describe('redstone facts of mc-26.4, plugin API 1.41.0 part 1 (B1078)', () => {
  it('holds the sticking facts, every id a sticky block of the vendored block list', async () => {
    const registries = (await readJson('../vendor/mcmeta/registries.json')) as Record<
      string,
      string[]
    >;
    const sticking = redstoneFacts.pistons.sticking;
    if (sticking === undefined) throw new Error('no sticking facts');
    expect(sticking).toMatchObject({
      blocks: ['honey_block', 'slime_block'],
      notTogether: [['honey_block', 'slime_block']],
      immovableNeighbourStopsPush: false,
      pullsGroundBelow: true,
    });
    expect(sticking.blocks).toEqual(redstoneFacts.parts.sticky.blocks);
    for (const pair of sticking.notTogether) {
      expect([...pair].sort()).toEqual(pair);
      for (const id of pair) expect(sticking.blocks).toContain(id);
    }
    for (const id of sticking.blocks) expect(registries.block, id).toContain(id);
    // No sticky block is in the lists of blocks that break or will not move.
    for (const id of sticking.blocks) {
      expect(redstoneFacts.pistons.breaks).not.toContain(id);
      expect(redstoneFacts.pistons.willNotMove).not.toContain(id);
    }
  });

  it('names the quasi-connected parts and what wakes them', () => {
    const qc = redstoneFacts.quasiConnectivity;
    // Since plugin API 1.42.0 also droppers and dispensers (B1076's R26).
    expect(qc.parts).toContain('piston');
    expect(qc.wakesOn).toEqual(['neighbour_update']);
    for (const family of qc.parts ?? []) expect(redstoneFacts.parts[family]).toBeDefined();
  });

  it('drops the parts the conductors_lever trace shows dropping off a moved piston', async () => {
    const attached = redstoneFacts.attached;
    if (attached === undefined) throw new Error('no attached facts');
    expect(attached.parts).toEqual({
      dust: { faces: ['top'], drops: true, dropsAfterTicks: 0 },
      lever: { faces: ['side'], drops: true, dropsAfterTicks: 0 },
    });
    // The trace: a lever on the piston's west side (0,0,33) and dust on its top (1,1,33) turn
    // to air in the tick the piston (1,0,33) turns into a moving piston.
    const expectations = (await readJson(
      '../../../../fixtures/redstone-parity/expectations.json',
    )) as {
      targets: Record<string, Record<string, { trace: Record<string, Record<string, string>> }>>;
    };
    const trace = expectations.targets['mc-26.4']?.conductors_lever?.trace;
    if (trace === undefined) throw new Error('no conductors_lever trace');
    const moved = Object.keys(trace)
      .map(Number)
      .sort((a, b) => a - b)
      .find((tick) => trace[String(tick)]?.['1,0,33']?.startsWith('moving_piston'));
    expect(moved).toBeDefined();
    const after = attached.parts.lever?.dropsAfterTicks ?? -1;
    expect(trace[String((moved ?? 0) + after)]?.['0,0,33']).toBe('air');
    expect(
      trace[String((moved ?? 0) + (attached.parts.dust?.dropsAfterTicks ?? -1))]?.['1,1,33'],
    ).toBe('air');
    for (const family of Object.keys(attached.parts)) {
      expect(redstoneFacts.parts[family as keyof typeof redstoneFacts.parts]).toBeDefined();
    }
  });
});

describe('redstone facts of mc-26.4, plugin API 1.42.0 (B1083)', () => {
  it('reads every new member, each id in the vendored block list', async () => {
    const registries = (await readJson('../vendor/mcmeta/registries.json')) as Record<
      string,
      string[]
    >;
    const known = new Set(registries.block);
    const facts = redstoneFacts;
    expect(facts.priorities.rules?.map((rule) => rule.priority)).toEqual([-3, -1, -1, 0]);
    expect(facts.priorities.rules?.at(-1)).toEqual({ when: 'otherwise', priority: 0 });
    expect(facts.torchBurnout).toMatchObject({
      relightCheckAfter: 160,
      windowTicks: 60,
      relightsBySelf: true,
    });
    expect(facts.torchBurnout.recovery).toContain('by itself');
    expect(facts.pistons.sticking).toMatchObject({
      immovableInTheWayStopsPush: true,
      structureCountsTowardLimit: true,
      breakingBlocksCount: false,
      blockedByMovingBlockRetries: false,
      pullDragsRetractedPistons: true,
    });
    const qc = facts.quasiConnectivity;
    expect(qc.parts).toEqual(['dispenser', 'dropper', 'piston']);
    expect(qc.wokenBy).toHaveLength(4);
    expect(qc.notWokenBy).toHaveLength(4);
    for (const cause of qc.wokenBy ?? []) expect(qc.notWokenBy).not.toContain(cause);
    expect(qc.headPassesUpdates).toBe(true);
    const sweep = facts.pistons.sweep;
    if (sweep === undefined) throw new Error('no sweep');
    expect(sweep.tried).toBe(registries.block?.length);
    expect(sweep.notTried).toEqual(['air', 'cave_air', 'soul_fire', 'void_air']);
    expect(sweep.notPulled).toHaveLength(16);
    expect(sweep.notSticky).toEqual([...sweep.notPulled, 'honey_block'].sort());
    for (const id of [
      ...sweep.notTried,
      ...sweep.breaks,
      ...sweep.stays,
      ...sweep.notPulled,
      ...sweep.pops.pull,
      ...sweep.pops.slimePull,
    ]) {
      expect(known.has(id), id).toBe(true);
    }
    expect(Object.keys(sweep.project)).toContain('container');
    expect(sweep.project.slab).toEqual({ push: 'moves', pull: 'moves', slimePull: 'moves' });
    expect(sweep.project.torch_wall).toEqual({ push: 'breaks', pull: 'stays', slimePull: 'pops' });
    const attached = facts.attached;
    expect(attached?.honeyHoldsParts).toBe(true);
    expect(attached?.honeyHoldsParts).toBe(facts.honeySupports);
    expect(Object.keys(attached?.outcomes ?? {})).toHaveLength(15);
    for (const [kind, one] of Object.entries(attached?.outcomes ?? {})) {
      expect(one?.blocks.length, kind).toBeGreaterThan(0);
      for (const id of one?.blocks ?? []) expect(known.has(id), `${kind}: ${id}`).toBe(true);
    }
    expect(attached?.outcomes?.sign?.places.front).toEqual({
      block: 'stops_push',
      slime_block: 'stops_push',
      honey_block: 'stops_push',
    });
    const fluid = facts.fluidFlow;
    expect(fluid?.phase).toBe('fluid_ticks');
    expect(facts.phases.indexOf(fluid?.after ?? 'network')).toBeLessThan(
      facts.phases.indexOf(fluid?.phase ?? 'player_actions'),
    );
    for (const id of [...(fluid?.washesAway ?? []), ...(fluid?.stops ?? [])]) {
      expect(known.has(id), id).toBe(true);
    }
    for (const id of facts.things?.itemsPress ?? []) expect(known.has(id), id).toBe(true);
    expect(facts.things?.tntFuseTicks).toBe(79);
    const vibrations = facts.vibrations;
    expect(vibrations?.range).toBe(8);
    expect(vibrations?.calibratedRange).toBe(16);
    for (const cause of vibrations?.heard ?? []) expect(vibrations?.notHeard).not.toContain(cause);
  });
});
