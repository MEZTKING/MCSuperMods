/**
 * The prompt's truth test for the Game and map Studio topic (game studio plan, B738; ADR 0125
 * D7, ADR 0132): a sibling of `ai-prompt-truth.games.test.ts`. The kinds are the games plugin's
 * `msm:game` and `msm:kit`, both ways with the games topic's six, and in `PROMPT_KINDS`; the
 * types are the library's starters that carry `game`, both ways, by id and title; the type count
 * is the catalogue's; the mechanics are `games.mcdoc`'s `MechanicType`, both ways, and every
 * field and lower-case value the kinds' paragraph names is in `games.mcdoc`; the Rules ids are
 * the catalogue's; every quoted label is in the source of the component that shows it, and
 * every capitalised quote of the topic is such a label. Each check returns the facts it finds
 * false, so the mutation cases at the end prove that it bites.
 */

import {
  GAME_STUDIO_PROMPT_KINDS,
  GAME_STUDIO_PROMPT_LABELS,
  GAME_STUDIO_PROMPT_MECHANICS,
  GAME_STUDIO_PROMPT_RULES,
  GAME_STUDIO_PROMPT_TYPE_COUNT,
  GAME_STUDIO_PROMPT_TYPES,
  GAMES_PROMPT_KINDS,
  PROMPT_KINDS,
  systemPrompt,
} from '@msm/ai';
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
  catalogueModel: `${RENDERER}/gamehub/catalogue-model.ts`,
  mapSteps: `${RENDERER}/gamehub/map-steps.ts`,
  toolbar: `${RENDERER}/components/Toolbar.tsx`,
  creator: `${RENDERER}/components/creator/creator-model.ts`,
  gallery: `${RENDERER}/components/home/gallery/gallery-model.ts`,
  gameStudio: `${RENDERER}/studios/games/GameStudio.tsx`,
  hearts: `${RENDERER}/studios/games/game-sections/HeartsSection.tsx`,
  border: `${RENDERER}/studios/games/game-sections/BorderSection.tsx`,
  round: `${RENDERER}/studios/games/game-sections/RoundSection.tsx`,
  addSomething: `${RENDERER}/studios/games/game-sections/AddSomething.tsx`,
  madeOf: `${RENDERER}/studios/games/game-sections/MadeOf.tsx`,
  kitStudio: `${RENDERER}/studios/games/KitStudio.tsx`,
  gamesPanel: `${RENDERER}/tryit/games/GamesPanel.tsx`,
  mcdoc: 'packages/schemas/mcdoc/msm/games.mcdoc',
});

type FileKey = keyof typeof FILES;

/** Each quoted label with the file that shows it. */
function labelRows(): readonly (readonly [label: string, file: FileKey])[] {
  const L = GAME_STUDIO_PROMPT_LABELS;
  const [hearts, atZero, heartItems, border] = L.lifestealSections;
  return [
    [L.studio, 'hub'],
    [L.moreEntry, 'toolbar'],
    [L.homeRow, 'creator'],
    [L.leadCard, 'gallery'],
    ...L.tabs.map((tab) => [tab, 'hubModel'] as const),
    [L.catalogue, 'catalogue'],
    [L.makeThis, 'catalogue'],
    [L.comingSoon, 'catalogue'],
    [L.emptyGame, 'catalogue'],
    [hearts as string, 'hearts'],
    [atZero as string, 'hearts'],
    [heartItems as string, 'hearts'],
    [border as string, 'border'],
    [L.rounds, 'round'],
    [L.addSomething, 'addSomething'],
    [L.roundView, 'gameStudio'],
    [L.madeOf, 'madeOf'],
    [L.withoutMods, 'catalogueModel'],
    [L.needsMod, 'catalogueModel'],
    [L.kitStudio, 'kitStudio'],
    ...L.share.map((label) => [label, 'mapSteps'] as const),
    [L.yourGame, 'gamesPanel'],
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

/**
 * Kinds listed before the prompt names them: `msm:story` (listed by B742; B749 part 3 writes its
 * topic lines and removes it from here). Leaving a kind here past B749 makes this check toothless
 * for it, so B749's exit criteria include this list being empty.
 */
const AWAITING_PROMPT: readonly string[] = ['msm:story'];

function studioSources(): StudioSources {
  const files = Object.fromEntries(
    Object.entries(FILES).map(([key, path]) => [key, readRepoFile(path)]),
  ) as Record<FileKey, string>;
  return {
    files,
    kinds: GAMES_KIND_IDS.filter((kind) => !AWAITING_PROMPT.includes(kind)),
    types: Object.fromEntries(
      libraryStarters
        .filter((starter) => starter.game !== undefined)
        .map((starter) => [starter.id, starter.title]),
    ),
    typeCount: gameTypeCount(files.catalogueModel),
    rules: Object.values(CATALOGUE_IDS).flat(),
  };
}

/** The paragraph heads of the topic, in order. */
const HEADS = [
  `- The ${GAME_STUDIO_PROMPT_LABELS.studio} holds`,
  '- "msm:game" (one per mod):',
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
  const mechanics = enumValues(mcdoc, 'MechanicType');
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

  it('states one game per mod, the data pack export rule and the limits in plain words', () => {
    const text = paragraphs.join('\n');
    for (const words of [
      'a mod holds one game ("games.too-many-games")',
      'with a game already it makes a new mod',
      '(offered only while the game needs no mod)',
      '"Command blocks" and "Story" are still to come',
      'rules still need the jar',
      'adventure mode does not stop thrown things',
      "you cannot press the Studio's buttons",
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
    expect(checkKinds(paragraphs, { ...sources, kinds: [...sources.kinds, 'msm:story'] })).toEqual([
      'msm:story is a games kind no topic names',
    ]);
  });

  it('a game type starter added to the library', () => {
    expect(
      checkTypes(paragraphs, { ...sources, types: { ...sources.types, 'tnt-run': 'TNT run' } }),
    ).toEqual(['the game type starters are lifesteal, manhunt, bed-wars, spleef, tnt-run']);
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
      source.replace('KitOn = "kit_on",', 'KitOn = "kit_on",\n\tLives = "lives",'),
    );
    expect(checkSchemaWords(paragraphs, changed)).toEqual([
      "the schema's mechanics are hearts, tracker, head_start, elimination, fall_out, floor, team_base, generators, shop, border, kit_on, lives",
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

  it('a quoted label no constant lists', () => {
    expect(checkLabels([...paragraphs, '"Open the game hub"'], sources)).toEqual([
      'the topic quotes "Open the game hub", which no constant lists',
    ]);
  });
});
