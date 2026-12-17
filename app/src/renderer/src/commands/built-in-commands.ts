/**
 * The command palette's commands: every built-in command of the shell (the menu's commands
 * plus new element, rename, go to definition, find usages, Edit as raw text and the AI
 * helper's entry points) and the
 * registered plugins' `commands` contributions. Pure: the host supplies a handler per
 * available command; a command without one is left out of the palette.
 *
 * @packageDocumentation
 */

import type { Element, Project, Reference } from '@msm/core';
import type { Command } from '@msm/plugin-api';
import { REDSTONE_SHOWROOM_KEYWORDS } from '@msm/plugin-library';
import type { PaletteCommand } from '../components/CommandPalette';
import { BRING_IN_SENTENCE } from '../components/home/bring-in-tile';
import { PLAY_WITH_FRIENDS_SEARCH } from '../components/instances/server-words';
import { GAME_TYPES } from '../gamehub/catalogue-model';
import { WHATS_IN_MOD } from '../whats-in-mod/open';

/** The ids of the built-in commands (`data-testid="command-<id>"` in the palette). */
export const BUILT_IN_COMMAND_IDS = [
  'newProject',
  'newProjectFromStarter',
  // A mod for Bedrock (ADR 0160 D2; B1427): New project with Bedrock chosen.
  'newBedrockProject',
  'openProject',
  'openRecent',
  'upgradeTarget',
  'save',
  'undo',
  'redo',
  'newElement',
  'addNamespace',
  'importAssets',
  'importStructure',
  'importBlockbench',
  // Copy a building (ADR 0145 D1; B1125).
  'copyBuilding',
  // Convert a world (ADR 0146 D1; B1146).
  'convertWorld',
  // Bring in a pack or mod (ADR 0151 D1; B1244): the dialog, and the dialog on its file picker.
  'bringIn',
  'bringInFile',
  // Templates of your own and the catalogue's (ADR 0161 D4, D8, D13; B1463).
  'saveAsTemplate',
  'openTemplate',
  'myTemplates',
  'getMoreTemplates',
  'exportResourcePack',
  'exportDataPack',
  'exportCombined',
  'installResourcePack',
  'installDataPack',
  'exportStructures',
  'exportSchematics',
  'exportFabricJar',
  'exportJavaProject',
  // Export as a Paper plugin (B788, ADR 0134).
  'exportPaperPlugin',
  // Export for Bedrock (ADR 0155 D1, D15; B1312).
  'exportForBedrock',
  // Publish to Modrinth (ADR 0152 D1, D2, D16; B1265): the dialog and Settings > Modrinth.
  'publishToModrinth',
  'modrinthToken',
  // Working together (ADR 0162 D1, D12; B1481 built the panel, B1484 put it in the palette).
  'workTogether',
  'joinMod',
  'whoIsHere',
  'stopSharing',
  'exportMap',
  'testInMinecraft',
  'renameElement',
  'goToDefinition',
  'findUsages',
  'toggleRawJson',
  'settings',
  'chooseInstallTarget',
  'examples',
  'whatsNew',
  'firstMod',
  'modpacks',
  // A Modrinth modpack brought in (ADR 0151 R3; B1343), in the Modpack Studio.
  'bringInModpack',
  'newWithAi',
  'pictureToTexture',
  'changeMinecraftTexture',
  // Change anything in Minecraft (ADR 0150 D12; B1224).
  'changeSomethingInMinecraft',
  'startFromMinecraft',
  'wishlist',
  'checkForUpdates',
  'aiHelper',
  'aiExplainProblem',
  'aiAskElement',
  'creator',
  'surpriseMe',
  'play',
  'reloadGame',
  'tryIt',
  'home',
  'showcase',
  'moreIdeas',
  'yourMods',
  // The Game and map Studio (ADR 0132 D1; B735): the hub, its catalogue and its tabs.
  'gameHub',
  'gameTypes',
  'gameHubTeams',
  'gameHubTimers',
  'gameHubAreas',
  'gameHubCommandBlocks',
  'gameHubMap',
  'gameHubStory',
  'gameHubLobby',
  // Several games in one mod (ADR 0132 D10; B889 built it, B893 put it in the palette).
  'gameHubMainLobby',
  'gameHubTestShare',
  // Play with friends (ADR 0133; B769, in the palette by B735).
  'playWithFriends',
  // The Redstone showroom (ADR 0138, ADR 0132 D13; B907 built it, B911 put it in the palette).
  'redstoneShowroom',
  // What this mod does (ADR 0151 D8; B1248).
  'whatsInMod',
  // A changed copy of a mod's jar for the user's own game (ADR 0151 R2; B1258), on an add-on.
  'changedCopy',
  // Will it slow the game? (ADR 0154 D1; B1291): the page, and the page running for ten seconds.
  'performanceCheck',
  'runPerformanceCheck',
  // Project history (ADR 0153 D4, D5; B1278): the timeline, a named point, a point to compare.
  'history',
  'savePoint',
  'compareWithPoint',
  // The World designer (ADR 0139 D10; B927): a new world design, opened in the designer.
  'openWorldDesigner',
  // Size of everything a step at a time, as View > Bigger, Smaller and Normal size (ADR 0143 D11;
  // B1051 built the menu, B1062 put them in the palette).
  'sizeBigger',
  'sizeSmaller',
  'sizeNormal',
  // ADR 0124 D10: last, so the palette's empty list keeps its order.
  'searchEverything',
] as const;

