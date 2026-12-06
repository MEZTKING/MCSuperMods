/**
 * The name a game type's **Make this** asks for when the open mod has no game yet (ADR 0132 D7;
 * B735): one field, the type's own name question (`game_name`), checked by its pattern and
 * length before the game is made. With no mod open the app asks for a new mod's name instead (the
 * New mod dialog).
 *
 * B889 (E5): in a mod that has a game already, the dialog asks one question first: **Add it to this
 * mod** (the default: the game goes beside the others, behind a main lobby) or **Start a new mod**
 * (what batches 1 and 2 did; the New mod dialog asks its name). A name a game of the mod has
 * already is refused, since ids come from the name.
 *
 * B903: a starter's yes-or-no questions are asked under the name (Prison's **Use MSM's mod for
 * real /sell and /rankup commands and money on the screen**), each off unless the starter says
 * otherwise, with the pill that says whether the game plays without mods or needs MSM's mod
 * following the answers; the answers go to `onSubmit` with the name.
 *
 * A lazy chunk of its own, as the hub is.
 *
 * @packageDocumentation
 */

import type { ProjectStarter, StarterParameter } from '@msm/plugin-api';
import { useId, useState } from 'react';
import { fieldClass, Modal } from '../components/NewElementDialog';
import { MARK_LABELS, markOf, markWithAnswers, yesNoQuestions } from './catalogue-model';

/** Props of {@link GameNameDialog}. */
export interface GameNameDialogProps {
  /** The game type's name ("Lifesteal"), for the title. */
  readonly typeTitle: string;
  /** The type's name question, when it has one (its default, pattern and length). */
  readonly parameter: StarterParameter | undefined;
  readonly onCancel: () => void;
  /**
   * Makes the game with this name (in the open mod), with the answers to the starter's yes-or-no
   * questions by question id.
   */
  readonly onSubmit: (name: string, answers: Readonly<Record<string, boolean>>) => void;
  /**
   * B903: the type's starter: its yes-or-no questions are asked under the name
   * (`yesNoQuestions`) and its pill (`markOf`) follows the answers. Without it, only the name.
   */
  readonly starter?: ProjectStarter | undefined;
  /**
   * B889: the open mod has a game already. **Start a new mod** calls this; without it the
   * dialog only asks the name.
   */
  readonly onStartNewMod?: () => void;
  /** B889: the names of the mod's games (a new game needs a name of its own). */
  readonly takenNames?: readonly string[];
}

/** The problem with a name, in plain words, or `null`. */
export function gameNameProblem(
  name: string,
  parameter: StarterParameter | undefined,
  takenNames: readonly string[] = [],
): string | null {
  const trimmed = name.trim();
  if (trimmed === '') return 'Type a name.';
  const key = (text: string): string =>
    text
      .trim()
      .toLowerCase()
      .replaceAll(/[^a-z0-9]+/g, '_');
  if (takenNames.some((taken) => key(taken) === key(trimmed))) {
    return `A game called ${trimmed} is in this mod already: pick another name.`;
  }
  if (parameter?.type !== 'string') return null;
  if (parameter.maxLength !== undefined && trimmed.length > parameter.maxLength) {
    return `Use at most ${parameter.maxLength} letters and numbers.`;
  }
  if (parameter.pattern !== undefined && !new RegExp(parameter.pattern).test(trimmed)) {
    return 'Start with a letter and use only letters, numbers and single spaces.';
  }
  return null;
}

/** The dialog; see the module comment. */
export default function GameNameDialog(props: GameNameDialogProps) {
  const initial = typeof props.parameter?.default === 'string' ? props.parameter.default : '';
  const [name, setName] = useState(initial);
  const [error, setError] = useState<string | null>(null);
  const [where, setWhere] = useState<'add' | 'new'>('add');
  const questions = yesNoQuestions(props.starter);
  const mark = props.starter === undefined ? undefined : markOf(props.starter);
  const [answers, setAnswers] = useState<Record<string, boolean>>(() =>
    Object.fromEntries(
      questions.map((question) => [question.id, question.default === true] as const),
    ),
  );
  const id = useId();
  const asking = props.onStartNewMod !== undefined;
  const adding = !asking || where === 'add';
  return (
    <Modal
      title={`Make ${props.typeTitle}`}
      error={error}
      testId="game-name-dialog"
      submitLabel={adding ? 'Make it' : 'Next'}
      onCancel={props.onCancel}
      onSubmit={() => {
        if (!adding) {
          props.onStartNewMod?.();
          return;
        }
        const problem = gameNameProblem(name, props.parameter, props.takenNames);
        if (problem !== null) {
          setError(problem);
          return;
        }
        props.onSubmit(name.trim(), answers);
      }}
    >
      {asking && (
        <fieldset className="flex flex-col gap-1" data-testid="game-name-where">
          <legend className="text-sm">Your mod has a game already. Where does this one go?</legend>
          <ChoiceRow
            name={`${id}-where`}
            value="add"
            checked={where === 'add'}
            label="Add it to this mod"
            help="Both games stay in this mod; players choose one in a main lobby."
            testId="game-name-add"
            onChoose={() => {
              setWhere('add');
              setError(null);
            }}
          />
          <ChoiceRow
            name={`${id}-where`}
            value="new"
            checked={where === 'new'}
            label="Start a new mod"
            help="The game gets a mod of its own; you name the mod next."
            testId="game-name-new-mod"
            onChoose={() => {
              setWhere('new');
              setError(null);
            }}
          />
        </fieldset>
      )}
      {adding && (
        <>
          <label htmlFor={id} className="text-sm">
            {props.parameter?.label ?? 'What is your game called?'}
          </label>
          <input
            id={id}
            data-testid="game-name-field"
            className={fieldClass}
            value={name}
            onChange={(event) => {
              setName(event.target.value);
              setError(null);
            }}
          />
          {questions.map((question) => (
            <label
              key={question.id}
              className="flex cursor-pointer items-start gap-2 rounded px-1 py-0.5 hover:bg-bg"
            >
              <input
                type="checkbox"
                className="mt-1"
                checked={answers[question.id] === true}
                data-testid={`game-name-question-${question.id}`}
                onChange={(event) => {
                  const checked = event.target.checked;
                  setAnswers((before) => ({ ...before, [question.id]: checked }));
                }}
              />
              <span className="flex flex-col">
                <span className="text-sm">{question.label}</span>
                {question.description !== undefined && (
                  <span className="text-muted text-xs">{question.description}</span>
                )}
              </span>
            </label>
          ))}
          {mark !== undefined && (
            <p>
              <span
                className="inline-flex items-center rounded-full border border-border bg-bg px-2 py-0.5 font-medium text-[10px]"
                data-testid="game-name-mark"
              >
                {MARK_LABELS[markWithAnswers(mark, answers)]}
              </span>
            </p>
          )}
        </>
      )}
    </Modal>
  );
}

/** A radio button with its label and help line. */
function ChoiceRow(props: {
  readonly name: string;
  readonly value: string;
  readonly checked: boolean;
  readonly label: string;
  readonly help: string;
  readonly testId: string;
  onChoose(): void;
}) {
  return (
    <label className="flex cursor-pointer items-start gap-2 rounded px-1 py-0.5 hover:bg-bg">
      <input
        type="radio"
        name={props.name}
        value={props.value}
        checked={props.checked}
        className="mt-1"
        data-testid={props.testId}
        onChange={props.onChoose}
      />
      <span className="flex flex-col">
        <span className="text-sm">{props.label}</span>
        <span className="text-muted text-xs">{props.help}</span>
      </span>
    </label>
  );
}
