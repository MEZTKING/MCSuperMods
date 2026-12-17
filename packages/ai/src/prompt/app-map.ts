/**
 * A map of the app's places and buttons (ADR 0125 D6, B682), so "where is my sword?" or "how do
 * I give this to a friend?" gets the app's own words. Every label is an exported constant; the
 * app's truth test (B683) finds each one in the app: in the constants the components export
 * (`MAKE_TILES`, `PLAY_CONTROL_LABELS`, `DRAW_IT_FOR_ME_BUTTON`, `MAKE_IT_WITH_AI`, `SHOWCASES`'s heading,
 * the command titles) or in the markup of the component named beside it.
 *
 * The review of the helper's own proposals is left out on purpose (B685, B688): the prompt does
 * not name its headings and buttons. There is one view since ADR 0130.
 */
import { quoted } from './core';

/** The labels the map names, by place, with the component or constant each comes from. */
export const APP_MAP_LABELS = Object.freeze({
  /** The toolbar's one row (`Toolbar.tsx`; Play and Reload from `PLAY_CONTROL_LABELS`). */
  toolbar: Object.freeze([
    'Home',
    'Undo',
    'Redo',
    'Save',
    'Try it',
    'Play',
    'Reload',
    'Share my mod',
    'AI helper',
    'Help',
    'More',
  ]),
  /** The toolbar's More menu (`Toolbar.tsx`, ADR 0131 D1). */
  toolbarMore: Object.freeze([
    'New mod…',
    'Open a mod…',
    'Recent mods',
    'Make something…',
    'Add from the full list…',
    'Bring in pictures or sounds…',
    'Export',
    'Install',
    'Test in Minecraft…',
    'Settings…',
  ]),
  /** The disclosure at the bottom of each part of a thing (`MoreOptions.tsx`). */
  moreOptions: 'More options',
  /** A thing's last part and its raw text (`EditorArea.tsx`). */
  whereItGoes: 'Where it goes',
  editAsRawText: 'Edit as raw text',
  /** Home's headings (`MakeTiles.tsx`, `MyThings.tsx`). */
  makeSomething: 'Make something',
  myThings: 'My things',
  /** A My things card's menu (`MyThings.tsx`). */
  thingMenu: Object.freeze(['Edit in Creator', 'Rename', 'Duplicate', 'Delete']),
  /** The tile that makes a random mod (`MAKE_TILES` id `surprise`). */
  surprise: 'Surprise me',
  /** The showcase (`App.tsx` `showcaseGallery`'s heading, `ShowcaseCard.tsx`, `Home.tsx` `SHOW_SHOWCASE`). */
  showcase: 'See what you can make',
  showcaseButtons: Object.freeze(['Make this', 'See the example']),
  showShowcase: 'Show what you can make',
  /** The problems bar (`ThingsToFix.tsx`). */
  thingsToFix: 'Things to fix',
  nothingToFix: 'Nothing to fix',
  thingsToFixButtons: Object.freeze(['Show me', 'Fix it:', 'Show details']),
  /** Play's menu (`PLAY_CONTROL_LABELS`). */
  playMenu: Object.freeze(['New test world', 'Restart']),
  /** The right-hand panel (`RightDock.tsx`). */
  dockTabs: Object.freeze(['Preview', 'Problems', 'AI helper']),
  /** An open thing's header (`EditorArea.tsx`). */
  elementHeader: Object.freeze(['Edit in Creator', 'Hide preview', 'Ask about this']),
  /** The picture buttons (`DrawButton.tsx` `DRAW_IT_FOR_ME_BUTTON`; `MakeWithAiButton.tsx`). */
  draw: 'Draw it for me',
  makeWithAi: 'Make it with AI',
  setUpAiPictures: 'Set up AI pictures in Settings',
  /** Settings' section of the picture service (`AiPicturesSettingsSection.tsx`). */
  aiPictures: 'AI pictures',
  /** The picture service a new install uses (`AI_PICTURE_SERVICE_INFO`, `DEFAULT_AI_PICTURE_SERVICE`). */
  aiPictureService: 'Retro Diffusion',
  /** The Help menu's Wishlist (`main/menu.ts`) and the command palette's title. */
  wishlist: 'Wishlist…',
  /** The export of the mod jar (`main/menu.ts` and the toolbar's Export). */
  exportJar: 'Export as a mod…',
  /** Play's menu entries of ADR 0133 (`PlainPlay.tsx` `PLAIN_PLAY_WORDS`, `server-words.ts` `SERVER_WORDS`). */
  playWithoutMods: 'Play without mods',
  playWithFriends: 'Play with friends',
  /** The card before an instance is made (`instances/words.ts`). */
  instanceOffer: Object.freeze([
    'Make it and play',
    'Use one of mine instead…',
    'Do this by itself next time',
  ]),
  /** The Play with friends panel (`server-words.ts` `SERVER_WORDS`). */
  serverButtons: Object.freeze(['Join', 'Restart the server', 'Stop']),
  /** The status line after a map export (`ExportMapDialog.tsx` `OPEN_MAP_WORDS`). */
  openInLauncher: 'Open in my launcher',
  /** Settings' list of MSM's instances and its ask setting (`instances/words.ts`). */
  instancesMade: 'Instances MSM made',
} as const);