/** A built-in command id. */
export type BuiltInCommandId = (typeof BUILT_IN_COMMAND_IDS)[number];

/**
 * Title and shortcut (with `Mod` for Ctrl or Cmd) of each built-in command, with one plain
 * sentence and the extra words people type for it (ADR 0124 D1; the search finds commands by
 * them, the palette shows titles only).
 */
export const BUILT_IN_COMMANDS: Readonly<
  Record<
    BuiltInCommandId,
    { title: string; shortcut?: string; sentence: string; words: readonly string[] }
  >
> = {
  newProject: {
    title: 'New project…',
    shortcut: 'Mod+Shift+N',
    sentence: 'Start a new mod from nothing or from a starter.',
    // A new mod starts on the newest release: an older Minecraft version is chosen in New project
    // from starter…'s version picker (ADR 0158 D3; B1379), so the words stay there (B1384).
    words: ['new mod', 'create mod', 'start', 'blank project', 'make a mod'],
  },
  newProjectFromStarter: {
    title: 'New project from starter…',
    sentence: 'Start a new mod from a ready-made starter.',
    // An older Minecraft version is chosen in its version picker (ADR 0158 D3; B1379).
    words: [
      'template',
      'starter mod',
      'wizard',
      'quick start',
      'new mod',
      'older minecraft version',
    ],
  },
  newBedrockProject: {
    title: 'New project for Bedrock…',
    sentence: 'Start a new mod made for Bedrock.',
    // "Bedrock add-on" stays Export for Bedrock's (its golden queries); starting one is here.
    words: ['bedrock project', 'new bedrock mod'],
  },
  openProject: {
    title: 'Open project…',
    shortcut: 'Mod+O',
    sentence: 'Open a mod folder saved on this computer.',
    words: ['open mod', 'load', 'load project', 'folder'],
  },
  openRecent: {
    title: 'Open recent project…',
    sentence: 'Open one of the mods you worked on lately.',
    words: ['recent', 'last project', 'history', 'reopen'],
  },
  upgradeTarget: {
    title: 'Move to another Minecraft version…',
    sentence: 'Move the mod to another Minecraft version and see what changes.',
    words: [
      'minecraft version',
      'update version',
      'update my mod',
      'upgrade',
      'upgrade my mod',
      'new version',
      'newer minecraft',
      'move to minecraft',
      'move back',
      'snapshot',
      'port',
      'migrate',
    ],
  },
  save: {
    title: 'Save',
    shortcut: 'Mod+S',
    sentence: "Save the changes to the mod's files.",
    words: ['save project', 'write', 'store', 'keep changes'],
  },
  undo: {
    title: 'Undo',
    shortcut: 'Mod+Z',
    sentence: 'Take back the last change.',
    words: ['revert', 'go back', 'oops', 'ctrl z'],
  },
  redo: {
    title: 'Redo',
    shortcut: 'Mod+Shift+Z',
    sentence: 'Make again the change you just took back.',
    words: ['repeat', 'redo change', 'ctrl y'],
  },
  newElement: {
    title: 'New element…',
    shortcut: 'Mod+N',
    sentence: 'Add a new thing to the mod from a template, by its name.',
    words: ['add', 'add element', 'new thing', 'create', 'template'],
  },
  addNamespace: {
    title: 'Add namespace…',
    sentence: 'Add another namespace, the first part of ids such as gems:ruby.',
    words: ['namespace', 'mod id', 'id prefix', 'folder'],
  },
  importAssets: {
    title: 'Import assets…',
    sentence: 'Bring pictures, sounds and other files into the mod.',
    words: ['import', 'textures', 'sounds', 'png', 'ogg', 'add files'],
  },
  importStructure: {
    title: 'Import structure (.nbt, .schem)…',
    sentence: 'Bring a structure file saved in Minecraft or a schematic into the mod.',
    words: ['structure', 'nbt', 'schematic', 'schem', 'building', 'import build'],
  },
  importBlockbench: {
    title: 'Import Blockbench model…',
    sentence: 'Bring a model made in Blockbench into the mod.',
    words: ['blockbench', 'bbmodel', 'model', '3d model', 'import model'],
  },
  copyBuilding: {
    title: 'Copy a building…',
    sentence: 'A schematic, a world, a 3D model or photos as a building.',
    // The plugin's search doors carry the other words (litematica, worldedit, voxel, B1121).
    words: ['litematic'],
  },
  convertWorld: {
    title: 'Convert a world…',
    sentence: 'Java to Bedrock, Bedrock to Java, or to another Java version.',
    // "convert a world", "java to bedrock" and "bedrock to java" are in the title and sentence.
    words: [
      'world converter',
      'world on bedrock',
      'mcworld',
      'mcstructure',
      'chunker',
      'downgrade world',
      'upgrade world',
      'old world',
    ],
  },
  // Templates (ADR 0161 D13; B1463); the golden queries are in `app/test/search/golden-queries.json`.
  saveAsTemplate: {
    title: 'Save as a template…',
    sentence: 'Keep the open thing as a template for any mod.',
    words: ['make a template', 'reuse in another mod'],
  },
  openTemplate: {
    title: 'Open a template…',
    sentence: 'Open a template file.',
    words: ['msmtemplate'],
  },
  myTemplates: {
    title: 'My templates',
    sentence: 'Save, share or remove your templates.',
    words: ['share a template'],
  },
  getMoreTemplates: {
    title: 'Get more templates…',
    sentence: 'Find templates other people shared.',
    words: ['get templates', 'community', 'catalogue'],
  },
  bringIn: {
    title: 'Bring in a pack or mod…',
    sentence: BRING_IN_SENTENCE,
    // ADR 0151 D16's words; the golden queries are in `app/test/search/golden-queries.json`.
    words: [
      'import a data pack',
      'import a resource pack',
      'import a mod',
      'open a data pack',
      'open a resource pack',
      'open a mod',
      'edit a mod',
      'change a mod',
      'tweak a mod',
      "change a mod's texture",
      'edit a data pack',
      'modrinth',
      'download a data pack',
      'download a resource pack',
      'download a mod',
      'mod from modrinth',
      'curseforge',
      'planet minecraft',
      'pack from my game',
      'add-on for a mod',
      // ADR 0151 R4 (B1344, B1346): a Bedrock pack's pictures, sounds and words.
      'import a bedrock pack',
      'import mcpack',
    ],
  },
  bringInFile: {
    title: 'Bring in a pack or mod from a file…',
    sentence: 'Choose a .zip, a .jar or a Bedrock pack on your computer.',
    words: ['import zip', 'import jar', 'open a zip', 'open a jar', 'pack from a file'],
  },
  exportResourcePack: {
    title: 'Export resource pack (.zip)…',
    sentence: "Save the mod's pictures, models and sounds as a resource pack zip.",
    words: ['resource pack', 'texture pack', 'zip', 'export pack', 'share'],
  },
  exportDataPack: {
    title: 'Export data pack (.zip)…',
    sentence: "Save the mod's recipes, loot and other data as a data pack zip.",
    words: ['data pack', 'datapack', 'zip', 'export pack', 'share'],
  },
  exportCombined: {
    title: 'Export both packs into a folder…',
    sentence: 'Save the resource pack and the data pack together into one folder.',
    words: ['both packs', 'resource and data pack', 'export folder', 'packs'],
  },
  installResourcePack: {
    title: 'Install resource pack',
    sentence: "Put the resource pack straight into your Minecraft's resource packs folder.",
    words: ['install', 'resource pack', 'texture pack', 'copy to minecraft'],
  },
  installDataPack: {
    title: 'Install data pack to a world…',
    sentence: 'Put the data pack into one of your Minecraft worlds.',
    words: ['install', 'data pack', 'datapack', 'world', 'copy to world'],
  },
  exportStructures: {
    title: 'Export structures (.nbt) into a folder…',
    sentence: "Save the mod's structures as Minecraft structure files.",
    words: ['structure', 'nbt', 'export build', 'buildings'],
  },
  exportSchematics: {
    title: 'Export structures as Sponge schematics (.schem) into a folder…',
    sentence: "Save the mod's structures as Sponge schematics for other tools.",
    words: ['schematic', 'schem', 'worldedit', 'sponge', 'export build'],
  },
  exportFabricJar: {
    title: 'Export as a mod…',
    sentence: 'Build the mod as a jar for each mod loader it is for, to put in a mods folder.',
    // The dialog's old name stays findable (ADR 0159 D10).
    words: [
      'jar',
      'fabric',
      'neoforge',
      'build mod',
      'mod file',
      'export mod',
      'share',
      'fabric mod jar',
      'export fabric mod jar',
    ],
  },
  exportJavaProject: {
    title: 'Export Java project…',
    sentence: 'Turn the mod into a Java project to keep working on in code.',
    words: ['java', 'eject', 'source code', 'gradle', 'intellij', 'code'],
  },
  exportPaperPlugin: {
    title: 'Export as a Paper plugin…',
    sentence: 'Turn your game into one plugin file for a Paper server, so players need no mods.',
    words: ['paper', 'paper plugin', 'server plugin', 'spigot', 'bukkit'],
  },
  exportForBedrock: {
    title: 'Export for Bedrock…',
    sentence:
      'Make an add-on of your mod for Bedrock on phones, consoles and Windows, with what goes and what is left out.',
    // ADR 0155 D15's words; the golden queries are in `app/test/search/golden-queries.json`.
    words: [
      'bedrock',
      'bedrock edition',
      'add-on',
      'addon',
      'mcaddon',
      'mcpack',
      'behaviour pack',
      'behavior pack',
      'resource pack for bedrock',
      'bedrock resource pack',
      'pocket edition',
      'phone',
      'tablet',
      'xbox',
      'playstation',
      'switch',
      'windows 10 edition',
      'export to bedrock',
      'make it work on bedrock',
      'will my mod work on bedrock',
    ],
  },
  publishToModrinth: {
    title: 'Publish to Modrinth…',
    sentence:
      'Put your mod on Modrinth as a new project or a new version, after showing what is sent.',
    // ADR 0152 D16's words; the golden queries are in `app/test/search/golden-queries.json`.
    words: [
      'modrinth',
      'publish',
      'upload',
      'publish my mod',
      'upload to modrinth',
      'upload my mod',
      'put my mod on modrinth',
      'share my mod online',
      'release my mod',
      'new version',
      'new version on modrinth',
      'update my mod on modrinth',
      'modrinth project',
      'modrinth page',
      'modrinth gallery',
      'modrinth changelog',
    ],
  },
  modrinthToken: {
    title: 'Modrinth token…',
    sentence: 'Save, check or forget the Modrinth token MCSuperMods publishes with.',
    words: [
      'modrinth token',
      'personal access token',
      'pat',
      'modrinth key',
      'modrinth login',
      'modrinth account',
    ],
  },
  // Working together (B1484; ADR 0162 D12's words); the golden queries are in
  // `app/test/search/golden-queries.json`.
  workTogether: {
    title: 'Work together…',
    sentence: 'Make it with friends, each changing it on their own computer.',
    words: ['share with a friend', 'edit together', 'collaborate', 'multiplayer', 'invite'],
  },
  joinMod: {
    title: 'Join a mod…',
    sentence: "Join a friend's mod with the code they sent you.",
    words: ['invite code', 'join a friend'],
  },
  whoIsHere: {
    title: 'Who is here',
    sentence: 'Everyone working on the mod with you and what each has open.',
    words: ['people here'],
  },
  stopSharing: {
    title: 'Stop sharing',
    sentence: 'Stop working together; the mod stays on this computer.',
    words: ['stop working together'],
  },
  exportMap: {
    title: 'Export as a map…',
    sentence: 'Share a world from your game as a map, with or without the mod.',
    words: [
      'map',
      'world',
      'share world',
      'adventure map',
      'mrpack',
      'download world',
      'export world',
    ],
  },
  testInMinecraft: {
    title: 'Test in Minecraft…',
    sentence: 'Install the mod into a game folder to try it in Minecraft.',
    words: ['test', 'install mod', 'try in game', 'run'],
  },
  renameElement: {
    title: 'Rename element…',
    shortcut: 'F2',
    sentence: 'Give the selected thing a new name and id, and update what uses it.',
    words: ['rename', 'change name', 'change id', 'refactor', 'rename with references'],
  },
  goToDefinition: {
    title: 'Go to definition of the focused reference',
    sentence: 'Open the thing that the id under the cursor names.',
    words: ['go to', 'jump', 'definition', 'open reference', 'follow'],
  },
  findUsages: {
    title: 'Find usages of the selected element',
    sentence: 'List everything in the mod that uses the selected thing.',
    words: ['usages', 'references', 'where used', 'who uses', 'find'],
  },
  toggleRawJson: {
    title: 'Edit as raw text',
    sentence: "Open the selected thing's raw text, in Where it goes under More options.",
    words: ['json', 'raw', 'raw json', 'source', 'code view', 'file', 'more options'],
  },
  settings: {
    title: 'Settings…',
    sentence: 'Open the settings: game folders, updates, the AI helper and more.',
    words: ['preferences', 'options', 'config', 'configuration', 'setup'],
  },
  chooseInstallTarget: {
    title: 'Choose install target…',
    sentence: 'Choose the game folder or launcher instance installs go to.',
    words: ['install target', 'instance', 'launcher', 'game folder', 'prism'],
  },
  examples: {
    title: 'Examples…',
    sentence: 'Browse finished example mods to open or learn from.',
    words: ['examples', 'samples', 'gallery', 'demo', 'inspiration'],
  },
  whatsNew: {
    title: "What's new…",
    sentence: 'See what changed in this version of MCSuperMods.',
    words: ['changelog', 'release notes', 'news', 'whats new', 'updates'],
  },
  firstMod: {
    title: 'Your first mod…',
    sentence: 'Follow the step-by-step guide to making your first mod.',
    words: ['tutorial', 'guide', 'beginner', 'first mod', 'help', 'walkthrough'],
  },
  modpacks: {
    title: 'Modpacks…',
    sentence: 'Open the Modpack Studio: put your mods and others together for a launcher.',
    words: [
      'modpack',
      'pack',
      'mrpack',
      'curseforge',
      'modrinth',
      'prism',
      'modpack studio',
      'my modpacks',
      'your modpacks',
    ],
  },
  // ADR 0151 R3 (B1343).
  bringInModpack: {
    title: 'Bring in a modpack…',
    sentence: 'Open a Modrinth modpack (.mrpack) in the Modpack Studio.',
    words: ['mrpack', 'import modpack', 'bring in a modpack', 'modrinth modpack'],
  },
  newWithAi: {
    title: 'Build with the AI helper (new project or this one)…',
    sentence: 'Describe what you want and let the AI helper build it.',
    words: ['ai', 'claude', 'build with ai', 'generate', 'describe'],
  },
  pictureToTexture: {
    title: 'Picture to texture (screenshot, image or skin)…',
    sentence: 'Turn a screenshot, picture or skin into a texture for the mod.',
    words: ['image', 'picture', 'photo', 'screenshot', 'skin', 'texture', 'convert'],
  },
  changeMinecraftTexture: {
    title: 'Change a Minecraft texture…',
    sentence:
      "Pick one of Minecraft's own textures from your game, paint your version, and the game shows yours through a resource pack.",
    words: [
      'minecraft texture',
      'retexture',
      'resource pack retexture',
      'edit stone texture',
      'change how dirt looks',
      'change how stone looks',
      'change how minecraft looks',
      'vanilla texture',
      'override texture',
      'repaint',
      'draw on minecraft textures',
      'texture pack',
    ],
  },
  changeSomethingInMinecraft: {
    title: 'Change something in Minecraft…',
    sentence:
      "Pick one of Minecraft's own files from your game (a picture, sound, words, recipe, drops…) and change it; the game uses yours.",
    words: [
      'override vanilla',
      'change vanilla',
      'change minecraft',
      'change a minecraft sound',
      'minecraft music',
      'change minecraft words',
      'translate minecraft',
      'splash text',
      'change a minecraft recipe',
      'vanilla loot table',
      'remove a recipe',
    ],
  },
  startFromMinecraft: {
    title: 'Start from something in Minecraft…',
    sentence: "Copy one of Minecraft's own files from your game into your mod and make it yours.",
    words: ['copy vanilla', "copy minecraft's", 'start from vanilla'],
  },
  wishlist: {
    title: 'Wishlist: what MCSuperMods could not make yet…',
    sentence: 'See and add the things MCSuperMods could not make yet.',
    words: ['wishlist', 'missing', 'feature request', 'request', 'cannot make'],
  },
  checkForUpdates: {
    title: 'Check for updates',
    sentence: 'Look now for a new release of MCSuperMods.',
    words: ['update', 'upgrade', 'new version', 'release', 'download'],
  },
  aiHelper: {
    title: 'Open AI helper',
    shortcut: 'Mod+Shift+A',
    sentence: 'Open the AI helper to ask questions or make changes.',
    words: ['ai', 'claude', 'assistant', 'chat', 'ask'],
  },
  aiExplainProblem: {
    title: 'Explain this problem with the AI helper',
    sentence: 'Ask the AI helper what the selected problem means and how to fix it.',
    words: ['explain', 'error', 'problem', 'fix', 'ai', 'why'],
  },
  aiAskElement: {
    title: 'Ask the AI helper about this element',
    sentence: 'Ask the AI helper about the selected thing.',
    words: ['ask', 'ai', 'explain', 'question', 'claude'],
  },
  creator: {
    title: 'Create with the Creator…',
    sentence: 'Make a thing step by step by answering a few questions.',
    words: ['creator', 'make', 'create', 'wizard', 'flow', 'guided'],
  },
  surpriseMe: {
    title: 'Surprise me: make a random mod',
    sentence: 'Make a random mod to look at and play with.',
    words: ['random', 'surprise', 'dice', 'idea', 'inspire me'],
  },
  play: {
    title: 'Play: test the mod in Minecraft',
    shortcut: 'F5',
    sentence: 'Start Minecraft with the mod to play it.',
    words: ['play', 'launch', 'run', 'start game', 'test in game'],
  },
  reloadGame: {
    title: 'Reload the mod in the running game',
    shortcut: 'Mod+R',
    sentence: 'Send your latest changes to the game that is already running.',
    words: ['reload', 'refresh', 'hot reload', 'live update', 'apply changes'],
  },
  tryIt: {
    title: 'Try it: walk around your blocks and mobs in the app',
    shortcut: 'F6',
    sentence: 'Walk around a small world in the app with your blocks and mobs.',
    words: [
      'try it',
      'preview',
      'walk',
      'sandbox',
      'test world',
      '3d',
      'footsteps',
      'where i stood',
      'hd texture',
      'sprint',
      // The Redstone follow-ups in Try it (ADR 0138 Part 3; B1187): item frames by hand and
      // what a sculk sensor hears.
      'item frame',
      'turn item frame',
      'glow item frame',
      'sculk sensor',
      'vibration',
      'frequency',
      'calibrated sculk sensor',
      'amethyst resonance',
      'footsteps sculk',
      'sneak sculk',
    ],
  },
  home: {
    title: 'Home: my things and what I can make',
    sentence: 'Go back to Home with your things and what you can make.',
    words: ['home', 'start page', 'dashboard', 'my things', 'main'],
  },
  showcase: {
    title: 'Showcase: see what you can make',
    sentence: 'See moving examples of what you can make.',
    words: ['showcase', 'ideas', 'inspiration', 'gallery', 'what can i make'],
  },
  moreIdeas: {
    title: 'More ideas: endless mods you could make',
    sentence: 'Scroll through mod ideas one after another and make the one you like.',
    words: ['more ideas', 'ideas', 'endless', 'inspiration', 'random mod', 'browse', 'scroll'],
  },
  yourMods: {
    title: 'Your mods: open a mod you made',
    sentence: 'See the mods you made lately with their pictures, and open one.',
    words: ['your mods', 'my mods', 'all my mods', 'mod list', 'mods i made', 'recent'],
  },
  gameHub: {
    title: 'Game and map Studio: make a game or map…',
    sentence:
      'Open the Game and map Studio: a whole game in one place, from its type to the map others download.',
    words: [
      'game and map studio',
      'game studio',
      'games and maps',
      'game hub',
      'make a game',
      'make a minigame',
      'minigame maker',
      'game maker',
      'my game',
    ],
  },
  gameTypes: {
    title: 'Game types: start from a game players know',
    sentence:
      'Pick one of the game types players know, each a working game to start from, in the Game and map Studio.',
    words: ['game type', 'game types', 'community games', 'popular games', 'all game types'],
  },
  gameHubTeams: {
    title: 'Teams and players of my game',
    sentence:
      'In the Game and map Studio: who plays together, the roles players are dealt and the kits they start with.',
    words: ['teams and players', 'roles', 'player roles', 'game teams', 'kits'],
  },
  gameHubTimers: {
    title: 'Timers and scores of my game',
    sentence:
      'In the Game and map Studio: the clocks that count down a round and the numbers that keep score.',
    words: ['timers and scores', 'game timers', 'game scores', 'round timer'],
  },
  gameHubAreas: {
    title: 'Game areas: the places of my game',
    sentence:
      'In the Game and map Studio: the boxes of your world the game cares about, and where its parts stand.',
    words: ['game areas', 'areas', 'arena area', 'lobby spawn', 'team bases'],
  },
  gameHubCommandBlocks: {
    title: 'Command blocks of my game',
    sentence: 'In the Game and map Studio: the commands that run in your game, in plain words.',
    words: [
      'game command blocks',
      'command blocks',
      'command block chains',
      'command builder',
      'make a chain',
      'give me this block',
    ],
  },
  gameHubMap: {
    title: 'Map maker: turn my game into a map',
    sentence:
      'In the Game and map Studio: the steps that turn your game into a map others can download and play.',
    words: ['map maker', 'make a map', 'adventure map maker', 'map steps', 'map checklist'],
  },
  gameHubStory: {
    title: 'Story of my map',
    sentence:
      'In the Game and map Studio: the goals of your map, its rewards and what players are told.',
    words: [
      'game story',
      'map story',
      'make a story',
      'quests',
      'quest',
      'quest log',
      'story',
      'story steps',
      'talk to someone',
      'play from here',
    ],
  },
  gameHubLobby: {
    title: 'Lobby of my game',
    sentence: 'In the Game and map Studio: where players wait before a round, and how it starts.',
    words: [
      'game lobby',
      'lobby',
      'waiting room',
      'start a round',
      'ready up',
      'ready check',
      'players ready',
      'pick a team by walking',
      'team areas',
      'leaderboard',
    ],
  },
  gameHubMainLobby: {
    title: 'Main lobby: several games in one mod',
    sentence:
      'In the Game and map Studio: the main lobby where players choose which of your games to play next.',
    words: [
      'main lobby',
      'several games',
      'more than one game',
      'two games',
      'game night',
      'choose a game',
      'pick a game',
      'vote for a game',
      'game menu',
      'game pads',
      'hub world',
      'minigame hub',
      'server hub',
    ],
  },
  gameHubTestShare: {
    title: 'Test and share my game',
    sentence:
      'In the Game and map Studio: try your game, play it with friends and share it as a map, a pack or a modpack.',
    words: ['test and share', 'share my game', 'share the game', 'test my game', 'publish my game'],
  },
  playWithFriends: {
    title: PLAY_WITH_FRIENDS_SEARCH.title,
    sentence: PLAY_WITH_FRIENDS_SEARCH.sentence,
    words: PLAY_WITH_FRIENDS_SEARCH.words,
  },
  redstoneShowroom: {
    title: 'Redstone showroom…',
    sentence:
      'See how redstone works: levers, doors, clocks, logic and traps that run, to put in your buildings.',
    words: REDSTONE_SHOWROOM_KEYWORDS['redstone-showroom'] ?? [],
  },
  whatsInMod: {
    title: WHATS_IN_MOD,
    sentence: 'See what your mod adds and changes, what runs when, and what a mod’s code changes.',
    // ADR 0151 D16's words with B1249's, B1250's and B1251's parts; the golden queries are in
    // `app/test/search/golden-queries.json`.
    words: [
      'what does this mod do',
      'what is in my mod',
      'what is inside a mod',
      'mod overview',
      'mod summary',
      'what does this pack do',
      'what runs every tick',
      'what runs when',
      'mixins',
      'what a mod changes in minecraft',
      'mod code',
      'what a mod registers',
      'block hardness of a mod',
      'mod licence',
    ],
  },
  // ADR 0151 R2 (B1258): an add-on's page, where its part makes the copy. "change a mod's jar"
  // (B1355, ADR 0151 F29) is its golden query; "patch a mod jar" became "patch a jar" with it, so
  // "mod" is not counted twice and "what my mod adds and changes" stays What this mod does'.
  changedCopy: {
    title: 'Make a changed copy for my game',
    sentence: 'Put your add-on’s changes inside a copy of the mod’s jar, for your own game.',
    words: ['changed copy', "change a mod's jar", 'patch a jar', 'put the original back'],
  },
  // Will it slow the game? (B1291; ADR 0154 D12's words, B1295); the golden queries are in
  // `app/test/search/golden-queries.json`.
  performanceCheck: {
    // As `liveviews/perf/open.ts` PERF_PAGE, written out so that file stays in the window's chunk.
    title: 'Will it slow the game?',
    sentence: 'See which functions are heavy.',
    words: [
      'lag',
      'laggy',
      'does my mod lag',
      'performance',
      'is my data pack slow',
      'heavy functions',
      'measure lag',
      'server tps',
    ],
  },
  runPerformanceCheck: {
    title: 'Run it for ten seconds',
    sentence: 'Run your functions in the preview and count their work.',
    words: ['benchmark my functions'],
  },
  // Project history (B1278; ADR 0153 D12's words, B1283); the golden queries are in
  // `app/test/search/golden-queries.json`.
  history: {
    title: 'History',
    sentence: 'Every point your mod was saved at: see what changed, compare, or go back.',
    words: [
      'timeline',
      'project history',
      'mod history',
      'version history',
      'undo yesterday',
      'go back to before',
      'go back in time',
      'restore my mod',
      'older version of my mod',
      'earlier version',
      'revert',
      'roll back',
      'save points',
      'bring back',
      'lost my changes',
    ],
  },
  savePoint: {
    title: 'Save a point…',
    sentence: 'Name this moment of your mod, to find it again later.',
    words: ['name a point', 'save a point', 'named point', 'bookmark'],
  },
  compareWithPoint: {
    title: 'Compare with a point…',
    sentence: 'Your mod now beside an earlier point, each changed thing shown twice.',
    words: [
      'what changed since',
      'what did i change',
      'compare with yesterday',
      'compare versions',
      'compare with earlier',
      'diff',
      'before and after',
    ],
  },
  openWorldDesigner: {
    title: 'Open the World designer',
    sentence: 'Start a new world design and shape its land on a live map.',
    // The designer's questions are the worldgen plugin's search doors (B927).
    words: ['world designer', 'design a world', 'design my own world'],
  },
  sizeBigger: {
    title: 'Bigger',
    shortcut: 'Mod+=',
    sentence: 'Make all text and pictures a step bigger, as Size of everything does.',
    words: ['zoom in', 'bigger text', 'size of everything'],
  },
  sizeSmaller: {
    title: 'Smaller',
    shortcut: 'Mod+-',
    sentence: 'Make all text and pictures a step smaller, as Size of everything does.',
    words: ['zoom out', 'smaller text', 'size of everything'],
  },
  sizeNormal: {
    title: 'Normal size',
    shortcut: 'Mod+0',
    sentence: 'Put the size of all text and pictures back to Automatic.',
    words: ['reset zoom', 'actual size', 'size of everything'],
  },
  searchEverything: {
    title: 'Search everything…',
    shortcut: 'Mod+K',
    sentence: 'Find anything you can make, your things, Minecraft ids, settings and the guide.',
    words: ['search', 'find', 'look up', 'search bar', 'what can i make'],
  },
};

