/**
 * The pure model of the Game and map Studio's catalogue (ADR 0132 D5, D8; plan
 * `docs/PLAN-game-studio.md` section 12, "The catalogue"): the eighteen game types in the
 * mock-up's order, each matched to the session library's starter of the same id, then the
 * library's other game flows under **More to start from**.
 *
 * - **The mock-up's names, the library's sentences.** A type's name is the approved mock-up's
 *   (section 12); its sentences are its library entry's, in one place ({@link gameTypeSentences};
 *   B1498, ADR 0163 D11): the short one on the card, as Home's gallery and the Game tab show it,
 *   and the whole description as the card's longer one. Its kind of game and players come from
 *   its starter's `game` (plugin API 1.27.0) when the starter declares them, else from the
 *   mock-up's table. A starter with `game` whose id is not one of the eighteen gets a card of its
 *   own after them, in its own words, so a new type has a card by itself.
 * - **Coming soon.** A type whose starter is not in the library (not built yet, or not on this
 *   target) is still listed, with its words and search words, and shows "Coming soon" in place
 *   of its buttons; it carries no pill for mods, since there is nothing to read it from. Its
 *   sentences are its library entry's when the library has one for another target, else
 *   {@link NOT_MADE_SENTENCE}.
 * - **The pill is read, never typed** (D5): from the host's computed marks (`needsMod`, worked
 *   out from each starter's default bundle) when given, else from the starter's own layers (a
 *   starter that fills MSM's mod layer needs the mod).
 * - **More to start from** (D8): the library's Creator flows in the group `games` that are not
 *   a type (Sky islands, Lucky block, Adventure map, Arena game, Race, Goals), in library order.
 *
 * Words only: no ids are shown; `id` and `starterId` are for test ids and the host's handlers.
 *
 * @packageDocumentation
 */

import type {
  ExampleProject,
  GameCategory,
  ProjectStarter,
  StarterGameInfo,
  StarterParameter,
  TargetFacts,
} from '@msm/plugin-api';
import type { ArtLook, ArtRecipeId } from '@msm/plugin-library';
import { firstSentence } from '../components/home/gallery/gallery-model';

/** Whether a game plays as a plain data pack or needs MSM's mod (the card's third pill). */
export type GameMark = 'without-mods' | 'needs-mod';

/** The pill's words for each mark (the mock-up's). */
export const MARK_LABELS: Readonly<Record<GameMark, string>> = Object.freeze({
  'without-mods': 'Plays without mods',
  'needs-mod': 'Needs MSM’s mod',
});

/** A kind of game's chip and pill, in the mock-up's words. */
export const CATEGORY_LABELS: Readonly<Record<GameCategory, string>> = Object.freeze({
  survival: 'Survival',
  battle: 'Battle',
  team: 'Team',
  minigame: 'Minigame',
  party: 'Party',
  chase: 'Chase',
  creative: 'Creative',
  course: 'Course',
  economy: 'Economy',
});

/** A chip of the catalogue: every type, or one kind of game. */
export type CatalogueChip = 'all' | GameCategory;

/** The chips in the mock-up's order. */
export const CATALOGUE_CHIPS: readonly { readonly id: CatalogueChip; readonly label: string }[] =
  Object.freeze([
    { id: 'all', label: 'All' },
    ...(
      [
        'survival',
        'battle',
        'team',
        'minigame',
        'party',
        'chase',
        'creative',
        'course',
        'economy',
      ] as const
    ).map((id) => ({ id, label: CATEGORY_LABELS[id] })),
  ]);

/** One of the mock-up's game types. */
export interface GameTypeEntry {
  /** The type's id; also the id of the library starter that makes it. */
  readonly id: string;
  /** The mock-up's name. */
  readonly title: string;
  /** The mock-up's kind of game, used while the starter does not declare one. */
  readonly category: GameCategory;
  /** The mock-up's players, used while the starter does not declare them. */
  readonly players: readonly [min: number, max: number];
  /**
   * The card's picture while the starter has no picture of its own in Home's gallery: a look the
   * library draws (Blockloom's drawing where it draws the recipe, else its placeholder pattern,
   * ADR 0141 D8).
   */
  readonly picture: ArtLook;
  /** What people type to find it (for the app's search, B735), in plain words. */
  readonly words: readonly string[];
}