/**
 * The Home tiles' labels, in Home's order (`MAKE_TILES` of `components/home/tiles.ts`); a tile
 * whose flows the target cannot make is hidden there.
 */
export const APP_MAP_TILES = Object.freeze([
  'Surprise me',
  'Bring in a pack or mod',
  'Make a block',
  'Make a chest or machine',
  'Make an item',
  'Make a tool or weapon',
  'Make armour',
  'Make food',
  'Make a plant or tree',
  'Make a recipe',
  'Make a mob',
  'Make a pet or animal',
  'Make a trader',
  'Make a vehicle',
  'Make a potion or effect',
  'Make sparkles',
  'Make a magic wand',
  'Make a world',
  'Make a portal',
  'Make a building',
  'Copy a building',
  'Convert a world',
  'Change drops and trades',
  'Make a game',
  'Change how Minecraft looks',
  'Change something in Minecraft',
  'Make a painting or pattern',
  'Make a sound or music',
  'Paint a picture',
  'Make your mod do something',
  'Make things happen',
  'Build with the AI helper',
]);

/**
 * Copy a building's labels (ADR 0145; B1124): the dialog and the File menu's entry (with an
 * ellipsis), its four sources in the dialog's order, and the button that starts a photo run.
 */
export const COPY_A_BUILDING_LABELS = Object.freeze({
  copy: 'Copy a building',
  sources: Object.freeze([
    'From a file',
    'From one of my worlds',
    'From a 3D model',
    'From photos',
  ]),
  read: 'Read my photos',
} as const);

/**
 * The picker of Minecraft's own files and its two ways in (ADR 0150 D1, D3, D11; B1232): the
 * Home tile's label (`CHANGE_MINECRAFT_TILE`) and the picker's two buttons
 * (`MinecraftFilesDialog.tsx`). The helper proposes either way with `minecraft_file`.
 */
export const CHANGE_MINECRAFT_LABELS = Object.freeze({
  picker: 'Change something in Minecraft',
  startFrom: 'Start from this…',
  change: 'Change this in Minecraft',
} as const);

/**
 * Export for Bedrock's door, card, list and tab (ADR 0155 D1, D12, D15; B1316): the menu's and
 * the toolbar's entry (`menu.ts`, `Toolbar.tsx`), the dialog's card and list
 * (`export-bedrock-model.ts` `BEDROCK_WORDS`) and the Studio's tab (`on-bedrock-model.ts`). The
 * helper reads what goes with `bedrock_check` and never exports.
 */
export const BEDROCK_EXPORT_LABELS = Object.freeze({
  door: 'Export for Bedrock…',
  card: 'What Bedrock gets',
  leftOut: 'Left out',
  tab: 'On Bedrock',
} as const);

/**
 * Bring in a pack or mod, its page and the add-on (ADR 0151 D1, D8, D11, D16; B1255; the fourth
 * source B1257, R1): the File menu's entry (`main/menu.ts`), the dialog's four sources (`BringInDialog.tsx`,
 * `FileSource.tsx`), the page's name (`whats-in-mod/open.ts` `WHATS_IN_MOD`) and the page's
 * button that makes an add-on (`bring-in/add-on.ts` `CHANGE_THIS_MOD`). The helper reads the page
 * with `whats_in_mod`; it never brings anything in, searches or downloads.
 */
export const BRING_IN_LABELS = Object.freeze({
  door: 'Bring in a pack or mod…',
  sources: Object.freeze([
    'From a file or folder',
    'From my game',
    'Find online',
    'From another site',
  ]),
  page: 'What this mod does',
  addOn: 'Change this mod',
} as const);

/**
 * Modpacks and the changed copy of a mod's jar (ADR 0151 R2, R3; B1347): the File menu's and the
 * Modpack Studio's **Bring in a modpack…** (`main/menu.ts`, `modpacks/ModpackStudio.tsx`), its
 * review's title (`modpacks/bring-in-modpack.ts` `MODPACK_REVIEW_TITLE`), Find online's chip
 * (`components/bring-in/OnlineSource.tsx`), and the page's part that writes the copy and its two
 * buttons (`whats-in-mod/parts/changed-jar.part.tsx`). The helper has no tool that brings in,
 * downloads or writes, moves or puts back a jar; it points there.
 */
