/**
 * Where a Bedrock pack's files go (ADR 0151 R4, B1260): MSM's own made-up packs, placed with and
 * without a jar listing of stand-in names, an add-on with a behaviour pack, a pack MSM's export
 * wrote read back to its own names, and the files left out with their reasons.
 */
import type { BedrockAddonFacts } from '@msm/plugin-api';
import { describe, expect, it } from 'vitest';
import {
  jsonText,
  madeUpBedrockBehaviourPack,
  madeUpBedrockForms,
  madeUpBedrockIconPath,
  madeUpBedrockManifest,
  madeUpBedrockResourcePack,
  madeUpOgg,
  madeUpTga,
} from '../../../../packages/interop/test/helpers/made-up-packs';
import { makePng } from '../../../../packages/interop/test/helpers/synthetic-jar';
import {
  bedrockFilesToRead,
  JAVA_SOUNDS_FOLDER,
  JAVA_TEXTURES_FOLDER,
  placeBedrockPacks,
} from '../../../src/renderer/src/bring-in/bedrock/places';
import type { MinecraftListing } from '../../../src/renderer/src/minecraft-files/catalogue';
import { addonFacts } from './facts';
import { openedBedrock } from './made-up';

const NS = 'msm_brought_in';

/** The Java locale the facts pair with a Bedrock code. */
function localeOf(facts: BedrockAddonFacts, code: string): string | undefined {
  return Object.keys(facts.languages.fromJava).find(
    (locale) => facts.languages.fromJava[locale] === code,
  );
}

/** A stand-in listing of the user's Minecraft: two of the made-up pack's names, no files. */
function listing(facts: BedrockAddonFacts): MinecraftListing {
  const reading = facts.reading;
  if (reading === undefined) throw new Error('no reading facts');
  const png = reading.javaPictureForm;
  return {
    version: 'msm-made-up',
    jar: [
      {
        path: `assets/minecraft/${JAVA_TEXTURES_FOLDER}/${reading.pictureFolders.blockTextures}/soft_stone${png}`,
        size: 1,
      },
    ],
    store: [
      {
        key: `minecraft/${JAVA_TEXTURES_FOLDER}/${reading.pictureFolders.itemTextures}/soft_lump${png}`,
        size: 1,
      },
    ],
  };
}

