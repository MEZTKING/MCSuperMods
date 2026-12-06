/**
 * The prompt's truth test for the Game and map Studio topic (game studio plan, B738; ADR 0125
 * D7, ADR 0132): a sibling of `ai-prompt-truth.games.test.ts`. The kinds are the games plugin's
 * `msm:game` and `msm:kit`, both ways with the games topic's six, and in `PROMPT_KINDS`; the
 * types are the library's starters that carry `game`, both ways, by id and title; the type count
 * is the catalogue's; the mechanics are `games.mcdoc`'s `MechanicType`, both ways, and every
 * field and lower-case value the kinds' paragraph names is in `games.mcdoc`; the Rules ids are
 * the catalogue's; every quoted label is in the source of the component that shows it, and
 * every capitalised quote of the topic is such a label; the Paper problem codes the testing
 * paragraph quotes are the exporter's, both ways (B791). Each check returns the facts it finds
 * false, so the mutation cases at the end prove that it bites.
 */

import {
  GAME_STUDIO_PROMPT_KINDS,
  GAME_STUDIO_PROMPT_LABELS,
  GAME_STUDIO_PROMPT_MECHANICS,
  GAME_STUDIO_PROMPT_PAPER_CODES,
  GAME_STUDIO_PROMPT_RULES,
  GAME_STUDIO_PROMPT_TYPE_COUNT,
  GAME_STUDIO_PROMPT_TYPES,
  GAMES_PROMPT_KINDS,
  PROMPT_KINDS,
  systemPrompt,
} from '@msm/ai';
import { ExportProblemCodes } from '@msm/exporters';
import { GAMES_KIND_IDS } from '@msm/plugin-games';
import { libraryStarters } from '@msm/plugin-library';
import { CATALOGUE_IDS } from '@msm/plugin-rules';
import { describe, expect, it } from 'vitest';
import { labelInSource, readRepoFile } from './ai-prompt-truth-sources';

const RENDERER = 'app/src/renderer/src';

/** The files the checks read, by a short name. */
const FILES = Object.freeze({
  hub: `${RENDERER}/gamehub/GameHub.tsx`,
  hubModel: `${RENDERER}/gamehub/hub-model.ts`,
  catalogue: `${RENDERER}/gamehub/Catalogue.tsx`,
  nameDialog: `${RENDERER}/gamehub/GameNameDialog.tsx`,
  gameTab: `${RENDERER}/gamehub/tabs/GameTab.tsx`,
  lobbyTab: `${RENDERER}/gamehub/tabs/LobbyTab.tsx`,
  studios: `${RENDERER}/studios/games/studios.tsx`,
  catalogueModel: `${RENDERER}/gamehub/catalogue-model.ts`,
  mapSteps: `${RENDERER}/gamehub/map-steps.ts`,
  toolbar: `${RENDERER}/components/Toolbar.tsx`,
  creator: `${RENDERER}/components/creator/creator-model.ts`,
  gameStudio: `${RENDERER}/studios/games/GameStudio.tsx`,
  round: `${RENDERER}/studios/games/game-sections/RoundSection.tsx`,
  addSomething: `${RENDERER}/studios/games/game-sections/AddSomething.tsx`,
  madeOf: `${RENDERER}/studios/games/game-sections/MadeOf.tsx`,
  kitStudio: `${RENDERER}/studios/games/KitStudio.tsx`,
  storyStudio: `${RENDERER}/studios/games/StoryStudio.tsx`,
  storySections: `${RENDERER}/studios/games/story/StorySections.tsx`,
  commandBlocksTab: `${RENDERER}/gamehub/tabs/CommandBlocksTab.tsx`,
  mcdoc: 'packages/schemas/mcdoc/msm/games.mcdoc',
});

type FileKey = keyof typeof FILES;

