/**
 * A select whose choices are raw values (a recipe's book category, a mob's category, an item's
 * rarity) shown in plain words (ADR 0130 D2, ADR 0143 D16): the value written stays the raw
 * one, the words are what people read. At the default control height (ADR 0143 D7).
 *
 * @packageDocumentation
 */

import { useId } from 'react';
import { inputClass } from '../forms';

/** Words for a raw value with no entry in a table: "water_creature" reads "Water creature". */
export function valueWords(value: string): string {
  const bare = value.replace(/^[a-z0-9_.-]+:/, '').replace(/[_/.]+/g, ' ');
  return bare.charAt(0).toUpperCase() + bare.slice(1);
}

/** Props of {@link WordsSelect}. */
export interface WordsSelectProps {
  label: string;
  value: string | undefined;
  choices: readonly string[];
  /** The words of each value; a value missing from it reads as {@link valueWords}. */
  words?: Readonly<Record<string, string>>;
  /** The empty choice's words (removes the value); none when absent. */
  emptyLabel?: string;
  testId?: string;
  onChange(value: string | undefined): void;
}

/** A labelled select of raw values shown in words. */
export function WordsSelect(props: WordsSelectProps) {
  const id = useId();
  const current = props.value ?? '';
  const options = [...props.choices];
  if (current !== '' && !options.includes(current)) options.unshift(current);
  const say = (value: string) => props.words?.[value] ?? valueWords(value);
  return (
    <div className="flex min-w-0 flex-col gap-0.5 text-xs">
      <label htmlFor={id} className="text-muted">
        {props.label}
      </label>
      <select
        id={id}
        className={inputClass}
        data-testid={props.testId}
        value={current}
        onChange={(event) =>
          props.onChange(event.target.value === '' ? undefined : event.target.value)
        }
      >
        {(props.emptyLabel !== undefined || current === '') && (
          <option value="">{props.emptyLabel ?? 'None'}</option>
        )}
        {options.map((option) => (
          <option key={option} value={option}>
            {say(option)}
          </option>
        ))}
      </select>
    </div>
  );
}