/**
 * The search words of a built-in command (ADR 0124 D3), with the Minecraft versions the app
 * knows added to **Move to another Minecraft version…** (ADR 0136 D15: a version number finds the move).
 * The versions come from the targets the caller has (`@msm/targets`); none is typed here.
 *
 * @param id - The command.
 * @param mcVersions - The Minecraft versions of the targets, for example a release and a
 *   snapshot ("1.0", "1.1-snapshot-2"); a test version is also found by its release number.
 */
export function commandWords(id: BuiltInCommandId, mcVersions: readonly string[]): string[] {
  const words = [...(BUILT_IN_COMMANDS[id].words ?? [])];
  if (id !== 'upgradeTarget') return words;
  const versions = new Set<string>();
  for (const version of mcVersions) {
    versions.add(version);
    const release = version.split('-')[0];
    if (release !== undefined && release !== '') versions.add(release);
  }
  // The plain ways of asking for one version ("move to <version>", "update to <version>") name it too, so a
  // version number alone finds the move before a guide section titled with it (B1213).
  for (const version of [...versions].sort()) {
    words.push(`minecraft ${version}`, version, `move to ${version}`, `update to ${version}`);
  }
  return words;
}

/** The command id prefix of a game type's search line (B735): `gameType:<type id>`. */
export const GAME_TYPE_COMMAND_PREFIX = 'gameType:';