describe('placeBedrockPacks (ADR 0151 R4)', () => {
  it('matches pictures to Minecraft’s by the jar listing and places the rest in the mod', async () => {
    const facts = await addonFacts();
    const f = madeUpBedrockForms(facts);
    const folders = facts.reading?.pictureFolders;
    const opened = openedBedrock({ '': madeUpBedrockResourcePack(facts) }, facts);
    const plan = placeBedrockPacks({ facts, ...opened, namespace: NS, listing: listing(facts) });
    const r = facts.paths.resources;
    expect(
      plan.pictures.map((p) => [p.from, p.namespace, p.assetPath, p.minecraft, p.convert, p.group]),
    ).toEqual([
      [
        `${r.blockTextures}/glow_stone_msm${f.png}`,
        NS,
        `${JAVA_TEXTURES_FOLDER}/${folders?.blockTextures}/glow_stone_msm${f.png}`,
        false,
        false,
        'blocks',
      ],
      [
        `${r.blockTextures}/msm_tile${f.tga}`,
        NS,
        `${JAVA_TEXTURES_FOLDER}/${folders?.blockTextures}/msm_tile${f.png}`,
        false,
        true,
        'blocks',
      ],
      [
        `${r.blockTextures}/soft_stone${f.png}`,
        'minecraft',
        `${JAVA_TEXTURES_FOLDER}/${folders?.blockTextures}/soft_stone${f.png}`,
        true,
        false,
        'blocks',
      ],
      [
        `${r.entityTextures}/msm_critter/critter${f.png}`,
        NS,
        `${JAVA_TEXTURES_FOLDER}/${folders?.entityTextures}/msm_critter/critter${f.png}`,
        false,
        false,
        'mobs',
      ],
      [
        `${r.itemTextures}/soft_lump${f.png}`,
        'minecraft',
        `${JAVA_TEXTURES_FOLDER}/${folders?.itemTextures}/soft_lump${f.png}`,
        true,
        false,
        'items',
      ],
    ]);
    expect(plan.unmatched).toBe(false);
    expect(plan.pictures.find((p) => p.bedrockName.endsWith('msm_tile'))?.shortNames).toEqual([
      'msm_tile',
    ]);
    // The flipbook: the ticks a frame as Java's frame time, blending named.
    expect(plan.animations).toEqual([
      {
        from: r.flipbookList,
        namespace: NS,
        assetPath: `${JAVA_TEXTURES_FOLDER}/${folders?.blockTextures}/glow_stone_msm${f.png}.mcmeta`,
        json: {
          [facts.reading?.javaAnimation.field as string]: {
            [facts.reading?.javaAnimation.ticksPerFrame as string]: 4,
          },
        },
        notCarried: ['blend_frames'],
      },
    ]);
    // Sounds: the Ogg file with its event; the other form left out by name.
    expect(plan.sounds).toEqual([
      {
        from: `${r.sounds}/msm/tone${f.ogg}`,
        namespace: NS,
        assetPath: `${JAVA_SOUNDS_FOLDER}/msm/tone${f.ogg}`,
      },
    ]);
    expect(plan.soundEvents).toEqual([
      {
        bedrockName: 'msm_made_up.tone',
        namespace: NS,
        path: 'msm_made_up.tone',
        definition: { sounds: [`${NS}:msm/tone`] },
      },
    ]);
    // Words: both languages in Java's locales and key forms; the pack's name for its settings.
    expect(plan.words.map((w) => [w.code, w.locale, w.lines])).toEqual([
      [f.english, localeOf(facts, f.english), { 'block.msm_made_up.soft_stone': 'Soft stone' }],
      [f.norwegian, localeOf(facts, f.norwegian), { 'block.msm_made_up.soft_stone': 'Myk stein' }],
    ]);
    expect(plan.packName).toBe('MSM made-up looks');
    expect(plan.packDescription).toBe('Made up by MSM for its tests');
    expect(plan.packPicture).toBe(facts.paths.icon);
    expect(plan.packPictureConvert).toBe(false);
    expect(plan.leftOut).toEqual([
      {
        from: `${r.animations}/msm.animation.json`,
        reason: 'bedrock-only',
        detail: r.animations.split('/')[0],
      },
      { from: `${r.sounds}/msm/beep${f.other}`, reason: 'sound-form' },
    ]);
    expect(plan.behaviour).toEqual([]);
  });

  it('takes a TGA icon as the pack picture, to be turned into a PNG (B1353)', async () => {
    const facts = await addonFacts();
    const files = madeUpBedrockResourcePack(facts, { iconForm: 'tga' });
    const opened = openedBedrock({ '': files }, facts);
    const plan = placeBedrockPacks({ facts, ...opened, namespace: NS, listing: null });
    expect(plan.packPicture).toBe(madeUpBedrockIconPath(facts, 'tga'));
    expect(plan.packPictureConvert).toBe(true);
    expect(plan.leftOut.map((left) => left.from)).not.toContain(
      madeUpBedrockIconPath(facts, 'tga'),
    );
  });

  it('prefers a PNG icon to a TGA one of the same pack (B1353)', async () => {
    const facts = await addonFacts();
    const files = {
      ...madeUpBedrockResourcePack(facts),
      [madeUpBedrockIconPath(facts, 'tga')]: madeUpTga(4, 4),
    };
    const opened = openedBedrock({ '': files }, facts);
    const plan = placeBedrockPacks({ facts, ...opened, namespace: NS, listing: null });
    expect(plan.packPicture).toBe(facts.paths.icon);
    expect(plan.packPictureConvert).toBe(false);
  });

  it('places every picture in the mod without a listing, and says so', async () => {
    const facts = await addonFacts();
    const opened = openedBedrock({ '': madeUpBedrockResourcePack(facts) }, facts);
    const plan = placeBedrockPacks({ facts, ...opened, namespace: NS, listing: null });
    expect(plan.pictures.every((p) => p.namespace === NS && !p.minecraft)).toBe(true);
    expect(plan.unmatched).toBe(true);
  });

  it('lists an add-on’s behaviour pack by part and brings in only its resource pack', async () => {
    const facts = await addonFacts();
    const ending = facts.paths.extensions.pack;
    const opened = openedBedrock(
      {
        [`Looks${ending}/`]: madeUpBedrockResourcePack(facts),
        [`Rules${ending}/`]: madeUpBedrockBehaviourPack(facts),
      },
      facts,
      ['read me.txt'],
    );
    opened.bedrock.refused.push({ path: `Broken${ending}`, reason: 'MSM made-up refusal.' });
    const plan = placeBedrockPacks({ facts, ...opened, namespace: NS, listing: null });
    expect(plan.pictures).toHaveLength(5);
    expect(plan.behaviour.map((file) => file.part).sort()).toEqual([
      'blocks',
      'entities',
      'functions',
      'items',
      'scripts',
    ]);
    expect(plan.packPicture).toBe(`Looks${ending}/${facts.paths.icon}`);
    expect(plan.leftOut).toContainEqual({ from: 'read me.txt', reason: 'outside' });
    expect(plan.leftOut).toContainEqual({
      from: `Broken${ending}`,
      reason: 'refused',
      detail: 'MSM made-up refusal.',
    });
  });

  it('reads a pack MSM exported back to its own namespaces and key forms', async () => {
    const facts = await addonFacts();
    const f = madeUpBedrockForms(facts);
    const r = facts.paths.resources;
    const java = facts.reading?.pictureFolders;
    const lang = facts.paths.extensions.lang;
    const files = {
      [facts.paths.manifest]: madeUpBedrockManifest(facts, 'resources', {
        generatedWith: facts.manifest.generatedWith,
        name: facts.languages.keys.packName,
      }),
      [`${r.blockTextures}/ruby_mod/ruby_block${f.png}`]: makePng(16, 16),
      [`${r.itemTextures}/ruby_mod/ruby_gem${f.png}`]: makePng(16, 16),
      [`${r.itemTextures}/ruby_mod/${java?.blockTextures}/ruby_block${f.png}`]: makePng(16, 16),
      [`${r.entityTextures}/ruby_mod/golem${f.png}`]: makePng(16, 16),
      [`${r.sounds}/ruby_mod/golem/hum${f.ogg}`]: madeUpOgg(2),
      [r.soundDefinitions]: jsonText({
        sound_definitions: {
          'ruby_mod.golem.hum': {
            sounds: [{ name: `${r.sounds}/ruby_mod/golem/hum`, pitch: 1.5 }],
          },
          'ruby_mod.silent': { sounds: [`${r.sounds}/ruby_mod/none`] },
          'Bad Name': { sounds: [`${r.sounds}/ruby_mod/golem/hum`] },
        },
      }),
      [`${facts.paths.texts}/${f.english}${lang}`]: [
        `${facts.languages.keys.packName}=Ruby mod`,
        `${facts.languages.keys.block.replace('<identifier>', 'ruby_mod:ruby_block')}=Ruby block`,
        `${facts.languages.keys.spawnEgg.replace('<identifier>', 'ruby_mod:golem')}=Golem egg`,
        `${facts.languages.keys.entity.replace('<identifier>', 'ruby_mod:golem')}=Golem`,
        `${facts.languages.keys.item.replace('<identifier>', 'ruby_mod:ruby_gem')}=Ruby`,
        `${facts.languages.keys.block.replace('<identifier>', 'stone')}=Stone`,
        `${facts.languages.keys.block.replace('<identifier>', 'minecraft:dirt')}=Dirt`,
        'msm.made_up.words=Hello',
      ].join('\n'),
      [`${facts.paths.texts}/xx_XX${lang}`]: 'msm.made_up.words=?\n',
    };
    const opened = openedBedrock({ '': files }, facts);
    const plan = placeBedrockPacks({ facts, ...opened, namespace: NS, listing: listing(facts) });
    expect(plan.pictures.map((p) => [p.namespace, p.assetPath])).toEqual([
      ['ruby_mod', `${JAVA_TEXTURES_FOLDER}/${java?.blockTextures}/ruby_block${f.png}`],
      ['ruby_mod', `${JAVA_TEXTURES_FOLDER}/${java?.entityTextures}/golem${f.png}`],
      ['ruby_mod', `${JAVA_TEXTURES_FOLDER}/${java?.itemTextures}/ruby_gem${f.png}`],
    ]);
    expect(plan.sounds.map((s) => [s.namespace, s.assetPath])).toEqual([
      ['ruby_mod', `${JAVA_SOUNDS_FOLDER}/golem/hum${f.ogg}`],
    ]);
    expect(plan.soundEvents).toEqual([
      {
        bedrockName: 'ruby_mod.golem.hum',
        namespace: 'ruby_mod',
        path: 'golem.hum',
        definition: { sounds: [{ name: 'ruby_mod:golem/hum', pitch: 1.5 }] },
      },
    ]);
    expect(plan.words).toEqual([
      {
        from: `${facts.paths.texts}/${f.english}${lang}`,
        code: f.english,
        locale: localeOf(facts, f.english),
        lines: {
          'block.ruby_mod.ruby_block': 'Ruby block',
          'entity.ruby_mod.golem': 'Golem',
          'item.ruby_mod.golem_spawn_egg': 'Golem egg',
          'item.ruby_mod.ruby_gem': 'Ruby',
          'msm.made_up.words': 'Hello',
        },
      },
    ]);
    expect(plan.packName).toBe('Ruby mod');
    const sentences = plan.leftOut.map((line) => [line.reason, line.detail]);
    expect(sentences).toContainEqual(['same-place', undefined]);
    expect(sentences).toContainEqual(['no-sound-file', 'ruby_mod.silent']);
    expect(sentences).toContainEqual(['bad-name', 'Bad Name']);
    expect(sentences).toContainEqual(['own-name', '2']);
    expect(sentences).toContainEqual(['no-locale', 'xx_XX']);
  });

  it('leaves out a pack of another kind, a flipbook with no picture and a picture Java cannot name', async () => {
    const facts = await addonFacts();
    const f = madeUpBedrockForms(facts);
    const r = facts.paths.resources;
    const flip = facts.textures.flipbook;
    const ending = facts.paths.extensions.pack;
    const types = facts.reading?.moduleTypes ?? {};
    const other = Object.keys(types).find((type) => types[type] === 'other') as string;
    const looks = {
      [facts.paths.manifest]: madeUpBedrockManifest(facts, 'resources'),
      [`${r.blockTextures}/Big Stone${f.png}`]: makePng(2, 2),
      [`${r.blockTextures}/same${f.png}`]: makePng(2, 2),
      [`${r.blockTextures}/same${f.tga}`]: makePng(2, 2),
      [r.flipbookList]: jsonText([{ [flip.texture]: `${r.blockTextures}/missing` }]),
    };
    const skins = {
      [facts.paths.manifest]: madeUpBedrockManifest(facts, 'resources', { types: [other] }),
      'skins.json': '{}',
    };
    const opened = openedBedrock({ [`Looks${ending}/`]: looks, [`Skins${ending}/`]: skins }, facts);
    const plan = placeBedrockPacks({ facts, ...opened, namespace: NS, listing: null });
    expect(plan.pictures.map((p) => p.from)).toEqual([
      `Looks${ending}/${r.blockTextures}/same${f.png}`,
    ]);
    expect(plan.leftOut).toEqual(
      expect.arrayContaining([
        { from: `Looks${ending}/${r.blockTextures}/Big Stone${f.png}`, reason: 'bad-name' },
        { from: `Looks${ending}/${r.blockTextures}/same${f.tga}`, reason: 'same-place' },
        {
          from: `Looks${ending}/${r.flipbookList}`,
          reason: 'no-picture',
          detail: `${r.blockTextures}/missing`,
        },
        { from: `Skins${ending}/skins.json`, reason: 'other-pack', detail: other },
        {
          from: `Skins${ending}/${facts.paths.manifest}`,
          reason: 'other-pack',
          detail: other,
        },
      ]),
    );
  });

  it('names the files the window reads first: lists and words of resource packs only', async () => {
    const facts = await addonFacts();
    const ending = facts.paths.extensions.pack;
    const opened = openedBedrock(
      {
        [`Looks${ending}/`]: madeUpBedrockResourcePack(facts),
        [`Rules${ending}/`]: madeUpBedrockBehaviourPack(facts),
      },
      facts,
    );
    const r = facts.paths.resources;
    const f = madeUpBedrockForms(facts);
    const lang = facts.paths.extensions.lang;
    expect(bedrockFilesToRead(opened.entries, opened.bedrock, facts).sort()).toEqual(
      [
        r.flipbookList,
        r.itemTextureList,
        r.soundDefinitions,
        r.terrainTextureList,
        `${facts.paths.texts}/${f.english}${lang}`,
        `${facts.paths.texts}/${f.norwegian}${lang}`,
      ]
        .map((path) => `Looks${ending}/${path}`)
        .sort(),
    );
  });
});
