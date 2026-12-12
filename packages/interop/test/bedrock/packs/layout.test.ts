import { describe, expect, it } from 'vitest';
import { bedrockPackFile, fileEnding, firstFolder } from '../../../src/index';
import {
  madeUpBedrockBehaviourPack,
  madeUpBedrockForms,
  madeUpBedrockResourcePack,
} from '../../helpers/made-up-packs';
import { addonFacts } from './facts';

describe("a Bedrock pack's files by role (ADR 0151 R4)", () => {
  it('names every file of a made-up resource pack by the facts', async () => {
    const facts = await addonFacts();
    const f = madeUpBedrockForms(facts);
    const r = facts.paths.resources;
    const roles = Object.fromEntries(
      Object.keys(madeUpBedrockResourcePack(facts)).map((path) => [
        path,
        bedrockPackFile(path, facts, false),
      ]),
    );
    expect(roles[facts.paths.manifest]).toEqual({ role: 'manifest' });
    expect(roles[facts.paths.icon]).toEqual({ role: 'icon' });
    expect(roles[facts.paths.languagesList]).toEqual({ role: 'languages-list' });
    expect(roles[`${facts.paths.texts}/${f.english}${facts.paths.extensions.lang}`]).toEqual({
      role: 'language',
      code: f.english,
    });
    expect(roles[`${r.blockTextures}/msm_tile${f.tga}`]).toEqual({
      role: 'picture',
      folder: 'blockTextures',
      name: 'msm_tile',
      bedrockName: `${r.blockTextures}/msm_tile`,
      form: f.tga,
    });
    expect(roles[`${r.entityTextures}/msm_critter/critter${f.png}`]).toMatchObject({
      role: 'picture',
      folder: 'entityTextures',
      name: 'msm_critter/critter',
    });
    expect(roles[r.terrainTextureList]).toEqual({ role: 'texture-list', list: 'terrain' });
    expect(roles[r.itemTextureList]).toEqual({ role: 'texture-list', list: 'item' });
    expect(roles[r.flipbookList]).toEqual({ role: 'flipbook-list' });
    expect(roles[r.soundDefinitions]).toEqual({ role: 'sound-definitions' });
    expect(roles[`${r.sounds}/msm/beep${f.other}`]).toEqual({
      role: 'sound',
      name: 'msm/beep',
      bedrockName: `${r.sounds}/msm/beep`,
      form: f.other,
    });
    expect(roles[`${r.animations}/msm.animation.json`]).toEqual({
      role: 'other',
      folder: firstFolder(`${r.animations}/x`),
    });
  });

  it("names a behaviour pack's parts by their folders, scripts too", async () => {
    const facts = await addonFacts();
    const b = facts.paths.behaviour;
    const parts = Object.keys(madeUpBedrockBehaviourPack(facts))
      .map((path) => bedrockPackFile(path, facts, true))
      .filter((file) => file.role === 'behaviour')
      .map((file) => (file.role === 'behaviour' ? file.part : ''));
    expect(parts.sort()).toEqual(['blocks', 'entities', 'functions', 'items', 'scripts']);
    expect(bedrockPackFile(b.tickList, facts, true)).toEqual({
      role: 'behaviour',
      part: 'functions',
    });
    expect(bedrockPackFile('docs/readme.txt', facts, true)).toEqual({
      role: 'other',
      folder: 'docs',
    });
  });

  it('keeps other pictures, unknown endings and text below the texts folder apart', async () => {
    const facts = await addonFacts();
    const f = madeUpBedrockForms(facts);
    const ui = `${firstFolder(facts.paths.resources.blockTextures)}/ui/button${f.png}`;
    expect(bedrockPackFile(ui, facts, false)).toMatchObject({ role: 'other-picture' });
    expect(bedrockPackFile(`${facts.paths.resources.blockTextures}/a.bmp`, facts, false).role).toBe(
      'other',
    );
    expect(
      bedrockPackFile(`${facts.paths.texts}/x/y${facts.paths.extensions.lang}`, facts, false).role,
    ).toBe('other');
    expect(bedrockPackFile('readme.md', facts, false)).toEqual({ role: 'other', folder: '' });
    expect(fileEnding('a/b.C.PNG')).toBe('.png');
    expect(fileEnding('a/.hidden')).toBe('');
  });
});