export const BRING_IN_MORE_LABELS = Object.freeze({
  modpack: 'Bring in a modpack…',
  review: 'What this modpack is made of',
  chip: 'Modpacks',
  copy: 'Make a changed copy for my game',
  putIn: 'Put it in my game…',
  putBack: 'Put the original back',
} as const);

/**
 * Publish to Modrinth (ADR 0152 D1, D2, D12, D16; B1269): the File menu's Export entry
 * (`main/menu.ts`), the Settings page (`SettingsDialog.tsx` `SETTINGS_PAGES`), the check step's
 * question (`publish/checks-ai.ts` `AI_QUESTION`) and the send step's button
 * (`publish-words.ts` `PUBLISH_WORDS.publish`). The helper has no tool that publishes, never asks
 * for or reads the token, and points to the dialog.
 */
export const PUBLISH_LABELS = Object.freeze({
  door: 'Publish to Modrinth…',
  settings: 'Modrinth',
  aiQuestion: 'Did AI make a large part of this mod?',
  publish: 'Publish',
} as const);

/**
 * Project history (ADR 0153 D5, D6, D7, D12; B1283): the File menu's entry (`main/menu.ts`), the
 * timeline's **Save a point…** (`components/history/HistoryView.tsx`), a point's **Compare with
 * now** and **Go back to this point** (`components/history/actions/`), and the point made before
 * the helper's changes go in (`components/ai/ai-controller.ts` `AI_BEFORE_LABEL`). The helper has
 * no tool that reads, makes, names, deletes or restores a point; it points to the timeline.
 */
export const HISTORY_LABELS = Object.freeze({
  door: 'History…',
  save: 'Save a point…',
  compare: 'Compare with now',
  goBack: 'Go back to this point',
  before: "Before the AI helper's changes",
} as const);

/**
 * Will it slow the game? (ADR 0154 D1, D4, D6, D7, D12; B1295): the page's name
 * (`liveviews/perf/open.ts` `PERF_PAGE`, the palette's `performanceCheck`) and its run, fix and
 * measure buttons (`PerfPage.tsx`, `MeasureInGame.tsx`). The helper reads the findings with `performance_check`; it never runs the
 * check or the game, and never gives milliseconds.
 */
export const PERFORMANCE_LABELS = Object.freeze({
  door: 'Will it slow the game?',
  run: 'Run it for ten seconds',
  fix: 'Fix it',
  measure: 'Measure in Minecraft',
} as const);

/**
 * NeoForge mods (ADR 0159 D6, D10; B1418): the loader question (`wizard/loader-choice.ts`
 * `LOADER_QUESTION`, in New project and Pack settings) and the Play menu's other loader
 * (`store/play-store.ts` `PLAY_CONTROL_LABELS.playOn`). The NeoForge jar carries what the Fabric
 * mod jar does (B1409), so every "Fabric mod jar" in the prompt holds for it too.
 */
export const LOADER_LABELS = Object.freeze({
  question: 'Which mod loader is it for?',
  playOn: 'Play on NeoForge',
} as const);

/**
 * Working together (ADR 0162 D1, D12; B1484): the File menu's doors (`main/menu.ts`) and the
 * palette's titles (`commands/built-in-commands.ts`). The context's "Working together:" line says
 * whether the mod is shared and with whom; the helper has no tool that invites, lets in or sends
 * out anyone, and points to the panel.
 */
export const TOGETHER_LABELS = Object.freeze({
  door: 'Work together…',
  join: 'Join a mod…',
} as const);

const M = APP_MAP_LABELS;
const C = COPY_A_BUILDING_LABELS;
const W = CHANGE_MINECRAFT_LABELS;
const B = BEDROCK_EXPORT_LABELS;
const I = BRING_IN_LABELS;
const J = BRING_IN_MORE_LABELS;
const P = PUBLISH_LABELS;
const H = HISTORY_LABELS;
const F = PERFORMANCE_LABELS;
const L = LOADER_LABELS;
const T = TOGETHER_LABELS;