/**
 * The search's lines for the Game and map Studio's game types that have no starter yet (ADR 0132
 * D1; the catalogue's "Coming soon" cards, `gamehub/catalogue-model.ts` `GAME_TYPES`), one per
 * type with the type's own words, so "murderer" or "tnt run" finds its type. They are not palette
 * commands: the host runs `gameType:<id>` by opening the catalogue. A type with a starter is found
 * by the starter's own words.
 *
 * @param starterIds - The library's starter ids.
 */
export function gameTypeCommandLines(
  starterIds: ReadonlySet<string>,
): { id: string; title: string; sentence: string; words: string[] }[] {
  return GAME_TYPES.filter((type) => !starterIds.has(type.id)).map((type) => ({
    id: `${GAME_TYPE_COMMAND_PREFIX}${type.id}`,
    title: `${type.title}: a game type coming soon`,
    // Its sentences live in its library entry (B1498), which a coming-soon type does not have.
    sentence: "Coming soon to the Game and map Studio's game types.",
    words: [type.title.toLowerCase(), ...type.words],
  }));
}

/** Handlers of the available built-in commands; a missing or `null` one is unavailable. */
export type CommandHandlers = Partial<Record<BuiltInCommandId, (() => void) | null>>;

/**
 * The palette's commands: available built-in commands in {@link BUILT_IN_COMMAND_IDS} order,
 * then the plugins' commands. A plugin command's failure (thrown or rejected) goes to
 * `onError` with its title.
 *
 * @param handlers - The available built-in commands.
 * @param pluginCommands - The registered plugins' command contributions.
 * @param options - `modKey` replaces `Mod` in shortcuts (`Ctrl` or `Cmd`); `onError`
 *   reports plugin command failures.
 */
