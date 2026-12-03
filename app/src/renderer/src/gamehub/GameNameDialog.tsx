/**
 * The name a game type's **Make this** asks for when the open mod has no game yet (ADR 0132 D7;
 * B735): one field, the type's own name question (`game_name`), checked by its pattern and
 * length before the game is made. With no mod open, or a mod that already has a game (D2: one per
 * mod), the app asks for a new mod's name instead (the New mod dialog).
 *
 * A lazy chunk of its own, as the hub is.
 *
 * @packageDocumentation
 */

import type { StarterParameter } from '@msm/plugin-api';
import { useId, useState } from 'react';
import { fieldClass, Modal } from '../components/NewElementDialog';

/** Props of {@link GameNameDialog}. */
export interface GameNameDialogProps {
  /** The game type's name ("Lifesteal"), for the title. */
  readonly typeTitle: string;
  /** The type's name question, when it has one (its default, pattern and length). */
  readonly parameter: StarterParameter | undefined;
  readonly onCancel: () => void;
  /** Makes the game with this name. */
  readonly onSubmit: (name: string) => void;
}

/** The problem with a name, in plain words, or `null`. */
export function gameNameProblem(
  name: string,
  parameter: StarterParameter | undefined,
): string | null {
  const trimmed = name.trim();
  if (trimmed === '') return 'Type a name.';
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
  const id = useId();
  return (
    <Modal
      title={`Make ${props.typeTitle}`}
      error={error}
      testId="game-name-dialog"
      submitLabel="Make it"
      onCancel={props.onCancel}
      onSubmit={() => {
        const problem = gameNameProblem(name, props.parameter);
        if (problem !== null) {
          setError(problem);
          return;
        }
        props.onSubmit(name.trim());
      }}
    >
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
    </Modal>
  );
}