const rgb = (hex: string): ArtLook['colour'] =>
  [
    Number.parseInt(hex.slice(1, 3), 16),
    Number.parseInt(hex.slice(3, 5), 16),
    Number.parseInt(hex.slice(5, 7), 16),
  ] as unknown as ArtLook['colour'];

const look = (recipe: ArtRecipeId, colour: string): ArtLook => ({ recipe, colour: rgb(colour) });

const type = (
  id: string,
  title: string,
  category: GameCategory,
  players: readonly [number, number],
  picture: ArtLook,
  words: readonly string[],
): GameTypeEntry => Object.freeze({ id, title, category, players, picture, words });

/** The eighteen game types of the approved mock-up, in its order (plan section 12). */
export const GAME_TYPES: readonly GameTypeEntry[] = Object.freeze([
  type('lifesteal', 'Lifesteal', 'survival', [2, 100], look('effect_icon', '#b3174d'), [
    'lose hearts',
    'take hearts',
    'steal hearts',
    'hearts',
  ]),
  type('manhunt', 'Manhunt', 'chase', [2, 10], look('axe', '#dfaec4'), [
    'hunters',
    'runner',
    'tracking compass',
    'chase',
  ]),
  type('bed-wars', 'Bed Wars-style', 'team', [4, 16], look('block_front', '#c03030'), [
    'bed wars',
    'protect the bed',
    'generators',
    'shop',
    'team islands',
  ]),
  type('sky-battles', 'Sky battles', 'battle', [2, 12], look('sword', '#b7228d'), [
    'sky islands fight',
    'island battle',
    'last one standing',
  ]),
  type('spleef', 'Spleef', 'minigame', [2, 16], look('shovel', '#9574e3'), [
    'break the floor',
    'snow floor',
    'shovel',
    'last one standing',
  ]),
  type('tnt-run', 'TNT run', 'minigame', [2, 16], look('gravel', '#cec0ad'), [
    'floor disappears',
    'run',
    'falling floor',
  ]),
  type(
    'hide-and-seek',
    'Hide and seek',
    'party',
    [3, 20],
    look('leaves', '#538663'),
    // Plays without mods (B740's K22 and K31; B748): its starter is a data pack, so its pill is
    // computed as every other's; MSM's mod would add only a true disguise, named in its Studio.
    ['hide', 'seek', 'disguise', 'blend in', 'disguise as a block', 'hiders and seekers'],
  ),
  type('murder-mystery', 'Murder mystery', 'party', [4, 16], look('knife', '#7a2a2a'), [
    'murderer',
    'detective',
    'secret roles',
  ]),
  type('build-battle', 'Build battle', 'creative', [2, 16], look('bricks', '#c4480c'), [
    'build to a theme',
    'vote',
    'building contest',
    'vote on builds',
    'build plots',
  ]),
  type('parkour', 'Parkour', 'course', [1, 50], look('boots', '#5c7bcd'), [
    'checkpoints',
    'jumping course',
    'best times',
  ]),
  type('survival-games', 'Survival games', 'battle', [4, 24], look('bow', '#899f36'), [
    'loot chests',
    'shrinking border',
    'arena fight',
  ]),
  type('uhc', 'UHC', 'survival', [2, 50], look('effect_icon', '#e0b020'), [
    'no natural healing',
    'golden apples',
    'hard survival',
  ]),
  type('capture-the-flag', 'Capture the flag', 'team', [4, 20], look('flag', '#c03030'), [
    'flag',
    'banner',
    'capture',
    'ctf',
    'steal the flag',
    'team bases',
  ]),
  type('king-of-the-hill', 'King of the hill', 'team', [2, 20], look('helmet', '#d1ca49'), [
    'hold the hill',
    'hill',
    'score',
    'koth',
    'control point',
  ]),
  type('duels', 'Duels', 'battle', [2, 2], look('shield', '#9b9d36'), [
    'one on one',
    'duel',
    'best of three',
    '1v1',
    'choose a kit',
  ]),
  type('skyblock', 'Skyblock', 'survival', [1, 8], look('grass_side', '#83b98a'), [
    'island in the void',
    'sky island survival',
    'an island each',
    'skyblock',
  ]),
  type('one-block', 'One block', 'survival', [1, 8], look('dirt', '#8f5906'), [
    'single block',
    'refilling block',
    'one block',
    'magic block',
    'oneblock',
  ]),
  type('prison', 'Prison', 'economy', [1, 50], look('pickaxe', '#8e98a2'), [
    'mine',
    'sell blocks',
    'rank up',
    'money',
    'mines that refill',
    'ranks',
  ]),
]);