/** Each quoted label with the file that shows it. */
function labelRows(): readonly (readonly [label: string, file: FileKey])[] {
  const L = GAME_STUDIO_PROMPT_LABELS;
  return [
    [L.studio, 'hub'],
    [L.moreEntry, 'toolbar'],
    [L.homeRow, 'creator'],
    ...L.tabs.map((tab) => [tab, 'hubModel'] as const),
    [L.catalogue, 'catalogue'],
    [L.makeThis, 'catalogue'],
    [L.emptyGame, 'catalogue'],
    [L.addHere, 'nameDialog'],
    [L.newMod, 'nameDialog'],
    [L.intoGame, 'gameTab'],
    [L.makeMainLobby, 'lobbyTab'],
    [L.mainLobbyStudio, 'studios'],
    ...L.commandBlocks.map((label) => [label, 'commandBlocksTab'] as const),
    [L.rounds, 'round'],
    [L.addSomething, 'addSomething'],
    [L.roundView, 'gameStudio'],
    [L.madeOf, 'madeOf'],
    [L.withoutMods, 'catalogueModel'],
    [L.needsMod, 'catalogueModel'],
    [L.kitStudio, 'kitStudio'],
    [L.storyStudio, 'storyStudio'],
    [L.playFromHere, 'storySections'],
    ...L.share.map((label) => [label, 'mapSteps'] as const),
    [L.paper, 'mapSteps'],
  ];
}

/** What the checks read. */
interface StudioSources {
  readonly files: Readonly<Record<FileKey, string>>;
  readonly kinds: readonly string[];
  /** The library's game type starters, id to title. */
  readonly types: Readonly<Record<string, string>>;
  readonly typeCount: number;
  readonly rules: readonly string[];
  /** The exporter's problem codes (`ExportProblemCodes`). */
  readonly exportCodes: readonly string[];
}

/**
 * How many types `GAME_TYPES` lists: its `type(` calls, read from the source (the renderer's
 * module is outside this test's project).
 */