export function paletteCommands(
  handlers: CommandHandlers,
  pluginCommands: readonly Command[],
  options: { modKey: string; onError(title: string, error: unknown): void },
): PaletteCommand[] {
  const out: PaletteCommand[] = [];
  for (const id of BUILT_IN_COMMAND_IDS) {
    const run = handlers[id];
    if (run === undefined || run === null) continue;
    const { title, shortcut } = BUILT_IN_COMMANDS[id];
    const command: PaletteCommand = { id, title, run };
    if (shortcut !== undefined) command.shortcut = shortcut.replace('Mod', options.modKey);
    out.push(command);
  }
  for (const contribution of pluginCommands) {
    out.push({
      id: contribution.id,
      title: contribution.title,
      run: () => {
        try {
          const result = contribution.run();
          if (result instanceof Promise) {
            result.catch((error: unknown) => options.onError(contribution.title, error));
          }
        } catch (error) {
          options.onError(contribution.title, error);
        }
      },
    });
  }
  return out;
}

// Go to definition ---------------------------------------------------------------------------

/** Where the caret was when a command was invoked: a form field or a function line. */
export interface FocusedLocation {
  /** RFC 6901 pointer of the focused field, or `/lines/<n>` in the function editor. */
  pointer: string;
  /** Caret offset within the function line, for text references. */
  column?: number;
}