/** One card of the catalogue. */
export interface CatalogueCard {
  /** The type's id (or the starter's, for a card that is not one of the eighteen). */
  readonly id: string;
  /** The library starter **Make this** builds, or `null` while the type is coming soon. */
  readonly starterId: string | null;
  readonly title: string;
  /** The short sentence (the library entry's, {@link gameTypeSentences}). */
  readonly sentence: string;
  /** The longer one: the library entry's whole description. */
  readonly longSentence: string;
  /** The kind of game, or `null` for a flow of More to start from that declares none. */
  readonly category: GameCategory | null;
  /** The players' pill ("2-100 players"), or `null` when unknown. */
  readonly playersLabel: string | null;
  /** The mods pill, or `null` while the type is coming soon. */
  readonly mark: GameMark | null;
  /** The library example **Try it** plays, or `null`. */
  readonly exampleId: string | null;
  /** The drawn picture. */
  readonly picture: ArtLook;
  /** Search words (the type's; a flow's title only). */
  readonly words: readonly string[];
  /** Whether the type is not built yet ("Coming soon" in place of the buttons). */
  readonly comingSoon: boolean;
}

/** The catalogue: the types (with their chips applied by {@link filterCards}) and the rest. */
export interface CatalogueModel {
  /** The eighteen types, then the library's other game types, in order. */
  readonly types: readonly CatalogueCard[];
  /** **More to start from**: the library's game flows that are not a type. */
  readonly more: readonly CatalogueCard[];
}

/** What the catalogue is made from. */
export interface CatalogueInput {
  /** The session library's starters (first id wins). */
  readonly starters: readonly ProjectStarter[];
  /** The session library's examples. */
  readonly examples: readonly ExampleProject[];
  /** The open mod's target, for `supports`; `null` keeps every starter. */
  readonly target: TargetFacts | null;
  /** The host's computed marks: whether each starter needs MSM's mod, by id (D5). */
  readonly needsMod?: ReadonlyMap<string, boolean> | undefined;
  /** The example that shows a starter (Home's lookup, `flow-examples.ts`), or `undefined`. */
  readonly exampleFor: (
    starterId: string,
    examples: readonly ExampleProject[],
  ) => string | undefined;
  /** The picture Home's gallery draws for a starter, when it has one (`FLOW_CARDS`). */
  readonly pictureFor?: (starterId: string) => ArtLook | undefined;
}

/** The players' pill: "2-100 players", "2 players", "1 player". */
export function playersLabel(players: StarterGameInfo['players']): string {
  const [min, max] = players;
  const count = min === max ? `${min}` : `${min}-${max}`;
  return `${count} ${max === 1 ? 'player' : 'players'}`;
}

/** Whether a starter needs MSM's mod: the host's mark, else the starter's own layers (D5). */
export function markOf(starter: ProjectStarter, needsMod?: ReadonlyMap<string, boolean>): GameMark {
  const computed = needsMod?.get(starter.id);
  const needs = computed ?? starter.layers.includes('msm');
  return needs ? 'needs-mod' : 'without-mods';
}

/**
 * The id of a starter's yes-or-no question that puts MSM's mod in the game (Prison's **Use MSM's
 * mod for real /sell and /rankup commands and money on the screen**, B888): ticked, the game needs
 * the mod.
 */
export const MOD_QUESTION_ID = 'use_mod';

/**
 * A starter's yes-or-no questions, which **Make this** asks under the name (B903): its `boolean`
 * parameters in the starter's order; none for a starter without them.
 */
export function yesNoQuestions(starter: ProjectStarter | undefined): StarterParameter[] {
  return (starter?.parameters ?? []).filter((parameter) => parameter.type === 'boolean');
}

/**
 * The pill once the yes-or-no questions are answered (B903): the starter's own mark, or "Needs
 * MSM's mod" when {@link MOD_QUESTION_ID} is ticked.
 */
export function markWithAnswers(
  base: GameMark,
  answers: Readonly<Record<string, boolean>>,
): GameMark {
  return answers[MOD_QUESTION_ID] === true ? 'needs-mod' : base;
}

/** A game type's two sentences, both its library entry's (B1498, ADR 0163 D11). */
export interface GameTypeSentences {
  /** The short one: the first sentence of the Creator card's line, else of the description. */
  readonly short: string;
  /** The longer one: the whole description. */
  readonly long: string;
}

