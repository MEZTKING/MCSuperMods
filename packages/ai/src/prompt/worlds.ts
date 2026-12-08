/** The worlds topic (B681; the count from the flows, B682). */
import { countWord } from './core';

/**
 * The five "Make a world" flows and the answers the prompt names (ADR 0119 D11, B586, B590).
 * `app/test/ai-rules.test.ts` pins them, and every choice value, against the library's starters.
 */
export const WORLD_FLOW_ANSWERS = Object.freeze({
  'world-islands': ['island_size', 'sea', 'biomes', 'trees'],
  'world-mountains': ['height', 'jagged', 'snow_line', 'biomes'],
  'world-one-biome': ['biome', 'shape'],
  'world-caves': ['top', 'rock', 'lakes', 'glow'],
  'world-empty-sky': ['biome'],
} as const);

/**
 * The World designer (ADR 0139 D10; B929; part 2, B1043): its kind, its Creator flow with the
 * flow's presets, the labels the line quotes (the map's Nether and End, their own choices, the
 * nearest preset's banner, the carved caves switch) and the example with a Nether of its own.
 * `app/test/ai-prompt-truth.worlds.test.ts` pins each against the worldgen plugin, the library
 * and the app's components.
 */
export const WORLD_DESIGNER_PROMPT = Object.freeze({
  kind: 'msm:world_design',
  flow: 'world_designer',
  title: 'World designer',
  presets: ['blank', 'islands', 'mountains', 'one-biome', 'caves', 'empty-sky', 'like-minecraft'],
  tile: 'Make a world',
  choice: 'Design my own world',
  command: 'Open the World designer',
  banner: 'Open in the World designer',
  handOff: 'Make them my own files',
  minecraftLand: "Minecraft's land, reshaped",
  nether: 'The Nether',
  end: 'The End',
  ownNether: 'MCSuperMods Nether',
  ownEnd: 'An End of my own',
  nearest: 'Open in the World designer (nearest)',
  carved: 'Carved caves',
  example: 'Crimson Isles',
} as const);

const D = WORLD_DESIGNER_PROMPT;
const quoted = (words: readonly string[]): string => {
  const list = words.map((word) => `"${word}"`);
  return `${list.slice(0, -1).join(', ')} or ${list.at(-1)}`;
};

/** The World designer's line (ADR 0139). */
const WORLD_DESIGNER_LINE = `- The World designer: one ${D.kind} element holds a whole World Type as plain controls over the live map (land and sea, mountains, biomes, caves, height) and writes its files. Add one with add_starter ${D.flow} ("${D.title}": world_name, preset ${quoted(D.presets)}); the user's doors are "${D.choice}" under "${D.tile}" and the palette's "${D.command}". Its map's "${D.nether}" and "${D.end}" give the World Type its own: "${D.ownNether}" (openness, lava sea, roof, rock, biome mix; or vanilla's land with own biomes) and "${D.ownEnd}" (outer islands and biomes; the dragon fight stays vanilla's); example ${D.example}. A world an older flow made shows "${D.banner}", any other World Type "${D.nearest}". "${D.handOff}" turns a design into ordinary worldgen elements, one way. "${D.minecraftLand}" hides the controls it cannot honour; vanilla biomes keep their own ores and structures.`;

/**
 * Worlds of the user's own and the live world map (ADR 0119). Only kinds, flows, labels and limits
 * in plain words: no vanilla worldgen file or path ever enters the helper's context (ADR 0119 D2).
 */
export const WORLDS = `- Worlds of your own: a World Type players choose under More > World Type on Create New World is a "minecraft:worldgen/world_preset" listed in the world preset tag "#minecraft:normal", with an English name "generator.<namespace>.<id>"; its dimensions name noise settings ("minecraft:worldgen/noise_settings"), which name density functions and noises, and a biome source. Prefer the ${countWord(Object.keys(WORLD_FLOW_ANSWERS).length)} flows, run with add_starter: "Islands" (world-islands: world_name, island_size "small", "medium" or "large", sea "little", "some" or "lots", biomes, one or more of "grass", "flowers", "cherry", "jungle", "dry", "snowy" and "mushroom", trees "few" or "many"), "Tall mountains" (world-mountains: world_name, height "tall", "taller" or "tallest", jagged "smooth", "rugged" or "jagged", snow_line "low", "middle", "high" or "none", biomes, one or more of "meadow", "cherry", "pine", "snowy_pine", "stony" and "windswept"), "One biome everywhere" (world-one-biome: world_name, biome, one of "minecraft:cherry_grove", "minecraft:plains", "minecraft:flower_forest", "minecraft:birch_forest", "minecraft:dark_forest", "minecraft:pale_garden", "minecraft:taiga", "minecraft:jungle", "minecraft:savanna", "minecraft:desert", "minecraft:badlands", "minecraft:snowy_plains" and "minecraft:mushroom_fields", shape "hills", "flat" or "overworld"), "Caves only" (world-caves: world_name, top "roof" or "open", rock "minecraft:stone", "minecraft:deepslate", "minecraft:tuff", "minecraft:andesite" or "minecraft:blackstone", lakes "water", "lava" or "none", glow "glowstone", "shroomlight" or "none"; it adds its own dimension type, without daylight under a roof) and "Empty sky with a start island" (world-empty-sky: world_name, biome "minecraft:plains", "minecraft:forest", "minecraft:cherry_grove", "minecraft:snowy_plains", "minecraft:desert" or "minecraft:mushroom_fields"). Each writes one World design (below) of MSM's own land, so its map draws without the user's Minecraft files; the Nether and End stay vanilla's. The shape "overworld" needs the user's Minecraft folder to preview. The empty sky has no start island: players fall, so suggest Creative or the Skyblock game. Under a roof, players start on the rock. For a dimension players travel to, use the Dimension flow. A data pack cannot add a biome to the normal overworld: put it in a World Type's biome list, and only new worlds get it.
${WORLD_DESIGNER_LINE}
- The live world map: every worldgen element shows live beside its form (or the Preview tab), redrawn after every edit. Dimensions and World Types show a Map with the tabs "Biomes", "Height", "Side cut" and "Climate", with "Seed of one of my worlds", "Structures" and "Compare with vanilla"; noise settings, biomes, parameter lists, flat presets and surface rules are shown "Seen in" a world, a biome lit with "Find it"; noises and density functions show a "Value map"; features, placed features, block state providers and biome additions a "Scatter" on a patch of flat land; a carver a Side cut of a world using it. The Creator's world flows open on a "Map" tab that follows the answers; the Biome, Placed Feature, Tree and Dimension Type Studios have "See it on the map" and "Walk in it". "Walk in it" opens Try it's ground "My world generation", with "Make the land around me", made again in place after an edit. After you change a world, say that the map and the ground show the change.
- Limits of the map: it is a preview, not the game's generator, and Play is the real check; anything naming Minecraft's own world files needs the Minecraft folder set up (Settings, Game locations); trees, plants and ores are about right, not block for block; carved caves too, only on the Side cut and in Try it ("${D.carved}" switches them off); buildings and the land the game shapes around them are not drawn (structures are only markers); parts it cannot work out or draws only roughly are named in the notes; vanilla's overworld and Nether show their real land with one biome until one Play for that version; the End is about right, and on some versions biome borders are only about right (the map says so); mobs, light, weather and blending with old chunks are not shown, and debug worlds are only in the game. You never receive Minecraft's own world generation files: name vanilla settings, noises and biomes by id and never claim to have read their numbers.`;