/**
 * The reference at `focus` among one element's references: the reference at exactly that
 * pointer (for a function line, the one whose range holds the caret, else the line's first),
 * else the first one inside it.
 */
export function referenceAt(
  references: readonly Reference[],
  focus: FocusedLocation,
): Reference | undefined {
  const exact = references.filter((reference) => reference.path === focus.pointer);
  const column = focus.column;
  if (exact.length > 0) {
    const holding =
      column === undefined
        ? undefined
        : exact.find(
            (reference) =>
              reference.range !== undefined &&
              column >= reference.range.start &&
              column <= reference.range.end,
          );
    return holding ?? exact[0];
  }
  const inside = `${focus.pointer}/`;
  return references.find((reference) => reference.path.startsWith(inside));
}

/**
 * The project element a reference points at: an element with the referenced id whose kind
 * matches the registry (`minecraft:<registry>`; tags `minecraft:tag/<registry>`), or any
 * element with that id for untyped text references and registries no kind matches.
 */
export function definitionOf(project: Project, reference: Reference): Element | undefined {
  const candidates = project.namespaces
    .flatMap((namespace) => namespace.elements)
    .filter((element) => element.id === reference.to);
  if (reference.registry === '') return candidates[0];
  const kind = `minecraft:${reference.registry}`;
  return candidates.find((element) => element.kind === kind) ?? candidates[0];
}