/**
 * The sentences of a game type, read from its library entry (B1498, ADR 0163 D11): the one place
 * they live. The catalogue's cards, the Game tab's heading and Home's gallery all read the short
 * one this way (`gallery-model.ts` `sentenceOf`), so the three say the same.
 */
export function gameTypeSentences(starter: ProjectStarter): GameTypeSentences {
  return {
    short: firstSentence(starter.creator?.blurb ?? starter.description),
    long: starter.description,
  };
}

/** A coming-soon type's sentence while the library has no entry for it at all. */
export const NOT_MADE_SENTENCE = 'A game type that is not made yet.';

/** The flag (its placeholder, ADR 0141 D8) for a flow of More to start from with no picture. */
const FLOW_PICTURE: ArtLook = look('flag', '#3cb060');

/** Builds the catalogue from the session's library. */
export function buildCatalogue(input: CatalogueInput): CatalogueModel {
  const starters = new Map<string, ProjectStarter>();
  // Every entry, on this target or not, for a coming-soon type's sentences.
  const entries = new Map<string, ProjectStarter>();
  for (const starter of input.starters) {
    if (!entries.has(starter.id)) entries.set(starter.id, starter);
    if (starters.has(starter.id)) continue;
    if (input.target !== null && starter.supports?.(input.target) === false) continue;
    starters.set(starter.id, starter);
  }
  const exampleOf = (starterId: string): string | null =>
    input.exampleFor(starterId, input.examples) ?? null;
  const pictureOf = (starterId: string, fallback: ArtLook): ArtLook =>
    input.pictureFor?.(starterId) ?? fallback;

  const typeIds = new Set(GAME_TYPES.map((entry) => entry.id));
  const types: CatalogueCard[] = GAME_TYPES.map((entry) => {
    const starter = starters.get(entry.id);
    const players = starter?.game?.players ?? entry.players;
    const own = entries.get(entry.id);
    const sentences =
      own === undefined
        ? { short: NOT_MADE_SENTENCE, long: NOT_MADE_SENTENCE }
        : gameTypeSentences(own);
    return Object.freeze({
      id: entry.id,
      starterId: starter === undefined ? null : starter.id,
      title: entry.title,
      sentence: sentences.short,
      longSentence: sentences.long,
      category: starter?.game?.category ?? entry.category,
      playersLabel: playersLabel(players),
      mark: starter === undefined ? null : markOf(starter, input.needsMod),
      exampleId: starter === undefined ? null : exampleOf(starter.id),
      picture: pictureOf(entry.id, entry.picture),
      words: entry.words,
      comingSoon: starter === undefined,
    });
  });

  const more: CatalogueCard[] = [];
  for (const starter of starters.values()) {
    if (typeIds.has(starter.id)) continue;
    if (starter.game !== undefined) {
      types.push(
        Object.freeze({
          id: starter.id,
          starterId: starter.id,
          title: starter.title,
          sentence: gameTypeSentences(starter).short,
          longSentence: gameTypeSentences(starter).long,
          category: starter.game.category,
          playersLabel: playersLabel(starter.game.players),
          mark: markOf(starter, input.needsMod),
          exampleId: exampleOf(starter.id),
          picture: pictureOf(starter.id, FLOW_PICTURE),
          words: [starter.title.toLowerCase()],
          comingSoon: false,
        }),
      );
    } else if (starter.creator?.group === 'games') {
      more.push(
        Object.freeze({
          id: starter.id,
          starterId: starter.id,
          title: starter.title,
          sentence: gameTypeSentences(starter).short,
          longSentence: gameTypeSentences(starter).long,
          category: null,
          playersLabel: null,
          mark: markOf(starter, input.needsMod),
          exampleId: exampleOf(starter.id),
          picture: pictureOf(starter.id, FLOW_PICTURE),
          words: [starter.title.toLowerCase()],
          comingSoon: false,
        }),
      );
    }
  }
  return { types: Object.freeze(types), more: Object.freeze(more) };
}

/** The cards of one chip, in order (every card for `all`). */
export function filterCards(
  cards: readonly CatalogueCard[],
  chip: CatalogueChip,
): readonly CatalogueCard[] {
  return chip === 'all' ? cards : cards.filter((card) => card.category === chip);
}