function gameTypeCount(source: string): number {
  const start = source.indexOf('export const GAME_TYPES');
  const end = source.indexOf(']);', start);
  if (start < 0 || end < 0) return 0;
  return source.slice(start, end).match(/^\s+type\(/gm)?.length ?? 0;
}

function studioSources(): StudioSources {
  const files = Object.fromEntries(
    Object.entries(FILES).map(([key, path]) => [key, readRepoFile(path)]),
  ) as Record<FileKey, string>;
  return {
    files,
    kinds: [...GAMES_KIND_IDS],
    types: Object.fromEntries(
      libraryStarters
        .filter((starter) => starter.game !== undefined)
        .map((starter) => [starter.id, starter.title]),
    ),
    typeCount: gameTypeCount(files.catalogueModel),
    rules: Object.values(CATALOGUE_IDS).flat(),
    exportCodes: Object.values(ExportProblemCodes),
  };
}

/** The paragraph heads of the topic, in order. */
const HEADS = [
  `- The ${GAME_STUDIO_PROMPT_LABELS.studio} holds`,
  '- "msm:game":',
  '- Testing and sharing a game',
] as const;

function topicParagraphs(text: string): string[] {
  const lines = text.split('\n');
  return HEADS.map((head) => {
    const line = lines.find((candidate) => candidate.startsWith(head));
    if (line === undefined) throw new Error(`No paragraph starts with ${JSON.stringify(head)}.`);
    return line;
  });
}

const sameList = (a: readonly string[], b: readonly string[]): boolean =>
  JSON.stringify([...a].sort()) === JSON.stringify([...b].sort());

/** The kinds: with the games topic's six, the plugin's, both ways; each quoted and listed. */
function checkKinds(paragraphs: readonly string[], sources: StudioSources): string[] {
  const problems: string[] = [];
  const named = [...GAMES_PROMPT_KINDS, ...GAME_STUDIO_PROMPT_KINDS];
  for (const kind of sources.kinds) {
    if (!named.includes(kind)) problems.push(`${kind} is a games kind no topic names`);
  }
  for (const kind of GAME_STUDIO_PROMPT_KINDS) {
    if (!sources.kinds.includes(kind))
      problems.push(`the prompt names ${kind}, which is no games kind`);
    if (!PROMPT_KINDS.includes(kind)) problems.push(`${kind} is not in PROMPT_KINDS`);
    if (!(paragraphs[1] ?? '').includes(`"${kind}"`))
      problems.push(`the paragraph does not quote ${kind}`);
  }
  return problems;
}

/** The types: the library's game starters, both ways, each written as "Title (id)". */
function checkTypes(paragraphs: readonly string[], sources: StudioSources): string[] {
  const problems: string[] = [];
  const prompt: Readonly<Record<string, string>> = GAME_STUDIO_PROMPT_TYPES;
  if (!sameList(Object.keys(sources.types), Object.keys(prompt))) {
    problems.push(`the game type starters are ${Object.keys(sources.types).join(', ')}`);
  }
  for (const [id, title] of Object.entries(prompt)) {
    const real = sources.types[id];
    if (real !== undefined && real !== title)
      problems.push(`the prompt calls ${id} "${title}"; the library "${real}"`);
    if (!(paragraphs[0] ?? '').includes(`${title} (${id})`))
      problems.push(`the paragraph does not write ${title} (${id})`);
  }
  if (sources.typeCount !== GAME_STUDIO_PROMPT_TYPE_COUNT) {
    problems.push(
      `the catalogue lists ${sources.typeCount} types, the prompt ${GAME_STUDIO_PROMPT_TYPE_COUNT}`,
    );
  }
  if (!(paragraphs[0] ?? '').includes(`${GAME_STUDIO_PROMPT_TYPE_COUNT} types`))
    problems.push('the type count is not written');
  return problems;
}

/** The values of `enum(string) <name>` in the mcdoc. */
function enumValues(mcdoc: string, name: string): string[] {
  const start = mcdoc.indexOf(`enum(string) ${name} {`);
  if (start < 0) return [];
  const body = mcdoc.slice(start, mcdoc.indexOf('}', start));
  return [...body.matchAll(/= "([a-z_]+)"/g)].map((match) => match[1] as string);
}

/**
 * The mechanics are the schema's, both ways and in order; every snake_case field and quoted
 * lower-case value of the kinds' paragraph is in `games.mcdoc`.
 */
function checkSchemaWords(paragraphs: readonly string[], sources: StudioSources): string[] {
  const problems: string[] = [];
  const mcdoc = sources.files.mcdoc;
  // Batch 2's mechanics are their own enum, after the first eleven (B741; joined by B749), and
  // batch 3's another after those (B881; joined by B893).
  const mechanics = [
    ...enumValues(mcdoc, 'MechanicType'),
    ...enumValues(mcdoc, 'MoreMechanicType'),
    ...enumValues(mcdoc, 'Batch3MechanicType'),
  ];
  if (JSON.stringify(mechanics) !== JSON.stringify(GAME_STUDIO_PROMPT_MECHANICS)) {
    problems.push(`the schema's mechanics are ${mechanics.join(', ')}`);
  }
  const text = paragraphs[1] ?? '';
  const fields = new Set(text.match(/(?<![:\w#/"])[a-z]+(?:_[a-z]+)+(?![\w"])/g) ?? []);
  fields.delete('kind_schema');
  for (const field of fields) {
    if (!new RegExp(`\\b${field}\\??:`).test(mcdoc))
      problems.push(`games.mcdoc has no field ${field}`);
  }
  for (const match of text.matchAll(/"([a-z_]+)"/g)) {
    const value = match[1] as string;
    if (!mcdoc.includes(`"${value}"`)) problems.push(`games.mcdoc has no value "${value}"`);
  }
  return problems;
}

/** The Rules ids the topic explains are catalogue ids, each quoted in the last paragraph. */
function checkRules(paragraphs: readonly string[], sources: StudioSources): string[] {
  const problems: string[] = [];
  for (const id of GAME_STUDIO_PROMPT_RULES) {
    if (!sources.rules.includes(id)) problems.push(`${id} is no Rules catalogue id`);
    if (!(paragraphs[2] ?? '').includes(`"${id}"`)) problems.push(`${id} is not quoted`);
  }
  for (const match of (paragraphs[2] ?? '').matchAll(/"([a-z_]+)"/g)) {
    const id = match[1] as string;
    if (!GAME_STUDIO_PROMPT_RULES.includes(id)) problems.push(`"${id}" is quoted but not listed`);
  }
  return problems;
}

/**
 * The Paper export (ADR 0134 D4, B791): every listed code is the exporter's and quoted in the
 * testing paragraph, and every `export.` code quoted there is listed.
 */
function checkPaperCodes(paragraphs: readonly string[], sources: StudioSources): string[] {
  const problems: string[] = [];
  const text = paragraphs[2] ?? '';
  for (const code of GAME_STUDIO_PROMPT_PAPER_CODES) {
    if (!sources.exportCodes.includes(code)) problems.push(`${code} is no export problem code`);
    if (!text.includes(`"${code}"`)) problems.push(`${code} is not quoted`);
  }
  for (const match of text.matchAll(/"(export\.[a-z.-]+)"/g)) {
    const code = match[1] as string;
    if (!GAME_STUDIO_PROMPT_PAPER_CODES.includes(code))
      problems.push(`"${code}" is quoted but not listed`);
  }
  return problems;
}

/** Every label is in its component, and every capitalised quote of the topic is a label. */
function checkLabels(paragraphs: readonly string[], sources: StudioSources): string[] {
  const problems: string[] = [];
  const rows = labelRows();
  const known = new Set(rows.map(([label]) => label));
  for (const match of paragraphs.join('\n').matchAll(/"([A-Z][^"]*)"/g)) {
    const label = match[1] as string;
    if (!known.has(label)) problems.push(`the topic quotes "${label}", which no constant lists`);
  }
  for (const [label, file] of rows) {
    if (!labelInSource(sources.files[file], label)) {
      problems.push(`"${label}" is not shown by ${FILES[file]}`);
    }
  }
  return problems;
}

describe('the Game and map Studio topic against the code (B738)', () => {
  const paragraphs = topicParagraphs(systemPrompt());
  const sources = studioSources();

  it("names the games plugin's msm:game and msm:kit, both ways", () => {
    expect(checkKinds(paragraphs, sources)).toEqual([]);
  });

  it("names the library's game types by id and title, and the catalogue's count", () => {
    expect(checkTypes(paragraphs, sources)).toEqual([]);
  });

  it('names mechanics, fields and values games.mcdoc has', () => {
    expect(checkSchemaWords(paragraphs, sources)).toEqual([]);
  });

  it('explains Rules catalogue ids', () => {
    expect(checkRules(paragraphs, sources)).toEqual([]);
  });

  it('quotes labels the components show', () => {
    expect(checkLabels(paragraphs, sources)).toEqual([]);
  });

  it("quotes the Paper exporter's problem codes (B791)", () => {
    expect(checkPaperCodes(paragraphs, sources)).toEqual([]);
  });

  it('states one game per mod unless a main lobby lists them, the export rule and the limits', () => {
    const text = paragraphs.join('\n');
    for (const words of [
      'a mod holds one game ("games.too-many-games")',
      'unless a main lobby lists them, so with a game already it asks "Add it to this mod"',
      'one game plays at a time, the others wait',
      'two games never play at once in one world',
      '(offered only while the game needs no mod)',
      '"Command blocks" shows the mod\'s command block chains',
      'only an operator in creative places one',
      'rules still need the jar',
      'adventure mode does not stop thrown things',
      "you cannot press the Studio's buttons",
      'Rules do not run there yet',
    ]) {
      expect(text, words).toContain(words);
    }
  });
});

describe('the Game and map Studio checks bite (B738)', () => {
  const paragraphs = topicParagraphs(systemPrompt());
  const sources = studioSources();
  const withFile = (key: FileKey, change: (source: string) => string): StudioSources => ({
    ...sources,
    files: { ...sources.files, [key]: change(sources.files[key]) },
  });

  it('a kind added to the games plugin', () => {
    expect(checkKinds(paragraphs, { ...sources, kinds: [...sources.kinds, 'msm:quest'] })).toEqual([
      'msm:quest is a games kind no topic names',
    ]);
  });

  it('a game type starter added to the library', () => {
    expect(
      checkTypes(paragraphs, {
        ...sources,
        types: { ...sources.types, 'quest-race': 'Quest race' },
      }),
    ).toEqual([
      `the game type starters are ${[...Object.keys(sources.types), 'quest-race'].join(', ')}`,
    ]);
  });

  it('a type renamed in the library', () => {
    expect(
      checkTypes(paragraphs, { ...sources, types: { ...sources.types, spleef: 'Snow spleef' } }),
    ).toEqual(['the prompt calls spleef "Spleef"; the library "Snow spleef"']);
  });

  it('a type added to the catalogue', () => {
    expect(checkTypes(paragraphs, { ...sources, typeCount: 19 })).toEqual([
      'the catalogue lists 19 types, the prompt 18',
    ]);
  });

  it('a mechanic added to the schema', () => {
    const changed = withFile('mcdoc', (source) =>
      source.replace(
        'OwnIslands = "own_islands",',
        'OwnIslands = "own_islands",\n\tLives = "lives",',
      ),
    );
    expect(checkSchemaWords(paragraphs, changed)).toEqual([
      `the schema's mechanics are ${[...GAME_STUDIO_PROMPT_MECHANICS, 'lives'].join(', ')}`,
    ]);
  });

  it('a field renamed in games.mcdoc', () => {
    const changed = withFile('mcdoc', (source) => source.replaceAll('clear_first', 'clear_all'));
    expect(checkSchemaWords(paragraphs, changed)).toEqual(['games.mcdoc has no field clear_first']);
  });

  it('a Rules id dropped from the catalogue', () => {
    expect(
      checkRules(paragraphs, {
        ...sources,
        rules: sources.rules.filter((id) => id !== 'only_one_left'),
      }),
    ).toEqual(['only_one_left is no Rules catalogue id']);
  });

  it('a label changed in a copy of a component', () => {
    const changed = withFile('toolbar', (source) =>
      source.replaceAll('Make a game or map…', 'Make a game…'),
    );
    expect(checkLabels(paragraphs, changed)).toEqual([
      `"Make a game or map…" is not shown by ${FILES.toolbar}`,
    ]);
  });

  it('a Paper problem code dropped from the exporter', () => {
    expect(
      checkPaperCodes(paragraphs, {
        ...sources,
        exportCodes: sources.exportCodes.filter((code) => code !== 'export.paper.rules-not-run'),
      }),
    ).toEqual(['export.paper.rules-not-run is no export problem code']);
  });

  it('a Paper problem code quoted but not listed', () => {
    expect(
      checkPaperCodes(
        [
          paragraphs[0] ?? '',
          paragraphs[1] ?? '',
          `${paragraphs[2]} "export.paper.plain-argument"`,
        ],
        sources,
      ),
    ).toEqual(['"export.paper.plain-argument" is quoted but not listed']);
  });

  it('a quoted label no constant lists', () => {
    expect(checkLabels([...paragraphs, '"Open the game hub"'], sources)).toEqual([
      'the topic quotes "Open the game hub", which no constant lists',
    ]);
  });
});
