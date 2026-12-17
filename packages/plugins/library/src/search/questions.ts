/**
 * Hints for answering the library's flow questions from the words of a query (ADR 0124 D7,
 * B650 SQ6), by starter id and then question id:
 *
 * - `role`: `name` on each flow's name question (also where the label carries no "name", as the
 *   Fluid flow's "What is it called?"), `main-colour` on the colour the first colour word goes
 *   to, `main-number` where a bare number means one question ("a 500 boss").
 * - `words`: words that name a question beside its label, chiefly where the label has no word of
 *   its own ("Effect 1: seconds", "Damage blocked") or a second colour ("leaf", "patina").
 * - `after`: the clash rules 1 and 2 of B650 SQ6: a "from" question (an ingredient, a base, a
 *   machine recipe, a template item) takes a word only after "from", "of", "made of" or "with";
 *   a "like X" question only after "like" or "as".
 * - `never`: variants (rule 4), pictures and sound files.
 * - `sameAs`: questions that share a word by design (rule 5: the Tree's log and leaves, the Wood
 *   set's kind and its sounds).
 * - `appliesWhen`: questions that apply only to some answers of another (rule 7: the Weapon's
 *   attack damage only for melee weapons with their own numbers).
 * - `choiceWords`: extra words for choices whose label is not what people type.
 *
 * Every question id, choice value and `appliesWhen` value is checked against its starter in
 * `test/search.test.ts`; this file never imports the starters, so it stays data (batch 2's game
 * types are joined through `game-types-2.ts`, which reads only their `listed` flags).
 *
 * The hints themselves are in `questions.json` beside this file (B1491, ADR 0163 D3): `starters`
 * by starter id, `gameTypes2` and `gameTypes3` by game type id. As data the renderer build packs
 * them deflated (`app/packed-data.ts`); this module joins them as before, with the same exports.
 */

import type { SearchQuestionHint } from '@msm/plugin-api';
import { listedTypes } from './game-types-2';
import { listedTypes3 } from './game-types-3';
import data from './questions.json' with { type: 'json' };

type Hints = Record<string, SearchQuestionHint>;

/** The hints as stored in `questions.json`. */
interface QuestionsData {
  readonly starters: Record<string, Hints>;
  readonly gameTypes2: Record<string, Hints>;
  readonly gameTypes3: Record<string, Hints>;
}

const DATA = data as unknown as QuestionsData;

/**
 * The hints of batch 2's game types (ADR 0132; B741): each asks for its name (`game_name`), joined
 * to {@link QUESTIONS} once its starter is listed. A type that adds questions (a size, teams)
 * gives their hints in its brief's notes for the main session.
 */
export const GAME_TYPE_QUESTIONS_2: Readonly<Record<string, Hints>> = DATA.gameTypes2;

/**
 * The hints of batch 3's new game types (ADR 0132; B881): each asks for its name (`game_name`),
 * joined to {@link QUESTIONS} once its starter is listed. A type that adds questions gives their
 * hints in its brief's notes for the main session.
 */
export const GAME_TYPE_QUESTIONS_3: Readonly<Record<string, Hints>> = DATA.gameTypes3;

/** Every question hint of the library, by starter id and then question id. */
export const QUESTIONS: Record<string, Hints> = {
  ...DATA.starters,
  // Batch 2's game types, each once its starter is listed (B741).
  ...listedTypes(GAME_TYPE_QUESTIONS_2),
  // Batch 3's new game types, each once its starter is listed (B881).
  ...listedTypes3(GAME_TYPE_QUESTIONS_3),
};