export const APP_MAP = `- The app, by its labels. The toolbar: ${quoted(M.toolbar)}; "More" holds ${quoted(M.toolbarMore)}, and the menu bar the same ("${M.exportJar}" makes the jar). A thing's last part, "${M.whereItGoes}", holds what uses it and, under "${M.moreOptions}", "${M.editAsRawText}". Home's "${M.makeSomething}" tiles open the Creator or a maker: ${quoted(APP_MAP_TILES)}; then "${M.myThings}", a card per thing with ${quoted(M.thingMenu)} (the first for Creator sets). An empty mod shows "${M.showcase}", clips with ${quoted(M.showcaseButtons)}, then under "${M.showShowcase}". Problems: "${M.thingsToFix}" ("${M.nothingToFix}" when none) with ${quoted(M.thingsToFixButtons)}; the right-hand tabs ${quoted(M.dockTabs)}, and an open thing's header has ${quoted(M.elementHeader)}. "Play" saves, builds and starts Minecraft in a test world (its menu: ${quoted(M.playMenu)}); "Reload" sends changes to the running game, saying when a restart is needed. "Share my mod" saves one file for friends' mods folders, with Fabric API. Picture fields have "${M.draw}", Blockloom's drawing, and "${M.makeWithAi}", using Settings' "${M.aiPictures}" (${M.aiPictureService} by default, own key and cost; until then "${M.setUpAiPictures}"); you cannot make AI pictures. note_missing_feature's notes are in Help, "${M.wishlist}".
- "${L.question}" (New project, Pack settings): Fabric, NeoForge or both. A NeoForge jar carries all a Fabric mod jar does; "${M.exportJar}" makes one per loader, Play runs the first, "${L.playOn}" (Play menu) the other. The Java project is Fabric only.
- Instances: MSM makes what an action needs, never touching the user's own: "MCSuperMods Test (<mc>)" for Play; "MCSuperMods Plain (<mc>)", no mod loader, for the Play menu's "${M.playWithoutMods}" (data packs alone); "MCSuperMods Pack <name> (<mc>)" per modpack; "MCSuperMods Map <name> (<mc>)" for a map needing its mod ("${M.openInLauncher}" after exporting it). A card says what it makes: ${quoted(M.instanceOffer, 'or')}. "${M.playWithFriends}" (Play menu) makes a server on this computer (${quoted(M.serverButtons)}): the user ticks the EULA, it runs while MSM is open, friends on its network join; Reload cannot reach it. MultiMC or PolyMC need a folder added in Settings; CurseForge and the official launcher are install-only; Settings' "${M.instancesMade}" lists them.
- ${C.copy}: File, "${C.copy}…" brings a real build in as a building, ${quoted(C.sources, 'or')}. Photos are read only when the user presses "${C.read}" there, giving a rough plan to fix by hand; send the user there, never make a building from a photo with create_elements.
- "${W.picker}" lists Minecraft's files: "${W.startFrom}" copies one into the mod; "${W.change}" changes the game's own. Propose either with minecraft_file.
- "Which Minecraft is it for?" (context's Made for): Bedrock ids take a-z, 0-9, _; "Bedrock only" adds components; "Test in Bedrock" is the user's.
- "${B.door}" (File or More, Export) makes a Bedrock add-on: "${B.card}" counts what goes, "${B.leftOut}" says why the rest stays on Java; a thing's "${B.tab}" tab shows it. Read it with bedrock_check; only the user exports.
- "${I.door}" (File) makes a pack, Bedrock pack or Fabric mod (${quoted(I.sources, 'or')}) a mod of the user's; only the user brings one in. CurseForge's rules forbid apps keeping its files: the user downloads there, then brings the file in. "${I.page}" says what a mod adds, changes and runs; read it with whats_in_mod. Its "${I.addOn}" makes an add-on that leaves the mod's jar alone.
- "${J.modpack}" (File or the Modpack Studio) reads a Modrinth .mrpack: "${J.review}" shows its mods, files and packs first; Find online's "${J.chip}" opens one there. On "${I.page}", "${J.copy}" writes the mod's jar with its add-on, "${J.putIn}" swaps it into a game, "${J.putBack}" undoes that. Only the user brings in or moves a jar: point there.
- "${P.door}" (File, Export) puts the mod on Modrinth with the token in Settings, "${P.settings}", asks "${P.aiQuestion}" and sends on "${P.publish}". Only the user publishes: point there; never ask for or read the token.
- "${H.door}" (File) shows the mod's past points: "${H.save}", "${H.compare}", "${H.goBack}"; "${H.before}" is a point made before your changes go in. Only the user goes back: point there; never go back yourself.
- "${F.door}" finds heavy functions; performance_check reads it. Levels are estimates, never milliseconds; "${F.run}", "${F.fix}" and "${F.measure}" are the user's.
- "${T.door}" (File) shares the mod live with friends who use "${T.join}" (context's Working together line); everyone's changes reach everyone. Only the user invites or lets people in: never invite anyone.`;

/** The Copy a building paragraph of {@link APP_MAP} (ADR 0145 A12: at most 450 characters). */
export const APP_MAP_COPY_A_BUILDING_MAX = 450;
